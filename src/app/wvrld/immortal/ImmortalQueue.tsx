'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import Link from 'next/link'
import type { ImmortalQueued } from '@/lib/immortal'
import { immortalDayLabel, immortalDayPath, type ImmortalRef } from '@/lib/immortalShared'

type Kind = 'media' | 'quotes'

/**
 * The editor's queue: everything there is to put on a page, pictures
 * and films newest first, or the passages. It goes on for as long as
 * there is more. Choose a day at the top; "Add" puts a thing on that
 * day's page (taking it off any other day it was set on), and "Delete"
 * keeps it off every page until it is brought back. Under each thing is
 * the day whose page it is on, if any.
 */
export default function ImmortalQueue({
  today,
  days,
  start,
}: {
  today: string
  days: { day: string; label: string }[]
  start: string
}) {
  const [day, setDay] = useState(start)
  const [kind, setKind] = useState<Kind>('media')
  const [items, setItems] = useState<ImmortalQueued[]>([])
  const [next, setNext] = useState<number | null>(null)
  const [done, setDone] = useState(false)
  const [failed, setFailed] = useState(false)
  const loading = useRef(false)
  const foot = useRef<HTMLDivElement>(null)
  // Which list a load belongs to, so a slow answer for the other one is dropped.
  const run = useRef(0)

  const more = useCallback(async (from: number | null, mine: number, which: Kind) => {
    if (loading.current) return
    loading.current = true
    try {
      const res = await fetch(`/api/immortal/queue?kind=${which}${from ? `&before=${from}` : ''}`)
      if (!res.ok) throw new Error('no queue')
      const page = (await res.json()) as { items: ImmortalQueued[]; next: number | null }
      if (run.current !== mine) return
      setItems(have => [...have, ...page.items])
      setNext(page.next)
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
    setItems([])
    setNext(null)
    setDone(false)
    setFailed(false)
    void more(null, mine, kind)
  }, [kind, more])

  useEffect(() => {
    const mark = foot.current
    if (!mark || done || failed) return
    const watch = new IntersectionObserver(entries => {
      if (entries.some(entry => entry.isIntersecting) && next !== null) void more(next, run.current, kind)
    }, { rootMargin: '900px' })
    watch.observe(mark)
    return () => watch.disconnect()
  }, [next, done, failed, kind, more])

  const act = async (ref: ImmortalRef, body: Record<string, unknown>, after: Partial<ImmortalQueued>) => {
    setFailed(false)
    const res = await fetch('/api/immortal', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ...body, ref }),
    }).catch(() => null)
    if (!res?.ok) return setFailed(true)
    setItems(have => have.map(each => (each.item.key === String(ref) ? { ...each, ...after } : each)))
  }

  const label = days.find(each => each.day === day)?.label ?? day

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
            {each === kind ? (
              <span aria-current="true">{each === 'media' ? 'Pictures and films' : 'Passages'}</span>
            ) : (
              <button type="button" className="ot-link" onClick={() => setKind(each)}>
                {each === 'media' ? 'Pictures and films' : 'Passages'}
              </button>
            )}
          </span>
        ))}
      </header>
      {failed ? <p className="ot-failed" role="alert">That did not work. Try again.</p> : null}
      <div className={`ot-queue-grid ot-queue-${kind}`}>
        {items.map(({ item, on, held }) => (
          <article key={item.key} className={`ot-queued${held ? ' ot-held' : ''}${on === day ? ' ot-on' : ''}`}>
            {item.image ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={item.image} alt={item.text} loading="lazy" />
            ) : (
              <blockquote>{item.text}</blockquote>
            )}
            <p className="ot-by">
              {item.type === 'video' ? 'Film · ' : ''}
              {[item.by, item.work].filter(Boolean).join(', ')}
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
      <div ref={foot} className="ot-queue-foot">{done ? 'That is everything.' : failed ? '' : 'More…'}</div>
    </>
  )
}
