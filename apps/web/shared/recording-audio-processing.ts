export const RECORDING_DENOISE_MAX_BYTES = 32 * 1024 * 1024
export const RECORDING_DENOISE_MAX_DURATION_MS = 10 * 60 * 1000
export const RECORDING_DENOISE_RECIPE = 'light-denoise-v1' as const
export const RECORDING_DENOISE_HEADERS = {
  originalSha256: 'x-studio-original-sha256',
  processedSha256: 'x-studio-processed-sha256',
  durationMs: 'x-studio-duration-ms',
  recipe: 'x-studio-audio-recipe',
} as const
