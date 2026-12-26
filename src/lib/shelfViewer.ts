import { cookies } from 'next/headers'
import { getArtifactUser, isSiteAdmin } from '@/lib/artifactAuth'
import {
  SHELF_LOOK_COOKIE,
  SHELF_LOOK_DEFAULT,
  parseShelfLook,
  type ShelfLook,
} from '@/lib/shelfLook'
import { oldeBannerSrc } from '@/lib/oldeTech'
import { oldeAvatarCropStyle, oldeAvatarSrc, oldeProfileHandle } from '@/lib/oldeTechShared'
import { shelfDisplayName, type ShelfViewer } from '@/lib/shelfShared'

/**
 * Which look to draw a shelf page in: the address's `?look=`, else the
 * visitor's saved choice, else the default.
 */
export async function loadShelfLook(asked?: string): Promise<ShelfLook> {
  const jar = await cookies()
  return parseShelfLook(asked) ?? parseShelfLook(jar.get(SHELF_LOOK_COOKIE)?.value) ?? SHELF_LOOK_DEFAULT
}

/** Who is looking at a shelf page, in the three shapes the page needs. */
export async function loadShelfViewer() {
  const user = await getArtifactUser()
  const member = user?.email && user.profile ? user : null
  const handle = member ? oldeProfileHandle(member.profile) : null
  const viewer: ShelfViewer = member && handle
    ? {
        handle,
        name: shelfDisplayName(member.profile!.title, handle),
        avatar: oldeAvatarSrc(member.profile!),
        crop: oldeAvatarCropStyle(member.profile) as Record<string, string>,
      }
    : null
  return {
    /** Top bar and Add window. */
    viewer,
    /** Permission checks on each item. */
    actor: member ? { id: member.id, admin: isSiteAdmin(member) } : null,
    banner: oldeBannerSrc(member?.profile),
    userId: member?.id ?? null,
  }
}
