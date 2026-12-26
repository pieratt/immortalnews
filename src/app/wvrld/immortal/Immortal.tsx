import { Fragment } from 'react'
import Link from 'next/link'
import { immortalOnThisDate } from '@/lib/immortalFacts'
import {
  immortalDayFull,
  immortalDayLabel,
  immortalDayPath,
  type ImmortalFront,
  type ImmortalItem,
  type ImmortalPlaced,
} from '@/lib/immortalShared'
import ImmortalDesk, { ImmortalOff } from './ImmortalDesk'
import './immortal.css'

/** A link out. Anything that leaves the site opens beside it. */
function Out({ href, children, className }: { href: string | null; children: React.ReactNode; className?: string }) {
  if (!href) return <span className={className}>{children}</span>
  const away = /^https?:/i.test(href)
  return (
    <a href={href} className={className} {...(away ? { target: '_blank', rel: 'noreferrer' } : {})}>
      {children}
    </a>
  )
}

/** Who and what, under a passage or a picture. */
function Credit({ item }: { item: ImmortalItem }) {
  if (!item.by && !item.work) return null
  return (
    <p className="ot-by">
      <Out href={item.href}>
        {item.by}
        {item.by && item.work ? ', ' : ''}
        {item.work ? <cite>{item.work}</cite> : null}
      </Out>
    </p>
  )
}

/** A picture, as wide as what it stands in. Where its shape is known its room is kept while it loads. */
function Picture({ item, eager }: { item: ImmortalItem; eager?: boolean }) {
  if (!item.image) return null
  return (
    <Out href={item.href} className="ot-picture">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={item.image}
        alt={item.type === 'image' ? item.text : ''}
        loading={eager ? 'eager' : 'lazy'}
        style={item.ratio ? { aspectRatio: `1 / ${item.ratio}` } : undefined}
      />
    </Out>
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
 * One thing on the page. `at` is its place in page order, which is its
 * place on a one-column screen; the day's feature has none, and stands first.
 */
function Item({ item, at, editor }: { item: ImmortalItem; at?: number; editor: boolean }) {
  const off = editor && item.placed && item.post ? <ImmortalOff id={item.post} /> : null
  const feature = at === undefined
  const frame = {
    className: `ot-item ot-${item.type}${feature ? ' ot-feature' : ''}`,
    style: { order: feature ? -1 : at },
  }

  if (item.type === 'quote') {
    return (
      <article {...frame}>
        {off}
        <blockquote>{item.text}</blockquote>
        <Credit item={item} />
      </article>
    )
  }

  // A film is YouTube's own player, at the width of the column.
  if (item.type === 'video' && item.youtube) {
    return (
      <article {...frame}>
        {off}
        <iframe
          className="ot-film"
          src={`https://www.youtube-nocookie.com/embed/${item.youtube}?rel=0`}
          title={item.text}
          loading="lazy"
          allow="encrypted-media; picture-in-picture; fullscreen"
          allowFullScreen
        />
      </article>
    )
  }

  // A clip from a post on X: the file itself, in the browser's own player.
  if (item.type === 'video' && item.clip) {
    return (
      <article {...frame}>
        {off}
        <iframe className="ot-film" srcDoc={clipPage(item.clip, item.image)} title={item.text} loading="lazy" allow="fullscreen" />
        {item.by ? (
          <p className="ot-by">
            <Out href={item.href}>{item.by}</Out>
          </p>
        ) : null}
      </article>
    )
  }

  if (item.type === 'image' && item.image) {
    return (
      <article {...frame}>
        {off}
        <Picture item={item} eager={feature} />
        {item.text ? <p className="ot-caption">{item.text}</p> : null}
        {item.by ? (
          <p className="ot-by">
            <Out href={item.href}>{item.by}</Out>
          </p>
        ) : null}
      </article>
    )
  }

  return (
    <article {...frame}>
      {off}
      <Picture item={item} />
      <h2 className="ot-head">
        <Out href={item.href}>{item.text}</Out>
      </h2>
      {item.by ? <p className="ot-by">{item.by}</p> : null}
    </article>
  )
}

function Column({ column, editor }: { column: ImmortalPlaced[]; editor: boolean }) {
  return (
    <div className="ot-column">
      {column.map(({ item, at }) => (
        <Item key={item.key} item={item} at={at} editor={editor} />
      ))}
    </div>
  )
}

/**
 * One day's page. At the very top, the date and something in the arts
 * that happened on it; then the title, set wide; then the days, today
 * and the few before it, each a page of its own. Under those, four
 * plain columns, each newest first, with the day's feature across the
 * first two. On a narrow screen it is one column, in page order.
 */
export default function Immortal({
  front,
  day,
  today,
  days,
  editor,
  signedIn,
}: {
  front: ImmortalFront
  /** The day this page is. */
  day: string
  today: string
  /** The days in the nav, newest first. */
  days: string[]
  editor: boolean
  /** Whether the reader is signed in. Someone who is not is offered the way in, at the foot. */
  signedIn: boolean
}) {
  const fact = immortalOnThisDate(day)
  const [first, second, ...others] = front.columns
  return (
    <div className="immortal">
      <ImmortalDesk editor={editor} />
      <header className="ot-top">
        <p className="ot-date">{immortalDayFull(day)}</p>
        {fact ? <p className="ot-fact">{fact}</p> : null}
      </header>
      <h1 className="ot-mast">
        {/* Times, drawn out to twice its width: the letters are stretched until the word fills the page. */}
        <svg viewBox="0 0 1000 66" role="img" aria-label="Immortal">
          <text x="0" y="63" textLength="1000" lengthAdjust="spacingAndGlyphs">IMMORTAL</text>
        </svg>
      </h1>
      {days.length > 1 ? (
        <nav className="ot-days" aria-label="Days">
          {days.map((each, nth) => (
            <Fragment key={each}>
              {nth ? <span aria-hidden> / </span> : null}
              {each === day ? (
                <span aria-current="page">{immortalDayLabel(each, today)}</span>
              ) : (
                <Link href={immortalDayPath(each, days[0])}>{immortalDayLabel(each, today)}</Link>
              )}
            </Fragment>
          ))}
        </nav>
      ) : null}
      <section className="ot-columns">
        <div className="ot-wide">
          {front.feature ? <Item item={front.feature} editor={editor} /> : null}
          <div className="ot-pair">
            <Column column={first} editor={editor} />
            <Column column={second} editor={editor} />
          </div>
        </div>
        {others.map((column, nth) => (
          <Column key={nth} column={column} editor={editor} />
        ))}
      </section>
      {signedIn ? null : (
        <footer className="ot-foot">
          <a href={`/login?callbackUrl=${encodeURIComponent(immortalDayPath(day, days[0] ?? day))}`}>Sign in</a>
        </footer>
      )}
    </div>
  )
}
