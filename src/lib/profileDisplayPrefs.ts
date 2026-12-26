import {
  applyThemeToDocument,
  DEFAULT_DAY_THEME,
  DEFAULT_NIGHT_THEME,
} from '@/lib/theme'

export const PROFILE_DISPLAY_STORAGE_KEY = 'wvrld-profile-display'

export type ProfileDisplayPrefs = {
  invert: boolean
}

const DEFAULT_PREFS: ProfileDisplayPrefs = {
  invert: false,
}

export function loadProfileDisplayPrefs(): ProfileDisplayPrefs {
  if (typeof window === 'undefined') return DEFAULT_PREFS
  try {
    const stored = JSON.parse(window.localStorage.getItem(PROFILE_DISPLAY_STORAGE_KEY) || '{}')
    const modal = JSON.parse(window.localStorage.getItem('wvrld-modal-state') || '{}')
    return {
      invert: stored.blackWhite === true || stored.grayscale === true
        ? true
        : typeof stored.invert === 'boolean'
          ? stored.invert
          : modal.nightMode === false,
    }
  } catch {
    return DEFAULT_PREFS
  }
}

export function saveProfileDisplayPrefs(prefs: ProfileDisplayPrefs) {
  if (typeof window === 'undefined') return
  try {
    window.localStorage.setItem(PROFILE_DISPLAY_STORAGE_KEY, JSON.stringify(prefs))
  } catch {}
}

export function applyProfileDisplayPrefs(prefs: ProfileDisplayPrefs) {
  if (typeof document === 'undefined') return

  // invert=true → light canvas (white bg); invert=false → dark canvas (default).
  applyThemeToDocument({
    ...(prefs.invert ? DEFAULT_DAY_THEME : DEFAULT_NIGHT_THEME),
    colorScheme: prefs.invert ? 'light' as const : 'dark' as const,
  })

  try {
    const modal = JSON.parse(window.localStorage.getItem('wvrld-modal-state') || '{}')
    modal.nightMode = !prefs.invert
    window.localStorage.setItem('wvrld-modal-state', JSON.stringify(modal))
  } catch {}
}
