'use client'

import Link from 'next/link'
import { useEffect, useRef, useState } from 'react'
import {
  POTLUCK_KIND,
  potluckHeadline,
  potluckQuoteSplit,
  potluckShareUrl,
  xComposeUrl,
  xReplyUrl,
  type PotluckCard,
  type PotluckReply,
  type PotluckView,
} from '@/lib/potluckShared'

/** How often an open page asks to be brought up to date, by what it is waiting for. */
const WAITING_MS = 20_000
const READING_MS = 2_500
const LIVE_MS = 90_000

/**
 * A cover: the picture, or the name set in type when there is none or
 * it will not load. `bare` leaves nothing in its place instead: a recipe
 * with no photo is better as words alone.
 */
function Cover({ card, eager, bare }: { card: PotluckCard; eager: boolean; bare: boolean }) {
  const [broken, setBroken] = useState(false)
  const label = `${card.title}${card.creator ? `, ${card.creator}` : ''}`
  if (!card.cover || broken) {
    if (bare) return null
    return (
      <div className="pl-cover is-typeset" role="img" aria-label={label}>
        <strong>{card.title}</strong>
        <span>{card.creator}</span>
      </div>
    )
  }
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      className="pl-cover"
      src={card.cover}
      alt={label}
      loading={eager ? 'eager' : 'lazy'}
      decoding="async"
      referrerPolicy="no-referrer"
      onError={() => setBroken(true)}
      // Open Library answers a missing cover with a one-pixel picture.
      onLoad={event => { if (event.currentTarget.naturalWidth < 10) setBroken(true) }}
    />
  )
}

function Avatar({ reply }: { reply: PotluckReply }) {
  const [broken, setBroken] = useState(false)
  if (!reply.avatar || broken) {
    return <span className="pl-avatar is-letter" aria-hidden="true">{reply.name.charAt(0).toUpperCase()}</span>
  }
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img className="pl-avatar" src={reply.avatar} width={28} height={28} alt="" loading="lazy" decoding="async" referrerPolicy="no-referrer" onError={() => setBroken(true)} />
  )
}

/** What one person said, with the words that name the thing marked. */
function Reply({ reply }: { reply: PotluckReply }) {
  const parts = potluckQuoteSplit(reply.text, reply.quote)
  return (
    <figure className={reply.own ? 'pl-reply is-own' : 'pl-reply'}>
      <blockquote className="pl-words" cite={reply.url}>
        {parts ? <>{parts[0]}<mark>{parts[1]}</mark>{parts[2]}</> : reply.text}
      </blockquote>
      <figcaption>
        <a className="pl-who" href={reply.url} target="_blank" rel="noopener noreferrer" aria-label={`${reply.name} (@${reply.handle}), the post on X`}>
          <Avatar reply={reply} />
          <span className="pl-byline">
            <strong>{reply.name}</strong>{' '}
            <span className="pl-handle">@{reply.handle}<span className="pl-arrow" aria-hidden="true">↗</span></span>
          </span>
        </a>
      </figcaption>
    </figure>
  )
}

/** What the maker sees before the post is found: the link again, and a way to point at a post by hand. */
function Waiting({ view, onView }: { view: PotluckView; onView: (view: PotluckView) => void }) {
  const info = POTLUCK_KIND[view.kind]
  const [url, setUrl] = useState('')
  const [copied, setCopied] = useState(false)
  const [post, setPost] = useState('')
  const [note, setNote] = useState('')
  const [busy, setBusy] = useState(false)

  useEffect(() => setUrl(potluckShareUrl(view.slug, window.location)), [view.slug])

  async function copy() {
    try {
      await navigator.clipboard.writeText(url)
      setCopied(true)
    } catch {
      setCopied(false)
    }
  }

  async function bind(event: React.FormEvent) {
    event.preventDefault()
    setBusy(true)
    setNote('')
    const response = await fetch(`/api/potluck/${view.slug}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ post }),
    }).catch(() => null)
    setBusy(false)
    if (response?.ok) {
      onView(await response.json())
      return
    }
    const error = response ? (await response.json().catch(() => null))?.error : null
    setNote(
      error === 'not_a_post' ? 'That is not the address of a post on X.'
        : error === 'post_not_found' ? 'X has no public post at that address.'
          : error === 'x_credits' ? 'X would not answer: the developer account is out of credits.'
            : 'That did not work. Try again in a moment.',
    )
  }

  return (
    <section className="pl-made">
      <h2>Not posted yet. <span>Paste this link into a post on X and ask away.</span></h2>
      <div className="pl-link">
        <input readOnly value={url} onFocus={event => event.currentTarget.select()} aria-label="This potluck's link" />
        <button type="button" onClick={copy}>{copied ? 'Copied' : 'Copy'}</button>
      </div>
      <p className="pl-made-next">
        <a href={xComposeUrl(url, info.ask)} target="_blank" rel="noopener noreferrer">Write the post on X<span className="pl-arrow" aria-hidden="true">↗</span></a>
      </p>
      <form className="pl-bind" onSubmit={bind}>
        <label htmlFor="pl-bind-post">Already posted, or want an older thread? Paste the post’s address.</label>
        <div className="pl-link">
          <input id="pl-bind-post" value={post} onChange={event => setPost(event.target.value)} placeholder="https://x.com/you/status/…" inputMode="url" autoComplete="off" />
          <button type="submit" disabled={busy || !post.trim()}>{busy ? 'Looking…' : 'Use it'}</button>
        </div>
        {note && <p className="pl-note" role="alert">{note}</p>}
      </form>
    </section>
  )
}

export default function PotluckList({ initial }: { initial: PotluckView }) {
  const [view, setView] = useState(initial)
  const [tab, setTab] = useState<'list' | 'done'>('list')
  const latest = useRef(view)
  latest.current = view
  const info = POTLUCK_KIND[view.kind]

  // Keep the page in step with the thread for as long as it is open and in view.
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout>
    let over = false
    const look = async () => {
      if (over) return
      if (!document.hidden) {
        const response = await fetch(`/api/potluck/${initial.slug}/sync`, { method: 'POST' }).catch(() => null)
        if (response?.ok && !over) setView(await response.json())
      }
      const now = latest.current
      timer = setTimeout(look, !now.root ? WAITING_MS : now.unread > 0 ? READING_MS : LIVE_MS)
    }
    look()
    return () => {
      over = true
      clearTimeout(timer)
    }
  }, [initial.slug])

  async function mark(card: PotluckCard) {
    // Move it at once; the answer from the server settles it.
    setView(now => ({ ...now, cards: now.cards.map(one => (one.key === card.key ? { ...one, read: !card.read } : one)) }))
    const response = await fetch(`/api/potluck/${view.slug}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ key: card.key, read: !card.read }),
    }).catch(() => null)
    if (response?.ok) setView(await response.json())
  }

  const open = view.cards.filter(card => !card.read)
  const done = view.cards.filter(card => card.read)
  const showing = tab === 'done' && done.length ? done : open
  const root = view.root
  const many = info.many.charAt(0).toUpperCase() + info.many.slice(1)

  return (
    <main className="pl-page" data-kind={view.kind}>
      <header className="pl-head">
        {view.maker
          ? <Link className="pl-home" href={`/${view.maker.handle}`}>{view.maker.name}</Link>
          : <Link className="pl-home" href="/potluck">Potluck</Link>}
        <h1 className="pl-title">
          {info.title}{' '}
          {root
            ? <a href={root.url} target="_blank" rel="noopener noreferrer">{potluckHeadline(root.text)}</a>
            : <span>Waiting for its post on X.</span>}
        </h1>
      </header>

      {!root && view.owner && <Waiting view={view} onView={setView} />}
      {!root && !view.owner && (
        <p className="pl-empty">This page fills in once its link has been posted on X. Check back in a minute.</p>
      )}
      {view.owner && view.syncState === 'credits' && (
        <p className="pl-note" role="status">
          X is not answering: the developer account is out of credits, so new posts are not being fetched.
          Top it up at console.x.com and this page catches up on its own.
        </p>
      )}

      {root && (
        <>
          <div className="pl-tabs" role="group" aria-label="Show">
            <button type="button" className="pl-tab" aria-pressed={showing === open} onClick={() => setTab('list')}>
              {many}<span className="pl-count">{open.length}</span>
            </button>
            {done.length > 0 && (
              <button type="button" className="pl-tab" aria-pressed={showing === done} onClick={() => setTab('done')}>
                {info.done}<span className="pl-count">{done.length}</span>
              </button>
            )}
            {view.unread > 0 && <span className="pl-reading" role="status">Reading {view.unread} {view.unread === 1 ? 'post' : 'posts'}…</span>}
          </div>

          <ul className="pl-grid">
            {showing.map((card, at) => (
              <li key={card.key} className="pl-book">
                <div className="pl-top">
                  <div className="pl-shelf"><Cover card={card} eager={at < 3} bare={view.kind !== 'books'} /></div>
                  <div className="pl-label">
                    <h2 className="pl-name">{card.link ? <a href={card.link} target="_blank" rel="noopener noreferrer">{card.title}</a> : card.title}</h2>
                    <p className="pl-author">{card.creator}</p>
                  </div>
                </div>
                {card.replies.map(reply => <Reply key={reply.postId} reply={reply} />)}
                {view.owner && (
                  <button type="button" className="pl-mark" onClick={() => mark(card)}>
                    {card.read ? info.undo : info.doIt}
                  </button>
                )}
              </li>
            ))}
            <li className="pl-book is-open">
              <a href={xReplyUrl(root.postId)} target="_blank" rel="noopener noreferrer">
                <div className="pl-top">
                  <div className="pl-shelf"><div className="pl-cover is-blank" aria-hidden="true">+</div></div>
                  <div className="pl-label">
                    <h2 className="pl-name">{info.invite}</h2>
                    <p className="pl-author">Reply<span className="pl-arrow" aria-hidden="true">↗</span></p>
                  </div>
                </div>
              </a>
            </li>
          </ul>

          <footer className="pl-foot">
            <p>
              Words from <a href={root.url} target="_blank" rel="noopener noreferrer">the thread</a> on X.{' '}
              {view.kind === 'books'
                ? <>Covers from <a href="https://openlibrary.org" target="_blank" rel="noopener noreferrer">Open Library</a>.</>
                : `${info.pictures}.`}{' '}
              <Link href="/potluck">Start your own potluck</Link>.
            </p>
          </footer>
        </>
      )}
    </main>
  )
}
