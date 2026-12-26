'use client'

import { useEffect, useState, type CSSProperties, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import Link from 'next/link'
import { HomeIcon, InfoIcon, PadlockIcon, PlusIcon, StarIcon } from '@/components/icons'
import { oldeProfilePath } from '@/lib/oldeTechShared'
import {
  OLDE_SETTINGS_EVENT,
  SHELF_ADD_EVENT,
  type ShelfKind,
  type ShelfViewer,
} from '@/lib/shelfShared'
import { OLDE_ABOUT_EVENT, OLDE_LOGIN_EVENT } from '../OldeNav'
import { HomeMark } from '../OldeLeftRail'
import './PosterMenu.css'

function Label({ children }: { children: string }) {
  return <span className="olde-west-label">{children}</span>
}

/**
 * The corner menu from the old site, on a shelf page: the checker in the
 * top right, with everything a page can do tucked under it. Hovering the
 * checker opens it downward and leaving closes it. A click pins it open,
 * and a press anywhere else shuts it. While it is open its first row,
 * across the top where the checker was, is Home: the way to the front page.
 *
 * It is the old rail's markup and so wears the old rail's styles. It is
 * drawn on the site's root, outside the page column: the column is a
 * size container, which would otherwise pin a fixed corner to the foot
 * of the page instead of the window.
 */
export default function PosterMenu({
  viewer,
  kind,
  here,
  root = '',
}: {
  viewer: ShelfViewer
  /** The shelf Add opens on. */
  kind: ShelfKind | null
  here: 'everyone' | 'mine' | 'other'
  /** Path set before Home and Profile, on a site that lives under one (`/shelves`). */
  root?: string
}) {
  const [host, setHost] = useState<Element | null>(null)
  const [pinned, setPinned] = useState(false)
  const [hovering, setHovering] = useState(false)
  const open = pinned || hovering

  useEffect(() => {
    setHost(document.querySelector('.olde'))
  }, [])

  useEffect(() => {
    if (!open) return
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return
      setPinned(false)
      setHovering(false)
    }
    // Home lies over the checker while the menu is open, so a press
    // anywhere off the menu is what shuts it.
    const onPress = (event: PointerEvent) => {
      if ((event.target as Element | null)?.closest?.('.poster-west .olde-west-menu')) return
      setPinned(false)
      setHovering(false)
    }
    window.addEventListener('keydown', onKey)
    window.addEventListener('pointerdown', onPress)
    return () => {
      window.removeEventListener('keydown', onKey)
      window.removeEventListener('pointerdown', onPress)
    }
  }, [open])

  if (!host) return null

  const ask = (name: string, detail?: object) => {
    window.dispatchEvent(detail ? new CustomEvent(name, { detail }) : new Event(name))
    setPinned(false)
  }

  type Item = { key: string; label: string; tone: string; icon: ReactNode; href?: string; run?: () => void }
  // Top to bottom. Add is first, right under the checker.
  const items: Item[] = [
    {
      key: 'add',
      label: viewer ? 'Add' : 'Start',
      tone: 'olde-west-paste',
      icon: <PlusIcon className="olde-west-ico" />,
      run: () => (viewer ? ask(SHELF_ADD_EVENT, kind ? { kind } : {}) : ask(OLDE_LOGIN_EVENT)),
    },
    ...(viewer
      ? [
          {
            key: 'settings',
            label: 'Settings',
            tone: 'olde-west-settings',
            icon: <PadlockIcon className="olde-west-ico" />,
            run: () => ask(OLDE_SETTINGS_EVENT),
          },
          {
            key: 'profile',
            label: 'Profile',
            tone: `olde-west-profile${here === 'mine' ? ' is-current' : ''}`,
            icon: <StarIcon className="olde-west-ico" />,
            href: `${root}${oldeProfilePath(viewer.handle)}`,
          },
        ]
      : [
          {
            key: 'login',
            label: 'Log in',
            tone: 'olde-west-settings',
            icon: <PadlockIcon className="olde-west-ico" />,
            run: () => ask(OLDE_LOGIN_EVENT),
          },
        ]),
    {
      key: 'about',
      label: 'About',
      tone: 'poster-west-about',
      icon: <InfoIcon className="olde-west-ico" />,
      run: () => ask(OLDE_ABOUT_EVENT),
    },
  ]

  // Drawers slide in from the checker down, and leave from the bottom up.
  const spill = (index: number): CSSProperties => ({
    '--olde-spill-from-end': index,
    '--olde-spill-i': items.length - 1 - index,
  } as CSSProperties)

  return createPortal(
    <aside className="olde-west poster-west">
      <nav
        className={`olde-west-nav${open ? ' is-open' : ''}${pinned ? ' is-pinned' : ''}`}
        aria-label="Site"
        // The rows share the window's height: Home, and one for each thing.
        style={{ '--pm-rows': items.length + 1 } as CSSProperties}
      >
        <div
          className="olde-west-menu"
          onPointerEnter={event => {
            if (event.pointerType === 'mouse') setHovering(true)
          }}
          onPointerLeave={event => {
            if (event.pointerType === 'mouse') setHovering(false)
          }}
        >
          <div className="olde-west-spill" id="poster-west-spill" aria-hidden={open ? undefined : true}>
            {items.map((item, index) => (
              item.href ? (
                <Link
                  key={item.key}
                  href={item.href}
                  className={`olde-west-link ${item.tone}`}
                  aria-label={item.label}
                  style={spill(index)}
                  onClick={() => setPinned(false)}
                >
                  {item.icon}
                  <Label>{item.label}</Label>
                </Link>
              ) : (
                <button
                  key={item.key}
                  type="button"
                  className={`olde-west-link ${item.tone}`}
                  aria-label={item.label}
                  style={spill(index)}
                  onClick={item.run}
                >
                  {item.icon}
                  <Label>{item.label}</Label>
                </button>
              )
            ))}
          </div>
          <button
            type="button"
            className="olde-west-link olde-west-home olde-west-start"
            aria-label={pinned ? 'Unpin menu' : 'Menu'}
            aria-expanded={open}
            aria-controls="poster-west-spill"
            onClick={() => setPinned(now => !now)}
          >
            <HomeMark />
            <Label>Menu</Label>
          </button>
          {/* Home is the first row, over the checker's button and beside
              it in the markup: a link cannot live inside a button. */}
          <Link
            href={root || '/'}
            className={`olde-west-link poster-west-home${here === 'everyone' ? ' is-current' : ''}`}
            aria-label="Home"
            aria-current={here === 'everyone' ? 'page' : undefined}
            onClick={() => setPinned(false)}
          >
            <HomeIcon className="olde-west-ico" />
            <Label>Home</Label>
          </Link>
        </div>
      </nav>
    </aside>,
    host,
  )
}
