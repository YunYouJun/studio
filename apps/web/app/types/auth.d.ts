declare module '#auth-utils' {
  interface User {
    avatarUrl?: string
    handle?: string
    name?: string
    uid: string
  }

  interface UserSession {
    loggedInAt?: number
  }
}

export {}
