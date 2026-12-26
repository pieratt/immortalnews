import { cache, type CSSProperties } from 'react'
import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { prisma } from '@/lib/prisma'
import {
  canonicalOldeAiHandle,
  oldeAvatarCropStyle,
  oldeAvatarSrc,
  oldeFolderHidden,
  oldeParseFilterList,
  oldeProfileHandle,
  oldeProfilePath,
  oldeProfileSlugWhere,
} from '@/lib/oldeTechShared'
import { loadShelves, shelfCounts } from '@/lib/shelf'
import { loadShelfLook, loadShelfViewer } from '@/lib/shelfViewer'
import {
  SHELF_EMPTY,
  SHELF_KINDS,
  SHELF_LABEL,
  isShelfKind,
  shelfDisplayName,
} from '@/lib/shelfShared'
import ShelfShell from '../shelf/ShelfShell'
import ShelfTabs from '../shelf/ShelfTabs'
import ShelfSection from '../shelf/ShelfSection'
import ShelfGrid from '../shelf/ShelfGrid'
import ShelfAction from '../shelf/ShelfAction'
import PosterProfile from '../poster/PosterProfile'
import LegacyProfile from './LegacyProfile'
import { ShelvesMember } from '../shelves/ShelvesPages'

export const dynamic = 'force-dynamic'

type ProfileSearch = {
  tab?: string
  kind?: string
  src?: string
  era?: string
  sort?: string
  view?: string
  all?: string
  /** Draw this page in one look, whatever the visitor's saved choice. */
  look?: string
}

type ProfileProps = {
  params: Promise<{ handle: string }>
  searchParams: Promise<ProfileSearch>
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

export async function generateMetadata({ params }: ProfileProps): Promise<Metadata> {
  const { handle } = await params
  const profile = await findProfile(handle)
  if (!profile) return {}
  const name = shelfDisplayName(profile.title, oldeProfileHandle(profile))
  return {
    title: `wvrld | ${oldeProfileHandle(profile)}`,
    description: profile.description?.trim() || `${name}’s favorite music, books, and videos.`,
  }
}

/**
 * A member's page. `/pieratt` and its folders are the folder mosaic
 * (`./LegacyProfile`). The shelves and the looks in `@/lib/shelfLook`
 * are drawn only when asked for by name (`?look=`). Tiles is
 * the markup below; Poster lives in `../poster`.
 */
export default async function ShelfProfilePage({ params, searchParams }: ProfileProps) {
  const { handle: rawHandle } = await params
  const search = await searchParams
  const kinds = oldeParseFilterList(search.kind)
  // A member's page is the folder mosaic again. The shelf pages are
  // only drawn when a look is asked for by name (`?look=shelves`,
  // `?look=tiles`, `?look=poster`).
  if (!search.look) return <LegacyProfile params={params} searchParams={searchParams} />

  const profile = await findProfile(rawHandle)
  if (!profile) notFound()

  const handle = oldeProfileHandle(profile)
  const base = oldeProfilePath(handle)
  const name = shelfDisplayName(profile.title, handle)
  const current = isShelfKind(kinds[0]) ? kinds[0] : null
  // `?look=shelves` is the member's shelves (`../shelves`), drawn the
  // grid page's way: its head in the top left, everything under it in
  // a grid or on its shelves.
  if (!current && search.look === 'shelves') return <ShelvesMember profile={profile} grid />

  const { viewer, actor, banner } = await loadShelfViewer()
  const owner = Boolean(actor && actor.id === profile.userId)
  const hidden = oldeFolderHidden(profile)
  const shelves = await loadShelves({ scope: 'profile', profileId: profile.id, hidden, actor })
  const counts = shelfCounts(shelves)
  const listed = SHELF_KINDS.filter(kind => !hidden.includes(kind))
  const nothing = listed.every(kind => counts[kind] === 0)

  const bio = profile.description?.trim() || ''
  const place = profile.location?.trim() || ''
  const site = websiteLink(profile.website)

  if ((await loadShelfLook(search.look)) === 'poster') {
    return (
      <PosterProfile
        viewer={viewer}
        banner={banner}
        current={current}
        shelves={shelves}
        counts={counts}
        listed={listed}
        base={base}
        name={name}
        place={place}
        site={site}
        avatar={oldeAvatarSrc(profile)}
        crop={oldeAvatarCropStyle(profile) as CSSProperties}
        owner={owner}
        admin={Boolean(actor?.admin)}
      />
    )
  }

  return (
    <ShelfShell viewer={viewer} viewerBanner={banner} kind={current}>
      <header className="shelf-wrap shelf-head is-profile">
        {/* The face is the page's first tile: small, in the middle of white. */}
        <div className="shelf-face-tile">
          <span className="shelf-profile-face" style={oldeAvatarCropStyle(profile) as CSSProperties}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img className="shelf-face-img" src={oldeAvatarSrc(profile)} alt="" />
          </span>
        </div>
        <div className="shelf-profile-id">
          <h1 className="shelf-lede">
            {name} <span className="shelf-lede-rest">@{handle}</span>
          </h1>
          {bio ? <p className="shelf-profile-bio">{bio}</p> : null}
          {place || site ? (
            <ul className="shelf-profile-meta">
              {place ? <li>{place}</li> : null}
              {site ? (
                <li>
                  <a className="shelf-link" href={site.href} target="_blank" rel="noreferrer">
                    {site.label}
                  </a>
                </li>
              ) : null}
            </ul>
          ) : null}
          <div className="shelf-profile-actions">
            {owner && !bio && !place && !site ? (
              <ShelfAction action="settings" className="shelf-link">
                <span className="shelf-hi">Add a bio</span>
              </ShelfAction>
            ) : owner ? (
              <ShelfAction action="settings" className="shelf-link">
                Edit profile
              </ShelfAction>
            ) : null}
            <ShelfAction action="share" className="shelf-link">
              Share
            </ShelfAction>
          </div>
        </div>
      </header>

      <ShelfTabs
        base={base}
        current={current}
        counts={counts}
        allLabel="Overview"
        kinds={listed}
        showEmpty={owner}
        viewer={viewer}
      />

      <main className="shelf-wrap shelf-body">
        {current ? (
          <section className="shelf-section" aria-label={SHELF_LABEL[current]}>
            {shelves[current].items.length || owner ? (
              <ShelfGrid
                kind={current}
                items={shelves[current].items}
                manage={owner || Boolean(actor?.admin)}
                addTile={owner}
              />
            ) : (
              <p className="shelf-empty">{SHELF_EMPTY[current].visitor}</p>
            )}
            {shelves[current].total > shelves[current].items.length ? (
              <p className="shelf-note">
                Showing the first {shelves[current].items.length} of {shelves[current].total}.
              </p>
            ) : null}
          </section>
        ) : nothing && !owner ? (
          <p className="shelf-empty">{name} hasn’t added anything yet.</p>
        ) : nothing ? (
          <p className="shelf-empty">
            <strong>Your shelf is empty.</strong> Add the music, books, and videos you love.{' '}
            <ShelfAction action="add" className="shelf-link">
              <span className="shelf-hi">Add your first favorite</span>
            </ShelfAction>
          </p>
        ) : (
          listed
            .filter(kind => owner || counts[kind] > 0)
            .map(kind => (
              <ShelfSection
                key={kind}
                base={base}
                kind={kind}
                items={shelves[kind].items}
                total={shelves[kind].total}
                owner={owner}
              />
            ))
        )}
      </main>
    </ShelfShell>
  )
}
