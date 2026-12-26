export type ThemeProfile = {
  color1?: string | null
  color2?: string | null
  nightColor1?: string | null
  nightColor2?: string | null
  avatarUrl?: string | null
  avatarUrl2?: string | null
}

export const DEFAULT_DAY_THEME = {
  c1: '#F4F1E8',
  c2: '#000000',
}

export const DEFAULT_NIGHT_THEME = {
  c1: '#050505',
  c2: '#F4F1E8',
}

export const PROFILE_THEME_STORAGE_KEY = 'wvrld-profile-theme:pieratt'

export function resolveTheme(profile: ThemeProfile | null | undefined, nightMode: boolean) {
  if (nightMode) {
    return {
      c1: profile?.nightColor1 || profile?.color2 || DEFAULT_NIGHT_THEME.c1,
      c2: profile?.nightColor2 || profile?.color1 || DEFAULT_NIGHT_THEME.c2,
      colorScheme: 'dark' as const,
    }
  }

  return {
    c1: profile?.color1 || DEFAULT_DAY_THEME.c1,
    c2: profile?.color2 || DEFAULT_DAY_THEME.c2,
    colorScheme: 'light' as const,
  }
}

export function resolveThemeAvatar(profile: ThemeProfile | null | undefined, nightMode: boolean) {
  if (!profile) return null
  return nightMode
    ? (profile.avatarUrl2 || profile.avatarUrl || null)
    : (profile.avatarUrl || profile.avatarUrl2 || null)
}

export function applyThemeToDocument(theme: { c1: string; c2: string; colorScheme?: 'light' | 'dark' }) {
  if (typeof document === 'undefined') return
  document.documentElement.style.setProperty('--c1', theme.c1)
  document.documentElement.style.setProperty('--c2', theme.c2)
  document.documentElement.dataset.theme = theme.colorScheme || 'light'
  document.documentElement.style.colorScheme = theme.colorScheme || 'light'
  if (document.body) {
    document.body.style.setProperty('--c1', theme.c1)
    document.body.style.setProperty('--c2', theme.c2)
    document.body.style.colorScheme = theme.colorScheme || 'light'
  }
}

export function persistProfileTheme(profile: ThemeProfile | null | undefined) {
  if (typeof window === 'undefined' || !profile) return
  try {
    window.localStorage.setItem(PROFILE_THEME_STORAGE_KEY, JSON.stringify({
      color1: profile.color1 || null,
      color2: profile.color2 || null,
      nightColor1: profile.nightColor1 || null,
      nightColor2: profile.nightColor2 || null,
      avatarUrl: profile.avatarUrl || null,
      avatarUrl2: profile.avatarUrl2 || null,
    }))
  } catch {}
}
