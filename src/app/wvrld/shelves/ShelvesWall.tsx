'use client'

import {
  Fragment,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type CSSProperties,
  type PointerEvent as ReactPointerEvent,
} from 'react'
import { flushSync } from 'react-dom'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { signOut } from 'next-auth/react'
import { oldeProfilePath } from '@/lib/oldeTechShared'
import { type ShelfKind } from '@/lib/shelfShared'
import {
  SHELVES_LIFT,
  SHELVES_LOOK,
  SHELVES_FACE,
  SHELVES_SCALE,
  SHELVES_SHELF_MAX,
  SHELVES_SHIFT,
  SHELVES_SPACE,
  SHELVES_TITLE_MAX,
  SHELVES_WIDE,
  SHELVES_WIDE_RANGE,
  type ShelvesLook,
} from '@/lib/shelvesOrder'
import { wvrldPrivacyPath, wvrldSmsPath, wvrldTermsPath } from '@/lib/wvrldRoutes'
import OldeWindow from '../OldeWindow'
import ShelvesTalk from './ShelvesTalk'
import ShelvesTerm from './ShelvesTerm'
import ShelvesAdder from './ShelvesAdder'
import { bringOldeWindowFront } from '../oldeWindowStack'
import { OLDE_LOGIN_EVENT } from '../OldeNav'

/** What stands on a shelf: the three shelf kinds, and art, which hangs above it. */
export type ShelvesKind = ShelfKind | 'art'

export type ShelvesThing = {
  id: number
  kind: ShelvesKind
  kindLabel: string
  /** "Listen on Spotify". */
  openLabel: string
  title: string
  creator: string
  href: string
  image: string | null
  fallback: string | null
  /** A book's cover looked up by its title, tried when neither of the others is a cover. */
  last?: string | null
  rating: number | null
  /** When the member filed it, in ms. */
  at: number
  owner: { handle: string; name: string; avatar: string; crop: Record<string, string> }
  /** Its member wrote something about it. */
  said?: boolean
  /** Art's mark: the favicon of the site it came from. */
  icon?: string
  /** The viewer has saved it. */
  saved: boolean
}

/** The two ways a page is laid out, and where each lives. */
export type ShelvesLayout = {
  /** This is the grid page: every thing in one plain grid, no shelves. */
  grid: boolean
  /** The address of the shelves page, and of the grid page. */
  shelves: string
  gridded: string
}

/** The large type over the shelves: a few lines, and perhaps a site to visit. */
export type ShelvesMasthead = {
  /** One line over the large type, a size down: the site's name. A member's page has their name there. */
  over?: string
  lines: string[]
  /** A paragraph under the lines, in a size between the large type and the small. */
  sub?: string
  link: { href: string; label: string } | null
  /** A member's page: their picture, over the type. */
  face?: { src: string; crop: Record<string, string> }
  /** The front page: the invite code can be typed under the type, to log in. */
  invite?: boolean
}

/** One place on a shelf: a thing, or a space left on purpose. */
export type ShelvesPiece =
  | { key: string; type: 'thing'; thing: ShelvesThing; /** A hung picture's size and height, if it was given them. */ look?: ShelvesLook; /** It came in the shelf's latest update (the front page). */ fresh?: boolean }
  | { key: string; type: typeof SHELVES_SPACE; /** How wide, in shelf heights, if it was dragged. */ wide?: number }

/** One shelf: what stands on it, and the title under it. No pieces is an empty shelf. */
export type ShelvesRow = {
  key: string
  title: string
  pieces: ShelvesPiece[]
  /** On the front page: the member's page this shelf is from. */
  href?: string
  /** On the front page: how many things its latest update added. */
  added?: number
  /** On the front page: the handle of the member whose shelf it is. */
  by?: string
}

/* ─── Dragging ── the shelf grid's own drag (`../shelf/ShelfGrid`), carried
   over: a press becomes a drag after a little travel (a short hold for a
   finger), the piece follows the pointer, and whatever has to move slides
   to its new place. What differs here: a thing that is moved leaves a
   space where it stood. Nothing closes up behind it. ─────────────────── */

type Drag = {
  key: string
  pointerId: number
  touch: boolean
  startX: number
  startY: number
  x: number
  y: number
  grabX: number
  grabY: number
  active: boolean
  swapped: boolean
  swapX: number
  swapY: number
  origin: ShelvesRow[]
  /** The space a moved thing leaves where it stood. */
  left: ShelvesPiece
  /** Option is down: the thing is being copied, and a copy stays where it stood. */
  alt: boolean
  /** The key of that copy. */
  copyKey: string
  /** The shelf made for it if it is carried into the emptiness under the last one. */
  spare: string
  /** What the pointer is over that is not a shelf: the bin, or that emptiness. */
  over: 'bin' | 'new' | null
  timer: number | null
  frame: number | null
}

/**
 * Where each kind of thing lives, as the front page marks it: the
 * platform's glyph on its own colour (`MOSAIC_APP_FACE` in OldeFeedTabs).
 */
const PLATFORM: Record<ShelfKind, { icon: string; wash: string }> = {
  music: { icon: '/nav/spotify.svg', wash: '#0BBF83' },
  amazon: { icon: '/nav/amazon.svg', wash: '#F79403' },
  video: { icon: '/nav/youtube.svg', wash: '#F51D45' },
}

/** A whole shelf in the hand, by its grip. Shelves are not all one height: one with a tall picture is taller. */
type RowDrag = {
  key: string
  pointerId: number
  /** Where the press was, down the page. */
  startY: number
  y: number
  origin: ShelvesRow[]
  from: number
  at: number
  /** Where the shelf's top was, down the page, and how tall it is. */
  top: number
  height: number
  /** The middles of the other shelves, down the page, as they lie without this one. */
  mids: number[]
  frame: number | null
}

type Slot = { key: string; left: number; top: number; right: number; bottom: number }

/** How tall a hung picture is at its usual size, against a book. */
const ART_STAND = 0.72
/** How many waiting things are drawn at once. The rest follow as these are placed. */
const WAIT_SHOWN = 4
/** How long a shelf takes to slide along: unhurried, easing in and coasting to a stop. */
const TURN_MS = 820
const DRAG_START_PX = 6
const HOLD_SLOP_PX = 8
const HOLD_MS = 280
const SWAP_TRAVEL_PX = 10
const SCROLL_EDGE_PX = 80
const SETTLE_EASE = 'cubic-bezier(0.2, 0, 0, 1)'

/**
 * How tall a thing stands, against the tallest book. Albums and videos
 * stand lower by rule. Books are not all one size: with no record of
 * their real sizes, each is given a height of its own, between 0.8 and
 * 1, that is always the same for that book.
 */
function standOf(thing: ShelvesThing): number {
  if (thing.kind === 'music') return 0.87
  if (thing.kind === 'video') return 0.6
  if (thing.kind !== 'amazon') return 1
  const mixed = Math.imul(thing.id ^ 0x9e3779b9, 0x85ebca6b) >>> 0
  return 0.8 + ((mixed % 1000) / 1000) * 0.2
}

function settle(): KeyframeAnimationOptions {
  const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches
  return { duration: still ? 0 : 180, easing: SETTLE_EASE }
}

/**
 * A picture that is not the thing: Amazon's 1×1 pixel, YouTube's grey
 * placeholder, or, for a book, Amazon's wide share card.
 */
function isStandIn(img: HTMLImageElement, kind: ShelvesKind): boolean {
  if (img.naturalWidth <= 8) return true
  if (kind === 'amazon' && img.naturalWidth > img.naturalHeight * 1.15) return true
  return /ytimg\.com/.test(img.currentSrc || img.src) && img.naturalWidth === 120 && img.naturalHeight === 90
}

/**
 * The picture each thing settled on, and its shape, kept for as long as
 * the page is open. A thing that is moved to another shelf is drawn
 * afresh there; without this it would go looking for its picture again
 * each time, and blink, or lose it.
 */
const settledCover = new Map<number, { src: string; ratio: number }>()

/** A thing's picture: the stored one, then the fallback, then one looked up, then none. */
function useCover(thing: ShelvesThing, onShape?: (ratio: number) => void) {
  // Each address is tried once, in turn. Past the last there is nothing to show.
  const tries = [thing.image, thing.fallback, thing.last ?? null]
    .filter((src, at, all): src is string => Boolean(src) && all.indexOf(src) === at)
  const [stage, setStage] = useState(() => {
    // The one it settled on before, if it is still among them.
    const known = settledCover.get(thing.id)?.src
    return Math.max(0, known ? tries.indexOf(known) : 0)
  })
  const src = tries[stage] ?? null
  const next = () => setStage(at => at + 1)
  const ref = useRef<HTMLImageElement>(null)
  /** Look at a picture that has loaded: keep it, or move on from a stand-in. */
  const judge = (img: HTMLImageElement) => {
    if (isStandIn(img, thing.kind)) return next()
    if (!img.naturalHeight || !src) return
    const ratio = img.naturalWidth / img.naturalHeight
    settledCover.set(thing.id, { src, ratio })
    onShape?.(ratio)
  }
  useEffect(() => {
    // A picture that settled before React attached misses onLoad and onError.
    const img = ref.current
    if (!img?.complete || !src) return
    if (img.naturalWidth > 0) return judge(img)
    // Settled with nothing in it. That is a picture that failed, or, in
    // some browsers, one that has simply not been asked for yet. Ask on
    // the side, and only give it up if that fails too.
    let live = true
    const probe = new Image()
    probe.onload = () => {
      if (live && isStandIn(probe, thing.kind)) next()
    }
    probe.onerror = () => {
      if (live) next()
    }
    probe.src = src
    return () => {
      live = false
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [src])
  return { src, ref, next, judge }
}

function Cover({
  thing,
  eager = false,
  onShape,
}: {
  thing: ShelvesThing
  eager?: boolean
  /** Told the picture's width over its height, once it is known. */
  onShape?: (ratio: number) => void
}) {
  const { src, ref, next, judge } = useCover(thing, onShape)
  if (!src) return null
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      ref={ref}
      src={src}
      alt=""
      loading={eager ? undefined : 'lazy'}
      decoding="async"
      draggable={false}
      onError={next}
      onLoad={event => judge(event.currentTarget)}
    />
  )
}

/**
 * A thing on its shelf. An album is square and a video is wide, by
 * rule. A book takes its cover's own shape once the cover has loaded.
 *
 * Under the pointer three round marks show, one above another, astride
 * its top right edge: who added it, where it lives (press it to go
 * there), and a star, point down, that saves it.
 */
function Thing({
  piece,
  held,
  look,
  onLook,
  onLookEnd,
  onOpen,
  onPoint,
}: {
  piece: { key: string; thing: ShelvesThing }
  held: string
  signedIn: boolean
  /** A hung picture's size and height. */
  look?: ShelvesLook
  /** Its member is changing them by a handle; then has let go. */
  onLook?: (look: ShelvesLook) => void
  onLookEnd?: () => void
  onOpen: (thing: ShelvesThing) => void
  /** Told the thing under the pointer, and the element it is drawn in. */
  onPoint: (thing: ShelvesThing | null, el?: HTMLElement) => void
}) {
  const { thing } = piece
  const hung = thing.kind === 'art'
  const now = look ?? SHELVES_LOOK
  /**
   * A handle on a hung picture. The one on its top corner sizes it: up
   * and out is larger. The one on its foot moves it: up and down, and
   * to either side of its place.
   */
  const grab = (mode: 'scale' | 'move') => (event: ReactPointerEvent<HTMLElement>) => {
    const el = event.currentTarget.closest<HTMLElement>('.shelves-thing')
    if (!onLook || !el) return
    event.preventDefault()
    event.stopPropagation()
    const from = now
    const x = event.clientX
    const y = event.clientY
    // How many px the picture's usual height is, as it is drawn now.
    const usual = el.getBoundingClientRect().height / from.scale
    const within = (value: number, [low, high]: readonly [number, number]) => Math.max(low, Math.min(high, value))
    const onMove = (move: PointerEvent) => {
      move.preventDefault()
      const dx = move.clientX - x
      const dy = move.clientY - y
      onLook(mode === 'scale'
        ? { ...from, scale: within(from.scale + (dx - dy) / 2 / usual, SHELVES_SCALE) }
        : {
          ...from,
          lift: within(from.lift - dy / (usual / ART_STAND), SHELVES_LIFT),
          shift: within(from.shift + dx / (usual / ART_STAND), SHELVES_SHIFT),
        })
    }
    const onUp = () => {
      window.removeEventListener('pointermove', onMove)
      window.removeEventListener('pointerup', onUp)
      window.removeEventListener('pointercancel', onUp)
      document.documentElement.classList.remove('is-shelf-dragging')
      onLookEnd?.()
    }
    document.documentElement.classList.add('is-shelf-dragging')
    window.addEventListener('pointermove', onMove, { passive: false })
    window.addEventListener('pointerup', onUp)
    window.addEventListener('pointercancel', onUp)
  }
  const [shape, setShape] = useState<number | null>(() => settledCover.get(thing.id)?.ratio ?? null)
  // A book and a picture take their own shape. An album and a video have one by rule.
  const shaped = thing.kind === 'amazon' || thing.kind === 'art'
  return (
    <div
      data-piece={piece.key}
      className={`shelves-thing is-${thing.kind}${held}`}
      style={{
        ...(shaped && shape ? { '--sv-shape': Math.max(0.5, Math.min(1.9, shape)) } : {}),
        ...(thing.kind === 'amazon' ? { '--sv-stand': standOf(thing) } : {}),
        // A hung picture's size, and how far it hangs above the shelf.
        ...(hung ? { '--sv-stand': ART_STAND * now.scale, '--sv-lift': now.lift, '--sv-shift': now.shift } : {}),
      } as CSSProperties}
      onPointerEnter={event => onPoint(thing, event.currentTarget)}
      onPointerLeave={() => onPoint(null)}
      onFocus={event => onPoint(thing, event.currentTarget)}
      onBlur={() => onPoint(null)}
    >
      <a
        className="shelves-thing-link"
        href={thing.href}
        target="_blank"
        rel="noreferrer"
        aria-label={`${thing.title}${thing.creator ? `, ${thing.creator}` : ''}`}
        onClick={event => {
          // A plain press opens the window. ⌘ or ctrl still follows the link.
          if (event.metaKey || event.ctrlKey || event.shiftKey) return
          event.preventDefault()
          onOpen(thing)
        }}
      >
        <Cover thing={thing} onShape={shaped ? setShape : undefined} />
      </a>
      {hung && onLook ? (
        <>
          <button
            type="button"
            className="shelves-hang is-scale"
            aria-label="Drag to resize this picture"
            title="Drag to resize"
            onPointerDown={grab('scale')}
          />
          <button
            type="button"
            className="shelves-hang is-move"
            aria-label="Drag to move this picture up, down, or sideways"
            title="Drag to move"
            onPointerDown={grab('move')}
          >
            {/* Four arrows from one point: it goes every way. */}
            <svg viewBox="0 0 24 24" aria-hidden>
              <path d="M12 3v18M3 12h18M12 3l-3 3M12 3l3 3M12 21l-3-3M12 21l3-3M3 12l3-3M3 12l3 3M21 12l-3-3M21 12l-3 3" />
            </svg>
          </button>
        </>
      ) : null}
    </div>
  )
}

const thingWindowId = (id: number) => `shelves-thing-${id}`

const DAY = new Intl.DateTimeFormat('en-US', { year: 'numeric', month: 'long', day: 'numeric' })

/**
 * The window a thing opens in: one of the site's own windows, with the
 * picture on the left and what is known about it on the right. Every
 * thing has its own window, and a window stays until it is closed:
 * opening another sets it beside the ones already open.
 */
function ThingWindow({
  thing,
  cascade,
  signedIn,
  shelves,
  onOpen,
  onClose,
}: {
  thing: ShelvesThing
  cascade: number
  signedIn: boolean
  /** The shelves this thing stands on, each with everything on it. */
  shelves: { key: string; label: string; things: ShelvesThing[] }[]
  /** Another thing on one of those shelves was pressed. */
  onOpen: (thing: ShelvesThing) => void
  onClose: () => void
}) {
  return (
    <OldeWindow
      id={thingWindowId(thing.id)}
      cascade={cascade}
      title={thing.title}
      ariaLabel={thing.title}
      open
      onClose={onClose}
      centered
      defaultSize={{ w: 760, h: 440 }}
      className="olde-window olde-window-flush shelves-window"
    >
      <div className="olde-window-fill shelves-detail">
        <div className={`shelves-detail-art is-${thing.kind}`} data-drag-handle>
          <Cover thing={thing} eager />
        </div>
        <div className="shelves-detail-text">
          <h2>{thing.title}</h2>
          {thing.creator ? <p className="shelves-detail-by">{thing.creator}</p> : null}
          <dl>
            <div>
              <dt>Shelf</dt>
              <dd>{thing.kindLabel}</dd>
            </div>
            <div>
              <dt>Added by</dt>
              <dd>
                <Link className="shelves-detail-who" href={oldeProfilePath(thing.owner.handle)} onClick={onClose}>
                  <span className="shelves-detail-face" style={thing.owner.crop as CSSProperties}>
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={thing.owner.avatar} alt="" draggable={false} />
                  </span>
                  {thing.owner.name}
                </Link>
              </dd>
            </div>
            <div>
              <dt>Added</dt>
              <dd>{DAY.format(new Date(thing.at))}</dd>
            </div>
            {thing.rating ? (
              <div>
                <dt>Rating</dt>
                <dd aria-label={`${thing.rating} of 5`}>
                  {'♥\uFE0E'.repeat(thing.rating)}
                  <span>{'♥\uFE0E'.repeat(5 - thing.rating)}</span>
                </dd>
              </div>
            ) : null}
          </dl>
          {/* The shelves it stands on, each with its neighbours, small. */}
          {shelves.map(shelf => (
            <section key={shelf.key} className="shelves-detail-shelf" aria-label={shelf.label || 'Shelf'}>
              {shelf.label ? <h3>{shelf.label}</h3> : null}
              <div>
                {shelf.things.map(other => (
                  <button
                    key={other.id}
                    type="button"
                    className={`is-${other.kind}${other.id === thing.id ? ' is-this' : ''}`}
                    title={other.title}
                    aria-label={other.title}
                    aria-current={other.id === thing.id ? 'true' : undefined}
                    onClick={() => (other.id === thing.id ? undefined : onOpen(other))}
                  >
                    <Cover thing={other} />
                  </button>
                ))}
              </div>
            </section>
          ))}
          <ShelvesTalk thingId={thing.id} signedIn={signedIn} onLeave={onClose} />
          <a className="shelves-detail-open" href={thing.href} target="_blank" rel="noreferrer">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={thing.kind === 'art' ? thing.icon : PLATFORM[thing.kind].icon} alt="" draggable={false} />
            <span>{thing.openLabel}</span>
          </a>
        </div>
      </div>
    </OldeWindow>
  )
}

/**
 * Shelves hold things and nothing else. A thing being moved leaves a
 * space where it stood, to show where it came from; once it is set
 * down the space goes, and the shelf closes up.
 */
const closedUp = (rows: ShelvesRow[]): ShelvesRow[] => (
  rows.some(row => row.pieces.some(piece => piece.type !== 'thing'))
    ? rows.map(row => ({ ...row, pieces: row.pieces.filter(piece => piece.type === 'thing') }))
    : rows
)

const keysOf = (rows: ShelvesRow[]) => rows.map(row => `${row.key}:${row.pieces.map(piece => piece.key).join(',')}`).join('|')

const savedOf = (rows: ShelvesRow[]) => rows.map(row => {
  const looks = Object.fromEntries(row.pieces.flatMap((piece, at) => (
    piece.type === 'thing' && piece.look ? [[at, [piece.look.scale, piece.look.lift, piece.look.shift]]] : []
  )))
  const wides = Object.fromEntries(row.pieces.flatMap((piece, at) => (
    piece.type === SHELVES_SPACE && piece.wide != null ? [[at, piece.wide]] : []
  )))
  return {
    title: row.title,
    items: row.pieces.map(piece => (piece.type === 'thing' ? piece.thing.id : piece.type)),
    ...(Object.keys(looks).length ? { looks } : {}),
    ...(Object.keys(wides).length ? { wides } : {}),
  }
})

/**
 * A shelf's title, written under its edge, in the shadow. Whoever owns
 * the page sees a faint "Title" there while the pointer is on the
 * shelf, presses it, and types: what they type is the title, in bold,
 * for everyone. It is kept when they press return or move on.
 */
function RowTitle({
  title,
  editable,
  href,
  added,
  by,
  onSave,
}: {
  /** Front page: the member's handle, written last. */
  by?: string
  title: string
  editable: boolean
  /** Front page: whose page the shelf is from. */
  href?: string
  /** Front page: how many things were just added, written after the title in green. */
  added?: number
  onSave: (title: string) => void
}) {
  const [text, setText] = useState(title)
  useEffect(() => setText(title), [title])
  if (!editable) {
    if (!title && !by) return null
    // "TITLE +1 – @MEMBER": all of it the way to the member's page.
    const words = (
      <>
        {/* What was added leads, well clear of the title. */}
        {added ? <span className="shelves-plus">+{added}</span> : null}
        {title}
        {by ? `${title ? ' – ' : ''}@${by}` : null}
      </>
    )
    return <p className="shelves-title is-set">{href ? <a href={href}>{words}</a> : words}</p>
  }
  const keep = () => {
    const next = text.replace(/\s+/g, ' ').trim()
    setText(next)
    if (next !== title) onSave(next)
  }
  return (
    <input
      className={`shelves-title${text ? ' is-set' : ''}`}
      type="text"
      value={text}
      placeholder="Title"
      aria-label="Shelf title"
      maxLength={SHELVES_TITLE_MAX}
      spellCheck={false}
      autoComplete="off"
      onChange={event => setText(event.target.value)}
      onBlur={keep}
      onKeyDown={event => {
        if (event.key === 'Enter') event.currentTarget.blur()
        if (event.key === 'Escape') {
          setText(title)
          event.currentTarget.blur()
        }
      }}
    />
  )
}

/**
 * The front page's login: one small line under the large type. The
 * visitor types the invite code (anywhere on the page: the keys find
 * their way here) and, when it is right, they are logged in. Nothing is
 * pressed: the code is tried when the typing stops, or on return.
 */
function Invite({ onIn }: { onIn: (handle: string, fresh: boolean) => void }) {
  const boxRef = useRef<HTMLInputElement>(null)
  const [code, setCode] = useState('')
  const [state, setState] = useState<'idle' | 'busy' | 'wrong'>('idle')
  const onInRef = useRef(onIn)
  onInRef.current = onIn

  // Typing with nothing else in hand goes to the code.
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.metaKey || event.ctrlKey || event.altKey || event.key.length !== 1 || event.key === ' ') return
      const at = document.activeElement
      if (at instanceof HTMLElement && at.closest('input, textarea, select, button, a, [contenteditable]')) return
      boxRef.current?.focus({ preventScroll: true })
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  const attempt = useRef(0)
  const send = async (value: string) => {
    const text = value.trim()
    if (!text) return
    const mine = ++attempt.current
    setState('busy')
    try {
      const response = await fetch('/api/shelves/invite', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ code: text }),
      })
      const data = (await response.json().catch(() => ({}))) as { handle?: string; fresh?: boolean }
      if (mine !== attempt.current) return
      if (response.ok && data.handle) return void onInRef.current(data.handle, Boolean(data.fresh))
    } catch {
      if (mine !== attempt.current) return
    }
    setState('wrong')
    setCode('')
    window.setTimeout(() => {
      if (mine === attempt.current) setState('idle')
    }, 1400)
  }
  const sendRef = useRef(send)
  sendRef.current = send

  // Tried a moment after the typing stops.
  useEffect(() => {
    if (code.trim().length < 3) return
    const timer = window.setTimeout(() => void sendRef.current(code), 700)
    return () => window.clearTimeout(timer)
  }, [code])

  return (
    <input
      ref={boxRef}
      className={`shelves-invite is-${state}`}
      type="text"
      value={code}
      placeholder={state === 'wrong' ? 'Wrong code. Try again' : 'Type code to login'}
      aria-label="Invite code"
      maxLength={200}
      spellCheck={false}
      autoComplete="off"
      autoCapitalize="off"
      autoCorrect="off"
      data-1p-ignore
      data-lpignore="true"
      onChange={event => {
        attempt.current += 1
        setState('idle')
        setCode(event.target.value)
      }}
      onKeyDown={event => {
        if (event.key === 'Enter') void send(code)
        if (event.key === 'Escape') {
          setCode('')
          event.currentTarget.blur()
        }
      }}
    />
  )
}

/**
 * The whole page: one small line of text that stays at the top, and
 * the shelves.
 *
 * While the pointer is on a thing, its name, maker, and rating are
 * written directly under it, and its shelf's title steps aside.
 * Pressing a thing opens it in a window.
 *
 * The line also names the kinds of thing on the page (Music, Books,
 * Videos, Art). Pointing at one fades everything else; pressing it
 * hides everything else, and folds away the shelves that hold none of
 * it; pressing it again brings it all back. On the shelves that stay,
 * every thing keeps its place.
 *
 * A shelf shows five things at a time. One with more has an arrow at
 * its right end: press it and the shelf slides along to its next five.
 * An arrow at its left end slides it back.
 *
 * A shelf holds what it holds at every screen width: a narrow screen
 * draws the same shelves smaller, and a crowded shelf draws its things
 * smaller. Nothing moves to another shelf on its own.
 *
 * A member's own page is always theirs to arrange: there is no mode to
 * turn on. A press opens a thing; a drag moves it, to any shelf, and it
 * leaves a space where it stood. A Space is one thing's width of
 * nothing, or as wide as its owner drags its right edge; it shows under the pointer and while anything is being
 * dragged, and its × takes it away. A shelf can be added under any
 * shelf (+), taken away once nothing stands on it (×), and given a
 * title. Holding option while dragging a thing copies it: the thing
 * stays where it stood and stands in the new place too. Every change is saved as it is made.
 *
 * While something is in the hand, two more places show. Under the last
 * shelf is emptiness that takes a drop: let a piece go there and it
 * stands on a new shelf. In the bottom right corner is the bin: let a
 * thing go there and it is taken off this page. Its post is not
 * deleted, so the bin can be undone like anything else.
 *
 * Something just added does not go on a shelf by itself. It waits, a
 * little larger than life, off to the side of the shelves where the
 * window has room, and floating over the bottom of the page where it
 * has not, until its member carries it to a shelf (or to the bin).
 *
 * ⌘Z (ctrl Z) takes back the last change, of any kind, as far back as
 * the page was opened. ⇧⌘Z does it again.
 */
export default function ShelvesWall({
  name,
  rows: initial,
  masthead = null,
  layout,
  viewerHandle = null,
  waiting: arrivals,
  canArrange,
  binned: initialBinned,
  signedIn,
}: {
  /** Whose shelves these are. Null is everyone's. */
  name: string | null
  rows: ShelvesRow[]
  /** What is said in large type over the shelves, if anything. */
  masthead?: ShelvesMasthead | null
  layout: ShelvesLayout
  /** The signed-in viewer's handle, if anyone is signed in. */
  viewerHandle?: string | null
  /** New arrivals, not yet on any shelf: they wait beside the shelves to be placed. */
  waiting: ShelvesThing[]
  /** The viewer owns this page. */
  canArrange: boolean
  /** Things the member has put in the bin. */
  binned: number[]
  /** Someone is signed in, so the stars can save. */
  signedIn: boolean
}) {
  const [rows, setRows] = useState(initial)
  /**
   * The thing under the pointer, which of its places that is, and how
   * far along its shelf its middle is: its name is written under it.
   */
  const router = useRouter()
  /**
   * Someone has just typed the invite code, on this visit: they were
   * logged in (`fresh`), or were signed in already.
   */
  const [welcome, setWelcome] = useState<{ handle: string; fresh: boolean } | null>(null)
  const leave = async () => {
    await fetch('/api/interviews/session', { method: 'DELETE' }).catch(() => undefined)
    await signOut({ redirect: false }).catch(() => undefined)
    setWelcome(null)
    router.refresh()
  }
  const [pointed, setPointed] = useState<{ key: string; thing: ShelvesThing; x: number | null } | null>(null)
  /**
   * The name under a thing stays a moment after the pointer leaves the
   * thing, long enough to reach the name itself: it can be pressed.
   */
  const unpoint = useRef<number | null>(null)
  const keepPoint = () => {
    if (unpoint.current) window.clearTimeout(unpoint.current)
    unpoint.current = null
  }
  const dropPoint = () => {
    keepPoint()
    unpoint.current = window.setTimeout(() => {
      unpoint.current = null
      setPointed(null)
    }, 260)
  }
  useEffect(() => keepPoint, [])
  /** Saves the viewer has just made or undone, over what the page came with. */
  const [kept, setKept] = useState<Record<number, boolean>>({})
  const starred = (thing: ShelvesThing) => kept[thing.id] ?? thing.saved
  const star = async (thing: ShelvesThing) => {
    if (!signedIn) return void window.dispatchEvent(new Event(OLDE_LOGIN_EVENT))
    const was = starred(thing)
    const set = (on: boolean) => setKept(now => ({ ...now, [thing.id]: on }))
    set(!was)
    try {
      const res = await fetch(`/api/quotes/${thing.id}/like`, { method: 'POST' })
      const body = res.ok ? await res.json() as { liked?: boolean } : null
      set(body ? Boolean(body.liked) : was)
    } catch {
      set(was)
    }
  }
  /** Ratings the member has just given, over what the page came with. */
  const [rated, setRated] = useState<Record<number, number | null>>({})
  const ratingOf = (thing: ShelvesThing) => (thing.id in rated ? rated[thing.id] : thing.rating) ?? 0
  const rate = (thing: ShelvesThing, stars: number) => {
    const before = ratingOf(thing)
    // Pressing the star it already has takes the rating away.
    const next = stars === before ? null : stars
    setRated(now => ({ ...now, [thing.id]: next }))
    void fetch(`/api/quotes/${thing.id}/rating`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ rating: next }),
    }).then(response => {
      if (!response.ok) throw new Error('not saved')
    }).catch(() => setRated(now => ({ ...now, [thing.id]: before || null })))
  }
  const point = (key: string, thing: ShelvesThing | null, el?: HTMLElement) => {
    // Art is part of the wall, not a thing on the shelf: it is not named under the pointer.
    if (!thing) return dropPoint()
    keepPoint()
    if (thing.kind === 'art') return setPointed(null)
    const row = el?.closest<HTMLElement>('[data-row]')
    if (!el || !row) return setPointed({ key, thing, x: null })
    const box = el.getBoundingClientRect()
    const shelf = row.getBoundingClientRect()
    // Kept clear of the shelf's ends, so a name under the last thing is not cut off.
    const middle = box.left + box.width / 2 - shelf.left
    const margin = Math.min(110, shelf.width / 2)
    setPointed({ key, thing, x: Math.max(margin, Math.min(shelf.width - margin, middle)) })
  }
  /**
   * Where each shelf's view starts. A shelf shows `SHELVES_FACE` things at
   * a time; one with more slides along to show the rest.
   */
  const [starts, setStarts] = useState<Record<string, number>>({})
  const startsRef = useRef(starts)
  startsRef.current = starts
  const lastStart = (row: ShelvesRow) => Math.max(0, row.pieces.length - SHELVES_FACE)
  const startOf = (row: ShelvesRow) => Math.max(0, Math.min(startsRef.current[row.key] ?? 0, lastStart(row)))
  /**
   * The views a shelf slides between, as where each starts: every five
   * along, and the last one drawn back so that it is full. Six things
   * are two views, the second one thing along.
   */
  const stops = (row: ShelvesRow) => {
    const last = lastStart(row)
    const all: number[] = []
    for (let at = 0; at < last; at += SHELVES_FACE) all.push(at)
    return [...all, last]
  }
  const turningRef = useRef(false)
  const turnTimer = useRef<number | null>(null)
  /**
   * Slide a shelf along: on (`by` 1) or back (`by` -1), by a full view
   * or by as much as is left, whichever is less. A shelf of six slides
   * on by one. What stays in view glides to its new place and size,
   * what leaves slides off its end, what arrives slides in behind, and
   * the shelf's height eases with them: nothing jumps.
   */
  const turn = (row: ShelvesRow, toward: number, round = false) => {
    const from = startOf(row)
    const to = Math.max(0, Math.min(lastStart(row), toward))
    // Coming round from the end to the start, it keeps moving the way it was going.
    const by = round || to > from ? 1 : -1
    if (turningRef.current || dragRef.current || rowDragRef.current || to === from) return
    keepPoint()
    setPointed(null)
    const go = () => setStarts(now => ({ ...now, [row.key]: to }))
    const section = wallRef.current?.querySelector<HTMLElement>(`[data-row="${CSS.escape(row.key)}"]`)
    const shelf = section?.querySelector<HTMLElement>('.shelves-shelf')
    if (!section || !shelf || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return go()
    const standing = () => Array.from(shelf.querySelectorAll<HTMLElement>(':scope > [data-piece]'))
    const olds = standing()
    const before = new Map(olds.map(el => [el.dataset.piece!, el.getBoundingClientRect()]))
    const frame = section.getBoundingClientRect()
    const wasTall = shelf.getBoundingClientRect().height
    // What is about to leave is copied where it stands, to slide off after the real one has gone.
    // Coming round, the whole view leaves and a whole view arrives, even where they share things.
    const staying = new Set(round ? [] : row.pieces.slice(to, to + SHELVES_FACE).map(piece => piece.key))
    const ghosts = olds.filter(el => !staying.has(el.dataset.piece!)).map(el => {
      const box = before.get(el.dataset.piece!)!
      const ghost = el.cloneNode(true) as HTMLElement
      ghost.removeAttribute('data-piece')
      ghost.setAttribute('aria-hidden', 'true')
      Object.assign(ghost.style, {
        position: 'absolute',
        left: `${box.left - frame.left}px`,
        bottom: `${frame.bottom - box.bottom}px`,
        width: `${box.width}px`,
        height: `${box.height}px`,
        maxWidth: 'none',
        margin: '0',
        pointerEvents: 'none',
      })
      return ghost
    })

    turningRef.current = true
    flushSync(go)
    section.classList.add('is-turning')
    ghosts.forEach(ghost => section.appendChild(ghost))
    const nowTall = shelf.getBoundingClientRect().height
    const news = standing()
    const after = new Map(news.map(el => [el.dataset.piece!, el.getBoundingClientRect()]))
    // How far the shelf slid: as far as something that stayed moved, else a whole shelf's width.
    let shift = -by * frame.width
    for (const [key, was] of before) {
      const now = staying.has(key) ? after.get(key) : undefined
      if (now) {
        shift = now.left - was.left
        break
      }
    }
    const ease = { duration: TURN_MS, easing: 'cubic-bezier(0.45, 0, 0.15, 1)' } as const
    const moving: Animation[] = []
    for (const el of news) {
      const now = after.get(el.dataset.piece!)!
      const was = staying.has(el.dataset.piece!) ? before.get(el.dataset.piece!) : undefined
      if (was) {
        // It stays: from where and how large it stood, feet on the edge throughout.
        el.style.transformOrigin = '0 100%'
        moving.push(el.animate([
          { transform: `translateX(${was.left - now.left}px) scale(${was.width / now.width})` },
          { transform: 'none' },
        ], ease))
      } else {
        moving.push(el.animate([
          { transform: `translateX(${-shift}px)`, opacity: 0 },
          { transform: 'none', opacity: 1 },
        ], ease))
      }
    }
    for (const ghost of ghosts) {
      moving.push(ghost.animate([
        { transform: 'none', opacity: 1 },
        { transform: `translateX(${shift}px)`, opacity: 0 },
      ], { ...ease, fill: 'forwards' }))
    }
    if (Math.abs(nowTall - wasTall) > 0.5) {
      moving.push(shelf.animate([{ height: `${wasTall}px` }, { height: `${nowTall}px` }], ease))
    }
    turnTimer.current = window.setTimeout(() => {
      turnTimer.current = null
      moving.forEach(one => one.cancel())
      ghosts.forEach(ghost => ghost.remove())
      news.forEach(el => {
        el.style.transformOrigin = ''
      })
      section.classList.remove('is-turning')
      turningRef.current = false
    }, TURN_MS + 30)
  }
  useEffect(() => () => {
    if (turnTimer.current != null) window.clearTimeout(turnTimer.current)
  }, [])
  /** The shelf tool under the pointer: its shelf, and what it does. */
  const [tool, setTool] = useState<{ row: string; label: string } | null>(null)
  /** Option is down on a thing in the hand: it is being copied. */
  const [copying, setCopying] = useState(false)
  /** The windows that are open, oldest first. Each stays until it is closed. */
  const [opened, setOpened] = useState<{ thing: ShelvesThing; cascade: number }[]>([])
  const openings = useRef(0)
  const open = (thing: ShelvesThing) => {
    // Already open: its window comes to the front. It is not opened twice.
    if (opened.some(one => one.thing.id === thing.id)) return bringOldeWindowFront(thingWindowId(thing.id))
    const cascade = openings.current++ % 7
    setOpened(now => [...now, { thing, cascade }])
  }
  const [held, setHeld] = useState<{ key: string; phase: 'drag' | 'drop' } | null>(null)
  const [note, setNote] = useState('')
  /** The shelf in the hand, by its grip. */
  const [rowHeld, setRowHeld] = useState<string | null>(null)
  const rowDragRef = useRef<RowDrag | null>(null)
  const endRowDragRef = useRef<((commit: boolean) => void) | null>(null)
  const rowBeforeRef = useRef<Map<string, number> | null>(null)
  /** Which of the two drop places the held piece is over, to light it. */
  const [over, setOver] = useState<'bin' | 'new' | null>(null)
  const binRef = useRef<HTMLDivElement>(null)
  const newRef = useRef<HTMLDivElement>(null)

  const wallRef = useRef<HTMLElement>(null)
  const dragRef = useRef<Drag | null>(null)
  const endDragRef = useRef<((commit: boolean) => void) | null>(null)
  const rowsRef = useRef(rows)
  rowsRef.current = rows
  /** Things in the bin: off this page, not deleted. */
  const binnedRef = useRef(initialBinned)
  /** The page as it was before each change, newest last; and what was undone. */
  const pastRef = useRef<{ rows: ShelvesRow[]; binned: number[] }[]>([])
  const aheadRef = useRef<{ rows: ShelvesRow[]; binned: number[] }[]>([])
  const rootRef = useRef<HTMLDivElement>(null)
  /** The bar down the side. The corner menu caps it, so the site is told how wide it is. */
  const headRef = useRef<HTMLDivElement>(null)
  /** Whether the bar's words are open as a card. */
  const [carded, setCarded] = useState(false)
  /** How this page is laid out: on shelves, or, on the grid page, everything in one plain grid. */
  const view = layout.grid ? 'grid' : 'shelves'
  /** In the grid, the one kind shown, if the rest are filtered away. */
  const [gridKind, setGridKind] = useState<ShelvesKind | null>(null)
  useEffect(() => {
    const head = headRef.current
    const site = head?.closest<HTMLElement>('.olde')
    if (!head || !site) return
    // Its width is its type's, with the room each side, and never under
    // its least. The face is sized from this number, so the face is left
    // out of the sum: counted in, the bar could only ever grow.
    const tell = () => {
      const text = head.querySelector<HTMLElement>('.shelves-head-text')
      const style = getComputedStyle(head)
      const room = parseFloat(style.paddingLeft) + parseFloat(style.paddingRight)
      const least = parseFloat(style.minWidth) || 0
      const wide = Math.max(least, (text?.getBoundingClientRect().width ?? 0) + room)
      site.style.setProperty('--sv-spine', `${Math.round(wide)}px`)
    }
    tell()
    const watch = new ResizeObserver(tell)
    watch.observe(head)
    const text = head.querySelector('.shelves-head-text')
    if (text) watch.observe(text)
    window.addEventListener('resize', tell)
    return () => {
      watch.disconnect()
      window.removeEventListener('resize', tell)
      site.style.removeProperty('--sv-spine')
    }
  }, [])
  // Waiting: the arrivals that are not on a shelf right now. One being
  // carried to a shelf is on that shelf; undo sends it back here.
  const stood = new Set(rows.flatMap(row => row.pieces.flatMap(piece => (piece.type === 'thing' ? [piece.thing.id] : []))))
  const waiting: Extract<ShelvesPiece, { type: 'thing' }>[] = arrivals
    .map(thing => ({ key: `thing-${thing.id}`, type: 'thing' as const, thing }))
    .filter(piece => !stood.has(piece.thing.id) && !binnedRef.current.includes(piece.thing.id))
  const arrivalsRef = useRef(arrivals)
  arrivalsRef.current = arrivals
  /** The piece in the hand: off a shelf, or out of the waiting place. */
  const pieceOf = (drag: Drag): ShelvesPiece | undefined => {
    const onShelf = drag.origin.flatMap(row => row.pieces).find(piece => piece.key === drag.key)
    if (onShelf) return onShelf
    const thing = arrivalsRef.current.find(one => `thing-${one.id}` === drag.key)
    return thing ? { key: drag.key, type: 'thing', thing } : undefined
  }
  const slotsRef = useRef<Slot[]>([])
  const shelfSlotsRef = useRef<Slot[]>([])
  const beforeRef = useRef<Map<string, DOMRect> | null>(null)
  const slidesRef = useRef<Animation[]>([])
  const made = useRef(0)
  const fresh = (kind: string) => `${kind}-new-${(made.current += 1)}`

  useEffect(() => {
    // A reload must not pull a piece out of the hand.
    if (dragRef.current || rowDragRef.current) return
    setRows(initial)
    binnedRef.current = initialBinned
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initial])

  useEffect(() => () => {
    endDragRef.current?.(false)
    endRowDragRef.current?.(false)
  }, [])

  // A word in the top line (a full shelf, something binned or undone)
  // is said once and then goes.
  useEffect(() => {
    if (!note) return
    const timer = window.setTimeout(() => setNote(''), 4000)
    return () => window.clearTimeout(timer)
  }, [note])

  /* ---------- saving ---------- */

  const save = async (next: ShelvesRow[]) => {
    try {
      const res = await fetch('/api/shelves/order', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ shelves: savedOf(next), binned: binnedRef.current }),
      })
      // A save that works says nothing. Only one that fails is worth a word.
      setNote(res.ok ? '' : 'Not saved')
      return res.ok
    } catch {
      setNote('Not saved')
      return false
    }
  }

  /** Remember the page as it stood (`was`), so the change about to be made can be taken back. */
  const remember = (was: ShelvesRow[]) => {
    pastRef.current = [...pastRef.current.slice(-99), { rows: was, binned: binnedRef.current }]
    aheadRef.current = []
  }

  /** Every change goes through here: remembered, shown, saved. */
  const change = (given: ShelvesRow[], binned: number[] = binnedRef.current) => {
    const next = closedUp(given)
    remember(rowsRef.current)
    binnedRef.current = binned
    rowsRef.current = next
    setRows(next)
    return save(next)
  }

  /** ⌘Z and ⇧⌘Z: step back to the page as it was, or forward again. */
  const step = (from: typeof pastRef, to: typeof pastRef, word: string) => {
    if (dragRef.current || rowDragRef.current) return
    const then = from.current[from.current.length - 1]
    if (!then) return
    from.current = from.current.slice(0, -1)
    to.current = [...to.current, { rows: rowsRef.current, binned: binnedRef.current }]
    binnedRef.current = then.binned
    rowsRef.current = then.rows
    setRows(then.rows)
    void save(then.rows).then(ok => {
      if (ok) setNote(word)
    })
  }
  const stepRef = useRef(step)
  stepRef.current = step

  useEffect(() => {
    if (!canArrange) return
    const onKey = (event: KeyboardEvent) => {
      if (event.key.toLowerCase() !== 'z' || !(event.metaKey || event.ctrlKey) || event.altKey) return
      // In a title, ⌘Z belongs to the typing.
      if (event.target instanceof HTMLElement && event.target.closest('input, textarea, [contenteditable]')) return
      event.preventDefault()
      if (event.shiftKey) stepRef.current(aheadRef, pastRef, 'Redone')
      else stepRef.current(pastRef, aheadRef, 'Undone')
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [canArrange])

  const emptyRow = (): ShelvesRow => ({ key: fresh('row'), title: '', pieces: [] })


  /**
   * A hung picture's size and height, set by its two handles. The shelf
   * follows as a handle is dragged; letting go keeps it.
   */
  const lookFrom = useRef<ShelvesRow[] | null>(null)
  const setLook = (pieceKey: string, look: ShelvesLook) => {
    if (!lookFrom.current) lookFrom.current = rowsRef.current
    const next = rowsRef.current.map(row => (
      row.pieces.some(piece => piece.key === pieceKey)
        ? { ...row, pieces: row.pieces.map(piece => (piece.key === pieceKey && piece.type === 'thing' ? { ...piece, look } : piece)) }
        : row
    ))
    rowsRef.current = next
    setRows(next)
  }
  /** A space's width, set by dragging its edge. Kept the same way, by `keepLook`. */
  const setWide = (pieceKey: string, wide: number) => {
    if (!lookFrom.current) lookFrom.current = rowsRef.current
    const next = rowsRef.current.map(row => (
      row.pieces.some(piece => piece.key === pieceKey)
        ? { ...row, pieces: row.pieces.map(piece => (piece.key === pieceKey && piece.type === SHELVES_SPACE ? { ...piece, wide } : piece)) }
        : row
    ))
    rowsRef.current = next
    setRows(next)
  }
  /** Press a space's edge and drag: right is wider, left is narrower. */
  const onEdgeDown = (event: ReactPointerEvent<HTMLElement>, pieceKey: string, from: number) => {
    const el = event.currentTarget.closest<HTMLElement>('.shelves-gap')
    if (!el) return
    event.preventDefault()
    event.stopPropagation()
    const x = event.clientX
    // A space is 0.8 of a shelf height tall, whatever its width.
    const tall = el.getBoundingClientRect().height / SHELVES_WIDE
    const onMove = (move: PointerEvent) => {
      move.preventDefault()
      // The shelf is centred, so its edge moves half as far as the space grows.
      const wide = from + ((move.clientX - x) * 2) / tall
      setWide(pieceKey, Math.max(SHELVES_WIDE_RANGE[0], Math.min(SHELVES_WIDE_RANGE[1], wide)))
    }
    const onUp = () => {
      window.removeEventListener('pointermove', onMove)
      window.removeEventListener('pointerup', onUp)
      window.removeEventListener('pointercancel', onUp)
      document.documentElement.classList.remove('is-shelf-sizing')
      keepLook()
    }
    document.documentElement.classList.add('is-shelf-sizing')
    window.addEventListener('pointermove', onMove, { passive: false })
    window.addEventListener('pointerup', onUp)
    window.addEventListener('pointercancel', onUp)
  }
  const keepLook = () => {
    const was = lookFrom.current
    lookFrom.current = null
    if (!was || was === rowsRef.current) return
    remember(was)
    void save(rowsRef.current)
  }

  /** A new shelf under the one at `after`, or at the top of the page. */
  const addRow = (after: number) => {
    const next = rowsRef.current.slice()
    next.splice(after + 1, 0, emptyRow())
    change(next)
    if (after < 0) window.scrollTo({ top: 0, behavior: 'smooth' })
  }

  /**
   * What was let go over the bin. A space just goes. A thing is taken
   * off this page and listed in the bin; its post is not deleted, so
   * ⌘Z brings it straight back. A space is left where it stood.
   */
  const bin = (drag: Drag) => {
    const moved = pieceOf(drag)
    if (!moved) return
    const without = drag.origin.map(row => ({
      ...row,
      pieces: row.pieces.flatMap(piece => (
        piece.key !== drag.key ? [piece] : moved.type === 'thing' ? [drag.left] : []
      )),
    }))
    if (moved.type !== 'thing') return void change(without)
    // One of several copies: only this one goes. The thing itself stays on the page.
    const id = moved.thing.id
    if (without.some(row => row.pieces.some(piece => piece.type === 'thing' && piece.thing.id === id))) {
      return void change(without).then(ok => {
        if (ok) setNote('Copy removed')
      })
    }
    void change(without, [...binnedRef.current, moved.thing.id]).then(ok => {
      if (ok) setNote('Binned. ⌘Z brings it back')
    })
  }

  /* ---------- dragging ---------- */

  const els = () => Array.from(wallRef.current?.querySelectorAll<HTMLElement>('[data-piece]') ?? [])
  const elOf = (key: string) => (
    rootRef.current?.querySelector<HTMLElement>(`[data-piece="${CSS.escape(key)}"]`) ?? null
  )
  const pageRect = (key: string, rect: DOMRect): Slot => ({
    key,
    left: rect.left + window.scrollX,
    top: rect.top + window.scrollY,
    right: rect.right + window.scrollX,
    bottom: rect.bottom + window.scrollY,
  })

  /** Keep the held piece under the pointer, wherever its own place now is. */
  const placeHeld = () => {
    const drag = dragRef.current
    if (!drag?.active) return
    const el = elOf(drag.key)
    if (!el) return
    el.style.transform = ''
    const rect = el.getBoundingClientRect()
    el.style.transform = `translate(${drag.x - drag.grabX - rect.left}px, ${drag.y - drag.grabY - rect.top}px)`
  }

  // After each change: read where everything landed, then slide the
  // pieces that moved there from where they were.
  useLayoutEffect(() => {
    const drag = dragRef.current
    if (!drag?.active) return
    for (const slide of slidesRef.current) slide.cancel()
    slidesRef.current = []
    const mine = elOf(drag.key)
    if (mine) mine.style.transform = ''
    const before = beforeRef.current
    beforeRef.current = null
    slotsRef.current = els().map(el => {
      const rect = el.getBoundingClientRect()
      const key = el.dataset.piece!
      const was = key === drag.key ? null : before?.get(key)
      if (was) {
        const dx = was.left - rect.left
        const dy = was.top - rect.top
        if (dx || dy) {
          slidesRef.current.push(el.animate(
            [{ transform: `translate(${dx}px, ${dy}px)` }, { transform: 'none' }],
            settle(),
          ))
        }
      }
      return pageRect(key, rect)
    })
    shelfSlotsRef.current = Array.from(wallRef.current?.querySelectorAll<HTMLElement>('[data-row]') ?? [])
      .map(el => pageRect(el.dataset.row!, el.getBoundingClientRect()))
    placeHeld()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rows, held])

  /**
   * Follow the pointer, and work out where the held piece would land.
   *
   * A thing leaves a space where it stood, so nothing closes up behind
   * it. Over a space, it takes that space. Over anything else it goes in
   * beside it (before or after, by which half the pointer is on). Over a
   * shelf but past its pieces, it goes on that end of the shelf. A space
   * that is itself being moved leaves nothing behind: it just goes.
   */
  const track = () => {
    const drag = dragRef.current
    if (!drag?.active) return
    placeHeld()
    const px = drag.x + window.scrollX
    const py = drag.y + window.scrollY
    const place = (now: Drag['over']) => {
      if (drag.over === now) return
      drag.over = now
      setOver(now)
    }
    // The bin is asked first, every time, before anything can return
    // early: where the piece is let go must never be out of date. It is
    // a quarter disc in the corner, and only the disc counts, so a shelf
    // that runs near the corner is still a shelf.
    const reach = binRef.current?.offsetWidth ?? 0
    if (Math.hypot(window.innerWidth - drag.x, window.innerHeight - drag.y) < reach) return place('bin')
    if (drag.over === 'bin') place(null)
    if (drag.swapped && Math.hypot(px - drag.swapX, py - drag.swapY) < SWAP_TRAVEL_PX) return
    const inside = (place: Slot) => px >= place.left && px < place.right && py >= place.top && py < place.bottom
    const under = (el: HTMLElement | null) => {
      const rect = el?.getBoundingClientRect()
      return Boolean(rect && drag.x >= rect.left && drag.x < rect.right && drag.y >= rect.top && drag.y < rect.bottom)
    }
    const slot = slotsRef.current.find(inside)
    const shelf = slot ? null : shelfSlotsRef.current.find(inside)
    const beyond = !slot && !shelf && under(newRef.current)
    place(beyond || shelf?.key === drag.spare ? 'new' : null)
    if (slot?.key === drag.key) return
    if (!slot && !shelf && !beyond) return
    // Still on the shelf that was made for it: nothing to work out.
    if (shelf?.key === drag.spare) return

    const moved = pieceOf(drag)
    if (!moved) return
    // What stays where a thing stood: a space, or, with option down, a copy of it.
    const stays: ShelvesPiece | null = moved.type !== 'thing'
      ? null
      : drag.alt
        ? { ...moved, key: drag.copyKey }
        : drag.left
    let next: ShelvesRow[]
    let full = false
    /**
     * A shelf holds so many. One over, the space the piece left behind
     * goes first, so a full shelf can still be put in a new order. If
     * that is not enough the shelf is full, and the piece goes home.
     */
    const fit = (row: ShelvesRow) => {
      if (row.pieces.length <= SHELVES_SHELF_MAX) return
      const spare = row.pieces.findIndex(piece => piece.key === drag.left.key)
      if (spare >= 0) row.pieces.splice(spare, 1)
      // A shelf that was already over may be put in order, not added to.
      const was = drag.origin.find(old => old.key === row.key)?.pieces.length ?? 0
      if (row.pieces.length > Math.max(SHELVES_SHELF_MAX, was)) full = true
    }
    /**
     * A shelf shows one face at a time. The piece in the hand must land
     * on the face that shows, or it would vanish from under the pointer:
     * if its place fell on another face, it takes the last place on this
     * one, and whatever stood there moves on to the next.
     */
    const inView = (row: ShelvesRow) => {
      const start = startOf(row)
      const at = row.pieces.findIndex(piece => piece.key === moved.key)
      if (at < 0 || (at >= start && at < start + SHELVES_FACE)) return
      row.pieces.splice(at, 1)
      row.pieces.splice(Math.min(start + SHELVES_FACE - 1, row.pieces.length), 0, moved)
    }
    if (slot?.key === drag.left.key || slot?.key === drag.copyKey) {
      // Back over the place it left: as it was.
      next = drag.origin
    } else {
      // Every shelf with the held piece taken out, its space standing in for a thing.
      next = drag.origin.map(row => ({
        ...row,
        pieces: row.pieces.flatMap(piece => (piece.key !== drag.key ? [piece] : stays ? [stays] : [])),
      }))
      if (beyond) {
        // Carried into the emptiness under the last shelf: a shelf of its own.
        next.push({ key: drag.spare, title: '', pieces: [moved] })
      } else if (slot) {
        const row = next.find(candidate => candidate.pieces.some(piece => piece.key === slot.key))
        if (!row) return
        const at = row.pieces.findIndex(piece => piece.key === slot.key)
        if (moved.type === 'thing' && row.pieces[at].type === SHELVES_SPACE) {
          row.pieces[at] = moved
        } else {
          row.pieces.splice(px >= (slot.left + slot.right) / 2 ? at + 1 : at, 0, moved)
          fit(row)
          inView(row)
        }
      } else {
        const row = next.find(candidate => candidate.key === shelf!.key)
        if (!row) return
        // Which end of the face that shows the pointer is past.
        const start = startOf(row)
        const lead = row.pieces[start]
        const first = lead ? slotsRef.current.find(place => place.key === lead.key) : null
        if (first && px < first.left) row.pieces.splice(start, 0, moved)
        else row.pieces.splice(Math.min(start + SHELVES_FACE, row.pieces.length), 0, moved)
        fit(row)
        inView(row)
      }
    }
    if (full) {
      next = drag.origin
      setNote(`A shelf holds ${SHELVES_SHELF_MAX}`)
    }
    if (keysOf(next) === keysOf(rowsRef.current)) return

    beforeRef.current = new Map(els().flatMap(el => {
      const key = el.dataset.piece!
      return key === drag.key ? [] : [[key, el.getBoundingClientRect()] as [string, DOMRect]]
    }))
    drag.swapped = true
    drag.swapX = px
    drag.swapY = py
    rowsRef.current = next
    setRows(next)
  }

  const onPointerDown = (event: ReactPointerEvent<HTMLElement>) => {
    if (!canArrange || dragRef.current || rowDragRef.current) return
    const touch = event.pointerType !== 'mouse'
    if (!touch && event.button !== 0) return
    const target = event.target
    if (!(target instanceof Element) || target.closest('button, input')) return
    const el = target.closest<HTMLElement>('[data-piece]')
    if (!el || !rootRef.current?.contains(el)) return
    const key = el.dataset.piece!
    const rect = el.getBoundingClientRect()
    const drag: Drag = {
      key,
      pointerId: event.pointerId,
      touch,
      startX: event.clientX,
      startY: event.clientY,
      x: event.clientX,
      y: event.clientY,
      grabX: event.clientX - rect.left,
      grabY: event.clientY - rect.top,
      active: false,
      swapped: false,
      swapX: 0,
      swapY: 0,
      origin: rowsRef.current,
      left: { key: fresh(`${SHELVES_SPACE}-left`), type: SHELVES_SPACE },
      alt: event.altKey,
      copyKey: fresh(`${key}~copy`),
      spare: fresh('row'),
      over: null,
      timer: null,
      frame: null,
    }
    dragRef.current = drag

    // Near the top or bottom of the window the page scrolls under the piece.
    const tick = () => {
      if (dragRef.current !== drag) return
      let dy = 0
      if (drag.y < SCROLL_EDGE_PX) dy = -Math.ceil((SCROLL_EDGE_PX - drag.y) / 5)
      else if (drag.y > window.innerHeight - SCROLL_EDGE_PX) {
        dy = Math.ceil((drag.y - (window.innerHeight - SCROLL_EDGE_PX)) / 5)
      }
      if (dy) {
        window.scrollBy({ top: Math.max(-18, Math.min(18, dy)), behavior: 'instant' as ScrollBehavior })
        track()
      }
      drag.frame = window.requestAnimationFrame(tick)
    }

    const lift = () => {
      drag.timer = null
      drag.active = true
      document.documentElement.classList.add('is-shelf-dragging')
      setHeld({ key, phase: 'drag' })
      setCopying(drag.alt && drag.origin.some(row => row.pieces.some(piece => piece.key === key && piece.type === 'thing')))
      drag.frame = window.requestAnimationFrame(tick)
    }

    // Option, pressed or let go at any point, turns the move into a copy and back.
    const setAlt = (on: boolean) => {
      if (drag.alt === on) return
      drag.alt = on
      drag.swapped = false
      if (!drag.active) return
      setCopying(on && drag.origin.some(row => row.pieces.some(piece => piece.key === key && piece.type === 'thing')))
      track()
    }
    const onAlt = (press: KeyboardEvent) => {
      if (press.key === 'Alt') setAlt(press.type === 'keydown')
    }
    const onMove = (move: PointerEvent) => {
      if (move.pointerId !== drag.pointerId) return
      drag.x = move.clientX
      drag.y = move.clientY
      setAlt(move.altKey)
      if (!drag.active) {
        const far = Math.hypot(drag.x - drag.startX, drag.y - drag.startY)
        // A finger that travels before the hold is up is scrolling the page.
        if (drag.touch) {
          if (far > HOLD_SLOP_PX) end(false)
          return
        }
        if (far >= DRAG_START_PX) lift()
        return
      }
      move.preventDefault()
      track()
    }
    const onUp = (up: PointerEvent) => {
      if (up.pointerId === drag.pointerId) end(up.type === 'pointerup')
    }
    const onTouchMove = (move: TouchEvent) => {
      if (drag.active) move.preventDefault()
    }
    const onScroll = () => track()
    const onKey = (press: KeyboardEvent) => {
      if (press.key === 'Escape') end(false)
    }

    const end = (commit: boolean) => {
      if (dragRef.current !== drag) return
      dragRef.current = null
      endDragRef.current = null
      if (drag.timer != null) window.clearTimeout(drag.timer)
      if (drag.frame != null) window.cancelAnimationFrame(drag.frame)
      window.removeEventListener('pointermove', onMove)
      window.removeEventListener('pointerup', onUp)
      window.removeEventListener('pointercancel', onUp)
      window.removeEventListener('touchmove', onTouchMove)
      window.removeEventListener('scroll', onScroll)
      window.removeEventListener('keydown', onKey)
      window.removeEventListener('keydown', onAlt)
      window.removeEventListener('keyup', onAlt)
      if (!drag.active) return
      document.documentElement.classList.remove('is-shelf-dragging')
      setCopying(false)

      // The click that ends a drag must not count as a press on the piece.
      const swallow = (click: MouseEvent) => {
        click.preventDefault()
        click.stopPropagation()
      }
      window.addEventListener('click', swallow, { capture: true, once: true })
      window.setTimeout(() => window.removeEventListener('click', swallow, true), 250)

      setOver(null)
      const binned = commit && drag.over === 'bin'
      const next = rowsRef.current
      if ((!commit || binned) && next !== drag.origin) {
        rowsRef.current = drag.origin
        setRows(drag.origin)
      }
      if (binned) {
        setHeld(null)
        const el = elOf(key)
        if (el) el.style.transform = ''
        bin(drag)
        return
      }
      // Set the piece down: glide from the pointer into its place.
      const el = elOf(key)
      const from = el?.style.transform
      const done = () => setHeld(now => (now?.key === key && now.phase === 'drop' ? null : now))
      if (el && from) {
        el.style.transform = ''
        setHeld({ key, phase: 'drop' })
        const glide = el.animate([{ transform: from }, { transform: 'none' }], settle())
        glide.onfinish = done
        glide.oncancel = done
        window.setTimeout(done, 400)
      } else {
        setHeld(null)
      }
      if (commit && keysOf(next) !== keysOf(drag.origin)) {
        remember(drag.origin)
        // The space it left closes up.
        const tidy = closedUp(next)
        rowsRef.current = tidy
        setRows(tidy)
        void save(tidy)
      }
    }
    endDragRef.current = end

    window.addEventListener('pointermove', onMove, { passive: false })
    window.addEventListener('pointerup', onUp)
    window.addEventListener('pointercancel', onUp)
    window.addEventListener('touchmove', onTouchMove, { passive: false })
    window.addEventListener('scroll', onScroll, { passive: true })
    window.addEventListener('keydown', onKey)
    window.addEventListener('keydown', onAlt)
    window.addEventListener('keyup', onAlt)
    if (touch) drag.timer = window.setTimeout(lift, HOLD_MS)
  }

  /* ---------- moving a whole shelf ---------- */

  const rowEl = (key: string) => (
    wallRef.current?.querySelector<HTMLElement>(`[data-row="${CSS.escape(key)}"]`) ?? null
  )

  /** Keep the held shelf under the pointer, wherever its own place now is. */
  const placeRow = () => {
    const drag = rowDragRef.current
    const el = drag ? rowEl(drag.key) : null
    if (!drag || !el) return
    el.style.transform = ''
    const natural = el.getBoundingClientRect().top + window.scrollY
    const dy = drag.y + window.scrollY - drag.startY
    el.style.transform = `translateY(${drag.top + dy - natural}px)`
  }

  // After the shelves change order: slide the others to where they now are.
  useLayoutEffect(() => {
    const drag = rowDragRef.current
    if (!drag) return
    const before = rowBeforeRef.current
    rowBeforeRef.current = null
    if (before) {
      for (const el of Array.from(wallRef.current?.querySelectorAll<HTMLElement>('[data-row]') ?? [])) {
        const key = el.dataset.row!
        const was = before.get(key)
        if (key === drag.key || was == null) continue
        const dy = was - el.getBoundingClientRect().top
        if (dy) el.animate([{ transform: `translateY(${dy}px)` }, { transform: 'none' }], settle())
      }
    }
    placeRow()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rows, rowHeld])

  /**
   * The grip in a shelf's title line: press it and the whole shelf comes
   * away, title and all, to be set down above or below the others.
   */
  const onGripDown = (event: ReactPointerEvent<HTMLElement>, key: string) => {
    if (!canArrange || dragRef.current || rowDragRef.current) return
    if (event.pointerType === 'mouse' && event.button !== 0) return
    const el = rowEl(key)
    const origin = rowsRef.current
    const from = origin.findIndex(row => row.key === key)
    if (!el || from < 0) return
    event.preventDefault()
    event.stopPropagation()
    const drag: RowDrag = {
      key,
      pointerId: event.pointerId,
      startY: event.clientY + window.scrollY,
      y: event.clientY,
      origin,
      from,
      at: from,
      top: el.getBoundingClientRect().top + window.scrollY,
      height: el.offsetHeight,
      mids: [],
      frame: null,
    }
    // Where each other shelf's middle is once this one is lifted out.
    const all = Array.from(wallRef.current?.querySelectorAll<HTMLElement>('[data-row]') ?? [])
    let below = false
    for (const other of all) {
      if (other === el) {
        below = true
        continue
      }
      const box = other.getBoundingClientRect()
      drag.mids.push(box.top + window.scrollY + box.height / 2 - (below ? drag.height : 0))
    }
    rowDragRef.current = drag
    setRowHeld(key)
    setPointed(null)
    setTool(null)
    document.documentElement.classList.add('is-shelf-dragging')

    const follow = () => {
      const dy = drag.y + window.scrollY - drag.startY
      // It goes below every shelf whose middle its own middle has passed.
      const middle = drag.top + dy + drag.height / 2
      const at = drag.mids.filter(mid => mid < middle).length
      if (at === drag.at) return placeRow()
      drag.at = at
      rowBeforeRef.current = new Map(
        Array.from(wallRef.current?.querySelectorAll<HTMLElement>('[data-row]') ?? [])
          .map(row => [row.dataset.row!, row.getBoundingClientRect().top] as [string, number]),
      )
      const next = origin.filter(row => row.key !== key)
      next.splice(at, 0, origin[from])
      rowsRef.current = next
      setRows(next)
    }
    const tick = () => {
      if (rowDragRef.current !== drag) return
      let dy = 0
      if (drag.y < SCROLL_EDGE_PX) dy = -Math.ceil((SCROLL_EDGE_PX - drag.y) / 5)
      else if (drag.y > window.innerHeight - SCROLL_EDGE_PX) {
        dy = Math.ceil((drag.y - (window.innerHeight - SCROLL_EDGE_PX)) / 5)
      }
      if (dy) {
        window.scrollBy({ top: Math.max(-18, Math.min(18, dy)), behavior: 'instant' as ScrollBehavior })
        follow()
      }
      drag.frame = window.requestAnimationFrame(tick)
    }
    drag.frame = window.requestAnimationFrame(tick)

    const onMove = (move: PointerEvent) => {
      if (move.pointerId !== drag.pointerId) return
      move.preventDefault()
      drag.y = move.clientY
      follow()
    }
    const onUp = (up: PointerEvent) => {
      if (up.pointerId === drag.pointerId) end(up.type === 'pointerup')
    }
    const onTouchMove = (move: TouchEvent) => move.preventDefault()
    const onScroll = () => follow()
    const onKey = (press: KeyboardEvent) => {
      if (press.key === 'Escape') end(false)
    }
    const end = (commit: boolean) => {
      if (rowDragRef.current !== drag) return
      const held = rowEl(key)
      const from = held?.style.transform
      const top = held?.getBoundingClientRect().top ?? 0
      rowDragRef.current = null
      endRowDragRef.current = null
      if (drag.frame != null) window.cancelAnimationFrame(drag.frame)
      window.removeEventListener('pointermove', onMove)
      window.removeEventListener('pointerup', onUp)
      window.removeEventListener('pointercancel', onUp)
      window.removeEventListener('touchmove', onTouchMove)
      window.removeEventListener('scroll', onScroll)
      window.removeEventListener('keydown', onKey)
      document.documentElement.classList.remove('is-shelf-dragging')
      const next = rowsRef.current
      if (!commit && next !== origin) {
        rowsRef.current = origin
        setRows(origin)
      }
      if (held) {
        held.style.transform = ''
        // Glide down from where it was let go. Put back, it may have further to go.
        if (commit && from) held.animate([{ transform: from }, { transform: 'none' }], settle())
        else if (!commit) {
          window.requestAnimationFrame(() => {
            const now = rowEl(key)
            if (!now) return
            const dy = top - now.getBoundingClientRect().top
            if (dy) now.animate([{ transform: `translateY(${dy}px)` }, { transform: 'none' }], settle())
          })
        }
      }
      window.setTimeout(() => setRowHeld(now => (now === key ? null : now)), 200)
      if (commit && drag.at !== drag.from) {
        remember(origin)
        void save(next)
      }
    }
    endRowDragRef.current = end

    window.addEventListener('pointermove', onMove, { passive: false })
    window.addEventListener('pointerup', onUp)
    window.addEventListener('pointercancel', onUp)
    window.addEventListener('touchmove', onTouchMove, { passive: false })
    window.addEventListener('scroll', onScroll, { passive: true })
    window.addEventListener('keydown', onKey)
  }

  /* ---------- drawing ---------- */

  /** What the page says of itself: a bar down the left of the window, a face at its top. */
  /** What stands on the page, counted for the card: a thing copied onto two shelves is one thing. */
  const cardStats = () => {
    const seen = new Map<number, ShelvesThing>()
    for (const row of rows) {
      for (const piece of row.pieces) if (piece.type === 'thing') seen.set(piece.thing.id, piece.thing)
    }
    const count = (of: (thing: ShelvesThing) => string | null) => {
      const tally = new Map<string, number>()
      for (const thing of seen.values()) {
        const key = of(thing)
        if (key) tally.set(key, (tally.get(key) ?? 0) + 1)
      }
      return [...tally].sort((a, b) => b[1] - a[1])
    }
    const many = (n: number, one: string, more: string) => `${n} ${n === 1 ? one : more}`
    const KIND: Record<string, [string, string]> = {
      amazon: ['book', 'books'], music: ['album', 'albums'], video: ['video', 'videos'], art: ['picture', 'pictures'],
    }
    const members = new Set([...seen.values()].map(thing => thing.owner.handle)).size
    return [
      [
        ...(name ? [] : [many(members, 'member', 'members')]),
        many(rows.filter(row => row.pieces.some(piece => piece.type === 'thing')).length, 'shelf', 'shelves'),
        many(seen.size, 'thing', 'things'),
      ],
      count(thing => thing.kind).map(([kind, n]) => many(n, ...(KIND[kind] ?? [kind, kind]))),
      // "Listen on Spotify" names where it came from.
      count(thing => /\bon\s+(.+)$/i.exec(thing.openLabel)?.[1]?.trim() ?? null).map(([where, n]) => `${where} ${n}`),
    ].filter(line => line.length)
  }
  /** On the grid page, how the things under the head are shown: loose in a grid, or on their shelves. */
  // Grid or list. The shelves are still drawn if this is set to them, but nothing sets it for now.
  const [gridMode, setGridMode] = useState<'grid' | 'groups' | 'index' | 'cards' | 'cards2' | 'shelves' | 'list'>('grid')
  /** On the grid page, the one shelf shown, if its title was pressed. */
  const [gridShelf, setGridShelf] = useState<string | null>(null)
  /** In the index, the thing the pointer is on, as a cover or as a line: its other half answers. */
  const [indexHot, setIndexHot] = useState<number | null>(null)
  /** The shelf whose picture is being made, to pass around. */
  const [sharing, setSharing] = useState<string | null>(null)
  /** The shelf whose picture has just been put on the pasteboard. */
  const [shared, setShared] = useState<string | null>(null)
  /**
   * Make a picture of a shelf as its index card, and put it straight on
   * the pasteboard, ready to paste. Where a page may not write pictures
   * there, it is downloaded instead.
   */
  const share = (shelf: { key: string; label: string; things: ShelvesThing[] }) => {
    if (sharing) return
    setSharing(shelf.key)
    setShared(null)
    const shape: Record<string, number> = { music: 1, video: 16 / 9, amazon: 0.66, art: 1 }
    const picture = fetch('/api/shelves/card', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        title: shelf.label,
        by: name ? window.location.pathname.split('/').filter(Boolean)[0] ?? '' : '',
        items: shelf.things.map(thing => {
          // The picture it settled on here, and its shape, where they are known.
          const settled = settledCover.get(thing.id)
          return {
            title: thing.title,
            creator: thing.creator,
            image: settled?.src ?? thing.image ?? thing.fallback ?? thing.last ?? null,
            ratio: thing.kind === 'amazon' ? settled?.ratio ?? shape.amazon : shape[thing.kind] ?? 1,
          }
        }),
      }),
    }).then(res => {
      if (!res.ok) throw new Error('card failed')
      return res.blob()
    })
    const done = (key: string | null) => {
      setSharing(null)
      setShared(key)
      if (key) window.setTimeout(() => setShared(now => (now === key ? null : now)), 2200)
    }
    const download = async () => {
      const blob = await picture
      const href = URL.createObjectURL(blob)
      const link = document.createElement('a')
      link.href = href
      link.download = `${shelf.label.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'shelf'}.png`
      link.click()
      window.setTimeout(() => URL.revokeObjectURL(href), 10_000)
    }
    // The pasteboard is written to in the press itself, with the picture as a promise: a browser that
    // only allows it during a press (Safari) would refuse it once the picture had been waited for.
    const copy = typeof ClipboardItem !== 'undefined' && navigator.clipboard?.write
      ? navigator.clipboard.write([new ClipboardItem({ 'image/png': picture })])
      : Promise.reject(new Error('no pasteboard'))
    copy
      .then(() => done(shelf.key))
      .catch(() => download().then(() => done(null)).catch(() => {
        setNote('Could not make the picture')
        done(null)
      }))
  }
  /** On their own page, in the list and by-shelf views, the shelf whose line to add into is open. */
  const [adding, setAdding] = useState<string | null>(null)
  /** A shelf's title bar: its name and count, and on their own page a plus at the far right that opens a line to add into. */
  const shelfBar = (shelf: { key: string; label: string; things: ShelvesThing[] }, count: number) => (
    <h2>
      <span>{shelf.label}<span className="shelves-plus">{count}</span></span>
      {/* Anyone can take a picture of a shelf away with them. */}
      <button
        type="button"
        className="shelves-list-share"
        aria-label={`Copy a picture of ${shelf.label}`}
        disabled={sharing === shelf.key}
        onClick={() => void share(shelf)}
      >
        {sharing === shelf.key ? 'Making…' : shared === shelf.key ? 'Copied' : 'Share'}
      </button>
      {canArrange ? (
        <button
          type="button"
          className="shelves-list-add"
          aria-label={`Add to ${shelf.label}`}
          aria-expanded={adding === shelf.key}
          onClick={() => setAdding(now => (now === shelf.key ? null : shelf.key))}
        >
          +
        </button>
      ) : null}
    </h2>
  )
  /** The line to add into, for the shelf it is open on. */
  const shelfAdder = (shelf: { key: string; label: string }) => (
    adding === shelf.key ? (
      <ShelvesAdder shelf={shelf.label} onAdded={() => router.refresh()} onClose={() => setAdding(null)} />
    ) : null
  )
  /** On their own page, the shelf whose title is being typed over, and what has been typed. */
  const [renaming, setRenaming] = useState<{ key: string; title: string } | null>(null)
  const pickShelf = (key: string) => {
    // Their own page: a second press on the shelf that is picked opens its title to be typed over.
    if (canArrange && gridShelf === key) {
      const row = rows.find(one => one.key === key)
      if (row) setRenaming({ key, title: row.title })
      return
    }
    setGridShelf(now => (now === key ? null : key))
    setGridKind(null)
  }
  /** Keep the new title, if it is one. The page is saved the way any arranging is. */
  const retitle = () => {
    if (!renaming) return
    const title = renaming.title.replace(/\s+/g, ' ').trim().slice(0, 80)
    const was = rows.find(row => row.key === renaming.key)?.title
    setRenaming(null)
    if (!title || title === was) return
    change(rows.map(row => (row.key === renaming.key ? { ...row, title } : row)))
  }
  /** The shelves that hold something, each with what the grid page calls it. */
  const gridShelves = rows
    .map(row => ({
      key: row.key,
      // Its title alone. On the front page the shelf itself, in the shelves view, is signed with its member.
      label: row.title,
      things: row.pieces.flatMap(piece => (piece.type === 'thing' ? [piece.thing] : [])),
    }))
    .filter(shelf => shelf.things.length && shelf.label)
  /** Everything on the page, once each, in the order the shelves hold it; or just the one shelf picked. */
  const everything = (() => {
    const seen = new Map<number, ShelvesThing>()
    const from = gridShelves.find(shelf => shelf.key === gridShelf)
    const things = from
      ? from.things
      : rows.flatMap(row => row.pieces.flatMap(piece => (piece.type === 'thing' ? [piece.thing] : [])))
    for (const thing of things) if (!seen.has(thing.id)) seen.set(thing.id, thing)
    return [...seen.values()]
  })()
  const GRID_KINDS: [ShelvesKind, string][] = [['amazon', 'Books'], ['music', 'Albums'], ['video', 'Videos'], ['art', 'Art']]
  const gridKinds = GRID_KINDS.filter(([kind]) => everything.some(thing => thing.kind === kind))
  /** On the shelves page, the line along the top: the way to the grid page. */
  const views = view === 'shelves' ? (
    <nav className="shelves-views" aria-label="View">
      <Link href={layout.shelves} className="is-on">Shelves</Link>
      <Link href={layout.gridded}>Grid</Link>
    </nav>
  ) : null
  /** On the grid page, the line just over the things: which kinds are shown. */
  const gridNav = (
    <nav className="shelves-views shelves-gridnav" aria-label="Kinds and view">
      {gridKinds.length > 1 ? (
        <span className="shelves-views-kinds">
          <button type="button" className={gridKind ? undefined : 'is-on'} onClick={() => setGridKind(null)}>
            All {everything.length}
          </button>
          {gridKinds.map(([kind, label]) => (
            <button
              key={kind}
              type="button"
              className={gridKind === kind ? 'is-on' : undefined}
              onClick={() => setGridKind(now => (now === kind ? null : kind))}
            >
              {label} {everything.filter(thing => thing.kind === kind).length}
            </button>
          ))}
        </span>
      ) : null}
      {/* Which way they are shown: covers in one grid, covers shelf by shelf, or names in a list. */}
      <span className="shelves-views-kinds">
        <button type="button" className={gridMode === 'grid' ? 'is-on' : undefined} onClick={() => setGridMode('grid')}>Grid</button>
        <button type="button" className={gridMode === 'groups' ? 'is-on' : undefined} onClick={() => setGridMode('groups')}>Shelves</button>
        <button type="button" className={gridMode === 'index' ? 'is-on' : undefined} onClick={() => setGridMode('index')}>Index</button>
        <button type="button" className={gridMode === 'cards' ? 'is-on' : undefined} onClick={() => setGridMode('cards')}>Cards</button>
        <button type="button" className={gridMode === 'cards2' ? 'is-on' : undefined} onClick={() => setGridMode('cards2')}>Cards 2</button>
        <button type="button" className={gridMode === 'list' ? 'is-on' : undefined} onClick={() => setGridMode('list')}>List</button>
      </span>
    </nav>
  )
  /**
   * The list: each shelf's title in the head's own type, then
   * everything on it in a table of boxes with hairlines between them,
   * each box a cover and its name and maker. Made to be passed around.
   */
  const listView = (
    <section className="shelves-list" aria-label="Everything, listed">
      {(gridShelf ? gridShelves.filter(shelf => shelf.key === gridShelf) : gridShelves).map(shelf => {
        const things = shelf.things.filter(thing => !gridKind || thing.kind === gridKind)
        return things.length ? (
          <div key={shelf.key} className="shelves-list-shelf">
            {shelfBar(shelf, things.length)}
            <ul>
              {things.map(thing => (
                <li key={thing.id}>
                  <button type="button" className={`is-${thing.kind}`} onClick={() => open(thing)}>
                    <span className="shelves-list-cover"><Cover thing={thing} /></span>
                    <span className="shelves-list-words">
                      <span className="shelves-list-title">{thing.title}</span>
                      {thing.creator ? <span className="shelves-list-by">{thing.creator}</span> : null}
                    </span>
                  </button>
                </li>
              ))}
              {/* The plus adds a line at the foot of the list, to type into. */}
              {shelfAdder(shelf)}
            </ul>
          </div>
        ) : null
      })}
    </section>
  )
  /** The grid: every thing in one run of tiles, from the top left. */
  /** One thing in a grid: its cover, and under the pointer its line of credits. */
  const gridTile = (thing: ShelvesThing) => (

        <div
          key={thing.id}
          className={`shelves-grid-thing is-${thing.kind}`}
          // In the right half of the window its line of credits runs leftward, so none of it is lost off the edge.
          data-hot={indexHot === thing.id ? '' : undefined}
          onPointerEnter={event => {
            const box = event.currentTarget.getBoundingClientRect()
            event.currentTarget.classList.toggle('is-right', box.left + box.width / 2 > window.innerWidth / 2)
            setIndexHot(thing.id)
          }}
          onPointerLeave={() => setIndexHot(now => (now === thing.id ? null : now))}
        >
          <button type="button" aria-label={thing.title} onClick={() => open(thing)}>
            <Cover thing={thing} />
          </button>
          {/* Under the pointer: what it is, then where it is from and whose, in one line in the gap beneath.
              The pointer can go down onto the line and along it: each part of it is a way somewhere. */}
          <span className="shelves-grid-meta">
            <button type="button" onClick={() => open(thing)}><b>{thing.title}</b></button>
            {thing.creator ? <span>{thing.creator}</span> : null}
            {/* "Listen on Spotify" names where it came from. */}
            <a href={thing.href} target="_blank" rel="noreferrer">{/\bon\s+(.+)$/i.exec(thing.openLabel)?.[1] ?? 'Open'}</a>
            <Link href={oldeProfilePath(thing.owner.handle)}>@{thing.owner.handle}</Link>
          </span>
        </div>
  )
  const gridView = (
    <section className="shelves-grid" aria-label="Everything">
      {everything.filter(thing => !gridKind || thing.kind === gridKind).map(gridTile)}
    </section>
  )
  /**
   * The index: shelf by shelf, each shelf's title as a black bar, then
   * its things as a row of covers and nothing else, then the same things
   * as a list of names and nothing else. As cards, each shelf is held to
   * a phone's width and they pack side by side, each as long as it needs.
   */
  /** Either of the two card views. */
  const asCards = gridMode === 'cards' || gridMode === 'cards2'
  const indexView = (
    <section className={`shelves-list shelves-groups shelves-index${asCards ? ` shelves-cards${gridMode === 'cards2' ? ' shelves-cards-top' : ''}` : ''}`} aria-label="Everything, by shelf, pictured and listed">
      {(gridShelf ? gridShelves.filter(shelf => shelf.key === gridShelf) : gridShelves).map(shelf => {
        const things = shelf.things.filter(thing => !gridKind || thing.kind === gridKind)
        return things.length ? (
          <div key={shelf.key} className="shelves-list-shelf">
            {shelfBar(shelf, things.length)}
            {/* A card keeps its shape: the line to add with stands above it, not in its list. */}
            {asCards && adding === shelf.key ? <ul>{shelfAdder(shelf)}</ul> : null}
            {/* A card's covers stand beside its names, not over them. */}
            {gridMode === 'cards' ? null : <div className="shelves-grid">{things.map(gridTile)}</div>}
            <ol>
              {things.map((thing, at) => (
                <li
                  key={thing.id}
                  data-hot={indexHot === thing.id ? '' : undefined}
                  onPointerEnter={() => setIndexHot(thing.id)}
                  onPointerLeave={() => setIndexHot(now => (now === thing.id ? null : now))}
                >
                  <button type="button" onClick={() => open(thing)}>
                    <span className="shelves-index-n">{at + 1}.</span>
                    {gridMode === 'cards' ? <span className="shelves-list-cover"><Cover thing={thing} /></span> : null}
                    <span className="shelves-list-words">
                      <span className="shelves-list-title">{thing.title}</span>
                      {thing.creator ? <span className="shelves-list-by">{thing.creator}</span> : null}
                    </span>
                  </button>
                </li>
              ))}
              {asCards ? null : shelfAdder(shelf)}
            </ol>
            {asCards ? (() => {
              /* A card is signed: whose shelf it is, and what is on it. */
              const who = shelf.things[0].owner
              const tally = GRID_KINDS
                .map(([kind, name]) => [things.filter(thing => thing.kind === kind).length, name] as const)
                .filter(([count]) => count)
                .map(([count, name]) => `${count} ${count === 1 ? name.replace(/s$/, '') : name}`)
                .join(' · ')
              return (
                <footer className="shelves-card-foot">
                  <Link href={oldeProfilePath(who.handle)}>
                    <span className="shelves-detail-face" style={who.crop as CSSProperties}>
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img src={who.avatar} alt="" draggable={false} />
                    </span>
                    <span>{who.name}</span>
                  </Link>
                  {/* More than five: the list has further pages, and these turn them. */}
                  {things.length > 5 ? (
                    <span className="shelves-card-turn">
                      {([[-1, '←', 'Earlier'], [1, '→', 'More']] as const).map(([way, mark, name]) => (
                        <button
                          key={way}
                          type="button"
                          aria-label={`${name} on ${shelf.label}`}
                          onClick={event => {
                            const list = event.currentTarget.closest('.shelves-list-shelf')?.querySelector('ol')
                            list?.scrollBy({ left: way * list.clientWidth, behavior: 'smooth' })
                          }}
                        >
                          {mark}
                        </button>
                      ))}
                    </span>
                  ) : null}
                  <span>{tally}</span>
                </footer>
              )
            })() : null}
          </div>
        ) : null
      })}
    </section>
  )
  /**
   * The grid, shelf by shelf: each shelf's title as a black bar, and
   * under it that shelf's things in a row of covers that wraps.
   */
  const groupsView = (
    <section className="shelves-list shelves-groups" aria-label="Everything, by shelf">
      {(gridShelf ? gridShelves.filter(shelf => shelf.key === gridShelf) : gridShelves).map(shelf => {
        const things = shelf.things.filter(thing => !gridKind || thing.kind === gridKind)
        return things.length ? (
          <div key={shelf.key} className="shelves-list-shelf">
            {shelfBar(shelf, things.length)}
            {/* The plus opens a line under the bar, to type into. */}
            {adding === shelf.key ? <ul>{shelfAdder(shelf)}</ul> : null}
            <div className="shelves-grid">{things.map(gridTile)}</div>
          </div>
        ) : null
      })}
    </section>
  )
  /**
   * On the grid page, what the page says of itself: plain large type at
   * the top left, no bar down the side. Who and where, in a bold serif,
   * then the shelves by name, in the heavy sans: press one and the grid
   * is that shelf.
   */
  /**
   * On the front page, someone who has just come in with the code, or who
   * came in and has not yet chosen a name (their handle is still the
   * placeholder), is set up through the large type.
   */
  const settingUp = Boolean(masthead?.invite) && (
    Boolean(welcome?.fresh) || /^new-[0-9a-f]{6}$/.test(viewerHandle ?? '')
  )
  const gridHead = masthead ? (
    <div className="shelves-gridhead">
      <div className="shelves-gridhead-text">
      <h1>
        {settingUp ? (
          // Just in with the code, or back before a name was chosen: the type is a terminal that sets them up.
          <ShelvesTerm
            onHandle={handle => setWelcome({ handle, fresh: true })}
            onChanged={() => router.refresh()}
          />
        ) : welcome ? (
          <button type="button" className="shelves-masthead-ask shelves-gridhead-bio" onClick={() => void leave()}>
            Already signed in. Would you like to <u>sign out</u>?{' '}
          </button>
        ) : (
          <>
            {name || masthead.over ? <span className="shelves-gridhead-bio">{name || masthead.over} </span> : null}
            {/* A member's page says who and where, not what they say of themselves. The front page has its one line. */}
            {name ? null : masthead.lines.map(line => <span key={line} className="shelves-gridhead-bio">{line} </span>)}
            {masthead.sub ? <span className="shelves-gridhead-bio">{masthead.sub} </span> : null}
            {masthead.link ? (
              <>
                <a className="shelves-gridhead-bio shelves-gridhead-link" href={masthead.link.href} target="_blank" rel="noreferrer">{masthead.link.label}</a>{' '}
              </>
            ) : null}
          </>
        )}
        {/* The question, or the terminal, stands alone: the shelves' names wait. */}
        {settingUp || welcome ? null : gridShelves.map(shelf => (
          renaming?.key === shelf.key ? (
            // Its title, open to be typed over: Enter keeps it, Escape or a press elsewhere lets it go.
            <span key={shelf.key} className="shelves-gridhead-shelf is-on">
              <input
                className="shelves-term-line shelves-gridhead-rename"
                type="text"
                value={renaming.title}
                maxLength={80}
                aria-label="Shelf title"
                autoFocus
                spellCheck={false}
                onFocus={event => event.currentTarget.select()}
                onChange={event => setRenaming({ key: shelf.key, title: event.target.value })}
                onKeyDown={event => {
                  if (event.key === 'Enter') {
                    event.preventDefault()
                    retitle()
                  } else if (event.key === 'Escape') {
                    setRenaming(null)
                    setGridShelf(null)
                  }
                }}
                onBlur={() => {
                  // Left without Enter: nothing is changed, and the shelf is let go.
                  if (!renaming) return
                  setRenaming(null)
                  setGridShelf(null)
                }}
              />{' '}
            </span>
          ) :
          // A span, not a button: a button is one block and will not
          // break across lines, and these run on as a paragraph does.
          <span
            key={shelf.key}
            role="button"
            tabIndex={0}
            className={`shelves-gridhead-shelf${gridShelf === shelf.key ? ' is-on' : gridShelf ? ' is-off' : ''}`}
            aria-pressed={gridShelf === shelf.key}
            onClick={() => pickShelf(shelf.key)}
            onKeyDown={event => {
              if (event.key !== 'Enter' && event.key !== ' ') return
              event.preventDefault()
              pickShelf(shelf.key)
            }}
          >
            {shelf.label}<span className="shelves-plus">{shelf.things.length}</span>{' '}
          </span>
        ))}
        {/* Their own page: a line to type into, after the shelves. What is asked there is done. */}
        {canArrange && !settingUp && !welcome ? (
          <ShelvesTerm
            mode="member"
            onHandle={handle => router.push(oldeProfilePath(handle))}
            onChanged={() => router.refresh()}
          />
        ) : null}
      </h1>
      </div>
    </div>
  ) : null
  const headline = masthead && view === 'shelves' ? (
    <div
      className="shelves-head"
      ref={headRef}
      // A press on the bar opens the same words as a card, set level. Its own links and the line to log in keep their work.
      onClick={event => {
        if ((event.target as Element).closest('a, button, input')) return
        setCarded(true)
      }}
    >
      {/* The site's mark: a Roman five, a slab over it and one under. */}
      {masthead.face ? (
        // A member's page wears their face there instead.
        <span className="shelves-head-face" style={masthead.face.crop as CSSProperties}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={masthead.face.src} alt="" draggable={false} />
        </span>
      ) : null}
      {/* Everything said, turned on its side: it reads down the window, line beside line. */}
      <div className="shelves-head-text">
      {welcome ? (
        <h1 className="shelves-masthead">
          {/* Just logged in with the invite code: the type is the way to their page. */}
          {welcome.fresh ? (
            <span><a href={oldeProfilePath(welcome.handle)}>Logged in. Click here to visit your new profile</a></span>
          ) : (
            <span>
              <button type="button" className="shelves-masthead-ask" onClick={() => void leave()}>
                Already signed in. Would you like to <u>sign out</u>?
              </button>
            </span>
          )}
        </h1>
      ) : (
        <>
          <h1 className="shelves-masthead">
            {/* On a member's page, whose it is, over what they say of themselves. */}
            {name || masthead.over ? (
              <span className="shelves-masthead-sub shelves-masthead-over">{name || masthead.over}</span>
            ) : null}
            {masthead.lines.map(line => <span key={line} className="shelves-masthead-line">{line}</span>)}
            {name ? null : masthead.sub ? <span className="shelves-masthead-sub">{masthead.sub}</span> : null}
          </h1>
        </>
      )}
      {masthead.invite && !welcome ? (
        <Invite
          onIn={(handle, fresh) => {
            setWelcome({ handle, fresh })
            if (fresh) router.refresh()
          }}
        />
      ) : null}
      </div>
    </div>
  ) : null

  const heldClass = (key: string) => (held?.key === key ? ` is-${held.phase}` : '')

  return (
    <div ref={rootRef} className={`shelves${canArrange ? ' is-owner' : ''}${copying ? ' is-copying' : ''}`}>
      <header className="shelves-word">
        {views}
        <p>
            {canArrange ? (
              <>
                {note ? <span role="status">{note}</span> : null}
              </>
            ) : null}
          </p>
      </header>
      <main
        ref={wallRef}
        className={`shelves-wall${view === 'grid' ? ' is-grid' : ''}${view === 'grid' && gridKind ? ` is-only-${gridKind}` : ''}${held?.phase === 'drag' || rowHeld ? ' is-dragging' : ''}`}
        onPointerDown={canArrange ? onPointerDown : undefined}
        // The browser's own link and picture drag would take the gesture.
        onDragStart={canArrange ? event => event.preventDefault() : undefined}
        onContextMenu={canArrange ? event => {
          if (dragRef.current?.touch) event.preventDefault()
        } : undefined}
      >
        {headline}
        {view === 'grid' ? gridHead : null}
        {view === 'grid' ? gridNav : null}
        {view === 'grid' && (gridMode === 'index' || asCards) ? indexView : view === 'grid' && gridMode === 'list' ? listView : view === 'grid' && gridMode === 'groups' ? groupsView : view === 'grid' && gridMode === 'grid' ? gridView : rows.map((row, at) => {
          // On the grid page a shelf's title, pressed, leaves only that shelf.
          if (view === 'grid' && gridShelf && row.key !== gridShelf) return null
          // The thing under the pointer, if it stands on this shelf.
          const under = pointed && !held && !rowHeld && row.pieces.some(piece => piece.key === pointed.key)
            ? pointed
            : null
          const shown = under?.thing ?? null
          // The tool under the pointer says what it does, in the same place.
          const tip = !shown && !held && !rowHeld && tool?.row === row.key ? tool.label : null
          const tipOn = (label: string) => ({
            onPointerEnter: () => setTool({ row: row.key, label }),
            onFocus: () => setTool({ row: row.key, label }),
            onBlur: () => setTool(null),
          })
          return (
          <Fragment key={row.key}>
          <section
            data-row={row.key}
            // With one kind picked, a shelf that holds none of it folds away.
            className={`shelves-row${rowHeld === row.key ? ' is-held' : ''}${view === 'grid' && gridKind && !row.pieces.some(piece => piece.type === 'thing' && piece.thing.kind === gridKind) ? ' is-folded' : ''}`}
          >
            <div
              className="shelves-shelf"
            >
              {row.pieces.slice(startOf(row), startOf(row) + SHELVES_FACE).map(piece => (
                piece.type === 'thing' ? (
                  <Thing
                    key={piece.key}
                    piece={piece}
                    held={heldClass(piece.key)}
                    signedIn={signedIn}
                    look={piece.look}
                    onLook={canArrange ? look => setLook(piece.key, look) : undefined}
                    onLookEnd={keepLook}
                    onOpen={open}
                    onPoint={(thing, el) => point(piece.key, thing, el)}
                  />
                ) : canArrange ? (
                  <div
                    key={piece.key}
                    data-piece={piece.key}
                    className={`shelves-gap${heldClass(piece.key)}`}
                    style={piece.wide == null ? undefined : ({ '--sv-wide': piece.wide } as CSSProperties)}
                  >
                    <span
                      className="shelves-gap-edge"
                      role="separator"
                      aria-orientation="vertical"
                      aria-label="Drag to make this space wider or narrower"
                      title="Drag to resize"
                      onPointerDown={event => onEdgeDown(event, piece.key, piece.wide ?? SHELVES_WIDE)}
                    />
                    <button
                      type="button"
                      aria-label="Remove space"
                      title="Remove space"
                      onClick={() => change(rowsRef.current.map(other => (
                        other.key === row.key
                          ? { ...other, pieces: other.pieces.filter(one => one.key !== piece.key) }
                          : other
                      )))}
                    />
                  </div>
                ) : (
                  <div
                    key={piece.key}
                    data-piece={piece.key}
                    className="shelves-gap"
                    style={piece.wide == null ? undefined : ({ '--sv-wide': piece.wide } as CSSProperties)}
                    aria-hidden
                  />
                )
              ))}
            </div>
            <div className={`shelves-under${shown || tip ? ' is-pointing' : ''}`}>
              {shown ? (
                <p
                  className="shelves-title is-set shelves-pointed"
                  style={under?.x == null ? undefined : { left: under.x }}
                  // The pointer can come down onto it from the thing, and it stays.
                  onPointerEnter={keepPoint}
                  onPointerLeave={dropPoint}
                >
                  <button type="button" className="shelves-pointed-open" onClick={() => open(shown)}>
                    <span className="shelves-pointed-line">
                      {shown.title}
                      {row.pieces.some(piece => piece.key === under?.key && piece.type === 'thing' && piece.fresh)
                        ? <span className="shelves-plus"> +1</span>
                        : null}
                    </span>
                  </button>
                  {/* Who made it, then where it lives (press to go there) and a star that saves it. */}
                  <span className="shelves-pointed-by">
                    {shown.creator ? <button type="button" onClick={() => open(shown)}>{shown.creator}</button> : null}
                    <a
                      className="shelves-pointed-mark"
                      style={{ background: shown.kind === 'art' ? '#fff' : PLATFORM[shown.kind].wash }}
                      href={shown.href}
                      target="_blank"
                      rel="noreferrer"
                      aria-label={shown.openLabel}
                      title={shown.openLabel}
                    >
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img src={shown.kind === 'art' ? shown.icon : PLATFORM[shown.kind].icon} alt="" draggable={false} />
                    </a>
                    <button
                      type="button"
                      className={`shelves-pointed-save${starred(shown) ? ' is-on' : ''}`}
                      aria-pressed={starred(shown)}
                      aria-label={starred(shown) ? 'Saved. Press to unsave' : 'Save'}
                      title={starred(shown) ? 'Saved' : 'Save'}
                      onClick={() => void star(shown)}
                    >
                      <svg viewBox="0 0 24 24" aria-hidden>
                        <path d="M12 3.6l2.6 5.3 5.8.8-4.2 4.1 1 5.8-5.2-2.7-5.2 2.7 1-5.8-4.2-4.1 5.8-.8z" />
                      </svg>
                    </button>
                  </span>
                  {/* Whose it is, after their rating, as a quote is signed. */}
                  <span className="shelves-pointed-who">
                    {canArrange ? (
                      // Their own thing: each star is pressed to rate it.
                      <span className="shelves-pointed-stars is-rating" role="group" aria-label="Rate it">
                        {[1, 2, 3, 4, 5].map(star => (
                          <button
                            key={star}
                            type="button"
                            className={star <= ratingOf(shown) ? 'is-on' : undefined}
                            aria-label={`${star} of 5`}
                            onClick={() => rate(shown, star)}
                          >
                            {'♥\uFE0E'}
                          </button>
                        ))}
                      </span>
                    ) : ratingOf(shown) ? (
                      <button type="button" className="shelves-pointed-stars" aria-label={`${ratingOf(shown)} of 5`} onClick={() => open(shown)}>
                        {'♥\uFE0E'.repeat(ratingOf(shown))}
                        <span>{'♥\uFE0E'.repeat(5 - ratingOf(shown))}</span>
                      </button>
                    ) : null}
                    {shown.said ? (
                      <button type="button" className="shelves-pointed-said" aria-label="Read what they wrote" onClick={() => open(shown)}>
                        <svg viewBox="0 0 16 16" aria-hidden>
                          <path d="M2.5 3.5h11v7.5H7.2L4.5 13.5V11h-2z" />
                        </svg>
                      </button>
                    ) : null}
                    <span className="shelves-pointed-at">
                      {canArrange || ratingOf(shown) || shown.said ? ' – ' : ''}
                      <Link href={oldeProfilePath(shown.owner.handle)}>@{shown.owner.handle}</Link>
                    </span>
                  </span>
                </p>
              ) : tip ? (
                <p className="shelves-title shelves-pointed is-tip" aria-hidden>{tip}</p>
              ) : null}
              {row.pieces.length > SHELVES_FACE ? (
                // A dot for each view of the shelf, under its title: the
                // one that shows is dark. Press another to slide to it.
                // Pressing anywhere on or near them slides the shelf on to
                // its next view. After the last it comes round to the first,
                // still moving the same way.
                <button
                  type="button"
                  className="shelves-dots"
                  aria-label="Show the next things on this shelf"
                  title="Next"
                  onClick={event => {
                    // A real click lets go of the button, so its ring does not stay.
                    if (event.detail > 0) event.currentTarget.blur()
                    const all = stops(row)
                    const at = all.findLastIndex(stop => stop <= startOf(row))
                    const last = at >= all.length - 1
                    turn(row, last ? 0 : all[at + 1], last)
                  }}
                >
                  {stops(row).map((stop, index, all) => (
                    // The view that shows is the last stop the shelf has reached.
                    <i
                      key={stop}
                      className={stop <= startOf(row) && (index === all.length - 1 || all[index + 1] > startOf(row)) ? 'is-on' : undefined}
                    />
                  ))}
                </button>
              ) : null}
              <RowTitle
                title={row.title}
                editable={canArrange}
                href={row.href}
                added={row.added}
                by={row.by}
                onSave={title => change(rowsRef.current.map(other => (
                  other.key === row.key ? { ...other, title } : other
                )))}
              />
              {canArrange ? (
                <span className="shelves-tools" onPointerLeave={() => setTool(null)}>
                  <button type="button" aria-label="Add a shelf under this one" {...tipOn('Add a shelf below')} onClick={() => addRow(at)}>
                    +
                  </button>
                  {row.pieces.every(piece => piece.type !== 'thing') ? (
                    <button
                      type="button"
                      aria-label="Remove this shelf"
                      {...tipOn('Remove this shelf')}
                      onClick={() => {
                        setTool(null)
                        change(rowsRef.current.filter(other => other.key !== row.key))
                      }}
                    >
                      ×
                    </button>
                  ) : null}
                  <span
                    className="shelves-grip"
                    role="button"
                    aria-label="Move this shelf"
                    onPointerEnter={() => setTool({ row: row.key, label: 'Drag to move this shelf' })}
                    onPointerDown={event => onGripDown(event, row.key)}
                  >
                    <svg viewBox="0 0 12 18" aria-hidden>
                      <circle cx="3" cy="3" r="1.5" /><circle cx="9" cy="3" r="1.5" />
                      <circle cx="3" cy="9" r="1.5" /><circle cx="9" cy="9" r="1.5" />
                      <circle cx="3" cy="15" r="1.5" /><circle cx="9" cy="15" r="1.5" />
                    </svg>
                  </span>
                </span>
              ) : null}
            </div>
          </section>
          </Fragment>
          )
        })}
        {canArrange ? (
          <div
            ref={newRef}
            className={`shelves-new${over === 'new' ? ' is-over' : ''}`}
            aria-hidden
          />
        ) : null}
      </main>
      {canArrange && waiting.length ? (
        <aside
          className={`shelves-wait${held?.phase === 'drag' ? ' is-dragging' : ''}`}
          aria-label="New, waiting to be placed"
          onPointerDown={onPointerDown}
          onDragStart={event => event.preventDefault()}
          onContextMenu={event => {
            if (dragRef.current?.touch) event.preventDefault()
          }}
        >
          <div className="shelves-wait-things">
            {waiting.slice(0, WAIT_SHOWN).map(piece => (
              <Thing
                key={piece.key}
                piece={piece}
                held={heldClass(piece.key)}
                signedIn={signedIn}
                onOpen={open}
                onPoint={(thing, el) => point(piece.key, thing, el)}
              />
            ))}
          </div>
          <p>
            {waiting.length > WAIT_SHOWN ? `${waiting.length} new. ` : 'New. '}
            Drag to a shelf
          </p>
        </aside>
      ) : null}
      <footer className="shelves-foot">
        {/* On the grid pages the line to log in is small print, with the rest. */}
        {view === 'grid' && masthead?.invite && !welcome ? (
          <Invite
            onIn={(handle, fresh) => {
              setWelcome({ handle, fresh })
              if (fresh) router.refresh()
              window.scrollTo({ top: 0 })
            }}
          />
        ) : null}
        <Link href={wvrldPrivacyPath()}>Privacy</Link>
        <Link href={wvrldTermsPath()}>Terms</Link>
        <Link href={wvrldSmsPath()}>SMS</Link>
      </footer>
      {canArrange ? (
        <div
          ref={binRef}
          className={`shelves-bin${held?.phase === 'drag' ? ' is-open' : ''}${over === 'bin' ? ' is-over' : ''}`}
          aria-hidden
        >
          <svg className="shelves-bin-mark" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
            <path d="M4 7h16M9.5 7V4.5h5V7M6.5 7l.9 12.5h9.2L17.5 7M10 11v5M14 11v5" />
          </svg>
        </div>
      ) : null}
      {carded && masthead ? (
        <OldeWindow
          id="shelves-card"
          cascade={0}
          title={name || masthead.over || 'wvrld'}
          ariaLabel={name || masthead.over || 'wvrld'}
          open
          onClose={() => setCarded(false)}
          centered
          // Half way from the middle to the bar it came from, and as tall as what is in it.
          toward="right"
          autoHeight
          defaultSize={{ w: 300, h: 520 }}
          className="olde-window olde-window-flush shelves-window"
        >
          <div className="shelves-card" data-drag-handle>
            {masthead.face ? (
              <span className="shelves-card-face" style={masthead.face.crop as CSSProperties}>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={masthead.face.src} alt="" draggable={false} />
              </span>
            ) : null}
            {name || masthead.over ? <h2 className="shelves-card-name">{name || masthead.over}</h2> : null}
            {masthead.lines.map(line => <p key={line} className="shelves-card-line">{line}</p>)}
            {masthead.sub || masthead.link ? (
              <p className="shelves-card-where">
                {masthead.sub ? <span>{masthead.sub}</span> : null}
                {masthead.link ? (
                  <a href={masthead.link.href} target="_blank" rel="noreferrer">{masthead.link.label}</a>
                ) : null}
              </p>
            ) : null}
            {/* A line's gap, then what is on the page, counted. */}
            <ul className="shelves-card-stats">
              {cardStats().map(line => <li key={line.join()}>{line.join(' · ')}</li>)}
            </ul>
          </div>
        </OldeWindow>
      ) : null}
      {opened.map(({ thing, cascade }) => (
        <ThingWindow
          key={thing.id}
          thing={thing}
          cascade={cascade}
          signedIn={signedIn}
          shelves={rows
            .filter(row => row.pieces.some(piece => piece.type === 'thing' && piece.thing.id === thing.id))
            .map(row => ({
              key: row.key,
              label: [row.title, row.by ? `@${row.by}` : ''].filter(Boolean).join(' – '),
              things: row.pieces.flatMap(piece => (piece.type === 'thing' ? [piece.thing] : [])),
            }))}
          onOpen={open}
          onClose={() => setOpened(now => now.filter(one => one.thing.id !== thing.id))}
        />
      ))}
    </div>
  )
}
