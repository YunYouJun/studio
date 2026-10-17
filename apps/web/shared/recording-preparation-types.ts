export interface RecordingDeviceReadiness {
  connected: boolean
  deviceId: string
  deviceLabel: string
}

export interface RecordingListeningConfirmation {
  context: string
  takeId: string
}
