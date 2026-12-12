export const STUDIO_LOCAL_USER_ID = 'studio-local-user'

export interface StudioUser {
  avatarUrl?: string
  handle?: string
  name?: string
  uid: string
}

export function resolveStudioLocalUser(configuredUid?: string): StudioUser {
  return {
    handle: 'local',
    name: 'YunYouJun',
    uid: configuredUid?.trim() || STUDIO_LOCAL_USER_ID,
  }
}
