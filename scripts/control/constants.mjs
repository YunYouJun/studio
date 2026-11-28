import { DEFAULT_VIDEOS_FOLDER_NAME } from '../references/constants.mjs'

export const DEFAULT_CONTROL_DIR = '.studio/control'
export const CONTROL_MANIFEST_KIND = 'studio-control-store'
export const CONTROL_DRIVE_SUBPATH = ['_shared', 'control']
export const DEFAULT_CONTROL_CATEGORIES = [
  'campaign-controls',
  'campaign-workspace-head',
  'campaign-workspace-revision',
  'projects',
  'series',
  'campaign-archives',
  'campaign-archive-tombstones',
  'archive-execution-leases',
  'receipts',
]

export const CONTROL_LIBRARY_DEFAULTS = {
  dir: DEFAULT_CONTROL_DIR,
  defaultDir: DEFAULT_CONTROL_DIR,
  videosFolderName: DEFAULT_VIDEOS_FOLDER_NAME,
  driveSubpath: CONTROL_DRIVE_SUBPATH,
  manifestKind: CONTROL_MANIFEST_KIND,
  categories: DEFAULT_CONTROL_CATEGORIES,
  commandName: 'pnpm control:sync',
  label: 'Studio control state',
}
