const ARCHIVE_VERSION_PATTERN = /^(\d{4})\.(\d{2})\.(\d{2})\.([1-9]\d*)$/u

function getShanghaiDateParts(date: Date): { day: string, month: string, year: string } {
  const parts = new Intl.DateTimeFormat('en-CA', {
    day: '2-digit',
    month: '2-digit',
    timeZone: 'Asia/Shanghai',
    year: 'numeric',
  }).formatToParts(date)
  const value = (type: Intl.DateTimeFormatPartTypes) => parts.find(part => part.type === type)?.value
  const year = value('year')
  const month = value('month')
  const day = value('day')
  if (!year || !month || !day)
    throw new Error('Could not resolve the Asia/Shanghai archive date')
  return { day, month, year }
}

export function getCampaignArchiveDay(date = new Date()): string {
  const { day, month, year } = getShanghaiDateParts(date)
  return `${year}.${month}.${day}`
}

export function createCampaignArchiveVersion(sequence: number, date = new Date()): string {
  if (!Number.isSafeInteger(sequence) || sequence < 1)
    throw new Error('Archive daily sequence must be a positive integer')
  return `${getCampaignArchiveDay(date)}.${sequence}`
}

export function parseCampaignArchiveVersion(version: string): { day: string, sequence: number } {
  const match = ARCHIVE_VERSION_PATTERN.exec(version)
  if (!match)
    throw new Error('Archive version must use YYYY.MM.DD.N')
  const [, year, month, day, sequence] = match
  const dayKey = `${year}-${month}-${day}`
  const normalized = new Intl.DateTimeFormat('en-CA', {
    day: '2-digit',
    month: '2-digit',
    timeZone: 'UTC',
    year: 'numeric',
  }).format(new Date(`${dayKey}T00:00:00.000Z`))
  if (normalized !== dayKey)
    throw new Error('Archive version contains an invalid calendar date')
  return { day: `${year}.${month}.${day}`, sequence: Number(sequence) }
}

export function createCampaignArchiveZipName(campaignId: string, archiveVersion: string): string {
  parseCampaignArchiveVersion(archiveVersion)
  const safeCampaignId = campaignId.replace(/[^\w.-]+/gu, '-').replace(/^-+|-+$/gu, '')
  if (!safeCampaignId)
    throw new Error('Campaign ID cannot produce a safe ZIP filename')
  return `campaign-${safeCampaignId}-${archiveVersion}.zip`
}

export function getNextCampaignArchiveVersion(
  versions: string[],
  date = new Date(),
): string {
  const day = getCampaignArchiveDay(date)
  const sequence = versions.reduce((current, version) => {
    const parsed = parseCampaignArchiveVersion(version)
    return parsed.day === day ? Math.max(current, parsed.sequence) : current
  }, 0)
  return createCampaignArchiveVersion(sequence + 1, date)
}
