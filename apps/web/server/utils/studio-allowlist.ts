export function parseStudioAllowedUserIds(value: string): string[] {
  return [...new Set(value
    .split(',')
    .map(item => item.trim())
    .filter(Boolean))]
}

export function isStudioAllowedUser(userId: string, allowedUserIds: string[]): boolean {
  return allowedUserIds.includes(userId)
}
