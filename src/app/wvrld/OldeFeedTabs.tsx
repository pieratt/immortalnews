'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { useEffect, useMemo, useRef, useState, type CSSProperties, type MouseEvent, type ReactNode } from 'react'
import {
  OLDE_CHANNELS,
  OLDE_DEFAULT_FOLDER_ART,
  OLDE_FOLDER_SLOTS,
  oldeAvatarCropVars,
  oldeEraLabel,
  oldeFilterQuery,
  oldeFolderIsHidden,
  oldeTabKinds,
  oldeToggleQuery,
  type OldeAspectId,
  type OldeBannerCrop,
  type OldeFilterState,
  type OldeFolderId,
  type OldeFolderWalls,
} from '@/lib/oldeTechShared'
import {
  OLDE_MOSAIC_KINDS,
  isOldeMosaicKind,
  isOldePageDesk,
  oldeActiveMosaicKind,
  oldeDockKindOrder,
  oldeFaviconSrc,
  type OldeKind,
} from '@/lib/oldeLinks'
import { useOldeView } from './oldeView'
import { oldeDeskOnPath, oldeFolderHref, oldeUsesFolderSlugs } from '@/lib/oldeDeskSlugs'
import { oldeDeskHref, useOldeDesk } from './oldeDeskLive'
import { useOldeAppFresh } from './oldeSeenKinds'
import OldePostDrawer from './OldePostDrawer'
import OldeTabFolder from './OldeTabFolder'
import OldeAspectMark from './OldeAspectMark'
import { type OldeSourceGridItem } from './OldeSourceGrid'
import OldeProfileWindow from './OldeProfileWindow'
import { BoltIcon } from '@/components/icons'

/** Survives the folder rewrite remounting this row, so Home still opens the card. */
let profileWindowWanted = false

export type OldeProfileCard = {
  profileId: number
  handle: string
  name: string | null
  description: string | null
  website: string | null
  location: string | null
  items: number
  generation?: number | null
}

export const MOSAIC_APP_FACE: Partial<Record<OldeKind, { icon: string; wash: string }>> = {
  tweets: {
    icon: '/nav/x.svg',
    wash: 'var(--olde-x-wash)',
  },
  instagram: {
    icon: '/nav/instagram.svg',
    wash: '#CF34A6',
  },
  video: {
    icon: '/nav/youtube.svg',
    wash: '#F51D45',
  },
  music: {
    icon: '/nav/spotify.svg',
    wash: '#0BBF83',
  },
  amazon: {
    icon: '/nav/amazon.svg',
    wash: '#F79403',
  },
  chat: {
    icon: oldeFaviconSrc('https://chat.com', 64),
    wash: '#fff',
  },
  pdf: {
    icon: '/nav/pdf-doc.svg?v=3',
    wash: '#fff',
  },
  words: {
    wash: '#b3925e',
  },
  images: {
    wash: 'linear-gradient(to bottom, #FFB4D6, #A7D8FF)',
  },
  xusers: {
    wash: '#8A8A8A',
  },
  tumblr: {
    icon: '/nav/tumblr.svg?v=2',
    wash: '#36465D',
  },
  wikipedia: {
    icon: oldeFaviconSrc('https://www.wikipedia.org', 64),
    wash: '#fff',
  },
  websites: {
    wash: '#fff',
  },
  radio: {
    wash: '#ffff00',
  },
  gif: {
    wash: '#fff',
  },
}

/** A platform the record knows that is not its own kind folder. */
type OldeDockPlatform = {
  id: string
  label: string
  brand: string
  wash: string
  icon: string
}

type OldeDockSlot = { kind: OldeKind; label?: string } | OldeDockPlatform

function isDockKind(slot: OldeDockSlot): slot is { kind: OldeKind; label?: string } {
  return 'kind' in slot
}

const OLDE_DOCK_LABELS: Partial<Record<OldeKind, string>> = {
  xusers: 'Profiles',
  chat: 'Chat',
  tumblr: 'Tumblr',
  wikipedia: 'Wikipedia',
  websites: 'www',
  gif: 'GIF',
  radio: 'VVorldwide',
}

/** Five folders per shelf. What does not fit waits on the next shelf. */
const OLDE_DOCK_SHELF = 5

function oldeDockPages(
  counts: Partial<Record<OldeKind, number>>,
  updated: Partial<Record<OldeKind, number>> = {},
): OldeDockSlot[][] {
  const slots: OldeDockSlot[] = oldeDockKindOrder(counts, updated).map(kind => ({
    kind,
    ...(OLDE_DOCK_LABELS[kind] ? { label: OLDE_DOCK_LABELS[kind] } : {}),
  }))
  const pages: OldeDockSlot[][] = []
  for (let index = 0; index < slots.length; index += OLDE_DOCK_SHELF) {
    pages.push(slots.slice(index, index + OLDE_DOCK_SHELF))
  }
  return pages.length ? pages : [[]]
}

/**
 * When the leaving shelf face can unmount: the cube turn in
 * wvrld.css (both faces, 340ms) plus a little slack.
 */
const DOCK_TURN_MS = 340 + 40

/**
 * Feed folders: Types (All + .spotify / .instagram / …) and Sources
 * (creator avatars, most-posted first). Mega is one wrapping row of
 * both; the desk index still groups Agents / Editors / Years behind
 * the caret.
 */
export default function OldeFeedTabs({
  basePath,
  state,
  counts,
  updated = {},
  lock,
  post,
  accent,
  walls = {},
  wallCrops = {},
  hidden = [],
  tools = true,
  sources = [],
  sourceFold = [],
  eras = [],
  aspects = [],
  types = true,
  sims = [],
  simLabel = 'Sims',
  editors = [],
  allCount,
  allFace,
  allName,
  allAspect,
  profileCard,
  exclusive = false,
  variant = 'desk',
  users = [],
  authors = [],
  mix = false,
  quiet = false,
}: {
  basePath: string
  state: OldeFilterState
  /** Entry counts per kind — the All folder shows their sum. */
  counts: Partial<Record<OldeKind, number>>
  /** Newest post in each folder. Empty folders stay at the end of the row. */
  updated?: Partial<Record<OldeKind, number>>
  /** Pin when scrolled: beneath the banner ('feed'), the locked
      title bar under a banner ('head'), or a bannerless title bar ('bare'). */
  lock?: 'feed' | 'head' | 'bare'
  /** The composer, hidden behind the +; opens as an in-place drawer. */
  post?: ReactNode
  /** Profile highlight wash — lights the tab underlines so the page
      arrives already wearing that member's colors. */
  accent?: string
  /** Custom folder wallpapers from the page owner's settings. */
  walls?: OldeFolderWalls
  /** Saved framing per folder wallpaper url. */
  wallCrops?: Record<string, OldeBannerCrop>
  /** Type folders the page owner has turned off. All stays. */
  hidden?: OldeFolderId[]
  /** False when the desk already owns META / ADD. */
  tools?: boolean
  /** Source rows (avatar + name + count) in two columns under Agents. */
  sources?: OldeSourceGridItem[]
  /** Sparse sources folded into a dropdown under the main list. */
  sourceFold?: OldeSourceGridItem[]
  /** Author rows in the mega index, after sources. */
  authors?: {
    href: string
    name: string
    count?: number
    active?: boolean
    face?: string
  }[]
  /** Era folders (decades / centuries) close the grid, after the sources. */
  eras?: { value: string; count: number }[]
  /** High-level Aesthetics / Mind / Soul agents, after Types. */
  aspects?: {
    id: OldeAspectId
    label: string
    handle: string
    color: string
    colorTo?: string
    count: number
    /** When set, the type opens that record instead of filtering this desk. */
    href?: string
    active?: boolean
    src?: string | null
    crop?: OldeBannerCrop | null
  }[]
  /** False to hide type folders. Binary lab shows them. */
  types?: boolean
  /** Character filters in the same folder grid as Types / Agents. */
  sims?: {
    id: string
    label: string
    color: string
    count: number
    outline?: boolean
    ink?: string
  }[]
  simLabel?: string
  /** Kubrick roster under Agents — Jung, Muir, and the rest. */
  editors?: {
    id: string
    label: string
    color: string
    href: string
    outline?: boolean
    ink?: string
    src?: string | null
    crop?: OldeBannerCrop | null
  }[]
  /** All-folder tally when type counts are not the membership set. */
  allCount?: number
  /** Page face in the All slot — house on the front, member on a profile. */
  allFace?: { src: string; crop?: OldeBannerCrop | null } | null
  /** Profile display name for the All / home label. */
  allName?: string | null
  /** Radio pages wear the type flower in All instead of a round photo. */
  allAspect?: {
    id: OldeAspectId
    color: string
    colorTo?: string
    src?: string | null
    crop?: OldeBannerCrop | null
  } | null
  /** Profile pages: the face is that member's All mash (`?all=1`). */
  profileCard?: OldeProfileCard | null
  /** Binary lab: picking a folder clears the other filters. */
  exclusive?: boolean
  /** Binary lab: folders in a spanning row, creators in a top dropdown.
      Mega: a full-width strip plus an expandable index grid. */
  variant?: 'desk' | 'binary' | 'mega'
  /** Human faces on the binary bar (Users group). */
  users?: {
    handle: string
    label: string
    face: string
    href: string
  }[]
  /** /all mash: folders stay, but none read as the current desk. */
  mix?: boolean
  /** Users page: folders rest dimmed, and light up when hovered. */
  quiet?: boolean
}) {
  const liveDesk = useOldeDesk()
  const [profileOpen, setProfileOpen] = useState(false)
  const pathname = usePathname() || '/'
  const pathDesk = oldeDeskOnPath(pathname)
  const dockPages = useMemo(
    () => oldeDockPages(counts, updated),
    [counts, updated],
  )
  const [dockPage, setDockPage] = useState(0)
  /* The shelf being cleared. It stays mounted while it turns away,
     then the next shelf turns up into its place. */
  const [dockLeaving, setDockLeaving] = useState<number | null>(null)
  /* Names under the row. Hover or click on the shelf control opens them,
     including the selected folder on the first shelf. */
  const [dockNames, setDockNames] = useState(false)
  const cycleHeld = useRef(false)
  const dockTurned = useRef(false)
  const dockSettle = useRef<ReturnType<typeof setTimeout> | null>(null)
  useEffect(
    () => () => {
      if (dockSettle.current) clearTimeout(dockSettle.current)
    },
    [],
  )
  const dockFeed = useRef(liveDesk.feed)
  useEffect(() => {
    const index = dockPages.findIndex(page =>
      page.some(slot => isDockKind(slot) && slot.kind === liveDesk.feed),
    )
    const feedChanged = dockFeed.current !== liveDesk.feed
    dockFeed.current = liveDesk.feed
    // Picking a folder, including X on the first shelf, brings that shelf
    // back. A carousel turn does not change the feed, so it is left alone
    // until the next folder click — otherwise the first shelf could never
    // stay turned away.
    if (feedChanged) {
      if (dockSettle.current) clearTimeout(dockSettle.current)
      setDockLeaving(null)
      dockTurned.current = false
      setDockPage(pathDesk && index > 0 ? index : 0)
      return
    }
    // A carousel turn is left alone. Following the feed on every counts
    // refresh pulled the first shelf back as soon as it was opened.
    // Home and the profile dashboard have no folder in the path, so they
    // stay on the newest shelf instead of chasing the default X desk.
    if (!dockTurned.current && pathDesk && index > 0) {
      setDockPage(current => (current === index ? current : index))
      return
    }
    setDockPage(current => (current >= dockPages.length ? 0 : current))
  }, [liveDesk.feed, dockPages, pathDesk])
  const turnDock = () => {
    if (dockLeaving != null || dockPages.length < 2) return
    dockTurned.current = true
    setDockLeaving(dockPage)
    setDockPage((dockPage + 1) % dockPages.length)
    if (dockSettle.current) clearTimeout(dockSettle.current)
    dockSettle.current = setTimeout(() => setDockLeaving(null), DOCK_TURN_MS)
  }
  const showFolderShelf = (kind: OldeKind) => {
    const index = dockPages.findIndex(page =>
      page.some(slot => isDockKind(slot) && slot.kind === kind),
    )
    if (index < 0) return
    if (dockSettle.current) clearTimeout(dockSettle.current)
    dockTurned.current = false
    setDockLeaving(null)
    setDockPage(index)
  }
  const hush = quiet
  const mixLive = hush || (liveDesk.stack ? liveDesk.feed === 'all' : mix)
  useEffect(() => {
    if (!profileCard) {
      profileWindowWanted = false
      return
    }
    if (profileWindowWanted) setProfileOpen(true)
  }, [profileCard])
  const closeProfile = () => {
    profileWindowWanted = false
    setProfileOpen(false)
  }
  const openProfile = () => {
    if (!profileCard) return
    setProfileOpen(open => {
      const next = !open
      profileWindowWanted = next
      return next
    })
  }
  const selected = liveDesk.stack
    ? (liveDesk.feed === 'all' || liveDesk.feed === 'tweets' ? [] : [liveDesk.feed])
    : (state.kind ?? [])
  const eraSelected = state.era ?? []
  const memberSelected = state.member ?? []
  const tabKinds = oldeTabKinds(state.tab)
  const { view: liveView } = useOldeView(state.view ?? 'mosaic')
  const visualNav = liveView === 'mosaic'
  const mosaicKind = visualNav && !(selected.length === 1 && isOldePageDesk(selected[0]) && !isOldeMosaicKind(selected[0]))
    ? oldeActiveMosaicKind(selected)
    : null
  const filtered =
    Boolean(state.tab)
    || selected.length > 0
    || eraSelected.length > 0
    || memberSelected.length > 0
    || Boolean(state.src?.length)
    || Boolean(state.who?.length)
  const exclusiveState = (patch: Partial<OldeFilterState> = {}) =>
    exclusive
      ? {
          ...state,
          tab: undefined,
          kind: [],
          member: [],
          src: [],
          who: [],
          ...patch,
        }
      : { ...state, ...patch }
  const { fresh, markSeen } = useOldeAppFresh(visualNav && variant === 'mega' ? mosaicKind : null)
  const channels = variant === 'mega' || visualNav
    ? OLDE_MOSAIC_KINDS.map(kind => OLDE_CHANNELS.find(channel => channel.kind === kind)).filter(
        (channel): channel is (typeof OLDE_CHANNELS)[number] => Boolean(channel),
      )
    : OLDE_CHANNELS.filter(channel => {
        if (oldeFolderIsHidden(channel.kind, hidden)) return false
        if (!channel.guest) return true
        const count = counts[channel.kind] ?? 0
        return count > 0 || selected.includes(channel.kind) || tabKinds.includes(channel.kind)
      })
  const total = allCount ?? Object.values(counts).reduce((sum, n) => sum + (n ?? 0), 0)
  const allSlot = OLDE_FOLDER_SLOTS[0]

  const folderTab = (channel: (typeof OLDE_CHANNELS)[number], label?: string, slot?: number) => {
    const picked = selected
    const active = mixLive
      ? false
      : picked.includes(channel.kind)
        || tabKinds.includes(channel.kind)
        || mosaicKind === channel.kind
    const count = visualNav && channel.kind === 'amazon'
      ? (counts.amazon ?? 0) + (counts.words ?? 0)
      : (counts[channel.kind] ?? 0)
    const empty = count === 0
    const unread = visualNav && variant === 'mega' && !active && Boolean(fresh[channel.kind])
    const typeName =
      label
      ?? (variant === 'mega' && channel.label.startsWith('.')
        ? channel.label.slice(1)
        : channel.label)
    const className = `olde-feed-tab olde-folder-tab${active ? ' is-active' : ''}${empty ? ' is-empty' : ''}${unread ? ' is-fresh' : ''}`
    const style = {
      ...(accent || channel.brand ? { '--olde-tab-brand': accent || channel.brand } : {}),
      ...(slot != null ? { '--olde-dock-slot': slot } : {}),
    } as CSSProperties
    const face = (
      <>
        <OldeTabFolder
          id={channel.kind}
          brand={channel.folder ?? channel.brand}
          glyph={channel.kind === 'websites' || channel.kind === 'xusers' || channel.kind === 'gif' || channel.kind === 'pdf' || channel.kind === 'radio' || (variant === 'mega' && channel.kind === 'images') ? undefined : channel.kind}
          emoji={
            channel.kind === 'websites' ? '🌐'
            : channel.kind === 'xusers' ? '@'
            : channel.kind === 'gif' ? 'GIF'
            : channel.kind === 'radio' ? 'VV'
            : variant === 'mega' && channel.kind === 'images' ? undefined
            : channel.emoji
          }
          icon={
            variant === 'mega'
              ? (channel.kind === 'websites' || channel.kind === 'xusers' || channel.kind === 'gif' || channel.kind === 'images' || channel.kind === 'radio'
                ? undefined
                : (MOSAIC_APP_FACE[channel.kind]?.icon ?? channel.icon))
              : (channel.kind === 'websites' || channel.kind === 'xusers' || channel.kind === 'gif' || channel.kind === 'radio' ? undefined : channel.icon)
          }
          wash={variant === 'mega' ? MOSAIC_APP_FACE[channel.kind]?.wash : undefined}
          tilt={variant !== 'mega'}
          art={
            variant === 'mega'
              ? undefined
              : !walls[channel.kind]
                ? OLDE_DEFAULT_FOLDER_ART[channel.kind]
                : undefined
          }
          stamp={variant !== 'mega' && channel.kind === 'chat' && !walls[channel.kind]}
          wallpaper={variant === 'mega' ? undefined : walls[channel.kind]}
          crop={
            variant === 'mega' || !walls[channel.kind]
              ? undefined
              : wallCrops[walls[channel.kind]!]
          }
          outline={variant === 'mega' ? false : channel.folderOutline}
          shape={variant === 'mega' ? 'lozenge' : 'folder'}
        />
        <span className="olde-feed-tab-line">
          <span className="olde-feed-tab-name">{typeName}</span>
          <span className="olde-feed-tab-count">{count}</span>
        </span>
      </>
    )
    return (
      <Link
        key={channel.kind}
        href={
          oldeUsesFolderSlugs(basePath)
            ? oldeFolderHref(
                basePath,
                active && !profileCard ? [] : [channel.kind],
                oldeFilterQuery(exclusiveState({ tab: undefined, kind: [] })),
              )
            : `${basePath}${oldeFilterQuery(
                exclusiveState({
                  tab: undefined,
                  kind: active ? [] : [channel.kind],
                }),
              )}`
        }
        className={className}
        scroll={false}
        onClick={event => {
          markSeen(channel.kind)
          // The shelf the carousel left behind still shows this folder for
          // the start of the turn. Landing here cancels that turn so the
          // click cannot fall through and advance the row again.
          showFolderShelf(channel.kind)
          if (!liveDesk.stack || liveView !== 'mosaic') return
          if (!isOldePageDesk(channel.kind)) return
          event.preventDefault()
          liveDesk.setDesk(active ? 'tweets' : channel.kind)
        }}
        style={style}
        aria-label={typeName}
      >
        {face}
      </Link>
    )
  }

  const platformTab = (platform: OldeDockPlatform, slot: number) => (
    <Link
      key={platform.id}
      href={basePath}
      className="olde-feed-tab olde-folder-tab"
      scroll={false}
      style={{ '--olde-tab-brand': platform.brand, '--olde-dock-slot': slot } as CSSProperties}
      aria-label={platform.label}
      onClick={event => event.preventDefault()}
    >
      <OldeTabFolder
        id={platform.id}
        brand={platform.wash}
        icon={platform.icon}
        wash={platform.wash}
        tilt={false}
        shape="lozenge"
      />
      <span className="olde-feed-tab-line">
        <span className="olde-feed-tab-name">{platform.label}</span>
      </span>
    </Link>
  )

  const dockSlot = (slot: OldeDockSlot, index: number) => {
    if (!isDockKind(slot)) return platformTab(slot, index)
    const channel = OLDE_CHANNELS.find(item => item.kind === slot.kind)
    return channel ? folderTab(channel, slot.label, index) : null
  }

  const dockShelf = (page: number, phase?: 'leaving' | 'entering') => {
    const count = dockPages[page]?.length ?? 0
    return (
    <div
      key={page}
      className={`olde-desk-apps${phase ? ` is-${phase}` : ''}`}
      data-dock-page={page}
      aria-hidden={phase === 'leaving' || undefined}
    >
      {dockPages[page]?.map(dockSlot)}
      {Array.from(
        { length: Math.max(0, OLDE_DOCK_SHELF - count) },
        (_, index) => (
          <span key={`ghost-${index}`} className="olde-folder-tab is-ghost" aria-hidden="true">
            <span className="olde-tab-folder is-lozenge">
              <span className="olde-tab-folder-rig" />
            </span>
          </span>
        ),
      )}
    </div>
    )
  }

  const favoriteMeta = (count: number) =>
    `${count} ${count === 1 ? 'favorite' : 'favorites'}`

  const eraRow = (era: { value: string; count: number }) => {
    const active = eraSelected.includes(era.value)
    const name = oldeEraLabel(era.value)
    return (
      <Link
        key={`era-${era.value}`}
        href={`${basePath}${oldeToggleQuery(state, 'era', era.value)}`}
        className={`olde-desk-text-row${active ? ' is-active' : ''}`}
        title={name}
      >
        <span className="olde-desk-text-name">{name}</span>
        <span className="olde-desk-text-count">{favoriteMeta(era.count)}</span>
      </Link>
    )
  }

  const sourceRow = (item: {
    href: string
    name: string
    count?: number
    active?: boolean
  }) => (
    <Link
      key={item.href}
      href={item.href}
      className={`olde-desk-text-row${item.active ? ' is-active' : ''}`}
      title={item.name}
    >
      <span className="olde-desk-text-name">{item.name}</span>
      {typeof item.count === 'number' ? (
        <span className="olde-desk-text-count">{favoriteMeta(item.count)}</span>
      ) : null}
    </Link>
  )

  const sourceFaceTab = (item: OldeSourceGridItem) => (
    <Link
      key={`face-${item.href}`}
      href={item.href}
      className={`olde-feed-tab olde-folder-tab olde-source-face-tab${item.active ? ' is-active' : ''}`}
      aria-label={item.name}
      title={item.name}
    >
      <span className="olde-cloud-all-face" aria-hidden>
        {item.face ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={item.face} alt="" />
        ) : null}
      </span>
      <span className="olde-feed-tab-line">
        <span className="olde-feed-tab-name">{item.name}</span>
        {typeof item.count === 'number' ? (
          <span className="olde-feed-tab-count">{item.count}</span>
        ) : null}
      </span>
    </Link>
  )

  const aspectTab = (aspect: NonNullable<typeof aspects>[number]) => {
    const active = Boolean(aspect.active) || memberSelected.includes(aspect.handle)
    const empty = aspect.count === 0
    return (
      <Link
        key={aspect.id}
        href={
          aspect.href
          ?? `${basePath}${oldeFilterQuery(
            exclusiveState({
              member: active ? [] : [aspect.handle],
            }),
          )}`
        }
        className={`olde-feed-tab olde-folder-tab olde-aspect-tab${active ? ' is-active' : ''}${empty ? ' is-empty' : ''}`}
        style={
          {
            '--olde-tab-brand': aspect.color,
          } as CSSProperties
        }
        aria-label={aspect.label}
      >
        <OldeAspectMark aspect={aspect} src={aspect.src} crop={aspect.crop} />
        <span className="olde-feed-tab-line">
          <span className="olde-feed-tab-name">{aspect.label}</span>
          <span className="olde-feed-tab-count">{aspect.count}</span>
        </span>
      </Link>
    )
  }

  const simTab = (sim: NonNullable<typeof sims>[number]) => {
    const active = memberSelected.includes(sim.id)
    const empty = sim.count === 0
    return (
      <Link
        key={sim.id}
        href={`${basePath}${oldeFilterQuery(
          exclusiveState({
            member: active ? [] : [sim.id],
          }),
        )}`}
        className={`olde-feed-tab olde-folder-tab${active ? ' is-active' : ''}${empty ? ' is-empty' : ''}`}
        style={{ '--olde-tab-brand': sim.color } as CSSProperties}
        aria-label={sim.label}
      >
        <OldeTabFolder
          id={sim.id}
          brand={sim.color}
          outline={sim.outline}
        />
        <span className="olde-feed-tab-line">
          <span className="olde-feed-tab-name">{sim.label}</span>
          <span className="olde-feed-tab-count">{sim.count}</span>
        </span>
      </Link>
    )
  }

  const allTab = (
    <Link
      key="all"
      href={
        profileCard
          ? `${basePath}?all=1`
          : `${basePath}${oldeFilterQuery(
              exclusiveState({
                tab: undefined,
                kind: [],
                member: [],
              }),
            )}`
      }
      className={`olde-feed-tab olde-folder-tab olde-feed-tab-all${profileCard ? ' olde-feed-tab-profile' : ''}${mixLive || (!visualNav && !filtered) ? ' is-active' : ''}${total === 0 ? ' is-empty' : ''}`}
      style={
        accent ? ({ '--olde-tab-brand': accent } as CSSProperties) : undefined
      }
      aria-label={profileCard ? `@${profileCard.handle}` : visualNav ? (allName || 'Home') : 'Show all favorites'}
      aria-expanded={profileCard ? profileOpen : undefined}
      onClick={profileCard ? event => {
        event.preventDefault()
        openProfile()
      } : undefined}
    >
      {allAspect ? (
        <span
          className={`olde-aspect-orb${allAspect.src ? ' has-photo' : ''}`}
          style={
            {
              '--olde-aspect': allAspect.color,
              '--olde-aspect-to': allAspect.colorTo,
              ...(allAspect.src ? oldeAvatarCropVars(allAspect.crop) : {}),
            } as CSSProperties
          }
          aria-hidden
        >
          {allAspect.src ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={allAspect.src} alt="" />
          ) : null}
        </span>
      ) : allFace ? (
        <span
          className="olde-cloud-all-face"
          style={oldeAvatarCropVars(allFace.crop)}
          aria-hidden
        >
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={allFace.src} alt="" />
        </span>
      ) : variant === 'mega' ? (
        <span className="olde-cloud-home-mark" aria-hidden>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/nav/home.svg" alt="" />
        </span>
      ) : (
        <OldeTabFolder
          id="all"
          brand={allSlot.brand}
          glyph="all"
          art={!walls.all ? OLDE_DEFAULT_FOLDER_ART.all : undefined}
          wallpaper={walls.all}
          crop={walls.all ? wallCrops[walls.all] : undefined}
        />
      )}
      <span className="olde-feed-tab-line">
        <span className="olde-feed-tab-name">{visualNav ? (allName || 'home') : 'Home'}</span>
        <span className="olde-feed-tab-count">{total}</span>
      </span>
    </Link>
  )

  const binaryOrb = (opts: {
    color: string
    src?: string
    letter?: string
    outline?: boolean
    ink?: string
    crop?: OldeBannerCrop | null
  }) => (
    <span
      className={`olde-binary-orb${opts.outline ? ' is-outline' : ''}${opts.src ? ' has-photo' : ''}`}
      style={{
        background: opts.color,
        color: opts.ink || (opts.outline ? '#f2f2f2' : '#171717'),
        ...(opts.src ? oldeAvatarCropVars(opts.crop) : {}),
      }}
      aria-hidden
    >
      {opts.src ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={opts.src} alt="" />
      ) : opts.letter ? (
        <span className="olde-binary-orb-letter">{opts.letter}</span>
      ) : null}
    </span>
  )

  const binaryChip = (
    key: string,
    href: string,
    label: string,
    face: ReactNode,
    opts?: { active?: boolean; empty?: boolean; brand?: string; all?: boolean },
  ) => (
    <Link
      key={key}
      href={href}
      className={`olde-feed-tab olde-folder-tab olde-binary-chip${opts?.all ? ' olde-feed-tab-all' : ''}${opts?.active ? ' is-active' : ''}${opts?.empty ? ' is-empty' : ''}`}
      style={opts?.brand ? ({ '--olde-tab-brand': opts.brand } as CSSProperties) : undefined}
      aria-label={label}
      title={label}
    >
      {face}
      <span className="olde-feed-tab-line">
        <span className="olde-feed-tab-name">{label}</span>
      </span>
    </Link>
  )

  const xChannel = OLDE_CHANNELS.find(channel => channel.kind === 'tweets')
  const xCount = counts.tweets ?? 0
  const xActive = selected.includes('tweets') || tabKinds.includes('tweets')
  const binaryTypeItems = [
    binaryChip(
      'all',
      `${basePath}${oldeFilterQuery({ ...state, tab: undefined, kind: [], member: [] })}`,
      'All',
      binaryOrb({ color: allSlot.brand, letter: 'A', ink: '#f2f2f2' }),
      { all: true, empty: total === 0, brand: accent || allSlot.brand },
    ),
    xChannel
      ? binaryChip(
        'tweets',
        `${basePath}${oldeFilterQuery({
          ...state,
          tab: undefined,
          kind: xActive ? [] : ['tweets'],
        })}`,
        'X',
        binaryOrb({
          color: xChannel.folder ?? xChannel.brand,
          src: xChannel.icon,
          outline: xChannel.folderOutline,
          ink: '#f2f2f2',
        }),
        { active: xActive, empty: xCount === 0, brand: xChannel.brand },
      )
      : null,
  ]
  const binaryUserItems = users.map(user =>
    binaryChip(
      `user-${user.handle}`,
      user.href,
      user.label,
      binaryOrb({ color: '#2a2a2a', src: user.face }),
      { brand: '#888888' },
    ),
  )
  const binarySimItems = sims.map(sim =>
    binaryChip(
      sim.id,
      `${basePath}${oldeFilterQuery({
        ...state,
        member: memberSelected.includes(sim.id) ? [] : [sim.id],
      })}`,
      sim.label,
      binaryOrb({
        color: sim.color,
        letter: sim.label.slice(0, 1),
        outline: sim.outline,
        ink: sim.ink,
      }),
      {
        active: memberSelected.includes(sim.id),
        empty: sim.count === 0,
        brand: sim.color,
      },
    ),
  )

  const typeItems = types ? [allTab, ...channels.map(folderTab)] : []
  const simItems = [
    ...(types ? [] : [allTab]),
    ...sims.map(simTab),
  ]
  const agentItems = aspects.map(aspectTab)
  const editorItems = editors.map(editor => (
    <Link
      key={editor.id}
      href={editor.href}
      className="olde-feed-tab olde-folder-tab olde-editor-tab"
      style={{ '--olde-tab-brand': editor.color } as CSSProperties}
      aria-label={editor.label}
      title={editor.label}
    >
      {binaryOrb({
        color: editor.color,
        src: editor.src ?? undefined,
        letter: editor.label.slice(0, 1),
        outline: editor.outline,
        ink: editor.ink,
        crop: editor.crop,
      })}
      <span className="olde-feed-tab-line">
        <span className="olde-feed-tab-name">{editor.label}</span>
      </span>
    </Link>
  ))
  const sourceFaceItems = sources.map(sourceFaceTab)
  const yearItems = eras.map(eraRow)
  const tabClass = `olde-feed-tabset olde-feed-tabset-folders${filtered ? ' is-filtered' : ''}`

  const deskGroup = (
    key: string,
    items: ReactNode[],
    opts?: { label?: string; cap?: boolean; extraClass?: string },
  ) => {
    if (!items.length) return null
    const label = opts?.label
    const labelId = label ? `olde-desk-${key}-label` : undefined
    return (
      <div
        key={key}
        className={`olde-desk-group${opts?.extraClass ? ` ${opts.extraClass}` : ''}${
          opts?.cap ? ' is-capped' : ''
        }`}
        role="group"
        aria-label={label ? undefined : 'Types'}
        aria-labelledby={labelId}
      >
        {label ? (
          <p className="olde-desk-group-label" id={labelId}>
            {label}
          </p>
        ) : null}
        <span className={tabClass}>{items}</span>
      </div>
    )
  }

  const sourcesBlock = sources.length > 0 || sourceFold.length > 0 ? (
        <div
          className="olde-desk-group olde-desk-group-sources"
          role="group"
          aria-labelledby="olde-desk-sources-label"
        >
          <p className="olde-desk-group-label" id="olde-desk-sources-label">
            Sources
          </p>
          {sourceFaceItems.length > 0 || (variant === 'mega' && sourceFold.length > 0) ? (
            <span className={tabClass}>
              {(variant === 'mega' ? [...sources, ...sourceFold] : sources).map(sourceFaceTab)}
            </span>
          ) : null}
          {sources.length > 0 && variant !== 'mega' ? (
            <div className="olde-desk-text-list">{sources.map(sourceRow)}</div>
          ) : null}
          {sourceFold.length > 0 && variant !== 'mega' ? (
            <details
              className="olde-desk-source-fold"
              open={sourceFold.some(item => item.active)}
            >
              <summary>
                More sources
                <span className="olde-desk-text-count">
                  {sourceFold.length} {sourceFold.length === 1 ? 'source' : 'sources'}
                </span>
              </summary>
              <div className="olde-desk-text-list">{sourceFold.map(sourceRow)}</div>
            </details>
          ) : null}
        </div>
      ) : null

  const yearsBlock = yearItems.length > 0 ? (
        <div
          className="olde-desk-group olde-desk-group-years"
          role="group"
          aria-labelledby="olde-desk-years-label"
        >
          <p className="olde-desk-group-label" id="olde-desk-years-label">
            Years
          </p>
          <div className="olde-desk-text-list">{yearItems}</div>
        </div>
      ) : null

  const activityOn = liveDesk.stack ? liveDesk.feed === 'all' : mix
  const activityControl = (
    <Link
      href={profileCard ? `${basePath}?all=1` : oldeDeskHref('all')}
      className={`olde-dock-activity${activityOn ? ' is-active' : ''}`}
      scroll={false}
      aria-label={profileCard ? `@${profileCard.handle} activity` : 'Activity'}
      onClick={event => {
        if (profileCard || !liveDesk.stack || liveView !== 'mosaic') return
        event.preventDefault()
        liveDesk.setDesk('all')
      }}
    >
      <BoltIcon size={24} />
    </Link>
  )

  const appsLine = (lead?: ReactNode) => (
      <div
        className={`olde-desk-apps-line${dockNames ? ' is-named' : ''}`}
        onClick={(event: MouseEvent<HTMLDivElement>) => {
          if (dockLeaving != null) return
          if ((event.target as HTMLElement).closest('a, button')) return
          turnDock()
        }}
      >
        {lead}
        {activityControl}
        <div className="olde-desk-apps-stack">
          {dockLeaving != null && dockLeaving !== dockPage ? dockShelf(dockLeaving, 'leaving') : null}
          {dockShelf(dockPage, dockLeaving != null ? 'entering' : undefined)}
        </div>
        {dockPages.length > 1 ? (
          <button
            type="button"
            className="olde-dock-cycle"
            aria-label={`Shelf ${dockPage + 1} of ${dockPages.length}. Show the next shelf`}
            onPointerEnter={() => {
              cycleHeld.current = true
              setDockNames(true)
            }}
            onPointerLeave={() => {
              cycleHeld.current = false
              setDockNames(false)
            }}
            onFocus={() => setDockNames(true)}
            onBlur={() => {
              if (!cycleHeld.current) setDockNames(false)
            }}
            onClick={event => {
              // A real click blurs so the focus ring does not stick. Names
              // stay up through that blur, and through the shelf turn.
              if (event.detail > 0) event.currentTarget.blur()
              setDockNames(true)
              turnDock()
            }}
          >
            {dockPages.map((_, index) => (
              <span
                key={index}
                className={`olde-dock-dot${index === dockPage ? ' is-active' : ''}`}
                aria-hidden="true"
              />
            ))}
          </button>
        ) : null}
      </div>
  )

  const tabset = variant === 'binary' ? (
    <div className="olde-binary-nav">
      <div className="olde-binary-bar">
        {deskGroup('types', binaryTypeItems.filter(Boolean), { label: 'Types', extraClass: 'olde-desk-group-types' })}
        {deskGroup('users', binaryUserItems, { label: 'Users', extraClass: 'olde-desk-group-users' })}
        {deskGroup('sims', binarySimItems, { extraClass: 'olde-desk-group-sims', label: 'Sims' })}
      </div>
    </div>
  ) : variant === 'mega' ? (
    <div
      className={`olde-desk-mix${filtered ? ' is-filtered' : ''}${hush ? ' is-quiet' : ''}${profileCard ? ' is-profile' : ''}`}
    >
      {allFace || allAspect ? allTab : null}
      {appsLine()}
    </div>
  ) : (
    <div className="olde-desk-mix">
      {deskGroup('types', typeItems, { cap: true, extraClass: 'olde-desk-group-types' })}
      {deskGroup('sims', simItems, { label: simLabel, cap: true, extraClass: 'olde-desk-group-sims' })}
      {deskGroup('agents', agentItems, { label: 'Agents', extraClass: 'olde-desk-group-agents' })}
      {deskGroup('editors', editorItems, { label: 'Artificial Editors', extraClass: 'olde-desk-group-editors' })}
      {sourcesBlock}
      {yearsBlock}
    </div>
  )

  const profileWindow = profileCard ? (
    <OldeProfileWindow
      open={profileOpen}
      onClose={closeProfile}
      profile={profileCard}
      face={allAspect
        ? {
            src: allAspect.src,
            crop: allAspect.crop,
            color: allAspect.color,
            colorTo: allAspect.colorTo,
          }
        : allFace
          ? { src: allFace.src, crop: allFace.crop }
          : null}
    />
  ) : null

  if (!tools) return <>{tabset}{profileWindow}</>

  return (
    <>
      <OldePostDrawer
        navClassName={`olde-feed-tabs olde-feed-tabs-folders${
          lock ? ` olde-feed-tabs-lock olde-feed-tabs-lock-${lock}` : ''
        }${filtered ? ' is-filtered' : ''}${accent ? ' olde-feed-tabs-mark' : ''}`}
        composer={post}
        tabs={tabset}
      />
      {profileWindow}
    </>
  )
}
