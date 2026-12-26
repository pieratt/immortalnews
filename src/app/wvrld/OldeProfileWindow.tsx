'use client'

import { useEffect, useState, type CSSProperties, type ReactNode } from 'react'
import Link from 'next/link'
import type { OldeGridMove } from '@/lib/oldeGridOrder'
import { oldeAvatarCropVars, oldeProfilePath, type OldeBannerCrop } from '@/lib/oldeTechShared'
import OldeWindow from './OldeWindow'
import QuoteCard, { type QuoteWithRefs } from './QuoteCard'
import { type OldeProfileCard } from './OldeFeedTabs'

type ActivityGroup = {
  root: QuoteWithRefs
  move?: OldeGridMove | null
}

export type OldeProfileFace = {
  src?: string | null
  crop?: OldeBannerCrop | null
  color?: string
  colorTo?: string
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

/**
 * The profile as a desktop window: face, name, description, then the
 * rest of the record as one centered list.
 */
export default function OldeProfileWindow({
  open,
  onClose,
  profile,
  face,
}: {
  open: boolean
  onClose: () => void
  profile: OldeProfileCard
  face?: OldeProfileFace | null
}) {
  const handle = profile.handle.trim()
  const name = profile.name?.trim() || (handle ? `@${handle}` : '')
  const description = profile.description?.trim() || ''
  const website = profile.website?.trim() || ''
  const location = profile.location?.trim() || ''
  const posts = profile.items > 0 ? profile.items : 0
  const [events, setEvents] = useState<ActivityGroup[] | null>(null)
  useEffect(() => {
    if (!open || !profile.profileId) return
    const controller = new AbortController()
    const params = new URLSearchParams({
      scope: 'profile',
      profileId: String(profile.profileId),
      view: 'mosaic',
      mix: '1',
      mode: 'threads',
      desk: 'all',
      sort: 'recent',
      pageSize: '3',
      offset: '0',
      seed: '0',
    })
    fetch(`/api/quotes/page?${params}`, { signal: controller.signal })
      .then(response => response.ok ? response.json() : null)
      .then(body => {
        const groups = Array.isArray(body?.groups) ? body.groups as ActivityGroup[] : []
        setEvents(groups.slice(0, 3))
      })
      .catch(error => {
        if (error instanceof DOMException && error.name === 'AbortError') return
        setEvents([])
      })
    return () => controller.abort()
  }, [open, profile.profileId])
  const facts: ReactNode[] = [
    handle ? `@${handle}` : null,
    location || null,
    website ? (
      <a href={siteHref(website)} target="_blank" rel="noreferrer">
        {siteLabel(website)}
      </a>
    ) : null,
    posts ? String(posts) : null,
  ].filter((item): item is ReactNode => item != null)

  return (
    <OldeWindow
      id="member"
      title={name || 'Profile'}
      ariaLabel={name ? `${name} profile` : 'Profile'}
      open={open}
      onClose={onClose}
      defaultSize={{ w: 350, h: 500 }}
      autoHeight={false}
      className="olde-window olde-window-flush olde-member-window"
    >
      <div className="olde-member-body">
        <span
          className={`olde-member-face${face?.src ? ' has-photo' : ''}${face?.color ? ' has-aspect' : ''}`}
          style={
            {
              ...(face?.color
                ? { '--olde-aspect': face.color, '--olde-aspect-to': face.colorTo || face.color }
                : {}),
              ...(face?.src ? oldeAvatarCropVars(face.crop) : {}),
            } as CSSProperties
          }
          aria-hidden
        >
          {face?.src ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={face.src} alt="" />
          ) : null}
        </span>
        {name ? <h2 className="olde-member-name">{name}</h2> : null}
        {description ? <p className="olde-member-note">{description}</p> : null}
        {facts.length ? (
          <ul className="olde-member-facts">
            {facts.map((fact, index) => (
              <li key={index}>{fact}</li>
            ))}
          </ul>
        ) : null}
        {events && events.length ? (
          <section className="olde-member-activity" aria-label="Recent activity">
            <p className="olde-member-activity-bar">
              <Link href={`${oldeProfilePath(handle)}?all=1`}>See All</Link>
            </p>
            <div className="olde-page is-all is-mosaic olde-member-feed">
              <div className="olde-activity-list">
                {events.map(group => (
                  <div key={group.move ? `move:${group.move.id}` : group.root.id} className="olde-thread">
                    <QuoteCard
                      quote={group.root}
                      activityMove={group.move ?? null}
                      forceActivity
                      likedByViewer={false}
                      canDelete={false}
                      viewerCanAct={false}
                    />
                  </div>
                ))}
              </div>
            </div>
          </section>
        ) : null}
      </div>
    </OldeWindow>
  )
}
