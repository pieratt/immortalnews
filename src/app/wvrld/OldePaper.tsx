import type { OldePageDesk } from '@/lib/oldeLinks'
import { OLDE_TOP_FIVE_NAME } from '@/lib/oldeTopFive'
import type { OldePaperItem } from '@/lib/oldePaper'
import OldePaperActions from './OldePaperActions'
import OldePaperFigure from './OldePaperFigure'

export type OldePaperSection = {
  kind: OldePageDesk
  href: string
  /** Everything in the folder, not just the five shown. */
  total: number
  items: OldePaperItem[]
}

const two = (value: number) => String(value).padStart(2, '0')

/**
 * The plain dashboard: one topic a cell, three to a row, every line a
 * headline with its source, date, and Like / Save / Share beneath.
 * /{handle}/paper
 */
export default function OldePaper({
  owner,
  edition,
  sections,
  canAct,
}: {
  owner: string
  /** Date of the newest line on the page. */
  edition: { when: string; datetime: string } | null
  sections: OldePaperSection[]
  canAct: boolean
}) {
  const lines = sections.reduce((sum, section) => sum + section.items.length, 0)
  return (
    <div className="olde-paper">
      <header className="olde-paper-mast">
        <span className="olde-paper-mast-cell">{owner}</span>
        <span className="olde-paper-mast-cell">
          {two(sections.length)} topics, {lines} links
        </span>
        <span className="olde-paper-mast-cell">
          {edition ? <>Updated <time dateTime={edition.datetime}>{edition.when}</time></> : null}
        </span>
      </header>
      {sections.map((section, index) => {
        const name = OLDE_TOP_FIVE_NAME[section.kind]
        return (
          <section key={section.kind} className="olde-paper-group" aria-label={name}>
            <header className="olde-paper-head">
              <span className="olde-paper-no" aria-hidden="true">{two(index + 1)}</span>
              <a className="olde-paper-kicker" href={section.href}>{name}</a>
              <a className="olde-paper-more" href={section.href} aria-label={`All ${section.total} in ${name}`}>
                {section.total}
              </a>
            </header>
            <ul className="olde-paper-list">
              {section.items.map((item, line) => (
                <li key={item.id} className="olde-paper-item">
                  {line === 0 && item.image ? (
                    <OldePaperFigure
                      href={item.href}
                      external={item.external}
                      src={item.image}
                      fallback={item.fallback}
                      fit={item.fit}
                    />
                  ) : null}
                  <a
                    className="olde-paper-hed"
                    href={item.href}
                    title={item.full !== item.title ? item.full : undefined}
                    {...(item.external ? { target: '_blank', rel: 'noreferrer' } : {})}
                  >
                    {item.title}
                  </a>
                  <span className="olde-paper-meta">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img className="olde-paper-favicon" src={item.favicon} alt="" width={12} height={12} loading="lazy" />
                    <span className="olde-paper-domain">{item.source}</span>
                    <time className="olde-paper-when" dateTime={item.datetime}>{item.when}</time>
                    <OldePaperActions
                      id={item.id}
                      href={item.external ? item.href : `/quote/${item.id}`}
                      likes={item.likes}
                      liked={item.liked}
                      canAct={canAct}
                    />
                  </span>
                </li>
              ))}
            </ul>
          </section>
        )
      })}
    </div>
  )
}
