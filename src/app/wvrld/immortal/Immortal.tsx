import { Fragment } from 'react'
import Link from 'next/link'
import type { ImmortalDayPage, ImmortalResources } from '@/lib/immortal'
import { immortalOnThisDate } from '@/lib/immortalFacts'
import { immortalDayFull, immortalDayLabel, immortalDayPath } from '@/lib/immortalShared'
import ImmortalBoard from './ImmortalBoard'
import './immortal.css'

/**
 * One day's page. At the very top, the date and something in the arts
 * that happened on it; then the title, set wide; then the days, today
 * and the few before it, each a page of its own. Under those, four
 * plain columns with the day's feature across the first two; and at
 * the foot, three lists read out of what has been kept. On a narrow
 * screen it is one column, in page order.
 *
 * The editor's nav also reaches a few days ahead, and to the queue.
 */
export default function Immortal({
  page,
  today,
  days,
  editor,
  signedIn,
  resources,
}: {
  page: ImmortalDayPage
  today: string
  /** The days in the nav, newest first. */
  days: string[]
  editor: boolean
  /** Whether the reader is signed in. Someone who is not is offered the way in, at the foot. */
  signedIn: boolean
  resources: ImmortalResources
}) {
  const { day } = page
  const fact = immortalOnThisDate(day)
  return (
    <div className="immortal">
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
            <span className="ot-state"> · {page.edited ? 'set by hand' : day > today ? 'as it will make itself' : 'made itself'}</span>
          </>
        ) : null}
      </nav>
      <ImmortalBoard key={`${day}:${page.edited}:${JSON.stringify(page.layout)}`} day={day} layout={page.layout} items={page.items} editor={editor} edited={page.edited} />
      <footer className="ot-resources">
        <section>
          <h2>Books</h2>
          <ul>
            {resources.books.map(book => (
              <li key={book.href}>
                <a href={book.href} target="_blank" rel="noreferrer"><cite>{book.work}</cite>, {book.by}</a>
              </li>
            ))}
          </ul>
        </section>
        <section>
          <h2>People</h2>
          <ul>
            {resources.people.map(person => (
              <li key={person.handle}>
                <a href={`https://x.com/${person.handle}`} target="_blank" rel="noreferrer">@{person.handle}</a>
              </li>
            ))}
          </ul>
        </section>
        <section>
          <h2>Sites</h2>
          <ul>
            {resources.sites.map(site => (
              <li key={site.host}>
                <a href={`https://${site.host}`} target="_blank" rel="noreferrer">{site.host}</a>
              </li>
            ))}
          </ul>
        </section>
      </footer>
      {signedIn ? null : (
        <footer className="ot-foot">
          <a href={`/login?callbackUrl=${encodeURIComponent(immortalDayPath(day, today))}`}>Sign in</a>
        </footer>
      )}
    </div>
  )
}
