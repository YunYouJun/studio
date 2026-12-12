import type { StudioTheme } from '#shared/theme'
import { onBeforeUnmount, onMounted, shallowRef } from 'vue'
import { STUDIO_THEME_COLORS, STUDIO_THEME_STORAGE_KEY } from '#shared/theme'

function isStudioTheme(value: string | undefined): value is StudioTheme {
  return value === 'light' || value === 'dark'
}

function getSystemTheme(): StudioTheme {
  return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light'
}

function getStoredTheme(): StudioTheme | undefined {
  try {
    const storedTheme = window.localStorage.getItem(STUDIO_THEME_STORAGE_KEY) ?? undefined
    return isStudioTheme(storedTheme) ? storedTheme : undefined
  }
  catch {
    return undefined
  }
}

function storeTheme(theme: StudioTheme): void {
  try {
    window.localStorage.setItem(STUDIO_THEME_STORAGE_KEY, theme)
  }
  catch {
    // Theme switching remains available when browser storage is disabled.
  }
}

export function useStudioTheme() {
  const theme = shallowRef<StudioTheme>('light')
  let systemPreference: MediaQueryList | undefined

  function applyTheme(nextTheme: StudioTheme, persist = true): void {
    theme.value = nextTheme
    const root = document.documentElement
    const isDark = nextTheme === 'dark'
    root.dataset.theme = nextTheme
    root.classList.toggle('dark', isDark)
    root.classList.toggle('ylf-theme-dark', isDark)
    root.classList.toggle('ylf-theme-light', !isDark)
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', STUDIO_THEME_COLORS[nextTheme])

    if (persist)
      storeTheme(nextTheme)
  }

  function handleSystemThemeChange(event: MediaQueryListEvent): void {
    if (!getStoredTheme())
      applyTheme(event.matches ? 'dark' : 'light', false)
  }

  function toggleTheme(): void {
    applyTheme(theme.value === 'dark' ? 'light' : 'dark')
  }

  onMounted(() => {
    const storedTheme = getStoredTheme()
    const documentTheme = document.documentElement.dataset.theme
    const initialTheme = isStudioTheme(storedTheme)
      ? storedTheme
      : isStudioTheme(documentTheme) ? documentTheme : getSystemTheme()

    applyTheme(initialTheme, false)
    systemPreference = window.matchMedia('(prefers-color-scheme: dark)')
    systemPreference.addEventListener('change', handleSystemThemeChange)
  })

  onBeforeUnmount(() => {
    systemPreference?.removeEventListener('change', handleSystemThemeChange)
  })

  return {
    theme,
    toggleTheme,
  }
}
