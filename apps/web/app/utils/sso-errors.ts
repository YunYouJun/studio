export const STUDIO_LOGIN_ERROR_KEY = 'yunyoujun-studio:login-error'

export function recordStudioLoginError(message: string): void {
  try {
    window.sessionStorage.setItem(STUDIO_LOGIN_ERROR_KEY, message)
  }
  catch {
    // A disabled sessionStorage must not turn a recoverable login error into a crash.
  }
}
