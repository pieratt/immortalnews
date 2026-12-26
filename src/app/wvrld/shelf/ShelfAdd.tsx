'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { useRouter } from 'next/navigation'
import {
  SHELF_ADD_EVENT,
  SHELF_KINDS,
  SHELF_LABEL,
  isShelfKind,
  type ShelfKind,
} from '@/lib/shelfShared'
import { OLDE_FIND_ALL, type OldeFindScope } from '@/lib/oldeFindShared'
import { OLDE_COMPOSE_EVENT, type OldeComposeDetail } from '../oldeCompose'
import { OLDE_LOGIN_EVENT } from '../OldeNav'
import { OLDE_POSTED_EVENT, type OldePostedDetail } from '../oldeSubmission'
import OldeComposeModal from '../OldeComposeModal'
import QuoteComposer from '../QuoteComposer'
import './ShelfAdd.css'

/** A shelf the Add window offers: its place among the member's shelves, its title, and how many things it holds. */
type PickShelf = { at: number; title: string; count: number }
/** Where the last pick is kept, by title, so the next thing added starts on the same shelves. */
const PICK_KEY = 'wvrld-shelf-pick'

/**
 * The Add window for a shelf page. One input: start typing a name and
 * a list of what it could be drops down under it, from Amazon, Spotify,
 * and YouTube together; or paste a link. The tabs narrow the search to
 * one of the three. Where it is offered, an Art tab takes a picture,
 * pasted or picked, or finds a work in three museums' open collections.
 *
 * Under the input, the member's shelves, each with a box to tick: what
 * is added stands at the front of every shelf ticked. The last line
 * makes a new shelf, by naming it. What was ticked is remembered for
 * the next thing added.
 */
export default function ShelfAdd({
  signedIn,
  viewerHandle,
  viewerName,
  viewerBanner,
  kind: pageKind,
  art = false,
}: {
  signedIn: boolean
  viewerHandle: string | null
  viewerName: string | null
  viewerBanner: string
  /** The shelf this page is showing, when it shows only one. */
  kind: ShelfKind | null
  /** Offer an Art tab: a picture, pasted or picked, hung among the shelves. */
  art?: boolean
}) {
  const router = useRouter()
  const [open, setOpen] = useState(false)
  const [kind, setKind] = useState<OldeFindScope | 'art'>(pageKind ?? OLDE_FIND_ALL)
  const kindRef = useRef(kind)
  kindRef.current = kind
  const close = useCallback(() => setOpen(false), [])
  /** The member's shelves, as last read. Null until they have been. */
  const [shelves, setShelves] = useState<PickShelf[] | null>(null)
  /** The shelves ticked, by place. */
  const [picked, setPicked] = useState<Set<number>>(new Set())
  /** The new shelf being named, if the last line was pressed. */
  const [fresh, setFresh] = useState<string | null>(null)
  const pickRef = useRef({ shelves, picked, fresh })
  pickRef.current = { shelves, picked, fresh }

  // Each time the window opens: read the shelves, and tick the ones ticked last time.
  useEffect(() => {
    if (!open || !signedIn) return
    let stale = false
    setFresh(null)
    void fetch('/api/shelves/place')
      .then(res => (res.ok ? res.json() : null))
      .then((data: { shelves?: PickShelf[] } | null) => {
        if (stale || !Array.isArray(data?.shelves)) return
        let last: string[] = []
        try {
          const kept = JSON.parse(window.localStorage.getItem(PICK_KEY) || '[]')
          if (Array.isArray(kept)) last = kept.filter(title => typeof title === 'string')
        } catch {}
        setShelves(data.shelves)
        setPicked(new Set(data.shelves.filter(shelf => shelf.title && last.includes(shelf.title)).map(shelf => shelf.at)))
      })
      .catch(() => {})
    return () => { stale = true }
  }, [open, signedIn])

  useEffect(() => {
    if (pageKind) setKind(pageKind)
  }, [pageKind])

  useEffect(() => {
    const onAdd = (event: Event) => {
      if (!signedIn) {
        window.dispatchEvent(new Event(OLDE_LOGIN_EVENT))
        return
      }
      const wanted = (event as CustomEvent<{ kind?: unknown }>).detail?.kind
      setKind(isShelfKind(wanted) ? wanted : pageKind ?? OLDE_FIND_ALL)
      setOpen(true)
    }
    // A bare ⌘V with nothing on the clipboard asks for the composer too.
    // A paste that carries a link is staged by the utility bar instead.
    const onCompose = (event: Event) => {
      const detail = (event as CustomEvent<OldeComposeDetail>).detail
      if (detail?.text || detail?.image || detail?.images?.length) return
      if (!signedIn) {
        window.dispatchEvent(new Event(OLDE_LOGIN_EVENT))
        return
      }
      setOpen(shown => !shown)
    }
    const onPosted = (event: Event) => {
      setOpen(false)
      // A picture added from the Art tab is listed as art on the member's
      // shelves. Their other picture posts are not.
      const detail = (event as CustomEvent<OldePostedDetail>).detail
      const id = detail?.id
      // What was ticked: the thing stands at the front of each, and of the new shelf if one was named.
      const pick = pickRef.current
      const at = [...pick.picked]
      const titles = pick.fresh?.trim() ? [pick.fresh.trim()] : []
      if (typeof id === 'number' && (at.length || titles.length)) {
        try {
          const names = (pick.shelves ?? []).filter(shelf => pick.picked.has(shelf.at) && shelf.title).map(shelf => shelf.title)
          window.localStorage.setItem(PICK_KEY, JSON.stringify([...names, ...titles]))
        } catch {}
        void fetch('/api/shelves/place', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ id, at, titles }),
        }).then(res => {
          if (res.ok) router.refresh()
        }).catch(() => {})
      }
      // So is any picture pasted onto the page itself.
      if (!art || typeof id !== 'number') return
      if (kindRef.current !== 'art' && !detail?.picture) return
      void fetch('/api/shelves/art', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id }),
      }).then(res => {
        if (res.ok) router.refresh()
      }).catch(() => {})
    }
    window.addEventListener(SHELF_ADD_EVENT, onAdd)
    window.addEventListener(OLDE_COMPOSE_EVENT, onCompose)
    window.addEventListener(OLDE_POSTED_EVENT, onPosted)
    return () => {
      window.removeEventListener(SHELF_ADD_EVENT, onAdd)
      window.removeEventListener(OLDE_COMPOSE_EVENT, onCompose)
      window.removeEventListener(OLDE_POSTED_EVENT, onPosted)
    }
  }, [signedIn, pageKind, router, art])

  return (
    <OldeComposeModal
      open={open}
      onClose={close}
      signedIn={signedIn}
      head={([OLDE_FIND_ALL, ...SHELF_KINDS, ...(art ? ['art'] : [])] as (OldeFindScope | 'art')[]).map(option => (
        <button
          key={option}
          type="button"
          role="tab"
          aria-selected={kind === option}
          className={`olde-settings-tab${kind === option ? ' is-on' : ''}`}
          onClick={() => {
            setKind(option)
            document.getElementById('olde-quote-text')?.focus({ preventScroll: true })
          }}
        >
          {option === OLDE_FIND_ALL ? 'All' : option === 'art' ? 'Art' : SHELF_LABEL[option as ShelfKind]}
        </button>
      ))}
    >
      <QuoteComposer
        accessLocked={!signedIn}
        viewerHandle={viewerHandle}
        viewerName={viewerName}
        viewerBanner={viewerBanner}
        mode={kind === 'art' ? 'image' : 'link'}
        findDesk={kind}
        findLive
        postOnPaste={kind === 'art'}
      />
      {signedIn && shelves && kind !== 'art' ? (
        <div className="shelf-pick">
          <p className="shelf-pick-say">Put it on</p>
          <ul>
            {shelves.map(shelf => (
              <li key={shelf.at}>
                <label>
                  <input
                    type="checkbox"
                    checked={picked.has(shelf.at)}
                    onChange={() => setPicked(now => {
                      const next = new Set(now)
                      if (!next.delete(shelf.at)) next.add(shelf.at)
                      return next
                    })}
                  />
                  <span className="shelf-pick-name">{shelf.title || 'Untitled shelf'}</span>
                  <span className="shelf-pick-count">{shelf.count}</span>
                </label>
              </li>
            ))}
            <li>
              {fresh === null ? (
                <button type="button" className="shelf-pick-new" onClick={() => setFresh('')}>
                  <span aria-hidden>+</span> New shelf
                </button>
              ) : (
                <label>
                  <input type="checkbox" checked={Boolean(fresh.trim())} onChange={() => setFresh(null)} aria-label="Make this shelf" />
                  <input
                    type="text"
                    className="shelf-pick-title"
                    value={fresh}
                    maxLength={80}
                    placeholder="Name the new shelf"
                    autoFocus
                    onChange={event => setFresh(event.target.value)}
                    onKeyDown={event => {
                      // Named: back to the search, to find what goes on it.
                      if (event.key === 'Enter') {
                        event.preventDefault()
                        document.getElementById('olde-quote-text')?.focus({ preventScroll: true })
                      }
                      if (event.key === 'Escape') setFresh(null)
                    }}
                  />
                </label>
              )}
            </li>
          </ul>
        </div>
      ) : null}
    </OldeComposeModal>
  )
}
