'use client'

import { useCallback, useEffect, useState, type CSSProperties } from 'react'
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import {
  type OldeAspectWalls,
  type OldeBannerCrop,
  type OldeFolderId,
  type OldeFolderWalls,
  type OldeSimWalls,
  type OldeWallSlotId,
} from '@/lib/oldeTechShared'
import { type OldePageWallpaper } from '@/lib/oldeWallpaper'
import type { BinarySimThemes } from '@/lib/binaryLab'
import { wvrldAllPath, wvrldProfilePath } from '@/lib/wvrldRoutes'
import { oldeIsAboutPath, oldeIsAllPath } from './oldePendingPost'
import { oldeDeskHref, useOldeDesk } from './oldeDeskLive'
import { OLDE_COMPOSE_EVENT } from './oldeCompose'
import { OLDE_ABOUT_EVENT, OLDE_LOGIN_EVENT } from './OldeNav'
import OldeAboutWindow from './OldeAboutWindow'
import OldeSourcesWindow from './OldeSourcesWindow'
import OldeWelcomeWindow from './OldeWelcomeWindow'
import OldeSettings from './OldeSettings'
import OldeWaitlistModal from './OldeWaitlistModal'
import { BoltIcon, HomeIcon, PadlockIcon, PersonIcon, PlusIcon, StarIcon } from '@/components/icons'

type Member = {
  handle: string
  name: string
  email: string
  phone?: string
  textInNumber?: string
  avatarUrl: string | null
  avatarHistory: string[]
  avatarCrops: Record<string, OldeBannerCrop>
  headerUrl: string | null
  bannerHistory: string[]
  bannerCrops: Record<string, OldeBannerCrop>
  wallpaper: OldePageWallpaper
  description: string | null
  website: string | null
  location: string | null
  highlightBg: string | null
  highlightInk: string | null
  folderWalls: OldeFolderWalls
  folderHidden: OldeFolderId[]
  folderLibrary: Partial<Record<OldeWallSlotId, string[]>>
  folderCrops: Record<string, OldeBannerCrop>
  aspectWalls: OldeAspectWalls
  simWalls?: OldeSimWalls
  /** House handle when this member may edit the site type avatars. */
  aspectHandle?: string
  siteTypes?: boolean
  houseAspectWalls: OldeAspectWalls
  houseAspectCrops: Record<string, OldeBannerCrop>
  houseSimWalls?: OldeSimWalls
  simThemes?: BinarySimThemes
  binaryAdmin?: boolean
} | null

function WestLabel({
  children,
  count,
}: {
  children: string
  count?: number
}) {
  return (
    <span className="olde-west-label">
      {children}
      {typeof count === 'number' && (
        <span className="olde-west-count">{count}</span>
      )}
    </span>
  )
}

/** The corner checker. Shared with the shelf pages' own corner menu. */
export function HomeMark({ phase = 0 }: { phase?: 0 | 1 }) {
  const size = 5
  const cells = []
  for (let row = 0; row < size; row++) {
    for (let col = 0; col < size; col++) {
      const on = (row + col) % 2 === phase
      const mid = (size - 1) / 2
      // Corners of the outer ring drop out on hover, leaving a diamond.
      const rim = Math.abs(col - mid) + Math.abs(row - mid) > 2
      cells.push(
        <span
          key={`${col}-${row}`}
          className={`${on ? 'olde-west-home-on' : 'olde-west-home-off'}${rim ? ' olde-west-home-rim' : ''}`}
        />,
      )
    }
  }
  return (
    <span className="olde-west-home-mark" aria-hidden>
      {cells}
    </span>
  )
}

/**
 * Bottom-right stack. Hovering the menu checker opens it and leaving
 * closes it. A click pins it open. The checker under it goes to the X desk.
 * Settings is login when nobody is signed in.
 */
export default function OldeLeftRail({
  member,
}: {
  member: Member
}) {
  const pathname = usePathname()
  const liveDesk = useOldeDesk()
  const [aboutOpen, setAboutOpen] = useState(() => oldeIsAboutPath(pathname))
  const [sourcesOpen, setSourcesOpen] = useState(false)
  const [welcomeOpen, setWelcomeOpen] = useState(false)
  const [waitlistOpen, setWaitlistOpen] = useState(false)
  const [pinned, setPinned] = useState(false)
  const [hovering, setHovering] = useState(false)
  const menuOpen = pinned || hovering
  const onAll = liveDesk.stack ? liveDesk.desk === 'all' : oldeIsAllPath(pathname)
  const onHome = liveDesk.stack
    ? liveDesk.desk === 'tweets'
    : pathname === '/' || pathname === '/x' || pathname === '/wvrld/home' || pathname === '/wvrld/x'
  const onUsers = liveDesk.members
  const closeWaitlist = useCallback(() => setWaitlistOpen(false), [])
  const closeAbout = useCallback(() => {
    setAboutOpen(false)
    if (oldeIsAboutPath(window.location.pathname) && liveDesk.stack) {
      liveDesk.setDesk('all')
    }
  }, [liveDesk])

  const closeWelcome = useCallback(() => {
    setWelcomeOpen(false)
    const url = new URL(window.location.href)
    if (!url.searchParams.has('welcome')) return
    url.searchParams.delete('welcome')
    const next = `${url.pathname}${url.search}${url.hash}`
    window.history.replaceState(null, '', next)
  }, [])

  useEffect(() => {
    const onAbout = () => setAboutOpen(open => !open)
    window.addEventListener(OLDE_ABOUT_EVENT, onAbout)
    return () => window.removeEventListener(OLDE_ABOUT_EVENT, onAbout)
  }, [])

  useEffect(() => {
    const params = new URLSearchParams(window.location.search)
    if (params.get('welcome') !== '1') return
    const path = window.location.pathname
    if (path !== '/' && path !== '/wvrld/home') return
    setWelcomeOpen(true)
  }, [])

  useEffect(() => {
    if (!menuOpen) return
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return
      setPinned(false)
      setHovering(false)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [menuOpen])

  const spillCount = member ? 6 : 5
  let spillIndex = 0
  const spillStyle = (): CSSProperties => {
    const index = spillIndex
    const fromEnd = spillCount - 1 - spillIndex
    spillIndex += 1
    return {
      '--olde-spill-from-end': fromEnd,
      '--olde-spill-i': index,
    } as CSSProperties
  }

  return (
    <aside className={`olde-west${aboutOpen ? ' is-about' : ''}${onUsers ? ' is-members' : ''}`}>
      <nav
        className={`olde-west-nav${menuOpen ? ' is-open' : ''}${pinned ? ' is-pinned' : ''}`}
        aria-label="Site"
      >
        <Link
          href={oldeDeskHref('tweets')}
          className={`olde-west-link olde-west-home olde-west-all${onHome ? ' is-current' : ''}`}
          aria-label="Home"
          scroll={false}
          onClick={event => {
            if (!liveDesk.stack) return
            event.preventDefault()
            liveDesk.setDesk('tweets')
          }}
        >
          <span className="olde-west-home-shape" aria-hidden>
            <span className="olde-west-home-dot" />
            <span className="olde-west-home-glyph">
              <HomeIcon />
            </span>
          </span>
          <WestLabel>Home</WestLabel>
        </Link>
        <div
          className="olde-west-menu"
          onPointerEnter={event => {
            if (event.pointerType !== 'mouse') return
            setHovering(true)
          }}
          onPointerLeave={event => {
            if (event.pointerType !== 'mouse') return
            setHovering(false)
          }}
        >
        <div
          className="olde-west-spill"
          id="olde-west-spill"
          aria-hidden={menuOpen ? undefined : true}
        >
          <button
            type="button"
            className={`olde-west-link olde-west-sources${sourcesOpen ? ' is-current' : ''}`}
            aria-label="People"
            aria-haspopup="dialog"
            aria-expanded={sourcesOpen}
            style={spillStyle()}
            onClick={() => setSourcesOpen(open => !open)}
          >
            <PersonIcon className="olde-west-ico" />
            <WestLabel>People</WestLabel>
          </button>
          {member ? (
            <Link
              href={wvrldProfilePath(member.handle)}
              className="olde-west-link olde-west-profile"
              aria-label="Profile"
              style={spillStyle()}
            >
              <StarIcon className="olde-west-ico" />
              <WestLabel>Profile</WestLabel>
            </Link>
          ) : null}
          {member ? (
            <OldeSettings
              handle={member.handle}
              name={member.name}
              email={member.email}
              phone={member.phone}
              textInNumber={member.textInNumber}
              avatarUrl={member.avatarUrl}
              avatarHistory={member.avatarHistory}
              avatarCrops={member.avatarCrops}
              bannerUrl={member.headerUrl}
              bannerHistory={member.bannerHistory}
              bannerCrops={member.bannerCrops}
              wallpaper={member.wallpaper}
              description={member.description}
              website={member.website}
              location={member.location}
              highlightBg={member.highlightBg}
              highlightInk={member.highlightInk}
              folderWalls={member.folderWalls}
              folderHidden={member.folderHidden}
              folderLibrary={member.folderLibrary}
              folderCrops={member.folderCrops}
              aspectWalls={member.aspectWalls}
              simWalls={member.simWalls}
              aspectHandle={member.aspectHandle}
              siteTypes={member.siteTypes}
              houseAspectWalls={member.houseAspectWalls}
              houseAspectCrops={member.houseAspectCrops}
              houseSimWalls={member.houseSimWalls}
              simThemes={member.simThemes}
              binaryAdmin={member.binaryAdmin}
              label="Settings"
              style={spillStyle()}
            />
          ) : (
            <button
              type="button"
              className="olde-west-link olde-west-settings"
              aria-label="Settings"
              style={spillStyle()}
              onClick={() => window.dispatchEvent(new Event(OLDE_LOGIN_EVENT))}
            >
              <PadlockIcon className="olde-west-ico" />
              <WestLabel>Settings</WestLabel>
            </button>
          )}
          <Link
            href={wvrldAllPath()}
            className={`olde-west-link olde-west-latest${onAll ? ' is-current' : ''}`}
            aria-label="Latest"
            style={spillStyle()}
            scroll={false}
            onClick={event => {
              if (!liveDesk.stack) return
              event.preventDefault()
              liveDesk.setDesk('all')
            }}
          >
            <BoltIcon className="olde-west-ico" />
            <WestLabel>Latest</WestLabel>
          </Link>
          <button
            type="button"
            className="olde-west-link olde-west-paste"
            aria-label="Add (⌘v)"
            title="⌘V"
            style={spillStyle()}
            onClick={() => window.dispatchEvent(new Event(member ? OLDE_COMPOSE_EVENT : OLDE_LOGIN_EVENT))}
          >
            <PlusIcon className="olde-west-ico" />
            <WestLabel>Add (⌘v)</WestLabel>
          </button>
        </div>
        <button
          type="button"
          className="olde-west-link olde-west-home olde-west-start"
          aria-label={pinned ? 'Unpin menu' : 'Menu'}
          aria-expanded={menuOpen}
          aria-controls="olde-west-spill"
          onClick={() => setPinned(open => !open)}
        >
          <HomeMark />
          <WestLabel>Menu</WestLabel>
        </button>
        </div>
      </nav>

      <OldeAboutWindow open={aboutOpen} onClose={closeAbout} />
      <OldeSourcesWindow open={sourcesOpen} onClose={() => setSourcesOpen(false)} />
      <OldeWelcomeWindow open={welcomeOpen} onClose={closeWelcome} />
      <OldeWaitlistModal open={waitlistOpen} onClose={closeWaitlist} />
    </aside>
  )
}
