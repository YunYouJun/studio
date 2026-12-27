import { describe, expect, it, vi } from 'vitest'
import { autoMerge, checksDecision, isMinorOrPatch, pullRequestBlocker, revisionBlocker } from './dependabot-auto-merge.mjs'

// First two entries from PR #41. Dependabot repeats the group on each update.
const groupedUpdate = `build(deps): bump the node-dependencies group

---
updated-dependencies:
- dependency-name: "@iconify-json/simple-icons"
  dependency-version: 1.2.107
  dependency-type: direct:production
  update-type: version-update:semver-patch
  dependency-group: node-dependencies
- dependency-name: "@lucide/vue"
  dependency-version: 1.94.0
  dependency-type: direct:production
  update-type: version-update:semver-minor
  dependency-group: node-dependencies
...

Signed-off-by: dependabot[bot] <support@github.com>`

function footer(types = ['patch']) {
  return `build(deps): update dependencies\n\n---\nupdated-dependencies:\n${types.map((type, i) => `- dependency-name: dependency-${i}\n  dependency-version: 1.2.3\n  dependency-type: direct:production\n  update-type: version-update:semver-${type}`).join('\n')}\n...\n\nSigned-off-by: dependabot[bot] <support@github.com>`
}

function fixture() {
  const repository = 'YunYouJun/studio'
  const head = { sha: 'tested-head', ref: 'dependabot/npm_and_yarn/node-dependencies-123', repo: { full_name: repository } }
  const pr = {
    number: 42,
    state: 'open',
    draft: false,
    user: { login: 'dependabot[bot]' },
    head,
    base: { ref: 'main', repo: { full_name: repository } },
    commits: 1,
    labels: [],
    mergeable: true,
    mergeable_state: 'clean',
  }
  const run = {
    id: 123,
    event: 'pull_request',
    path: '.github/workflows/ci.yml',
    head_sha: head.sha,
    head_branch: head.ref,
    head_repository: { full_name: repository },
    status: 'completed',
    conclusion: 'success',
  }
  const commit = {
    sha: head.sha,
    author: { login: 'dependabot[bot]' },
    parents: [{ sha: 'base' }],
    commit: { message: footer(), verification: { verified: true } },
  }
  const files = [{ filename: 'pnpm-lock.yaml', status: 'modified' }]
  const jobs = ['check'].map(name => ({ name, status: 'completed', conclusion: 'success' }))
  const checks = [...jobs, { name: 'GitGuardian Security Checks', status: 'completed', conclusion: 'success' }]
  return { repository, pr, run, commit, files, jobs, checks, statuses: [], reviews: [] }
}

function harness() {
  const data = fixture()
  const response = value => vi.fn().mockResolvedValue({ data: value })
  const github = {
    paginate: vi.fn(async (method, args) => (await method(args)).data),
    rest: {
      pulls: {
        list: response([{ number: 42 }]),
        get: response(data.pr),
        listFiles: response(data.files),
        listReviews: response(data.reviews),
        merge: response({ merged: true, sha: 'merged-sha' }),
      },
      repos: {
        getBranch: response({ commit: { sha: 'base' } }),
        getCommit: response(data.commit),
        listCommitStatusesForRef: response(data.statuses),
      },
      actions: {
        listWorkflowRuns: response({ workflow_runs: [data.run] }),
        listJobsForWorkflowRun: response(data.jobs),
        createWorkflowDispatch: response({}),
      },
      checks: { listForRef: response(data.checks) },
      git: { getRef: response({ object: { sha: data.pr.head.sha } }), deleteRef: response({}) },
    },
  }
  const core = { info: vi.fn(), notice: vi.fn(), warning: vi.fn() }
  const context = { repo: { owner: 'YunYouJun', repo: 'studio' }, payload: { workflow_run: data.run } }
  const sleep = vi.fn()
  return { data, github, core, context, sleep, attempts: 2 }
}

describe('signed Dependabot update classification', () => {
  it.each([['patch'], ['minor'], ['patch', 'minor']])('accepts eligible metadata %j', (...types) => {
    expect(isMinorOrPatch(footer(types))).toBe(true)
  })

  it.each([
    footer(['major']),
    footer(['patch', 'major']),
    footer(['patch', 'unknown']),
    groupedUpdate.replace('semver-minor', 'semver-major'),
    groupedUpdate.replace('  update-type: version-update:semver-minor\n', ''),
    groupedUpdate.replace('  dependency-group:', '  unexpected-group:'),
    groupedUpdate.replace('  dependency-group:', '  update-type: version-update:semver-patch\n  dependency-group:'),
    footer().replace('  update-type: version-update:semver-patch\n', ''),
    footer().replace('  update-type:', '  unrecognized-field:'),
    `${footer()}${footer()}`,
    'build(deps): bump patch version',
  ])('rejects major, missing, unknown, and ambiguous metadata', (message) => {
    expect(isMinorOrPatch(message)).toBe(false)
  })
})

describe('pull request provenance and revision policy', () => {
  it.each([
    pr => pr.user.login = 'someone-else',
    pr => pr.head.repo.full_name = 'someone/fork',
    pr => pr.head.sha = 'new-head',
    pr => pr.base.ref = 'other-branch',
    pr => pr.commits = 2,
    pr => pr.draft = true,
    pr => pr.labels.push({ name: 'do-not-automerge' }),
  ])('blocks ineligible PRs', (change) => {
    const data = fixture()
    change(data.pr)
    expect(pullRequestBlocker(data.pr, { ...data.run, head_sha: 'tested-head' }, data.repository)).toBeTruthy()
  })

  it.each([
    data => data.commit.commit.verification.verified = false,
    data => data.commit.author.login = 'someone-else',
    data => data.commit.parents[0].sha = 'old-main',
    data => data.files[0].filename = 'apps/web/server/api/session.post.ts',
    data => data.files[0].status = 'removed',
    data => data.commit.commit.message = footer(['patch', 'major']),
  ])('blocks unverified, stale, and out-of-scope revisions', (change) => {
    const data = fixture()
    change(data)
    expect(revisionBlocker(data.commit, data.files, data.pr, 'base')).toBeTruthy()
  })

  it('accepts existing GitHub Actions workflow updates', () => {
    const data = fixture()
    data.commit.commit.message = groupedUpdate.replaceAll('node-dependencies', 'github-actions')
    data.pr.head.ref = 'dependabot/github_actions/github-actions-123'
    data.files[0].filename = '.github/workflows/ci.yml'
    expect(revisionBlocker(data.commit, data.files, data.pr, 'base')).toBeNull()
  })

  it('recognizes the docs workspace manifest without accepting arbitrary package paths', () => {
    const data = fixture()
    data.files[0].filename = 'docs/package.json'
    expect(revisionBlocker(data.commit, data.files, data.pr, 'base')).toBeNull()
    data.files[0].filename = 'scripts/package.json'
    expect(revisionBlocker(data.commit, data.files, data.pr, 'base')).toBeTruthy()
  })
})

describe('all checks must succeed', () => {
  it.each([
    data => data.jobs.pop(),
    data => data.jobs[0].conclusion = 'skipped',
    data => data.run.conclusion = 'failure',
    data => data.checks[1].conclusion = 'failure',
    data => data.checks[1].conclusion = 'neutral',
    data => data.statuses.push({ context: 'external', state: 'failure' }),
    data => data.reviews.push({ user: { login: 'reviewer' }, state: 'CHANGES_REQUESTED' }),
  ])('rejects missing, skipped, failed checks and blocking reviews', (change) => {
    const data = fixture()
    change(data)
    expect(checksDecision(data)).toEqual({ wait: false, reason: expect.any(String) })
  })

  it('waits for other checks even after CI is green', () => {
    const data = fixture()
    data.checks[1].status = 'in_progress'
    expect(checksDecision(data).wait).toBe(true)
  })

  it('uses the latest status and ignores review comments when retaining requested changes', () => {
    const data = fixture()
    data.statuses = [{ context: 'scan', state: 'success' }, { context: 'scan', state: 'failure' }]
    expect(checksDecision(data).reason).toBeNull()
    data.reviews = ['CHANGES_REQUESTED', 'COMMENTED'].map(state => ({ user: { login: 'reviewer' }, state }))
    expect(checksDecision(data).reason).toBeTruthy()
  })
})

describe('merge orchestration', () => {
  it.each([
    run => run.event = 'push',
    run => run.path = '.github/workflows/other.yml',
    run => run.head_repository.full_name = 'someone/fork',
  ])('rejects unrelated or untrusted workflow events before requesting PR data', async (change) => {
    const h = harness()
    change(h.data.run)
    await autoMerge(h)
    expect(h.github.rest.pulls.list).not.toHaveBeenCalled()
    expect(h.github.rest.pulls.merge).not.toHaveBeenCalled()
  })

  it('merges the tested grouped update, removes only its branch, and dispatches main CI', async () => {
    const h = harness()
    h.data.commit.commit.message = groupedUpdate
    h.data.files.push({ filename: 'pnpm-workspace.yaml', status: 'modified' })
    await autoMerge(h)
    expect(h.github.rest.pulls.merge).toHaveBeenCalledWith(expect.objectContaining({ pull_number: 42, sha: 'tested-head', merge_method: 'squash' }))
    expect(h.github.rest.git.deleteRef).toHaveBeenCalledWith(expect.objectContaining({ ref: `heads/${h.data.pr.head.ref}` }))
    expect(h.github.rest.actions.createWorkflowDispatch).toHaveBeenCalledWith(expect.objectContaining({ workflow_id: 'ci.yml', ref: 'main' }))
  })

  it('never merges or cleans up a group containing a major update', async () => {
    const h = harness()
    h.data.commit.commit.message = groupedUpdate.replace('semver-minor', 'semver-major')
    await autoMerge(h)
    expect(h.core.notice).toHaveBeenCalledWith(expect.stringContaining('minor or patch'))
    expect(h.github.rest.pulls.merge).not.toHaveBeenCalled()
    expect(h.github.rest.git.deleteRef).not.toHaveBeenCalled()
    expect(h.github.rest.actions.createWorkflowDispatch).not.toHaveBeenCalled()
  })

  it('rechecks CI while GitHub is still computing mergeability', async () => {
    const h = harness()
    h.github.rest.pulls.get.mockResolvedValueOnce({ data: h.data.pr })
      .mockResolvedValueOnce({ data: { ...h.data.pr, mergeable: null, mergeable_state: 'unknown' } })
    await autoMerge(h)
    expect(h.sleep).toHaveBeenCalledOnce()
    expect(h.github.rest.checks.listForRef).toHaveBeenCalledTimes(2)
    expect(h.github.rest.pulls.merge).toHaveBeenCalledOnce()
    expect(h.github.rest.git.deleteRef).toHaveBeenCalledOnce()
  })

  it('does not retry or merge a conflicting branch', async () => {
    const h = harness()
    h.data.pr.mergeable = false
    h.data.pr.mergeable_state = 'dirty'
    await autoMerge(h)
    expect(h.sleep).not.toHaveBeenCalled()
    expect(h.github.rest.pulls.merge).not.toHaveBeenCalled()
    expect(h.github.rest.git.deleteRef).not.toHaveBeenCalled()
  })

  it('waits for external checks and refreshes the decision', async () => {
    const h = harness()
    h.github.rest.checks.listForRef.mockResolvedValueOnce({ data: [{ status: 'in_progress' }] })
    await autoMerge(h)
    expect(h.sleep).toHaveBeenCalledOnce()
    expect(h.github.rest.pulls.merge).toHaveBeenCalledOnce()
  })

  it.each(['head', 'base'])('does not merge if %s changes after the checks', async (branch) => {
    const h = harness()
    if (branch === 'head') {
      const changed = structuredClone(h.data.pr)
      changed.head.sha = 'new-head'
      h.github.rest.pulls.get.mockResolvedValueOnce({ data: h.data.pr }).mockResolvedValueOnce({ data: changed })
    }
    else {
      h.github.rest.repos.getBranch.mockResolvedValueOnce({ data: { commit: { sha: 'base' } } }).mockResolvedValueOnce({ data: { commit: { sha: 'new-base' } } })
    }
    await autoMerge(h)
    expect(h.github.rest.pulls.merge).not.toHaveBeenCalled()
    expect(h.github.rest.git.deleteRef).not.toHaveBeenCalled()
  })

  it('rejects a failed rerun even if an older successful run triggered this job', async () => {
    const h = harness()
    h.github.rest.actions.listWorkflowRuns.mockResolvedValue({ data: { workflow_runs: [{ ...h.data.run, conclusion: 'failure' }] } })
    await autoMerge(h)
    expect(h.github.rest.pulls.merge).not.toHaveBeenCalled()
  })

  it('preserves a branch that changed after merging', async () => {
    const h = harness()
    h.github.rest.git.getRef.mockResolvedValue({ data: { object: { sha: 'new-head' } } })
    await autoMerge(h)
    expect(h.github.rest.git.deleteRef).not.toHaveBeenCalled()
    expect(h.github.rest.actions.createWorkflowDispatch).toHaveBeenCalledOnce()
  })

  it('tolerates Dependabot already having removed the merged branch', async () => {
    const h = harness()
    h.github.rest.git.getRef.mockRejectedValue({ status: 404 })
    await autoMerge(h)
    expect(h.github.rest.actions.createWorkflowDispatch).toHaveBeenCalledOnce()
  })

  it('does not clean up or dispatch if GitHub refuses the merge', async () => {
    const h = harness()
    h.github.rest.pulls.merge.mockResolvedValue({ data: { merged: false, message: 'Head changed' } })
    await expect(autoMerge(h)).rejects.toThrow('Head changed')
    expect(h.github.rest.git.deleteRef).not.toHaveBeenCalled()
    expect(h.github.rest.actions.createWorkflowDispatch).not.toHaveBeenCalled()
  })

  it('reports cleanup errors after still dispatching main CI', async () => {
    const h = harness()
    h.github.rest.git.deleteRef.mockRejectedValue(new Error('Deletion failed'))
    await expect(autoMerge(h)).rejects.toThrow('branch cleanup needs attention')
    expect(h.github.rest.actions.createWorkflowDispatch).toHaveBeenCalledOnce()
  })

  it('leaves checks that never finish unmerged', async () => {
    const h = harness()
    h.github.rest.checks.listForRef.mockResolvedValue({ data: [{ status: 'queued' }] })
    await autoMerge(h)
    expect(h.github.rest.pulls.merge).not.toHaveBeenCalled()
  })
})
