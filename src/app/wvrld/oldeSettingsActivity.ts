'use client'

import {
  finishGenerationActivity,
  readGenerationActivities,
  startGenerationActivity,
} from '@/lib/generationActivity'

export const OLDE_SETTINGS_ACTIVITY = 'olde-settings'

function settingsHref() {
  return typeof window !== 'undefined' ? window.location.href : '/'
}

/** Working chip while a settings request is in flight. */
export function beginOldeSettingsActivity(status: string) {
  startGenerationActivity({
    artifactId: OLDE_SETTINGS_ACTIVITY,
    href: settingsHref(),
    title: 'Settings',
    status,
  })
}

/** Failed chip — stays until the member dismisses it. */
export function failOldeSettingsActivity(error: string) {
  const current = readGenerationActivities().find(row => row.artifactId === OLDE_SETTINGS_ACTIVITY)
  if (!current) {
    beginOldeSettingsActivity(error)
  }
  finishGenerationActivity(OLDE_SETTINGS_ACTIVITY, { error })
}

/** Green saved chip — the construction bar auto-clears it. */
export function completeOldeSettingsActivity(status: string) {
  const current = readGenerationActivities().find(row => row.artifactId === OLDE_SETTINGS_ACTIVITY)
  if (!current) {
    beginOldeSettingsActivity(status)
  }
  finishGenerationActivity(OLDE_SETTINGS_ACTIVITY, { status, title: 'Settings' })
}
