/** Who may edit a maker’s prompt-driven public profile settings. */

export function isPierattProfile(profile?: { username?: string | null; slug?: string | null } | null) {
  const handle = (profile?.slug || profile?.username || '').toLowerCase()
  return handle === 'pieratt'
}

export function canEditMakerAesthetic(args: {
  viewer?: {
    role?: string | null
    profile?: { id?: number | null; username?: string | null; slug?: string | null } | null
  } | null
  targetProfile: { id: number; username?: string | null; slug?: string | null }
}) {
  const { viewer, targetProfile } = args
  const viewerProfile = viewer?.profile
  if (!viewerProfile?.id) return false
  if (viewerProfile.id === targetProfile.id) return true
  // Both Pieratt owner logins are privileged. One currently maps to @pieratt;
  // the other maps to @wvrld, so checking only the profile slug hid Settings.
  return viewer?.role === 'owner'
    || viewer?.role === 'admin'
    || isPierattProfile(viewerProfile)
}
