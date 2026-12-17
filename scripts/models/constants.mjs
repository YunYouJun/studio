export const DEFAULT_MODELS_DIR = '.studio/models'
export const MODELS_MANIFEST_KIND = 'studio-model-library'
export const MODELS_DRIVE_FOLDER_NAME = 'YunLeFun-Models'
export const MODELS_DRIVE_SUBPATH = []
export const DEFAULT_MODEL_CATEGORIES = ['characters', 'vehicles', 'buildings', 'scenes', 'props']

export const MODELS_LIBRARY_DEFAULTS = {
  dir: DEFAULT_MODELS_DIR,
  defaultDir: DEFAULT_MODELS_DIR,
  videosFolderName: MODELS_DRIVE_FOLDER_NAME,
  driveSubpath: MODELS_DRIVE_SUBPATH,
  manifestKind: MODELS_MANIFEST_KIND,
  categories: DEFAULT_MODEL_CATEGORIES,
  commandName: 'pnpm models:sync',
  label: '3D model',
}
