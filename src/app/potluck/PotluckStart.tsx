'use client'

import Link from 'next/link'
import { useState } from 'react'
import { POTLUCK_BANNERS } from './PotluckBanners'
import {
  POTLUCK_KIND,
  potluckHeadline,
  potluckPath,
  potluckShareUrl,
  xComposeUrl,
  type PotluckKind,
} from '@/lib/potluckShared'

type Mine = { slug: string; kind: PotluckKind; text: string | null; posted: boolean; posts: number; createdAt: string }

type Made =
  | { state: 'making'; kind: PotluckKind }
  | { state: 'made'; kind: PotluckKind; url: string; path: string; copied: boolean }
  | { state: 'login' }
  | { state: 'failed' }

/**
 * Put text on the clipboard that is not known yet. Safari only lets a
 * page write to the clipboard in the same breath as the click, so the
 * write is begun at once and handed a promise of the text.
 */
async function copyWhenReady(text: Promise<string>) {
  try {
    if (typeof ClipboardItem !== 'undefined' && navigator.clipboard?.write) {
      const blob = text.then(value => new Blob([value], { type: 'text/plain' }))
      await navigator.clipboard.write([new ClipboardItem({ 'text/plain': blob })])
      return true
    }
  } catch {
    // Fall through to the plain way.
  }
  try {
    await navigator.clipboard.writeText(await text)
    return true
  } catch {
    return false
  }
}

const LOGIN = `/login?callbackUrl=${encodeURIComponent('/potluck')}`

export default function PotluckStart({ viewer, potlucks }: { viewer: { handle: string; name: string } | null; potlucks: Mine[] }) {
  const [made, setMade] = useState<Made | null>(null)
  const [mine, setMine] = useState(potlucks)

  async function start(kind: PotluckKind) {
    if (!viewer) {
      setMade({ state: 'login' })
      return
    }
    setMade({ state: 'making', kind })
    const request = fetch('/api/potluck', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ kind }),
    }).then(async response => {
      if (!response.ok) throw new Error(response.status === 401 ? 'login' : 'failed')
      return await response.json() as { slug: string; path: string }
    })
    const url = request.then(made => potluckShareUrl(made.slug, window.location))
    // Begun before the request answers, while the click still counts.
    const copying = copyWhenReady(url)
    try {
      const potluck = await request
      const copied = await copying
      setMade({ state: 'made', kind, url: await url, path: potluck.path, copied })
      setMine(now => [{ slug: potluck.slug, kind, text: null, posted: false, posts: 0, createdAt: new Date().toISOString() }, ...now])
    } catch (error) {
      setMade({ state: error instanceof Error && error.message === 'login' ? 'login' : 'failed' })
    }
  }

  async function copyAgain() {
    if (made?.state !== 'made') return
    const copied = await copyWhenReady(Promise.resolve(made.url))
    setMade({ ...made, copied })
  }

  return (
    <main className="pl-page pl-start">
      <header className="pl-head">
        <Link className="pl-home" href="/">wvrld</Link>
        <h1 className="pl-title">
          Potluck <span>Ask for favorites on X. Everyone brings one, and this page sets the table.</span>
        </h1>
      </header>

      <ul className="pl-banners">
        {POTLUCK_BANNERS.map(banner => {
          const info = POTLUCK_KIND[banner.kind]
          return (
            <li key={banner.kind} className="pl-banner">
              <button
                type="button"
                className="pl-banner-art"
                disabled={made?.state === 'making'}
                onClick={() => start(banner.kind)}
                aria-label={`${info.start}: copies a link to post`}
              >
                {banner.art}
              </button>
              <p className="pl-banner-label">
                <strong>{info.start}</strong> <span>Copies a link to post</span>
              </p>
            </li>
          )
        })}
      </ul>

      {made && (
        <section className="pl-made" aria-live="polite">
          {made.state === 'making' && <p>Setting the table…</p>}
          {made.state === 'failed' && <p>That did not work. Try again in a moment.</p>}
          {made.state === 'login' && (
            <p>Starting a potluck needs a wvrld account. <a href={LOGIN}>Sign in</a></p>
          )}
          {made.state === 'made' && (
            <>
              <h2>{made.copied ? 'Link copied.' : 'Your link is ready.'} <span>Paste it into a post on X and ask away.</span></h2>
              <div className="pl-link">
                <input readOnly value={made.url} onFocus={event => event.currentTarget.select()} aria-label="Your potluck's link" />
                <button type="button" onClick={copyAgain}>{made.copied ? 'Copy again' : 'Copy'}</button>
              </div>
              <p className="pl-made-next">
                <a href={xComposeUrl(made.url, POTLUCK_KIND[made.kind].ask)} target="_blank" rel="noopener noreferrer">Write the post on X<span className="pl-arrow" aria-hidden="true">↗</span></a>
                <Link href={made.path}>See the page</Link>
              </p>
            </>
          )}
        </section>
      )}

      <ol className="pl-steps">
        <li><strong>Pick a potluck.</strong> A link to a new page is copied.</li>
        <li><strong>Post it on X.</strong> Ask for favorites, or share yours.</li>
        <li><strong>Watch it fill.</strong> Every reply lands on the page, sorted into a list.</li>
      </ol>

      {mine.length > 0 && (
        <section className="pl-mine">
          <h2>Your potlucks</h2>
          <ul>
            {mine.map(one => (
              <li key={one.slug}>
                <Link href={potluckPath(one.slug)}>
                  <strong>{one.text ? potluckHeadline(one.text) : POTLUCK_KIND[one.kind].title}</strong>{' '}
                  <span>{one.posted ? `${Math.max(one.posts - 1, 0)} ${one.posts - 1 === 1 ? 'reply' : 'replies'}` : 'Not posted yet'}</span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}

      <footer className="pl-foot">
        <p>{viewer ? `Signed in as ${viewer.name}.` : <>Potlucks are started by wvrld members. <a href={LOGIN}>Sign in</a></>}</p>
      </footer>
    </main>
  )
}
