'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import Link from 'next/link'
import type { ImmortalFacets, ImmortalQueued } from '@/lib/immortal'
import { IMMORTAL_SWATCHES, type ImmortalHue } from '@/lib/immortalColor'
import { immortalDayLabel, immortalDayPath, type ImmortalRef } from '@/lib/immortalShared'
import { immortalThemeName } from '@/lib/immortalThemes'
import ImmortalFootDesk from './ImmortalFootDesk'

type Kind = 'media' | 'quotes'

/** What the queue is narrowed to. */
type Ask = {
  kind: Kind
  theme: string | null
  hue: ImmortalHue | null
  source: string | null
  byColor: boolean
  /** A post: the pictures most like its picture, in place of everything else asked. */
  like: number | null
}

/** A list as it stood, to come back to: what was asked, what had loaded, and how far down the page was. */
type Stood = { ask: Ask; items: ImmortalQueued[]; next: number | null; total: number | null; done: boolean; scroll: number }

function address(ask: Ask, from: number | null) {
  if (ask.like !== null) return `/api/immortal/queue?like=${ask.like}${from ? `&from=${from}` : ''}`
  const params = new URLSearchParams({ kind: ask.kind })
  if (ask.theme) params.set('theme', ask.theme)
  if (ask.source) params.set('source', ask.source)
  if (ask.kind === 'media' && ask.hue) params.set('hue', ask.hue)
  if (ask.kind === 'media' && ask.byColor) params.set('order', 'color')
  if (from) params.set('from', String(from))
  return `/api/immortal/queue?${params}`
}

/**
 * The editor's queue: everything there is to put on a page, pictures
 * and films newest first, or the passages. It goes on for as long as
 * there is more. Choose a day at the top; "Add" puts a thing on that
 * day's page (taking it off any other coming day it was set on), and
 * "Delete" keeps it off every page until it is brought back. Under each
 * thing is the day whose page it is on, if any, and what it is about.
 *
 * Under the top line the queue can be narrowed: to a theme (which holds
 * as you go between pictures and passages, so a day can be gathered
 * around one), to where things are from, and, for pictures, to a color,
 * or laid out through the spectrum.
 *
 * Click a picture and the queue becomes that picture and the ones most
 * like it, the most alike first: in how they look, and in what they
 * are about. Click another there to go on from it; "Back" returns to
 * the list as it was left, at the same place.
 *
 * "Footer" puts the queue aside for the foot of the page
 * (`ImmortalFootDesk`), which is the same whatever the day.
 */
export default function ImmortalQueue({
  today,
  days,
  start,
  facets,
  footing: footingFirst,
  footer,
}: {
  today: string
  days: { day: string; label: string }[]
  start: string
  facets: ImmortalFacets
  /** Whether to open on the foot of the page in place of the queue. */
  footing: boolean
  footer: React.ComponentProps<typeof ImmortalFootDesk>
}) {
  const [footing, setFooting] = useState(footingFirst)
  const [day, setDay] = useState(start)
  const [ask, setAsk] = useState<Ask>({ kind: 'media', theme: null, hue: null, source: null, byColor: false, like: null })
  const { kind } = ask
  const [items, setItems] = useState<ImmortalQueued[]>([])
  const [next, setNext] = useState<number | null>(null)
  const [total, setTotal] = useState<number | null>(null)
  const [done, setDone] = useState(false)
  const [failed, setFailed] = useState(false)
  const loading = useRef(false)
  const foot = useRef<HTMLDivElement>(null)
  // Which list a load belongs to, so a slow answer for the other one is dropped.
  const run = useRef(0)
  // The lists left behind by clicking into a picture, the latest last; and one of them on its way back.
  const behind = useRef<Stood[]>([])
  const returning = useRef<Stood | null>(null)
  const [depth, setDepth] = useState(0)
  // What has been added or deleted since the page opened, so a list come back to shows it.
  const changed = useRef(new Map<string, Partial<ImmortalQueued>>())

  const more = useCallback(async (from: number | null, mine: number, which: Ask) => {
    if (loading.current) return
    loading.current = true
    try {
      const res = await fetch(address(which, from))
      if (!res.ok) throw new Error('no queue')
      const page = (await res.json()) as { items: ImmortalQueued[]; next: number | null; total: number }
      if (run.current !== mine) return
      setItems(have => [...have, ...page.items])
      setNext(page.next)
      setTotal(page.total)
      setDone(page.next === null)
    } catch {
      if (run.current === mine) setFailed(true)
    } finally {
      loading.current = false
    }
  }, [])

  useEffect(() => {
    const mine = ++run.current
    loading.current = false
    setFailed(false)
    const back = returning.current
    returning.current = null
    if (back && back.ask === ask) {
      // Coming back: the list as it was left, with nothing read again.
      setItems(back.items.map(each => ({ ...each, ...changed.current.get(each.item.key) })))
      setNext(back.next)
      setTotal(back.total)
      setDone(back.done)
      const frame = window.requestAnimationFrame(() => window.scrollTo(0, back.scroll))
      return () => window.cancelAnimationFrame(frame)
    }
    setItems([])
    setNext(null)
    setTotal(null)
    setDone(false)
    void more(null, mine, ask)
  }, [ask, more])

  /** Into a picture: the ones most like it. The list being left is kept, to come back to. */
  const into = (id: number) => {
    behind.current.push({ ask, items, next, total, done, scroll: window.scrollY })
    setDepth(behind.current.length)
    setAsk({ ...ask, kind: 'media', like: id })
    window.scrollTo(0, 0)
  }

  const back = () => {
    const stood = behind.current.pop()
    setDepth(behind.current.length)
    if (!stood) return setAsk(have => ({ ...have, like: null }))
    returning.current = stood
    setAsk(stood.ask)
  }

  /** Out of the pictures like one, to a list of its own: nothing is kept to come back to. */
  const leave = (to: Partial<Ask>) => {
    behind.current = []
    setDepth(0)
    setAsk(have => ({ ...have, ...to, like: null }))
  }

  useEffect(() => {
    const mark = foot.current
    if (!mark || done || failed || footing) return
    const watch = new IntersectionObserver(entries => {
      if (entries.some(entry => entry.isIntersecting) && next !== null) void more(next, run.current, ask)
    }, { rootMargin: '900px' })
    watch.observe(mark)
    return () => watch.disconnect()
  }, [next, done, failed, footing, ask, more])

  // One change at a time, in the order they were asked for: two at once could each save the page without the other.
  const line = useRef<Promise<unknown>>(Promise.resolve())
  const act = (ref: ImmortalRef, body: Record<string, unknown>, after: Partial<ImmortalQueued>) => {
    line.current = line.current.then(() => save(ref, body, after))
  }

  const save = async (ref: ImmortalRef, body: Record<string, unknown>, after: Partial<ImmortalQueued>) => {
    setFailed(false)
    const res = await fetch('/api/immortal', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ...body, ref }),
    }).catch(() => null)
    if (!res?.ok) return setFailed(true)
    if (body.action === 'off') after = { on: ((await res.json().catch(() => null)) as { on?: string | null } | null)?.on ?? null }
    changed.current.set(String(ref), { ...changed.current.get(String(ref)), ...after })
    setItems(have => have.map(each => (each.item.key === String(ref) ? { ...each, ...after } : each)))
  }

  const label = days.find(each => each.day === day)?.label ?? day
  const themes = facets.themes.filter(theme => (kind === 'media' ? theme.media : theme.quotes) > 0)
  const sources = kind === 'media'
    ? facets.sources.map(each => ({ source: each.source, name: each.source, count: each.count }))
    : facets.books
  /** One of a row of choices: plain where it is the one chosen, a link where it is not. */
  const choice = (key: string, chosen: boolean, said: React.ReactNode, to: Partial<Ask>) => (
    chosen
      ? <span key={key} aria-current="true">{said}</span>
      : <button key={key} type="button" className="ot-link" onClick={() => setAsk(have => ({ ...have, ...to }))}>{said}</button>
  )

  return (
    <>
      <header className="ot-queue-top">
        <Link href={immortalDayPath(day, today)}>IMMORTAL</Link>
        <span aria-hidden> / </span>
        <span>Queue</span>
        <span aria-hidden> · </span>
        <label>
          Add to{' '}
          <select value={day} onChange={event => setDay(event.target.value)}>
            {days.map(each => <option key={each.day} value={each.day}>{each.label}</option>)}
          </select>
        </label>
        <span aria-hidden> · </span>
        {(['media', 'quotes'] as const).map((each, nth) => (
          <span key={each}>
            {nth ? ' / ' : null}
            {each === kind && ask.like === null && !footing ? (
              <span aria-current="true">{each === 'media' ? 'Pictures and films' : 'Passages'}</span>
            ) : (
              // The theme is kept across the two; where things are from is not, being a different list.
              <button type="button" className="ot-link" onClick={() => { setFooting(false); if (each !== kind || ask.like !== null) leave(each === kind ? {} : { kind: each, source: null }) }}>
                {each === 'media' ? 'Pictures and films' : 'Passages'}
              </button>
            )}
          </span>
        ))}
        <span aria-hidden> / </span>
        {footing
          ? <span aria-current="true">Footer</span>
          : <button type="button" className="ot-link" onClick={() => { setFooting(true); window.scrollTo(0, 0) }}>Footer</button>}
        {total !== null && !footing ? <span className="ot-count"> · {total}</span> : null}
      </header>
      {/* Put aside, not away: what is typed or loaded in either is there to come back to. */}
      <div hidden={!footing}><ImmortalFootDesk {...footer} /></div>
      <div hidden={footing}>
      {ask.like !== null ? (
        <nav className="ot-narrow" aria-label="Pictures like one">
          <p>
            <button type="button" className="ot-link" onClick={back}>Back</button>
            <span aria-hidden> · </span>
            The first picture here, then the ones most like it. Click any other to go on from it.
            {depth > 1 ? <span className="ot-count"> · {depth} deep</span> : null}
          </p>
        </nav>
      ) : (
      <nav className="ot-narrow" aria-label="Narrow the queue">
        <p>
          <span className="ot-narrow-name">Theme</span>
          {choice('any', ask.theme === null, 'Any', { theme: null })}
          {themes.map(theme => choice(
            theme.id,
            ask.theme === theme.id,
            <>{theme.name} <small>{kind === 'media' ? theme.media : theme.quotes}</small></>,
            { theme: theme.id },
          ))}
        </p>
        {kind === 'media' ? (
          <p>
            <span className="ot-narrow-name">Color</span>
            {choice('any', ask.hue === null && !ask.byColor, 'Newest first', { hue: null, byColor: false })}
            {choice('spectrum', ask.hue === null && ask.byColor, 'Through the spectrum', { hue: null, byColor: true })}
            {facets.hues.filter(each => each.count > 0).map(each => (
              <button
                key={each.hue}
                type="button"
                className={`ot-swatch${ask.hue === each.hue ? ' ot-swatch-on' : ''}`}
                style={{ background: `#${IMMORTAL_SWATCHES[each.hue]}` }}
                title={`${each.hue}, ${each.count}`}
                aria-label={`${each.hue}, ${each.count} pictures`}
                aria-pressed={ask.hue === each.hue}
                onClick={() => setAsk(have => ({ ...have, hue: have.hue === each.hue ? null : each.hue }))}
              />
            ))}
          </p>
        ) : null}
        <p>
          <label>
            <span className="ot-narrow-name">From</span>
            <select value={ask.source ?? ''} onChange={event => setAsk(have => ({ ...have, source: event.target.value || null }))}>
              <option value="">Anywhere</option>
              {sources.map(each => <option key={each.source} value={each.source}>{each.name} ({each.count})</option>)}
            </select>
          </label>
        </p>
      </nav>
      )}
      {failed ? <p className="ot-failed" role="alert">That did not work. Try again.</p> : null}
      <div className={`ot-queue-grid ot-queue-${kind}`}>
        {items.map(({ item, on, held, themes }) => (
          <article key={item.key} className={`ot-queued${held ? ' ot-held' : ''}${on === day ? ' ot-on' : ''}`}>
            {item.image && typeof item.ref === 'number' && item.ref !== ask.like ? (
              <button type="button" className="ot-like" title="More like this one" onClick={() => into(item.ref as number)}>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={item.image} alt={item.text} loading="lazy" />
              </button>
            ) : item.image ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={item.image} alt={item.text} loading="lazy" />
            ) : (
              <blockquote>{item.text}</blockquote>
            )}
            <p className="ot-by">
              {item.type === 'video' ? 'Film · ' : ''}
              {[item.handle ? `@${item.handle}` : item.by, item.work].filter(Boolean).join(', ')}
              {themes.length ? <span className="ot-about">{item.by || item.work ? ' · ' : ''}{themes.map(immortalThemeName).join(', ')}</span> : null}
            </p>
            <p className="ot-by">
              <span className="ot-where">{held ? 'Deleted' : on ? immortalDayLabel(on, today) : 'On no page'}</span>
              <span aria-hidden> · </span>
              {held ? (
                <button type="button" className="ot-link" onClick={() => act(item.ref, { action: 'hold', held: false }, { held: false })}>
                  Bring back
                </button>
              ) : (
                <>
                  {on && on >= today && days.some(each => each.day === on) ? (
                    <>
                      <button type="button" className="ot-link" onClick={() => act(item.ref, { action: 'off', day: on }, {})}>
                        Take off {immortalDayLabel(on, today)}
                      </button>
                      <span aria-hidden> · </span>
                    </>
                  ) : null}
                  {on === day ? null : (
                    <>
                      <button type="button" className="ot-link" onClick={() => act(item.ref, { action: 'add', day }, { on: day })}>
                        Add to {label}
                      </button>
                      <span aria-hidden> · </span>
                    </>
                  )}
                  <button type="button" className="ot-link" onClick={() => act(item.ref, { action: 'hold', held: true }, { held: true, on: null })}>
                    Delete
                  </button>
                </>
              )}
            </p>
          </article>
        ))}
      </div>
      <div ref={foot} className="ot-queue-foot">{done ? (items.length ? 'That is everything.' : 'Nothing here.') : failed ? '' : 'More…'}</div>
      </div>
    </>
  )
}
