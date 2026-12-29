import { Fragment } from 'react'
import Link from 'next/link'
import type { ImmortalDayPage, ImmortalResources } from '@/lib/immortal'
import { immortalOnThisDate } from '@/lib/immortalFacts'
import { immortalLines, type ImmortalFooterEdits, type ImmortalLine } from '@/lib/immortalFooter'
import { immortalLatestLog } from '@/lib/immortalLog'
import {
  IMMORTAL_HOUR_SAID,
  immortalDayFull,
  immortalDayLabel,
  immortalDayPath,
  immortalNextOut,
  immortalRun,
  immortalWait,
} from '@/lib/immortalShared'
import ImmortalBoard from './ImmortalBoard'
import ImmortalDice from './ImmortalDice'
import ImmortalMark from './ImmortalMark'
import ImmortalNext from './ImmortalNext'
import './immortal.css'

const SOURCE = 'https://github.com/pieratt/immortalnews'

/** `Dec 26, 2026, 2:20 PM`, on the page's clock. */
function stamp(at: string) {
  return new Intl.DateTimeFormat('en-US', {
    timeZone: 'America/New_York', month: 'short', day: 'numeric', year: 'numeric', hour: 'numeric', minute: '2-digit',
  }).format(new Date(at))
}

/**
 * The days counted the way they are on a cell wall: a stroke a day,
 * and every fifth struck through the four before it.
 */
function Tally({ days }: { days: number }) {
  const marks: React.ReactNode[] = []
  for (let done = 0; done < days; done += 5) {
    const strokes = Math.min(5, days - done)
    // A group still being counted is only as wide as its strokes, so one day is one stroke and no gap.
    const width = strokes === 5 ? 19 : Math.round(6 + (strokes - 1) * 4.2)
    marks.push(
      <svg key={done} className="ot-tally" viewBox={`0 0 ${width} 11`} width={width} height="11" aria-hidden>
        {Array.from({ length: Math.min(4, strokes) }, (_, nth) => (
          <line key={nth} x1={3 + nth * 4.2} y1="0.5" x2={3 + nth * 4.2} y2="10.5" />
        ))}
        {strokes === 5 ? <line x1="0.5" y1="9" x2="18.5" y2="2" /> : null}
      </svg>,
    )
  }
  return <>{marks}</>
}

/**
 * One day's page. Along the very top edge, in the smallest type, one
 * row: when a page goes out, the date, and how long until the next
 * with how many days running there has been one. Under that, something in the arts that
 * happened on the date; then the title, set wide; then the days, today
 * and those before it back to the first, each a page of its own. Under those, five
 * plain columns with the day's feature across the first two and always
 * a picture two columns wide. On a narrow screen it is one column, in
 * page order.
 *
 * The editor's nav also reaches a few days ahead, and to the queue.
 */
function Day({
  page,
  today,
  days,
  editor,
  now,
}: {
  page: ImmortalDayPage
  today: string
  days: string[]
  editor: boolean
  now: Date
}) {
  const { day } = page
  const fact = immortalOnThisDate(day)
  const next = immortalNextOut(now)
  const run = immortalRun(day)
  return (
    <div className="ot-day">
      <p className="ot-edge">
        <span>Beauty &amp; Wisdom served every day at {IMMORTAL_HOUR_SAID}</span>
        <span className="ot-date">{immortalDayFull(day)}</span>
        <span className="ot-run">
          <ImmortalNext at={next.toISOString()} said={immortalWait(next, now)} />
          <span aria-hidden> · </span>
          <Tally days={run} />
          {run} {run === 1 ? 'day' : 'days'} in the Cave
        </span>
      </p>
      {fact ? (
        <header className="ot-top">
          <p className="ot-fact">{fact}</p>
        </header>
      ) : null}
      <h1 className="ot-mast">
        {/* Times, drawn out to three times its width and more: the letters are stretched until the word fills the page; then the mark, as tall as they are, at the far right. */}
        <svg viewBox="0 0 1000 39" role="img" aria-label="Immortal">
          <text x="0" y="38.7" textLength="948" lengthAdjust="spacingAndGlyphs">IMMORTAL</text>
          <g transform="translate(961 0) scale(0.4)"><ImmortalMark /></g>
        </svg>
      </h1>
      <nav className="ot-days" aria-label="Days">
        {days.map((each, nth) => (
          <Fragment key={each}>
            {nth ? <span aria-hidden> / </span> : null}
            {each === day ? (
              <span aria-current="page">{immortalDayLabel(each, today)}</span>
            ) : (
              <Link href={immortalDayPath(each, today)}>{immortalDayLabel(each, today)}</Link>
            )}
          </Fragment>
        ))}
        {editor ? (
          <>
            <span aria-hidden> · </span>
            <Link href={`/immortal/queue?day=${day}`}>Queue</Link>
            <span className="ot-state">
              {' · '}
              {day > today
                ? `${page.edited ? 'set by hand' : 'drafted by rule'}; goes out ${immortalDayLabel(day, today)} at ${IMMORTAL_HOUR_SAID}`
                : page.edited ? 'set by hand' : 'made itself'}
            </span>
          </>
        ) : null}
        <ImmortalDice day={day} />
      </nav>
      <ImmortalBoard
        key={`${day}:${page.edited}:${JSON.stringify(page.layout)}`}
        day={day}
        today={today}
        layout={page.layout}
        items={page.items}
        editor={editor}
        edited={page.edited}
      />
    </div>
  )
}

/** The lines of a list at the foot: a link, or only words. */
function Lines({ lines }: { lines: ImmortalLine[] }) {
  return lines.map(line => (
    <li key={line.key}>
      {line.href ? <a href={line.href} target="_blank" rel="noreferrer">{line.text}</a> : line.text}
    </li>
  ))
}

/** The books and the people as lines, before an editor's changes. */
export function immortalMade(resources: ImmortalResources) {
  return {
    books: resources.books.map(book => ({ key: book.href, text: `${book.work}, ${book.by}`, href: book.href })),
    people: resources.people.map(person => ({ key: person.handle.toLowerCase(), text: `@${person.handle}`, href: `https://x.com/${person.handle}` })),
  }
}

/**
 * A day's page, then the way to the day before and the day after. At
 * the foot, two lists read out of what has been kept, and the site's own
 * particulars: who edits it, its build, where it runs, the latest entry
 * in its log, and the way in. An editor can add to any of it and take
 * from it, in the queue.
 */
export default function Immortal({
  page,
  turns,
  today,
  days,
  editor,
  signedIn,
  resources,
  edits,
}: {
  page: ImmortalDayPage
  /** The day after and the day before; null where there is none. */
  turns: { newer: string | null; older: string | null }
  today: string
  /** The days in the nav, newest first. */
  days: string[]
  editor: boolean
  /** Whether the reader is signed in. Someone who is not is offered the way in, under Meta. */
  signedIn: boolean
  resources: ImmortalResources
  /** The editor's changes to the foot of the page. */
  edits: ImmortalFooterEdits
}) {
  const { day } = page
  const made = immortalMade(resources)
  const books = immortalLines('books', made.books, edits).on
  const people = immortalLines('people', made.people, edits).on
  const particular = (name: string) => !edits.off.meta.includes(name)
  const now = new Date()
  const log = immortalLatestLog()
  // The host fills these in; on a machine of one's own there are none.
  const build = {
    commit: process.env.VERCEL_GIT_COMMIT_SHA ?? '',
    at: process.env.VERCEL ? process.env.IMMORTAL_BUILT ?? '' : '',
    region: process.env.VERCEL_REGION ?? '',
  }
  return (
    <div className="immortal">
      <Day page={page} today={today} days={days} editor={editor} now={now} />
      {turns.newer || turns.older ? (
        <nav className="ot-turns" aria-label="More days">
          {turns.newer ? <Link href={immortalDayPath(turns.newer, today)}>{immortalDayLabel(turns.newer, today)}</Link> : <span />}
          {turns.older ? <Link href={immortalDayPath(turns.older, today)}>{immortalDayLabel(turns.older, today)}</Link> : null}
        </nav>
      ) : null}
      <footer className="ot-resources">
        {books.length ? (
          <section>
            <h2>Books</h2>
            <ul><Lines lines={books} /></ul>
          </section>
        ) : null}
        {people.length ? (
          <section>
            <h2>People</h2>
            <ul><Lines lines={people} /></ul>
          </section>
        ) : null}
        <section className="ot-meta">
          <h2>Meta</h2>
          <ul>
            <Lines lines={immortalLines('meta', [], edits).on} />
            {particular('Editor') ? (
              <li>
                <span>Editor</span> <a href="https://pieratt.com" target="_blank" rel="noreferrer">Ben Pieratt</a>
              </li>
            ) : null}
            {particular('Build') ? (
              <li>
                <span>Build</span>{' '}
                {build.commit ? (
                  <a href={`${SOURCE}/commit/${build.commit}`} target="_blank" rel="noreferrer">{build.commit.slice(0, 7)}</a>
                ) : 'local'}
                {build.at ? `, ${stamp(build.at)}` : ''}
              </li>
            ) : null}
            {particular('Host') ? (
              <li>
                <span>Host</span> Vercel{build.region ? ` (${build.region})` : ''}; Neon for the database, Cloudinary for the pictures
              </li>
            ) : null}
            {particular('Stack') ? (
              <li>
                <span>Stack</span> Next.js 15, React 19, Prisma, Postgres
              </li>
            ) : null}
            {particular('Source') ? (
              <li>
                <span>Source</span> <a href={SOURCE} target="_blank" rel="noreferrer">github.com/pieratt/immortalnews</a>
              </li>
            ) : null}
            {particular('Feed') ? (
              <li>
                <span>Feed</span> <a href="/feed.xml">RSS</a>, a page a day
              </li>
            ) : null}
            {log && particular('Log') ? (
              <li className="ot-log">
                <span>Log</span> v{log.v}, {stamp(log.at)}
                <p>
                  {log.sloppy ? 'sloppy/ ' : ''}
                  {log.text}
                </p>
                <p className="ot-signed">{log.by}</p>
              </li>
            ) : null}
            <li>
              {signedIn ? 'Signed in' : (
                <a href={`/login?callbackUrl=${encodeURIComponent(immortalDayPath(day, today))}`}>Sign in</a>
              )}
              {editor ? <> · <Link href="/immortal/queue?show=footer">Edit the footer</Link></> : null}
            </li>
          </ul>
        </section>
      </footer>
    </div>
  )
}
