'use client'

import { useEffect, useRef, useState, type CSSProperties } from 'react'
import { createPortal } from 'react-dom'
import { isOldePageDesk, type OldePageDesk } from '@/lib/oldeLinks'
import { OLDE_CHECKER_FACE } from '@/lib/oldeTechShared'
import {
  oldeMembersForDesk,
  oldeSourceDeskLabel,
  oldeSourceMatchesQuery,
  oldeSourcesForDesk,
  type OldeMemberCatalogEntry,
  type OldeSourceCatalogEntry,
} from '@/lib/oldeSourceCatalog'
import type { OldeMosaicKind } from '@/lib/oldeLinks'
import OldeAcceptInvite from './OldeAcceptInvite'
import { useOldeDesk } from './oldeDeskLive'
import OldeWindow from './OldeWindow'
import { oldeTopWindowId } from './oldeWindowStack'

type PickerTab = 'members' | 'sources'

function faceStyle(entry: OldeMemberCatalogEntry): CSSProperties | undefined {
  if (entry.focusX == null || entry.focusY == null || entry.zoom == null) return undefined
  return {
    '--olde-face-focus-x': `${entry.focusX}%`,
    '--olde-face-focus-y': `${entry.focusY}%`,
    '--olde-face-zoom': String(entry.zoom),
  } as CSSProperties
}

function InviteChecker() {
  const cols = 10
  const rows = 10
  const squares = []
  for (let row = 0; row < rows; row++) {
    for (let col = 0; col < cols; col++) {
      if ((row + col) % 2 !== 0) continue
      squares.push(
        <rect
          key={`${col}-${row}`}
          className="olde-user-checker-on"
          x={col}
          y={row}
          width={1}
          height={1}
        />,
      )
    }
  }
  return (
    <svg
      className="olde-user-card-checker"
      viewBox={`0 0 ${cols} ${rows}`}
      preserveAspectRatio="none"
      shapeRendering="crispEdges"
    >
      {squares}
    </svg>
  )
}

type FacePin = {
  id: string
  kind: 'member' | 'source'
  slug: string
  desk?: OldePageDesk
  name: string
  face: string
  crop?: CSSProperties
  dx: number
  dy: number
  size: number
}

/** Where the face sat inside the People window, so it can stay there. */
function pinFromButton(
  button: HTMLButtonElement,
  pin: Omit<FacePin, 'dx' | 'dy' | 'size'>,
): { pin: FacePin; anchor: { left: number; top: number } } | null {
  const face = button.querySelector('.olde-source-pick-face')
  const win = button.closest('[data-window-id]')
  if (!(face instanceof HTMLElement) || !(win instanceof HTMLElement)) return null
  const fr = face.getBoundingClientRect()
  const wr = win.getBoundingClientRect()
  return {
    pin: {
      ...pin,
      dx: Math.round(fr.left - wr.left),
      dy: Math.round(fr.top - wr.top),
      size: Math.round(fr.width),
    },
    anchor: { left: Math.round(wr.left), top: Math.round(wr.top) },
  }
}

function PickerTabs({
  tab,
  onChange,
}: {
  tab: PickerTab
  onChange: (next: PickerTab) => void
}) {
  return (
    <div
      className="olde-source-tabs"
      role="tablist"
      onPointerDown={event => event.stopPropagation()}
      onMouseDown={event => event.stopPropagation()}
    >
      {(['members', 'sources'] as const).map(id => (
        <button
          key={id}
          type="button"
          role="tab"
          aria-selected={tab === id}
          className={`olde-source-tab${tab === id ? ' is-on' : ''}`}
          onClick={() => onChange(id)}
        >
          {id === 'members' ? 'Members' : 'Sources'}
        </button>
      ))}
    </div>
  )
}

/**
 * Members and Sources share one window. A click filters the grid
 * to that person and leaves the window open.
 */
export default function OldeSourcesWindow({
  open,
  onClose,
}: {
  open: boolean
  onClose: () => void
}) {
  const liveDesk = useOldeDesk()
  const [tab, setTab] = useState<PickerTab>('sources')
  const [sourceQuery, setSourceQuery] = useState('')
  const [sources, setSources] = useState<OldeSourceCatalogEntry[] | null>(null)
  const [members, setMembers] = useState<OldeMemberCatalogEntry[] | null>(null)
  const [failed, setFailed] = useState(false)
  const [pin, setPin] = useState<FacePin | null>(null)
  const [anchor, setAnchor] = useState<{ left: number; top: number } | null>(null)

  useEffect(() => {
    if (!pin) return
    const live = pin.kind === 'member'
      ? liveDesk.member === pin.slug
      : liveDesk.source === pin.slug && liveDesk.feed === pin.desk
    if (!live) setPin(null)
  }, [pin, liveDesk.member, liveDesk.source, liveDesk.feed])

  useEffect(() => {
    if (!pin || pin.kind !== 'source' || !sources) return
    const entry = sources.find(item => item.slug === pin.slug && item.desk === pin.desk)
    if (!entry || !oldeSourceMatchesQuery(entry, sourceQuery)) setPin(null)
  }, [pin, sources, sourceQuery])

  useEffect(() => {
    if (!pin || !open) return
    let frame = 0
    const tick = () => {
      const el = document.querySelector('[data-window-id="sources"]')
      if (el) {
        const rect = el.getBoundingClientRect()
        const left = Math.round(rect.left)
        const top = Math.round(rect.top)
        setAnchor(prev => (prev && prev.left === left && prev.top === top ? prev : { left, top }))
      }
      frame = requestAnimationFrame(tick)
    }
    frame = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(frame)
  }, [pin, open])

  useEffect(() => {
    if (!open) return
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== 'Escape' || oldeTopWindowId() !== 'sources') return
      if (sourceQuery) {
        event.preventDefault()
        event.stopPropagation()
        setSourceQuery('')
        return
      }
      if (liveDesk.source && isOldePageDesk(liveDesk.feed)) {
        event.preventDefault()
        event.stopPropagation()
        liveDesk.setSource(liveDesk.source, liveDesk.feed)
        setPin(null)
        return
      }
      if (liveDesk.member) {
        event.preventDefault()
        event.stopPropagation()
        liveDesk.setMember(liveDesk.member)
        setPin(null)
      }
    }
    window.addEventListener('keydown', onKey, true)
    return () => window.removeEventListener('keydown', onKey, true)
  }, [open, sourceQuery, liveDesk])

  useEffect(() => {
    if (!open || sources) return
    let cancel = false
    setFailed(false)
    fetch('/api/quotes/sources')
      .then(response => {
        if (!response.ok) throw new Error('sources')
        return response.json() as Promise<{
          sources?: OldeSourceCatalogEntry[]
          members?: OldeMemberCatalogEntry[]
        }>
      })
      .then(data => {
        if (cancel) return
        setSources(Array.isArray(data.sources) ? data.sources : [])
        setMembers(Array.isArray(data.members) ? data.members : [])
      })
      .catch(() => {
        if (!cancel) setFailed(true)
      })
    return () => {
      cancel = true
    }
  }, [open, sources])

  const pageDesk = isOldePageDesk(liveDesk.feed) ? liveDesk.feed : 'all'
  const healingRef = useRef(new Set<string>())

  useEffect(() => {
    if (open) return
    healingRef.current.clear()
  }, [open])

  useEffect(() => {
    if (!open || pageDesk !== 'instagram' || !sources) return
    const pending = sources.filter(entry =>
      entry.desk === 'instagram'
      && !entry.face
      && entry.healUrl
      && entry.healId
      && !healingRef.current.has(entry.slug),
    )
    if (!pending.length) return
    let cancel = false
    const queue = pending.slice()
    const run = async () => {
      while (!cancel) {
        const entry = queue.shift()
        if (!entry?.healUrl || !entry.healId) return
        healingRef.current.add(entry.slug)
        try {
          const qs = new URLSearchParams({ url: entry.healUrl, id: String(entry.healId) })
          const res = await fetch(`/api/quotes/instagram-face?${qs}`)
          const data = res.ok ? await res.json() as { avatar?: string | null } : null
          const avatar = data?.avatar?.trim()
          if (!avatar) {
            healingRef.current.delete(entry.slug)
            continue
          }
          setSources(current =>
            current?.map(item =>
              item.desk === 'instagram' && item.slug === entry.slug
                ? { ...item, face: avatar, healUrl: undefined, healId: undefined }
                : item,
            ) ?? current,
          )
        } catch {
          healingRef.current.delete(entry.slug)
        }
      }
    }
    const workers = Math.min(3, queue.length)
    for (let i = 0; i < workers; i++) void run()
    return () => {
      cancel = true
    }
  }, [open, pageDesk, sources])
  const searching = Boolean(sourceQuery.trim())
  const pageSources = sources == null
    ? null
    : oldeSourcesForDesk(sources, pageDesk, searching ? { min: 1 } : undefined)
  const pageMembers = members == null ? null : oldeMembersForDesk(members, pageDesk)
  const picks = tab === 'members' ? pageMembers : pageSources
  const shownSources = (pageSources ?? []).filter(entry => oldeSourceMatchesQuery(entry, sourceQuery))

  const holdFace = (button: HTMLButtonElement, next: Omit<FacePin, 'dx' | 'dy' | 'size'>) => {
    const placed = pinFromButton(button, next)
    if (!placed) return
    setPin(placed.pin)
    setAnchor(placed.anchor)
  }

  const pinned = pin && anchor ? createPortal(
    <button
      type="button"
      className="olde-source-pin"
      style={{ left: anchor.left + pin.dx, top: anchor.top + pin.dy, width: pin.size, height: pin.size }}
      aria-label={pin.name}
      title={pin.name}
      onClick={() => {
        if (pin.kind === 'member') liveDesk.setMember(pin.slug)
        else if (pin.desk) liveDesk.setSource(pin.slug, pin.desk)
        setPin(null)
      }}
    >
      <span className="olde-source-pick-face">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={pin.face} alt="" style={pin.crop} referrerPolicy="no-referrer" />
      </span>
    </button>,
    document.body,
  ) : null

  return (
    <>
    {pinned}
    <OldeWindow
      id="sources"
      title={<PickerTabs tab={tab} onChange={setTab} />}
      ariaLabel="Sources"
      open={open}
      onClose={onClose}
      defaultSize={{ w: 500, h: 449 }}
      autoHeight={false}
      anchor="lower-right"
      className="olde-window olde-window-sources"
    >
      <div className="olde-source-picker">
        {failed ? (
          <p className="olde-source-picker-status">Couldn’t load.</p>
        ) : picks == null ? (
          <p className="olde-source-picker-status">Loading…</p>
        ) : picks.length === 0 && tab === 'members' ? (
          <p className="olde-source-picker-status">
            {pageDesk === 'all' ? 'No members yet.' : 'No one here yet.'}
          </p>
        ) : tab === 'members' ? (
          <div className="olde-source-picker-grid">
            {pageMembers!.map(entry => {
              const on = liveDesk.member === entry.slug
              const face = entry.face || OLDE_CHECKER_FACE
              const pinId = `member:${entry.slug}`
              return (
                <button
                  key={entry.slug}
                  type="button"
                  className={`olde-source-pick${on ? ' is-on' : ''}${pin?.id === pinId ? ' is-pinned' : ''}`}
                  title={`${entry.name}, ${entry.count}`}
                  onClick={event => {
                    if (on) setPin(null)
                    else holdFace(event.currentTarget, {
                      id: pinId,
                      kind: 'member',
                      slug: entry.slug,
                      name: entry.name,
                      face,
                      crop: faceStyle(entry),
                    })
                    liveDesk.setMember(entry.slug)
                  }}
                >
                  <span className="olde-source-pick-face">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={face} alt="" style={faceStyle(entry)} referrerPolicy="no-referrer" />
                  </span>
                  <span className="olde-source-pick-name">{entry.name}</span>
                  <span className="olde-source-pick-count">{entry.count}</span>
                </button>
              )
            })}
            <div className="olde-source-pick olde-source-invite">
              <OldeAcceptInvite number={pageMembers!.length + 1} face={<InviteChecker />} />
            </div>
          </div>
        ) : (
          <>
          <label className={`olde-source-search${sourceQuery ? ' is-on' : ''}`}>
            <input
              type="search"
              value={sourceQuery}
              onChange={event => setSourceQuery(event.target.value)}
              placeholder="Search"
              aria-label="Search sources by name or username"
              autoComplete="off"
              autoCorrect="off"
              autoCapitalize="off"
              spellCheck={false}
            />
            {sourceQuery ? (
              <button
                type="button"
                className="olde-source-search-clear"
                aria-label="Clear search"
                onClick={() => setSourceQuery('')}
              >
                <svg viewBox="0 0 12 12" width="12" height="12" aria-hidden="true">
                  <path d="M2 2l8 8M10 2L2 10" fill="none" stroke="currentColor" strokeWidth="1.6" />
                </svg>
              </button>
            ) : null}
          </label>
          {shownSources.length === 0 ? (
            <p className="olde-source-picker-status" role="status">
              {sourceQuery ? 'No results…' : 'No one here yet.'}
            </p>
          ) : (
          <div className="olde-source-picker-grid is-sources">
            {shownSources.map(entry => {
              const on = liveDesk.source === entry.slug && liveDesk.feed === entry.desk
              const face = entry.face || OLDE_CHECKER_FACE
              const pinId = `source:${entry.desk}:${entry.slug}`
              return (
                <button
                  key={`${entry.desk}:${entry.slug}`}
                  type="button"
                  className={`olde-source-pick${on ? ' is-on' : ''}${pin?.id === pinId ? ' is-pinned' : ''}`}
                  title={[entry.alias, entry.name, oldeSourceDeskLabel(entry.desk), entry.count].filter(Boolean).join(', ')}
                  onClick={event => {
                    if (on) setPin(null)
                    else holdFace(event.currentTarget, {
                      id: pinId,
                      kind: 'source',
                      slug: entry.slug,
                      desk: entry.desk,
                      name: entry.name,
                      face,
                    })
                    liveDesk.setSource(entry.slug, entry.desk)
                  }}
                >
                  <span className="olde-source-pick-face">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={face} alt="" referrerPolicy="no-referrer" />
                  </span>
                  <span className="olde-source-pick-name">{entry.name}</span>
                  <span className="olde-source-pick-count">{entry.count}</span>
                </button>
              )
            })}
          </div>
          )}
          </>
        )}
      </div>
    </OldeWindow>
    </>
  )
}
