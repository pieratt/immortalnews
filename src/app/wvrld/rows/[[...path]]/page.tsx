import { cache, type CSSProperties } from 'react'
import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { prisma } from '@/lib/prisma'
import {
  canonicalOldeAiHandle,
  oldeAvatarCropStyle,
  oldeAvatarSrc,
  oldeFolderHidden,
  oldeProfileHandle,
  oldeProfileSlugWhere,
} from '@/lib/oldeTechShared'
import { rowsParse } from '@/lib/rowsRoutes'
import { loadShelves, shelfCounts, shelfPeople } from '@/lib/shelf'
import { loadShelfViewer } from '@/lib/shelfViewer'
import { SHELF_KINDS, SHELF_LABEL, shelfDisplayName } from '@/lib/shelfShared'
import RowsHome from '../RowsHome'
import RowsProfile from '../RowsProfile'

export const dynamic = 'force-dynamic'

type RowsProps = {
  params: Promise<{ path?: string[] }>
}

const findProfile = cache(async (rawHandle: string) => {
  const requested = decodeURIComponent(rawHandle).toLowerCase()
  const handle = canonicalOldeAiHandle(requested) ?? requested
  return prisma.userProfile.findFirst({ where: { OR: oldeProfileSlugWhere(handle) } })
})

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

export async function generateMetadata({ params }: RowsProps): Promise<Metadata> {
  const where = rowsParse((await params).path ?? [])
  if (!where) return {}
  const shelf = where.kind ? `${SHELF_LABEL[where.kind]} · ` : ''
  if (!where.handle) return { title: `${shelf}wvrld rows` }
  const profile = await findProfile(where.handle)
  if (!profile) return {}
  const name = shelfDisplayName(profile.title, oldeProfileHandle(profile))
  return {
    title: `${shelf}${name} · wvrld rows`,
    description: profile.description?.trim() || `${name}’s favorite music, books, and videos.`,
  }
}

/**
 * Every page of the Rows site. See `@/lib/rowsRoutes` for the addresses.
 * This file reads; `RowsHome` and `RowsProfile` draw.
 */
export default async function RowsPage({ params }: RowsProps) {
  const where = rowsParse((await params).path ?? [])
  if (!where) notFound()
  const { viewer, actor, banner } = await loadShelfViewer()

  if (!where.handle) {
    const shelves = await loadShelves({ scope: 'home', actor })
    return (
      <RowsHome
        viewer={viewer}
        banner={banner}
        current={where.kind}
        shelves={shelves}
        counts={shelfCounts(shelves)}
        people={shelfPeople(shelves)}
      />
    )
  }

  const profile = await findProfile(where.handle)
  if (!profile) notFound()
  const handle = oldeProfileHandle(profile)
  const hidden = oldeFolderHidden(profile)
  const listed = SHELF_KINDS.filter(kind => !hidden.includes(kind))
  if (where.kind && !listed.includes(where.kind)) notFound()
  const shelves = await loadShelves({ scope: 'profile', profileId: profile.id, hidden, actor })

  return (
    <RowsProfile
      viewer={viewer}
      banner={banner}
      current={where.kind}
      shelves={shelves}
      counts={shelfCounts(shelves)}
      listed={listed}
      handle={handle}
      name={shelfDisplayName(profile.title, handle)}
      bio={profile.description?.trim() || ''}
      place={profile.location?.trim() || ''}
      site={websiteLink(profile.website)}
      avatar={oldeAvatarSrc(profile)}
      crop={oldeAvatarCropStyle(profile) as CSSProperties}
      owner={Boolean(actor && actor.id === profile.userId)}
      admin={Boolean(actor?.admin)}
    />
  )
}
