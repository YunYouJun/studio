import { Buffer } from 'node:buffer'
import { timingSafeEqual } from 'node:crypto'

export function isValidStudioAutomationToken(presented: string, expected: string): boolean {
  if (!presented || !expected || expected.length < 32)
    return false
  const presentedBuffer = Buffer.from(presented)
  const expectedBuffer = Buffer.from(expected)
  return presentedBuffer.length === expectedBuffer.length && timingSafeEqual(presentedBuffer, expectedBuffer)
}
