export const SYSTEM_DEFAULT_MICROPHONE_ID = '__studio_system_default__'
export const MICROPHONE_SELECTION_STORAGE_KEY = 'studio-microphone-selection'

export interface RememberedMicrophone {
  version: 1
  deviceId: string
  label: string
}
