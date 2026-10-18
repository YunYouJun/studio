export const DEPENDABOT_LOGIN = 'dependabot[bot]'
export const CI_WORKFLOW = 'ci.yml'
export const CI_JOBS = ['check', 'edgeone-runtime']
export const ALLOWED_UPDATE_TYPES = new Set([
  'version-update:semver-minor',
  'version-update:semver-patch',
])
