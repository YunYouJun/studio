import { DEFAULT_VIDEOS_FOLDER_NAME } from '../references/constants.mjs'

export const DEFAULT_SHARED_ASSETS_DIR = '.studio/assets/_shared'
export const SHARED_ASSET_MANIFEST_KIND = 'studio-shared-asset-library'
export const SHARED_ASSET_DRIVE_SUBPATH = ['_shared', 'assets']
export const DEFAULT_SHARED_ASSET_CATEGORIES = ['psd', '3d']

export const SHARED_ASSET_LIBRARY_DEFAULTS = {
  dir: DEFAULT_SHARED_ASSETS_DIR,
  defaultDir: DEFAULT_SHARED_ASSETS_DIR,
  videosFolderName: DEFAULT_VIDEOS_FOLDER_NAME,
  driveSubpath: SHARED_ASSET_DRIVE_SUBPATH,
  manifestKind: SHARED_ASSET_MANIFEST_KIND,
  categories: DEFAULT_SHARED_ASSET_CATEGORIES,
  commandName: 'pnpm assets:sync',
  label: 'Shared asset',
}
