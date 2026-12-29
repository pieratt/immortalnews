import type { CSSProperties } from 'react'
import { IMMORTAL_PORTALS } from '@/lib/immortalFooter'
import type { ImmortalPortal } from '@/lib/immortalPortals'
import { immortalBareUrl, type ImmortalPortalId } from '@/lib/immortalShared'

/** The shape of a picture or of a row of them, a width over a height, for the stylesheet. */
const by = (numbers: Record<string, number>) => numbers as unknown as CSSProperties

/** How each name is broken, so every line of it is a word or two drawn out to the width of the column. */
const NAMES: Record<ImmortalPortalId, string[]> = {
  bca: ['BOOK COVER', 'ARCHIVE'],
  gfe: ['GRAPHICS', 'FROM EARTH'],
  daywreckers: ['DAYWRECKERS'],
}

/** A heading in the title's letters, bold, each line of it drawn out to the width of the column. */
export function Stretched({ lines, name }: { lines: string[]; name: string }) {
  return (
    <svg viewBox={`0 0 1000 ${lines.length * 82 - 14}`} preserveAspectRatio="none" role="img" aria-label={name}>
      {lines.map((line, nth) => (
        <text key={line} x="0" y={67 + nth * 82} textLength="1000" lengthAdjust="spacingAndGlyphs">{line}</text>
      ))}
    </svg>
  )
}

/** Another of the house's sites: its name, in the title's letters, and what is shown of it. */
function Head({ id, under }: { id: ImmortalPortalId; under: string }) {
  const site = IMMORTAL_PORTALS.find(each => each.id === id)!
  return (
    <>
      <h2 className="ot-portal-name">
        <a href={site.href} target="_blank" rel="noreferrer" draggable={false}>
          <Stretched lines={NAMES[id]} name={site.name} />
        </a>
      </h2>
      <p className="ot-portal-under">{under}</p>
    </>
  )
}

/**
 * A window onto one of the house's other sites, a thing in the day's
 * columns like any other: the day's cover from Book Cover Archive; an
 * artist's work from Graphics from Earth, hung as a block; or three
 * links from Daywreckers.
 */
export default function ImmortalPortals({ portal }: { portal: ImmortalPortal }) {
  if (portal.id === 'bca') {
    return (
      <>
        <Head id="bca" under="One cover a day from bookcoverarchive.com" />
        <a className="ot-cover" href={portal.href} target="_blank" rel="noreferrer" draggable={false}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={portal.image} alt="" loading="lazy" draggable={false} style={portal.ratio ? { aspectRatio: `1 / ${portal.ratio}` } : undefined} />
          <span>{portal.title}</span>
        </a>
      </>
    )
  }
  if (portal.id === 'gfe') {
    const picture = ({ src, ratio }: { src: string; ratio: number }) => (
      <a key={src} href={portal.href} target="_blank" rel="noreferrer" draggable={false} style={by({ '--r': ratio })}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={src} alt={`From ${portal.name}`} loading="lazy" draggable={false} />
      </a>
    )
    return (
      <>
        <Head id="gfe" under={`${portal.latest ? 'Latest' : 'Featured'} from graphicsfromearth.com`} />
        <div className="ot-wall">
          {picture(portal.wall.first)}
          {portal.wall.rows.map(({ row, ratio }) => (
            <div key={row[0].src} className="ot-wall-row" style={by({ '--row': ratio })}>{row.map(picture)}</div>
          ))}
        </div>
        <h3><a href={portal.href} target="_blank" rel="noreferrer" draggable={false}>{portal.name}</a></h3>
        {portal.about ? <p>{portal.about}</p> : null}
        <p className="ot-portal-under">{portal.count} images</p>
      </>
    )
  }
  return (
    <>
      <Head id="daywreckers" under="Three at random from daywreckers.com, new every day" />
      <ul className="ot-wrecks">
        {portal.links.map(link => (
          <li key={link.href}>
            {link.image ? (
              <a href={link.href} target="_blank" rel="noreferrer" tabIndex={-1} aria-hidden draggable={false}>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={link.image} alt="" loading="lazy" referrerPolicy="no-referrer" draggable={false} />
              </a>
            ) : null}
            <a href={link.href} target="_blank" rel="noreferrer" draggable={false}>{immortalBareUrl(link.href)}</a>
            {/[\p{L}\p{N}]/u.test(link.title) ? <p>{link.title}</p> : null}
          </li>
        ))}
      </ul>
    </>
  )
}
