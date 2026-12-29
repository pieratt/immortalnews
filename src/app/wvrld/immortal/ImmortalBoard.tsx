'use client'

import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import {
  IMMORTAL_COLUMNS,
  IMMORTAL_LOOSE,
  IMMORTAL_NARROW,
  IMMORTAL_TODAY,
  immortalBareUrl,
  immortalCanFeature,
  immortalDayDate,
  immortalDayName,
  immortalDropped,
  immortalEvened,
  immortalNarrowed,
  immortalNative,
  immortalNotToday,
  immortalPictured,
  immortalPoured,
  immortalReading,
  immortalShareText,
  immortalTodayAt,
  immortalWideAt,
  immortalWidened,
  immortalWithout,
  type ImmortalItem,
  type ImmortalLayout,
  type ImmortalRef,
  type ImmortalSpot,
} from '@/lib/immortalShared'
import { IMMORTAL_SHUFFLE_EVENT, IMMORTAL_TUMBLES, immortalRandom, immortalTumbled, type ImmortalRoll } from '@/lib/immortalShuffle'
import { OLDE_POSTED_EVENT, type OldePostedDetail } from '../oldeSubmission'
import ImmortalPortals, { Stretched } from './ImmortalPortals'

/** A link out. Anything that leaves the site opens beside it. */
function Out({ href, children, className }: { href: string | null; children: React.ReactNode; className?: string }) {
  if (!href) return <span className={className}>{children}</span>
  const away = /^https?:/i.test(href)
  return (
    <a href={href} className={className} draggable={false} {...(away ? { target: '_blank', rel: 'noreferrer' } : {})}>
      {children}
    </a>
  )
}

/** A picture as a PNG, which is the one kind every browser will take on the clipboard. */
async function pictureBlob(src: string): Promise<Blob> {
  const picture = new Image()
  picture.crossOrigin = 'anonymous'
  picture.src = src
  await picture.decode()
  const scale = Math.min(1, 2000 / Math.max(picture.naturalWidth, picture.naturalHeight))
  const canvas = document.createElement('canvas')
  canvas.width = Math.round(picture.naturalWidth * scale)
  canvas.height = Math.round(picture.naturalHeight * scale)
  canvas.getContext('2d')!.drawImage(picture, 0, 0, canvas.width, canvas.height)
  return new Promise((resolve, reject) => canvas.toBlob(blob => (blob ? resolve(blob) : reject(new Error('no picture'))), 'image/png'))
}

/**
 * Puts the thing itself on the reader's clipboard, ready to paste
 * somewhere else: a passage with who said it, a picture as a picture,
 * a film as its link. Where a picture cannot be copied, its address is.
 */
function Share({ item }: { item: ImmortalItem }) {
  const [copied, setCopied] = useState(false)
  const share = async () => {
    try {
      if (item.type === 'image' && item.image && typeof ClipboardItem !== 'undefined') {
        try {
          await navigator.clipboard.write([new ClipboardItem({ 'image/png': pictureBlob(item.image) })])
        } catch {
          await navigator.clipboard.writeText(immortalShareText(item))
        }
      } else {
        await navigator.clipboard.writeText(immortalShareText(item))
      }
      setCopied(true)
      window.setTimeout(() => setCopied(false), 1600)
    } catch {
      /* The browser would not let the page copy. */
    }
  }
  return (
    <button type="button" className={`ot-share${copied ? ' ot-shared' : ''}`} onClick={share} aria-live="polite">
      {copied ? 'Copied' : 'Share'}
    </button>
  )
}

/** Who and what, under a thing, and the Share button beside it. */
function Credit({ item }: { item: ImmortalItem }) {
  const named = item.type === 'video' && !item.clip ? '' : [item.by, item.work].filter(Boolean).length
  // Something posted on X, Instagram or Tumblr is signed the way it is there: the face, the name, the @.
  if (item.handle) {
    return (
      <p className="ot-by ot-tweeter">
        <Out href={item.href}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          {item.avatar ? <img className="ot-avatar" src={item.avatar} alt="" loading="lazy" draggable={false} referrerPolicy="no-referrer" /> : null}
          {item.by.toLowerCase() === item.handle.toLowerCase() ? null : <><span>{item.by}</span>{' '}</>}
          <span className="ot-handle">@{item.handle}</span>
        </Out>
        <span aria-hidden> · </span>
        <Share item={item} />
      </p>
    )
  }
  return (
    <p className="ot-by">
      {named ? (
        <>
          <Out href={item.href}>
            {item.by}
            {item.by && item.work ? ', ' : ''}
            {item.work ? <cite>{item.work}</cite> : null}
          </Out>
          <span aria-hidden> · </span>
        </>
      ) : null}
      <Share item={item} />
    </p>
  )
}

/**
 * A page that holds one clip and nothing else, for a frame of its own.
 * X refuses its clips to any page that says where it is asking from,
 * and only a page can ask without saying: a `<video>` cannot. So the
 * clip gets a page that asks that way.
 */
function clipPage(src: string, poster: string | null) {
  const safe = (value: string) => value.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;')
  return [
    '<!doctype html><meta name="referrer" content="no-referrer">',
    '<style>html,body{margin:0;height:100%;background:#000}video{display:block;width:100%;height:100%;object-fit:contain}</style>',
    `<video src="${safe(src)}"${poster ? ` poster="${safe(poster)}"` : ''} controls playsinline preload="none"></video>`,
  ].join('')
}

/**
 * A link's title, which gives way to its address under the pointer.
 * The title keeps its place unseen, so nothing below it moves: an
 * address longer than the title is cut to the title's lines, and one
 * shorter leaves the rest of them empty.
 */
function Title({ item }: { item: ImmortalItem }) {
  if (!item.href) return <span>{item.text}</span>
  const away = /^https?:/i.test(item.href)
  /** How many lines the title stands on, so the address can be cut to as many. */
  const fit = (event: React.SyntheticEvent<HTMLElement>) => {
    const link = event.currentTarget
    const line = parseFloat(getComputedStyle(link).lineHeight)
    if (line > 0) link.style.setProperty('--ot-lines', String(Math.max(1, Math.round(link.getBoundingClientRect().height / line))))
  }
  return (
    <a href={item.href} className="ot-swap" draggable={false} onMouseEnter={fit} onFocus={fit} {...(away ? { target: '_blank', rel: 'noreferrer' } : {})}>
      <span className="ot-title">{item.text}</span>
      <span className="ot-url" aria-hidden>{immortalBareUrl(item.href)}</span>
    </a>
  )
}

/** What a thing is, without its frame: the passage, the film, or the picture. */
function Body({ item, eager }: { item: ImmortalItem; eager?: boolean }) {
  if (item.portal) return <ImmortalPortals portal={item.portal} />
  if (item.type === 'quote') return <blockquote className={item.handle ? 'ot-said' : undefined}>{item.text}</blockquote>
  if (item.type === 'video' && item.clip) {
    return (
      <>
        <iframe className="ot-film" srcDoc={clipPage(item.clip, item.image)} title={item.text} loading="lazy" allow="fullscreen" />
        {item.text ? <p className="ot-caption ot-said">{item.text}</p> : null}
      </>
    )
  }
  if (item.type === 'video' && item.youtube) {
    return (
      <iframe
        className="ot-film"
        src={`https://www.youtube-nocookie.com/embed/${item.youtube}?rel=0`}
        title={item.text}
        loading="lazy"
        allow="encrypted-media; picture-in-picture; fullscreen"
        allowFullScreen
      />
    )
  }
  const picture = item.image ? (
    <Out href={item.href} className="ot-picture">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={item.image}
        alt={item.type === 'image' ? item.text : ''}
        loading={eager ? 'eager' : 'lazy'}
        draggable={false}
        style={item.ratio ? { aspectRatio: `1 / ${item.ratio}` } : undefined}
      />
    </Out>
  ) : null
  if (item.type === 'image') {
    return (
      <>
        {picture}
        {item.text ? <p className={`ot-caption${item.handle ? ' ot-said' : ''}`}>{item.text}</p> : null}
      </>
    )
  }
  return (
    <>
      {picture}
      <h2 className="ot-head">
        <Title item={item} />
      </h2>
    </>
  )
}

async function send(body: Record<string, unknown>) {
  const res = await fetch('/api/immortal', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  })
  if (!res.ok) throw new Error('not saved')
}

/** How many columns this window has room for. Whoever made the page on the server could not know: there it is all of them. */
const wide = (most: number) => `(max-width: ${most}px)`
function watchWidth(changed: () => void) {
  const lists = IMMORTAL_NARROW.map(([most]) => window.matchMedia(wide(most)))
  for (const list of lists) list.addEventListener('change', changed)
  return () => { for (const list of lists) list.removeEventListener('change', changed) }
}
const columnsHere = () => IMMORTAL_NARROW.find(([most]) => window.matchMedia(wide(most)).matches)?.[1] ?? IMMORTAL_COLUMNS
const columnsUnknown = () => IMMORTAL_COLUMNS

/**
 * The columns of one day's page, with its feature across the first two,
 * and, where the feature is not a picture, a picture across some two.
 * What was made on the day itself stands together at the head of a
 * column, under TODAY (or, on a page that has had its day, the day's name).
 *
 * In a window with room for only three columns, or two, the page is
 * set afresh in that many (`immortalNarrowed`): it is the same page,
 * shown another way, and can be read there but not rearranged.
 *
 * For a reader it is the page. For the editor it is also a board:
 * anything can be dragged to another place or onto the feature, taken
 * off the day ("Not today", which leaves it in the queue) or deleted
 * from the site ("Delete"). Each change is saved as it is made. And
 * anything pasted here is filed as a Wvrld post the usual way, then put
 * on this day's page. A visitor who is not the editor pastes nothing.
 */
export default function ImmortalBoard({
  day,
  today,
  layout: given,
  items,
  editor,
  edited,
}: {
  day: string
  /** The day whose page is out now. */
  today: string
  layout: ImmortalLayout
  items: Record<string, ImmortalItem>
  editor: boolean
  /** Whether an editor had already set this day. The first change makes it so, and the page is read again to say so. */
  edited: boolean
}) {
  const router = useRouter()
  const [layout, setLayout] = useState(given)
  const [dragged, setDragged] = useState<ImmortalRef | null>(null)
  const [over, setOver] = useState<ImmortalSpot | null>(null)
  const [failed, setFailed] = useState(false)
  /** Whether the dice have been thrown. A shuffled page is read down its columns on a narrow screen, so what the shuffle put together stays together. */
  const [shuffled, setShuffled] = useState(false)
  const saved = useRef(given)

  useEffect(() => {
    if (editor) return
    // Before the site's own paste catcher hears it.
    const onPaste = (event: ClipboardEvent) => event.stopPropagation()
    window.addEventListener('paste', onPaste, true)
    return () => window.removeEventListener('paste', onPaste, true)
  }, [editor])

  useEffect(() => {
    if (!editor) return
    const onPosted = (event: Event) => {
      const id = (event as CustomEvent<OldePostedDetail>).detail?.id
      if (typeof id !== 'number') return
      send({ action: 'add', day, ref: id }).then(() => router.refresh()).catch(() => setFailed(true))
    }
    window.addEventListener(OLDE_POSTED_EVENT, onPosted)
    return () => window.removeEventListener(OLDE_POSTED_EVENT, onPosted)
  }, [editor, day, router])

  // The dice. A shuffle is the reader's own look at the page and is not saved;
  // an editor who then moves something saves the page as it then stands.
  useEffect(() => {
    const onShuffle = (event: Event) => {
      const roll = (event as CustomEvent<ImmortalRoll>).detail
      const tumble = IMMORTAL_TUMBLES[(roll?.tumble ?? 0) - 1]
      if (!tumble || (roll.day && roll.day !== day)) return
      setLayout(now => immortalTumbled(now, items, tumble, roll.turn, immortalRandom(roll.seed)))
      setShuffled(true)
    }
    window.addEventListener(IMMORTAL_SHUFFLE_EVENT, onShuffle)
    return () => window.removeEventListener(IMMORTAL_SHUFFLE_EVENT, onShuffle)
  }, [items, day])

  /** Show a change at once and save it; if it does not save, put the page back. */
  const change = useCallback((changed: ImmortalLayout, also?: Record<string, unknown>, moved: ImmortalRef | null = null) => {
    // If what stood two columns wide was taken off, another picture takes its place. Then the
    // columns are evened: after a thing is moved, only if one has run well past another.
    const next = immortalEvened(immortalWidened(changed, items), items, moved === null ? undefined : IMMORTAL_LOOSE, moved)
    setLayout(next)
    setFailed(false)
    const before = saved.current
    saved.current = next
    send({ action: 'layout', day, layout: next })
      .then(() => (also ? send(also) : undefined))
      .then(() => { if (!edited) router.refresh() })
      .catch(() => {
        saved.current = before
        setLayout(before)
        setFailed(true)
      })
  }, [day, items, edited, router])

  const drop = () => {
    const item = dragged !== null ? items[String(dragged)] : null
    if (item && over && (over !== 'feature' || immortalCanFeature(item)) && (over !== 'wide' || immortalPictured(item))) {
      const next = immortalDropped(layout, items, item.ref, over)
      if (JSON.stringify(next) !== JSON.stringify(layout)) change(next, undefined, item.ref)
    }
    setDragged(null)
    setOver(null)
  }

  // Fewer columns than the page was set in, but more than one: set it again for them.
  const count = useSyncExternalStore(watchWidth, columnsHere, columnsUnknown)
  const narrow = count > 1 && count < IMMORTAL_COLUMNS
  const shown = useMemo(() => {
    if (!narrow) return layout
    // How wide a column's contents are in this window: the page less its margins, shared out, less a gutter either side. The stylesheet's sums.
    const gutter = Math.min(22, Math.max(14, window.innerWidth * 0.013))
    const wide = (Math.min(window.innerWidth, 1720) - 36) / count - 2 * gutter
    return immortalNarrowed(layout, items, count, shuffled, wide)
  }, [narrow, layout, items, count, shuffled])
  /** Whether things can be moved by hand here: only where the page stands as it is saved. */
  const hand = editor && !narrow

  const reading = shuffled ? immortalPoured(layout) : immortalReading(layout, items)
  const order = new Map(reading.map((ref, at) => [String(ref), at]))
  const onFeature = over === 'feature'
  const at = (column: number, index: number) => over !== null && typeof over === 'object' && over.column === column && over.index === index

  /** Whether what is in hand stands two columns wide. Put down in a column it still will, so it lands at the head of two. */
  const broad = dragged !== null
    && (String(layout.wide?.ref) === String(dragged) || (String(layout.feature) === String(dragged) && immortalPictured(items[String(dragged)])))
  const aim = (column: number, index: number) => {
    const spot = broad && column !== IMMORTAL_TODAY ? { column: immortalWideAt(column), index: 0 } : { column, index }
    if (!at(spot.column, spot.index)) setOver(spot)
  }

  const thing = (ref: ImmortalRef, where: 'feature' | 'wide' | { column: number; index: number; last: boolean }) => {
    const item = items[String(ref)]
    if (!item) return null
    const feature = where === 'feature'
    const inColumn = typeof where === 'object' ? where : null
    const marks = [
      `ot-item ot-${item.type}`,
      feature ? 'ot-feature' : '',
      String(dragged) === item.key ? 'ot-lifted' : '',
      where === 'wide' ? 'ot-spread' : '',
      !inColumn && over === where ? 'ot-drop-on' : '',
      inColumn && at(inColumn.column, inColumn.index) ? 'ot-drop-before' : '',
      inColumn?.last && at(inColumn.column, inColumn.index + 1) ? 'ot-drop-after' : '',
    ].filter(Boolean).join(' ')
    return (
      <article
        key={item.key}
        className={marks}
        style={{ order: order.get(item.key) ?? 0 }}
        draggable={hand || undefined}
        onDragStart={hand ? event => {
          event.dataTransfer.effectAllowed = 'move'
          event.dataTransfer.setData('text/plain', item.key)
          setDragged(item.ref)
        } : undefined}
        onDragEnd={hand ? () => { setDragged(null); setOver(null) } : undefined}
        onDragOver={hand && dragged !== null ? event => {
          event.preventDefault()
          event.stopPropagation()
          if (!inColumn) return setOver(where as 'feature' | 'wide')
          const box = event.currentTarget.getBoundingClientRect()
          const below = event.clientY > box.top + box.height / 2
          aim(inColumn.column, inColumn.index + (below ? 1 : 0))
        } : undefined}
      >
        {editor ? (
          <div className="ot-tools">
            {hand ? <span className="ot-grip" aria-hidden title="Drag to move">⠿</span> : null}
            {item.portal ? (
              <Link href="/immortal/queue?show=footer" title="Take it off the site, or choose whose work it shows.">Edit</Link>
            ) : (
              <>
                <button type="button" title="Take it off this day. It stays in the queue." onClick={() => change(immortalNotToday(layout, item.ref))}>
                  Not today
                </button>
                <button
                  type="button"
                  title="Delete it from IMMORTAL. The Wvrld post is not touched, and the queue can bring it back."
                  onClick={() => change(immortalWithout(layout, item.ref), { action: 'hold', ref: item.ref, held: true })}
                >
                  Delete
                </button>
              </>
            )}
          </div>
        ) : null}
        <Body item={item} eager={!inColumn} />
        {item.portal ? null : <Credit item={item} />}
      </article>
    )
  }

  // The day's own things, at the head of a column. While something is in hand there is room for it there, even with nothing in it yet.
  const own = (shown.today ?? []).filter(ref => items[String(ref)])
  const ownAt = immortalTodayAt(shown.wide, shown.columns.length)
  const name = immortalDayName(day, today)
  // An editor can put anything under the heading; it only says when they were posted if that is so.
  const posted = own.every(ref => !items[String(ref)].made || immortalNative(items[String(ref)], day))
  const theDay = own.length || (hand && dragged !== null) ? (
    <section
      className={`ot-today${own.length === 0 && at(IMMORTAL_TODAY, 0) ? ' ot-drop-empty' : ''}`}
      onDragOver={hand && dragged !== null ? event => {
        event.preventDefault()
        event.stopPropagation()
        aim(IMMORTAL_TODAY, own.length)
      } : undefined}
    >
      <header>
        <h2 className="ot-portal-name"><Stretched lines={[name.toUpperCase()]} name={name} /></h2>
        <p className="ot-portal-under">{own.length ? `${posted ? 'Posted ' : ''}${immortalDayDate(day)}` : 'Drop something here to put it under this heading'}</p>
      </header>
      {own.map((ref, index) => thing(ref, { column: IMMORTAL_TODAY, index, last: index === own.length - 1 }))}
    </section>
  ) : null

  const column = (nth: number) => {
    const refs = shown.columns[nth] ?? []
    return (
      <div
        key={nth}
        className={`ot-column${refs.length === 0 && at(nth, 0) ? ' ot-drop-empty' : ''}`}
        onDragOver={hand && dragged !== null ? event => {
          event.preventDefault()
          event.stopPropagation()
          aim(nth, refs.length)
        } : undefined}
      >
        {nth === ownAt ? theDay : null}
        {refs.map((ref, index) => thing(ref, { column: nth, index, last: index === refs.length - 1 }))}
      </div>
    )
  }

  // What stands two columns wide has its own two columns under it.
  const spread = shown.wide && items[String(shown.wide.ref)] ? shown.wide : null
  const broadly = spread ? thing(spread.ref, 'wide') : null
  const pair = (nth: number, over: React.ReactNode) => (
    <div key={nth} className="ot-wide">
      {over}
      <div className="ot-pair">
        {column(nth)}
        {column(nth + 1)}
      </div>
    </div>
  )
  const after = shown.columns.map((_, nth) => nth).slice(2)

  return (
    <section
      className={`ot-columns${narrow ? ' ot-set' : ''}${dragged !== null ? ' ot-dragging' : ''}`}
      onDragOver={hand && dragged !== null ? event => event.preventDefault() : undefined}
      onDrop={hand ? event => { event.preventDefault(); drop() } : undefined}
    >
      {failed ? <p className="ot-failed" role="alert">That did not save. The page is as it was.</p> : null}
      {pair(0, (
        <>
          {shown.feature !== null && items[String(shown.feature)] ? (
            thing(shown.feature, 'feature')
          ) : hand && dragged !== null ? (
            <div
              className={`ot-feature-slot${onFeature ? ' ot-drop-on' : ''}`}
              style={{ order: -1 }}
              onDragOver={event => { event.preventDefault(); event.stopPropagation(); setOver('feature') }}
            >
              Drop a passage or a picture here to feature it
            </div>
          ) : null}
          {spread?.column === 0 ? broadly : null}
        </>
      ))}
      {spread && spread.column > 0
        ? after.filter(nth => nth !== spread.column + 1).map(nth => (nth === spread.column ? pair(nth, broadly) : column(nth)))
        : after.map(column)}
    </section>
  )
}
