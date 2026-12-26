'use client'

import { type ReactElement } from 'react'
import { OLDE_BIO_CARD_ID } from '@/lib/oldeDashboardOrder'
import { type OldeBannerCrop } from '@/lib/oldeTechShared'

export type OldeProfileBio = {
  name?: string | null
  handle?: string | null
  avatar?: {
    src?: string | null
    crop?: OldeBannerCrop | null
    color?: string
    colorTo?: string
  } | null
  description?: string | null
  website?: string | null
  location?: string | null
  items?: number
  generation?: number | null
}

function siteHref(url: string) {
  return /^https?:\/\//i.test(url) ? url : `https://${url}`
}

function siteLabel(url: string) {
  try {
    return new URL(siteHref(url)).hostname.replace(/^www\./, '')
  } catch {
    return url.replace(/^https?:\/\//i, '').replace(/\/$/, '')
  }
}

type BioLine = { text: string; href?: string }

/**
 * The profile dashboard's lead card: name, bio, then a list for the handle,
 * place, site, generation, and post count. Set like a VV radio card.
 */
export function oldeProfileBioCard(bio: OldeProfileBio): ReactElement {
  const name = bio.name?.trim() || ''
  const handle = bio.handle?.trim() || ''
  const description = bio.description?.trim() || ''
  const website = bio.website?.trim() || ''
  const location = bio.location?.trim() || ''
  const posts = bio.items && bio.items > 0 ? bio.items : 0
  const generation = bio.generation && bio.generation > 1 ? bio.generation : 0
  const title = name || (handle ? `@${handle}` : '')
  const lines: BioLine[] = [
    name && handle ? { text: `@${handle}` } : null,
    location ? { text: location } : null,
    website ? { text: siteLabel(website), href: siteHref(website) } : null,
    generation ? { text: `gen ${generation}` } : null,
    posts ? { text: `${posts} ${posts === 1 ? 'post' : 'posts'}` } : null,
  ].filter((line): line is BioLine => line != null)

  return (
    <div
      key={OLDE_BIO_CARD_ID}
      data-arrange-id={OLDE_BIO_CARD_ID}
      data-arrange-pinned=""
      className="olde-profile-bio-cell is-card"
    >
      <article className="olde-quote is-radio-page olde-profile-bio-card">
        <div className="olde-radio-card">
          <blockquote className="olde-quote-text">
            <span className="olde-quote-marklight">
              {title ? <span className="olde-quote-mark-text">{title}</span> : null}
              {description ? (
                <span className="olde-title-url olde-profile-bio-note">{description}</span>
              ) : null}
              {lines.length ? (
                <span className="olde-profile-bio-list">
                  {lines.map(line =>
                    line.href ? (
                      <a
                        key={line.text}
                        className="olde-profile-bio-line"
                        href={line.href}
                        target="_blank"
                        rel="noreferrer"
                      >
                        {line.text}
                      </a>
                    ) : (
                      <span key={line.text} className="olde-profile-bio-line">{line.text}</span>
                    ),
                  )}
                </span>
              ) : null}
            </span>
          </blockquote>
        </div>
      </article>
      <span className="olde-profile-bio-label">Bio</span>
    </div>
  )
}
