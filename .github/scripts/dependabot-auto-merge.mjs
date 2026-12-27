import { setTimeout } from 'node:timers/promises'
import { ALLOWED_UPDATE_TYPES, CI_JOBS, CI_WORKFLOW, DEPENDABOT_LOGIN } from './dependabot-policy-constants.mjs'

// Read only the narrow, signed Dependabot footer format. Unknown/missing fields
// fail closed instead of guessing from a mutable PR title, body, or label.
export function isMinorOrPatch(message) {
  const blocks = [...message.matchAll(/\n---\nupdated-dependencies:\n([\s\S]*?)\n\.\.\.(?:\n|$)/g)]
  if (blocks.length !== 1)
    return false
  const updates = []
  let current
  for (const line of blocks[0][1].split('\n')) {
    if (/^- dependency-name: \S.*$/.test(line)) {
      current = []
      updates.push(current)
    }
    else if (line.startsWith('  update-type: ')) {
      if (!current)
        return false
      current.push(line.slice('  update-type: '.length))
    }
    // Grouped PRs such as #41 put dependency-group inside each list item.
    // Keep accepting the top-level group field as well.
    else if (!/^(?: {2}dependency-(?:version|type|group)|dependency-group): \S.*$/.test(line)) {
      return false
    }
  }
  return updates.length > 0 && updates.every(types => types.length === 1 && ALLOWED_UPDATE_TYPES.has(types[0]))
}

export function pullRequestBlocker(pr, run, repository) {
  if (pr.state !== 'open' || pr.draft || pr.user?.login !== DEPENDABOT_LOGIN)
    return 'PR must be open, ready, and authored by Dependabot'
  if (pr.base?.ref !== 'main' || pr.base?.repo?.full_name !== repository || pr.head?.repo?.full_name !== repository)
    return 'PR must belong to this repository and target main'
  if (!/^dependabot\/(?:npm_and_yarn|github_actions)\//.test(pr.head.ref))
    return 'Unsupported Dependabot ecosystem'
  if (pr.head.sha !== run.head_sha || pr.head.ref !== run.head_branch)
    return 'CI belongs to an older or different PR revision'
  if (pr.commits !== 1)
    return 'PR must contain one verified Dependabot commit without manual additions'
  if (pr.labels?.some(label => label.name === 'do-not-automerge'))
    return 'Automatic merging has been disabled for this PR'
  return null
}

export function revisionBlocker(commit, files, pr, baseSha) {
  if (commit.sha !== pr.head.sha || commit.author?.login !== DEPENDABOT_LOGIN || !commit.commit?.verification?.verified)
    return 'Head must be a verified Dependabot commit'
  if (commit.parents?.length !== 1 || commit.parents[0].sha !== baseSha)
    return 'Main has moved; rebase with Dependabot and rerun CI before merging'
  if (!isMinorOrPatch(commit.commit.message))
    return 'Signed metadata must classify every update as minor or patch'
  const allowedPath = pr.head.ref.startsWith('dependabot/npm_and_yarn/')
    ? /^(?:pnpm-(?:lock|workspace)\.yaml|(?:docs\/|(?:apps|packages)\/[^/]+\/)?package\.json)$/
    : /^\.github\/workflows\/[^/]+\.ya?ml$/
  if (!files.length || files.some(file => file.status !== 'modified' || !allowedPath.test(file.filename)))
    return 'PR contains changes outside dependency manifests or existing workflows'
  return null
}

export function checksDecision({ run, jobs, checks, statuses, reviews }) {
  if (run.status !== 'completed')
    return { wait: true, reason: 'Latest CI run is still pending' }
  if (run.conclusion !== 'success')
    return { wait: false, reason: 'Latest CI run did not succeed' }
  if (CI_JOBS.some(name => !jobs.some(job => job.name === name && job.status === 'completed' && job.conclusion === 'success')))
    return { wait: false, reason: 'Required CI jobs are missing, skipped, or unsuccessful' }
  if (!checks.length)
    return { wait: true, reason: 'Commit checks are not available yet' }
  if (checks.some(check => check.status !== 'completed'))
    return { wait: true, reason: 'Other commit checks are still pending' }
  if (checks.some(check => check.conclusion !== 'success'))
    return { wait: false, reason: 'A commit check did not succeed' }
  // GitHub lists statuses newest first. An older failure must not override a rerun.
  const latestStatuses = new Map()
  for (const status of statuses) {
    if (!latestStatuses.has(status.context))
      latestStatuses.set(status.context, status.state)
  }
  if ([...latestStatuses.values()].includes('pending'))
    return { wait: true, reason: 'Commit statuses are still pending' }
  if ([...latestStatuses.values()].some(state => state !== 'success'))
    return { wait: false, reason: 'A commit status did not succeed' }
  const latestReviews = new Map()
  for (const review of reviews) {
    if (['APPROVED', 'CHANGES_REQUESTED', 'DISMISSED'].includes(review.state))
      latestReviews.set(review.user.login, review.state)
  }
  if ([...latestReviews.values()].includes('CHANGES_REQUESTED'))
    return { wait: false, reason: 'A reviewer has requested changes' }
  return { wait: false, reason: null }
}

export async function autoMerge({ github, context, core, sleep = setTimeout, attempts = 30 }) {
  const repo = context.repo
  const repository = `${repo.owner}/${repo.repo}`
  const trigger = context.payload.workflow_run
  const stop = reason => core.notice(`Not merging: ${reason}`)
  if (trigger?.event !== 'pull_request' || trigger.conclusion !== 'success'
    || trigger.path !== `.github/workflows/${CI_WORKFLOW}` || trigger.head_repository?.full_name !== repository) {
    return stop('Event is not a successful CI run from this repository')
  }

  // workflow_run.pull_requests can be empty; resolve the branch using the API.
  const candidates = await github.paginate(github.rest.pulls.list, {
    ...repo,
    state: 'open',
    base: 'main',
    head: `${repo.owner}:${trigger.head_branch}`,
    per_page: 100,
  })
  if (candidates.length !== 1)
    return stop('Expected exactly one open PR for the tested branch')
  const pull_number = candidates[0].number

  for (let attempt = 0; attempt < attempts; attempt++) {
    const { data: pr } = await github.rest.pulls.get({ ...repo, pull_number })
    const blocker = pullRequestBlocker(pr, trigger, repository)
    if (blocker)
      return stop(blocker)
    const [{ data: base }, { data: commit }, files, { data: runs }] = await Promise.all([
      github.rest.repos.getBranch({ ...repo, branch: 'main' }),
      github.rest.repos.getCommit({ ...repo, ref: pr.head.sha }),
      github.paginate(github.rest.pulls.listFiles, { ...repo, pull_number, per_page: 100 }),
      github.rest.actions.listWorkflowRuns({ ...repo, workflow_id: CI_WORKFLOW, head_sha: pr.head.sha, event: 'pull_request', per_page: 100 }),
    ])
    const revisionIssue = revisionBlocker(commit, files, pr, base.commit.sha)
    if (revisionIssue)
      return stop(revisionIssue)
    const run = runs.workflow_runs.find(run => run.head_sha === pr.head.sha && run.head_branch === pr.head.ref)
    if (!run)
      return stop('No CI run exists for the current revision')
    const [jobs, checks, statuses, reviews] = await Promise.all([
      github.paginate(github.rest.actions.listJobsForWorkflowRun, { ...repo, run_id: run.id, filter: 'latest', per_page: 100 }),
      github.paginate(github.rest.checks.listForRef, { ...repo, ref: pr.head.sha, filter: 'latest', per_page: 100 }),
      github.paginate(github.rest.repos.listCommitStatusesForRef, { ...repo, ref: pr.head.sha, per_page: 100 }),
      github.paginate(github.rest.pulls.listReviews, { ...repo, pull_number, per_page: 100 }),
    ])
    const decision = checksDecision({ run, jobs, checks, statuses, reviews })
    if (decision.reason) {
      if (!decision.wait)
        return stop(decision.reason)
      core.info(decision.reason)
      await sleep(20000)
      continue
    }

    // Refresh both branches immediately before the SHA-guarded merge.
    const [{ data: current }, { data: currentBase }] = await Promise.all([
      github.rest.pulls.get({ ...repo, pull_number }),
      github.rest.repos.getBranch({ ...repo, branch: 'main' }),
    ])
    const currentBlocker = pullRequestBlocker(current, trigger, repository)
    if (currentBlocker || currentBase.commit.sha !== base.commit.sha)
      return stop(currentBlocker || 'Main changed during the checks')
    if (current.mergeable === null || current.mergeable_state === 'unknown') {
      core.info('Waiting for GitHub to compute mergeability')
      await sleep(20000)
      continue
    }
    if (current.mergeable !== true || current.mergeable_state !== 'clean')
      return stop('GitHub does not consider this PR cleanly mergeable')

    const result = await github.rest.pulls.merge({
      ...repo,
      pull_number,
      sha: pr.head.sha,
      merge_method: 'squash',
      commit_title: `build(deps): update ${pr.head.ref.includes('/npm_and_yarn/') ? 'npm' : 'GitHub Actions'} dependencies (#${pull_number})`,
    })
    if (!result.data.merged)
      throw new Error(`GitHub refused the merge: ${result.data.message}`)
    core.info(`Merged PR #${pull_number} as ${result.data.sha}`)

    // Only remove this PR's branch, and preserve it if somebody advanced it.
    let cleanupError
    try {
      const ref = `heads/${pr.head.ref}`
      const { data: branch } = await github.rest.git.getRef({ ...repo, ref })
      if (branch.object.sha === pr.head.sha)
        await github.rest.git.deleteRef({ ...repo, ref })
      else
        core.warning('Merged branch changed; preserving it for manual review')
    }
    catch (error) {
      if (error.status !== 404)
        cleanupError = error
    }
    // Push events produced by GITHUB_TOKEN do not launch another Actions run.
    await github.rest.actions.createWorkflowDispatch({ ...repo, workflow_id: CI_WORKFLOW, ref: 'main' })
    if (cleanupError)
      throw new Error(`Merged, but branch cleanup needs attention: ${cleanupError.message}`, { cause: cleanupError })
    return
  }
  stop('Timed out waiting for all checks; rerun CI to retry')
}
