import { readFileSync } from 'node:fs'
import process from 'node:process'
import { fileURLToPath } from 'node:url'

const CONVENTIONAL_COMMIT_PATTERN = /^(?:feat|fix|docs|style|refactor|perf|test|build|ci|chore|revert)(?:\([a-z0-9._/-]+\))?!?: \S.*$/u
const MERGE_OR_REVERT_PATTERN = /^(?:Merge |Revert ")/u

/**
 * Validate a commit message against Conventional Commits.
 * @param {string} rawMessage Raw commit message text.
 * @returns {{ reason?: string, valid: boolean }} Validation result.
 */
export function validateCommitMessage(rawMessage) {
  const firstLine = rawMessage
    .split(/\r?\n/u)
    .find(line => line.trim().length > 0 && !line.trimStart().startsWith('#'))
    ?.trim()

  if (!firstLine)
    return { reason: 'Commit message is empty.', valid: false }

  if (MERGE_OR_REVERT_PATTERN.test(firstLine) || CONVENTIONAL_COMMIT_PATTERN.test(firstLine))
    return { valid: true }

  return {
    reason: `Commit subject "${firstLine}" must follow Conventional Commits (e.g. "feat(core): add readiness check").`,
    valid: false,
  }
}

function main() {
  const targetPath = process.argv[2]
  if (!targetPath) {
    process.stderr.write('Usage: node scripts/check-commit-msg.mjs <commit-msg-file>\n')
    process.exitCode = 1
    return
  }

  const content = readFileSync(targetPath, 'utf8')
  const result = validateCommitMessage(content)
  if (!result.valid) {
    process.stderr.write(`${result.reason}\n`)
    process.exitCode = 1
  }
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1])
  main()
