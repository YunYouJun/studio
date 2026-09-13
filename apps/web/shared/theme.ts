export type StudioTheme = 'light' | 'dark'

export const STUDIO_THEME_STORAGE_KEY = 'yunyoujun-studio:theme'

export const STUDIO_THEME_COLORS: Record<StudioTheme, string> = {
  dark: '#18181b',
  light: '#f5f5f7',
}
