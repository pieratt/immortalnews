import type { UserProfile } from '@prisma/client'
import { oldeAvatarCropStyle, oldeAvatarSrc, oldeFolderHidden, oldeProfileHandle, oldeProfilePath } from '@/lib/oldeTechShared'
import { prisma } from '@/lib/prisma'
import { loadShelves } from '@/lib/shelf'
import { loadShelfViewer } from '@/lib/shelfViewer'
import { shelvesSaved } from '@/lib/shelvesOrder'
import { SHELF_KINDS, shelfDisplayName } from '@/lib/shelfShared'
import Shelves from './Shelves'

/**
 * The two pages of the site, as its front page (`/`) and a member's
 * page (`/pieratt`) draw them: nothing but shelves. They read the same
 * record the rest of wvrld does. A member's page is the shelves they
 * arranged and titled (`@/lib/shelvesOrder`), and they arrange it there.
 * These read; `Shelves` draws.
 */

/** What the front page says over its shelves. A member's page says who they are instead. */
/** One run of type. It breaks only where the column does. */
const FRONT_LINES = [
  'WVRLD SAVE YOUR FAVORITE INTERNET:',
]

/** "https://www.example.com/" → "example.com", with a safe address to open. */
function websiteLink(raw: string | null | undefined): { href: string; label: string } | null {
  const text = (raw || '').trim()
  if (!text) return null
  const href = /^https?:\/\//i.test(text) ? text : `https://${text}`
  try {
    const url = new URL(href)
    const path = url.pathname.replace(/\/$/, '')
    return { href: url.toString(), label: `${url.hostname.replace(/^www\./, '')}${path}` }
  } catch {
    return null
  }
}

/** `/`: the site's front page, everyone's things. */
export async function ShelvesHome({ grid = false }: { grid?: boolean } = {}) {
  return <ShelvesEveryone grid={grid} />
}

/**
 * Everyone's music, books, and videos, as a feed of their shelves: each
 * shelf as its member arranged and titled it, the latest updated first.
 */
async function ShelvesEveryone({ grid }: { grid: boolean }) {
  const { viewer, actor, banner } = await loadShelfViewer()
  const shelves = await loadShelves({ scope: 'home', actor: null })
  const handles = [...new Set(SHELF_KINDS.flatMap(kind => shelves[kind].items.map(item => item.owner.handle)))]
  const profiles = handles.length ? await prisma.userProfile.findMany({
    where: { OR: [{ slug: { in: handles } }, { username: { in: handles } }] },
    select: { slug: true, username: true, imageHistory: true },
  }) : []
  const feed = Object.fromEntries(profiles.map(profile => [oldeProfileHandle(profile), shelvesSaved(profile)]))
  return (
    <Shelves
      name={null}
      kinds={SHELF_KINDS}
      shelves={shelves}
      saved={{ rows: null, binned: [], art: [], legacy: [] }}
      feed={feed}
      masthead={{ lines: FRONT_LINES, link: null, invite: true }}
      // `/grid` is the same things in one plain grid.
      layout={{ grid, shelves: '/', gridded: '/grid' }}
      art={[]}
      arrange={false}
      viewer={viewer}
      viewerId={actor?.id ?? null}
      banner={banner}
    />
  )
}

/** `/pieratt`: one member's shelves. */
export async function ShelvesMember({ profile, grid = false }: { profile: UserProfile; grid?: boolean }) {
  const { viewer, actor, banner } = await loadShelfViewer()
  const hidden = oldeFolderHidden(profile)
  const saved = shelvesSaved(profile)
  const shelves = await loadShelves({ scope: 'profile', profileId: profile.id, hidden, actor: null })
  return (
    <Shelves
      name={shelfDisplayName(profile.title, oldeProfileHandle(profile))}
      kinds={SHELF_KINDS.filter(kind => !hidden.includes(kind))}
      shelves={shelves}
      saved={saved}
      masthead={{
        lines: [profile.description].map(line => (line || '').replace(/\s+/g, ' ').trim()).filter(Boolean),
        // Where they are, and their site under it, a size down.
        sub: (profile.location || '').replace(/\s+/g, ' ').trim() || undefined,
        link: websiteLink(profile.website),
        face: { src: oldeAvatarSrc(profile), crop: oldeAvatarCropStyle(profile) as Record<string, string> },
      }}
      // Art (pictures hung among the shelves) is switched off. What it
      // needs is still here: `loadShelfArt`, the Add window's `art` tab.
      art={[]}
      // Their own page: they may arrange it, in its shelves view.
      arrange={Boolean(actor && actor.id === profile.userId)}
      layout={{ grid, shelves: oldeProfilePath(oldeProfileHandle(profile)), gridded: `${oldeProfilePath(oldeProfileHandle(profile))}/grid` }}
      viewer={viewer}
      viewerId={actor?.id ?? null}
      banner={banner}
    />
  )
}
