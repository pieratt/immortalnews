'use client'

import Link from 'next/link'
import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { ChevronDown } from 'lucide-react'
import { oldeAvatarCropVars, type OldeAspectId, type OldeBannerCrop, type OldeFolderId } from '@/lib/oldeTechShared'
import { OLDE_COMPOSE_EVENT } from '../oldeCompose'
import { BINARY_POSTED_EVENT } from './binarySubmission'
import type { BinaryPeekPost } from '@/lib/binaryLab'
import OldeTabFolder from '../OldeTabFolder'
import OldeAspectMark from '../OldeAspectMark'

export type BinaryIndexCell = {
  key: string
  href: string
  name: string
  count?: number
  active?: boolean
  face?: string
  letter?: string
  color?: string
  ink?: string
  wash?: string
  contain?: boolean
  outline?: boolean
  crop?: OldeBannerCrop | null
  peek?: string
  previews?: BinaryPeekPost[]
  turn?: number
  folder?: {
    id: string
    brand: string
    glyph?: OldeFolderId
    icon?: string
    art?: string | null
    stamp?: boolean
    wallpaper?: string | null
    crop?: OldeBannerCrop | null
    outline?: boolean
  }
  aspect?: {
    id: OldeAspectId
    handle: string
    label: string
    color: string
    colorTo?: string
    src?: string | null
    crop?: OldeBannerCrop | null
  }
}

function PeekThumbs({ posts }: { posts: BinaryPeekPost[] }) {
  if (!posts.length) return null
  return (
    <div className="olde-binary-thumbs">
      {posts.map((post, index) => (
        <div
          key={`${post.pictures[0] || index}:${index}`}
          className={`olde-binary-thumb-post${post.pictures.length > 1 ? ' is-gallery' : ''}`}
        >
          {post.pictures.map(url => (
            // eslint-disable-next-line @next/next/no-img-element
            <img key={url} src={url} alt="" referrerPolicy="no-referrer" />
          ))}
        </div>
      ))}
    </div>
  )
}

function IndexCell({
  cell,
  density,
  onPeek,
}: {
  cell: BinaryIndexCell
  density: 'cloud' | 'rest'
  onPeek?: (src: string | null, x: number, y: number) => void
}) {
  return (
    <Link
      href={cell.href}
      className={`olde-binary-cell is-${density}${cell.active ? ' is-active' : ''}${
        cell.contain ? ' is-contain' : ''
      }${cell.wash ? ' is-wash' : ''}${cell.folder ? ' is-folder' : ''}${
        cell.aspect ? ' is-aspect' : ''
      }${
        (cell.folder || cell.aspect) && typeof cell.count === 'number' && cell.count === 0 ? ' is-empty' : ''
      }`}
      title={density === 'cloud' ? undefined : cell.name}
      aria-label={
        typeof cell.count === 'number' ? `${cell.name}, ${cell.count}` : cell.name
      }
      onMouseEnter={event => {
        if (cell.peek) onPeek?.(cell.peek, event.clientX, event.clientY)
      }}
      onMouseMove={event => {
        if (cell.peek) onPeek?.(cell.peek, event.clientX, event.clientY)
      }}
      onMouseLeave={() => onPeek?.(null, 0, 0)}
    >
      {cell.folder ? (
        <OldeTabFolder
          id={cell.folder.id}
          brand={cell.folder.brand}
          glyph={cell.folder.glyph}
          icon={cell.folder.icon}
          art={cell.folder.art}
          stamp={cell.folder.stamp}
          wallpaper={cell.folder.wallpaper}
          crop={cell.folder.crop}
          outline={cell.folder.outline}
        />
      ) : cell.aspect ? (
        <OldeAspectMark
          aspect={{
            id: cell.aspect.id,
            handle: cell.aspect.handle,
            label: cell.aspect.label,
            color: cell.aspect.color,
            colorTo: cell.aspect.colorTo,
          }}
          src={cell.aspect.src}
          crop={cell.aspect.crop}
        />
      ) : density === 'cloud' ? null : cell.face || cell.letter || cell.wash ? (
        <span
          className="olde-binary-cell-face"
          style={{
            ...(cell.wash
              ? { background: cell.wash }
              : cell.color
                ? { background: cell.color, color: cell.ink || '#171717' }
                : {}),
            ...(cell.face && cell.crop ? oldeAvatarCropVars(cell.crop) : {}),
          } as CSSProperties}
          aria-hidden
        >
          {cell.wash ? null : cell.face ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={cell.face} alt="" referrerPolicy="no-referrer" />
          ) : cell.letter ? (
            <span className="olde-binary-cell-letter">{cell.letter}</span>
          ) : null}
        </span>
      ) : null}
      {density === 'rest' || density === 'cloud' ? (
        <span className="olde-binary-cell-copy">
          <span className="olde-binary-cell-name">{cell.name}</span>
          {typeof cell.count === 'number' && (density === 'rest' || cell.folder || cell.aspect) ? (
            <span className="olde-binary-cell-count">{cell.count}</span>
          ) : null}
        </span>
      ) : null}
    </Link>
  )
}

function favoriteMeta(count: number) {
  return `${count} ${count === 1 ? 'favorite' : 'favorites'}`
}

function TextList({
  label,
  cells,
  onPeek,
}: {
  label: string
  cells: BinaryIndexCell[]
  onPeek?: (posts: BinaryPeekPost[] | null, x: number, y: number) => void
}) {
  if (!cells.length) return null
  const labelId = `olde-binary-${label.toLowerCase()}-label`
  return (
    <section className="olde-desk-group olde-binary-desk-group" aria-labelledby={labelId}>
      <p className="olde-desk-group-label" id={labelId}>
        {label}
      </p>
      <div className="olde-desk-text-list olde-binary-text-list">
        {cells.map(cell => (
          <Link
            key={cell.key}
            href={cell.href}
            className={`olde-desk-text-row${cell.active ? ' is-active' : ''}`}
            title={cell.name}
            onMouseEnter={event => {
              if (cell.previews?.length) onPeek?.(cell.previews, event.clientX, event.clientY)
            }}
            onMouseMove={event => {
              if (cell.previews?.length) onPeek?.(cell.previews, event.clientX, event.clientY)
            }}
            onMouseLeave={() => onPeek?.(null, 0, 0)}
          >
            <span className="olde-desk-text-name">{cell.name}</span>
            {typeof cell.count === 'number' ? (
              <span className="olde-desk-text-count">{favoriteMeta(cell.count)}</span>
            ) : null}
          </Link>
        ))}
      </div>
    </section>
  )
}

function PasteTab({
  open,
  onToggle,
}: {
  open: boolean
  onToggle: () => void
}) {
  return (
    <button
      type="button"
      className={`olde-feed-tab olde-post-tab olde-binary-post-tab${open ? ' is-open' : ''}`}
      aria-expanded={open}
      aria-label={open ? 'Close' : 'Paste'}
      title="⌘V"
      onClick={onToggle}
    >
      <span className="olde-post-tab-cmd" aria-hidden="true">
        ⌘
      </span>
      <span className="olde-post-tab-v" aria-hidden="true">
        V
      </span>
      <span className="olde-post-tab-close" aria-hidden="true">
        <svg viewBox="0 0 20 20">
          <path
            d="M10 3.2v13.6M3.2 10h13.6"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            fill="none"
          />
        </svg>
      </span>
    </button>
  )
}

/**
 * Overlay cloud: format folders in the blur pill. Expanding the caret
 * grows that same object into a sharp, shadowed drawer — wrapping
 * folders, Agents, and Sources — instead of covering the page.
 */
export default function BinaryIndex({
  identity,
  cloud,
  aspects = [],
  sources = [],
  authorLists = [],
  composer,
}: {
  identity: ReactNode
  cloud: BinaryIndexCell[]
  aspects?: BinaryIndexCell[]
  sources?: BinaryIndexCell[]
  authorLists?: BinaryIndexCell[]
  composer?: ReactNode
}) {
  const [open, setOpen] = useState(false)
  const [posting, setPosting] = useState(false)
  const [peek, setPeek] = useState<{
    x: number
    y: number
    src?: string
    posts?: BinaryPeekPost[]
  } | null>(null)
  const cloudRef = useRef<HTMLDivElement>(null)
  const drawerRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    document.documentElement.classList.toggle('olde-binary-menu-open', open)
    return () => document.documentElement.classList.remove('olde-binary-menu-open')
  }, [open])

  useEffect(() => {
    if (!open) setPeek(null)
  }, [open])

  useEffect(() => {
    if (!open) return
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setOpen(false)
    }
    const onPress = (event: MouseEvent) => {
      const target = event.target as HTMLElement
      if (target.closest('.olde-binary-cloud')) return
      setOpen(false)
    }
    window.addEventListener('keydown', onKey)
    document.addEventListener('mousedown', onPress)
    return () => {
      window.removeEventListener('keydown', onKey)
      document.removeEventListener('mousedown', onPress)
    }
  }, [open])

  useEffect(() => {
    if (composer == null) return
    const onCompose = () => {
      setOpen(false)
      setPosting(true)
    }
    const onPosted = () => setPosting(false)
    window.addEventListener(OLDE_COMPOSE_EVENT, onCompose)
    window.addEventListener(BINARY_POSTED_EVENT, onPosted)
    return () => {
      window.removeEventListener(OLDE_COMPOSE_EVENT, onCompose)
      window.removeEventListener(BINARY_POSTED_EVENT, onPosted)
    }
  }, [composer])

  useEffect(() => {
    if (!posting) return
    const el = document.getElementById('olde-quote-text') as HTMLTextAreaElement | null
    el?.focus()
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setPosting(false)
    }
    const onPress = (event: MouseEvent) => {
      const target = event.target as HTMLElement
      if (target.closest('.olde-binary-post-drawer, .olde-post-tab')) return
      setPosting(false)
    }
    window.addEventListener('keydown', onKey)
    document.addEventListener('mousedown', onPress)
    return () => {
      window.removeEventListener('keydown', onKey)
      document.removeEventListener('mousedown', onPress)
    }
  }, [posting])

  function showPosts(posts: BinaryPeekPost[] | null, x: number, y: number) {
    setPeek(posts?.length ? { posts, x, y } : null)
  }

  function toggleMenu() {
    setPosting(false)
    setOpen(on => {
      if (!on && cloudRef.current) {
        cloudRef.current.style.setProperty(
          '--olde-binary-cloud-w',
          `${cloudRef.current.offsetWidth}px`,
        )
      }
      return !on
    })
  }

  function onCloudWheel(event: React.WheelEvent<HTMLElement>) {
    if (!open) return
    const rest = drawerRef.current
    if (!rest) return
    const canScrollMenu = rest.scrollHeight > rest.clientHeight + 1
    const atTop = rest.scrollTop <= 0 && event.deltaY < 0
    const atBottom =
      rest.scrollTop + rest.clientHeight >= rest.scrollHeight - 1 && event.deltaY > 0
    if (!canScrollMenu || atTop || atBottom) {
      window.scrollBy(0, event.deltaY)
    }
  }

  return (
    <div className={`olde-binary-index${open ? ' is-open' : ' is-closed'}${posting ? ' is-posting' : ''}`}>
      <header className="olde-binary-head">
        <div className="olde-binary-identity">{identity}</div>
        <div
          className="olde-binary-cloud"
          ref={cloudRef}
          id={open ? 'olde-binary-menu' : undefined}
          onWheel={onCloudWheel}
        >
          <div className="olde-binary-cloud-main">
            <nav className="olde-binary-cloud-faces" aria-label="Formats">
              <span className="olde-binary-cloud-groups">
                {cloud.map(cell => (
                  <IndexCell key={cell.key} cell={cell} density="cloud" />
                ))}
              </span>
            </nav>
            {open ? (
              <div className="olde-binary-drawer" ref={drawerRef}>
                {aspects.length > 0 ? (
                  <section
                    className="olde-desk-group olde-desk-group-agents olde-binary-desk-group"
                    aria-labelledby="olde-binary-agents-label"
                  >
                    <p className="olde-desk-group-label" id="olde-binary-agents-label">
                      Agents
                    </p>
                    <span className="olde-binary-cloud-groups is-agents">
                      {aspects.map(cell => (
                        <IndexCell key={cell.key} cell={cell} density="cloud" />
                      ))}
                    </span>
                  </section>
                ) : null}
                <TextList label="Sources" cells={sources} onPeek={showPosts} />
                <TextList label="Authors" cells={authorLists} onPeek={showPosts} />
                {composer != null ? (
                  <div className="olde-binary-rest-tools">
                    <PasteTab
                      open={false}
                      onToggle={() => {
                        setOpen(false)
                        setPosting(true)
                      }}
                    />
                    <span className="olde-binary-rest-tools-label">Paste</span>
                  </div>
                ) : null}
              </div>
            ) : null}
          </div>
          <button
            type="button"
            className="olde-binary-cloud-caret"
            aria-expanded={open}
            aria-controls="olde-binary-menu"
            onClick={toggleMenu}
            title={open ? 'Close menu' : 'Open menu'}
            aria-label={open ? 'Close menu' : 'Open menu'}
          >
            <ChevronDown size={18} strokeWidth={2.25} aria-hidden />
          </button>
        </div>
      </header>
      {composer != null ? (
        <div className="olde-binary-post-drawer" hidden={!posting}>
          {composer}
        </div>
      ) : null}
      {peek && typeof document !== 'undefined'
        ? createPortal(
            <div
              className={`olde-binary-peek${peek.posts ? ' is-thumbs' : ''}`}
              style={{ left: peek.x, top: peek.y }}
              aria-hidden
            >
              {peek.posts ? (
                <PeekThumbs posts={peek.posts} />
              ) : peek.src ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={peek.src} alt="" referrerPolicy="no-referrer" />
              ) : null}
            </div>,
            document.body,
          )
        : null}
    </div>
  )
}
