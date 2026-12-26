'use client'

import React, { useEffect, useLayoutEffect, useSyncExternalStore } from 'react'
import Link from 'next/link'
import useSWR from 'swr'
import {
  FORUM_SKINS,
  FORUM_SKIN_KEY,
  HOUSE_SKIN,
  SKIN_LIVE_ATTRIBUTE,
  forumSkin,
  knownForumSkin,
} from './forumSkins'
import './forum-skins.css'
import './broadsheet.css'

const ROOT_ID = 'forum-skin'
const CHANGED = 'forum-skin-changed'
/** Where a stylesheet from a skin's workshop is kept, so the next page has it before it is drawn. */
const LIVE_KEY = 'forum-skin-live'
const LIVE_STYLE_ID = 'forum-skin-live-css'

/**
 * A skin's stylesheet from its workshop: the one its author published, or, on
 * the author's own device, the draft they are working on.
 */
export type LiveSkin = { skin: string; version: number; css: string; draft?: boolean }

function storedLive(): LiveSkin | null {
  try {
    const live = JSON.parse(window.localStorage.getItem(LIVE_KEY) || 'null') as LiveSkin | null
    return live && typeof live.skin === 'string' && typeof live.css === 'string' ? live : null
  } catch {
    return null
  }
}

/**
 * Puts the workshop stylesheet for the skin being worn on the page, or takes
 * it off. While it is on, the stylesheet built into the code steps aside.
 */
function dress() {
  const root = document.getElementById(ROOT_ID)
  if (!root) return
  const live = storedLive()
  let style = document.getElementById(LIVE_STYLE_ID)
  if (live && live.skin === root.dataset.forumSkin) {
    if (!style) {
      style = document.createElement('style')
      style.id = LIVE_STYLE_ID
      document.head.appendChild(style)
    }
    if (style.textContent !== live.css) style.textContent = live.css
    root.setAttribute(SKIN_LIVE_ATTRIBUTE, '')
  } else {
    root.removeAttribute(SKIN_LIVE_ATTRIBUTE)
    style?.remove()
  }
}

/** Keeps a workshop stylesheet for one skin, or with null goes back to the skin as built. */
export function setLiveSkin(live: LiveSkin | null) {
  try {
    if (live) window.localStorage.setItem(LIVE_KEY, JSON.stringify(live))
    else window.localStorage.removeItem(LIVE_KEY)
  } catch {
    // Without storage the built-in stylesheet is what shows.
  }
  dress()
}

function storedSkin() {
  try {
    return knownForumSkin(window.localStorage.getItem(FORUM_SKIN_KEY))
  } catch {
    // No storage (a locked-down browser): the club simply stays as built.
    return HOUSE_SKIN
  }
}

/** Put the skin on the page. House is the absence of one. */
function wear(skin: string) {
  const root = document.getElementById(ROOT_ID)
  if (!root) return
  if (skin === HOUSE_SKIN) delete root.dataset.forumSkin
  else root.dataset.forumSkin = skin
  dress()
}

export function setForumSkin(id: string) {
  const skin = knownForumSkin(id)
  try {
    if (skin === HOUSE_SKIN) window.localStorage.removeItem(FORUM_SKIN_KEY)
    else window.localStorage.setItem(FORUM_SKIN_KEY, skin)
  } catch {
    // It still changes for this visit.
  }
  wear(skin)
  window.dispatchEvent(new Event(CHANGED))
}

function watchSkin(onChange: () => void) {
  // Another tab changing it comes as a storage event; this tab, as our own.
  const fromElsewhere = (event: StorageEvent) => {
    if (event.key !== null && event.key !== FORUM_SKIN_KEY && event.key !== LIVE_KEY) return
    wear(storedSkin())
    onChange()
  }
  window.addEventListener(CHANGED, onChange)
  window.addEventListener('storage', fromElsewhere)
  return () => {
    window.removeEventListener(CHANGED, onChange)
    window.removeEventListener('storage', fromElsewhere)
  }
}

/** The skin this member has picked on this device. */
export function useForumSkin() {
  return useSyncExternalStore(watchSkin, storedSkin, () => HOUSE_SKIN)
}

/**
 * Runs as the page is read, before anything is drawn, so a member with a skin
 * never sees a flash of House first, nor a flash of the skin as built when its
 * author has published something newer. It only knows the skins on the list.
 */
const BOOT = `(function(){try{var r=document.getElementById(${JSON.stringify(ROOT_ID)}),`
  + `s=localStorage.getItem(${JSON.stringify(FORUM_SKIN_KEY)});`
  + `if(!s||${JSON.stringify(FORUM_SKINS.map(skin => skin.id).filter(id => id !== HOUSE_SKIN))}.indexOf(s)<0)return;`
  + `r.dataset.forumSkin=s;`
  + `var l=JSON.parse(localStorage.getItem(${JSON.stringify(LIVE_KEY)})||'null');`
  + `if(l&&l.skin===s&&typeof l.css==='string'){var e=document.createElement('style');`
  + `e.id=${JSON.stringify(LIVE_STYLE_ID)};e.textContent=l.css;document.head.appendChild(e);`
  + `r.setAttribute(${JSON.stringify(SKIN_LIVE_ATTRIBUTE)},'')}}catch(e){}})()`

/**
 * Once for each page load, asks whether the skin being worn has a published
 * stylesheet newer than the one kept here. An author's own draft is left
 * alone: it stays until they publish it or throw it away in the workshop.
 */
function usePublishedSkin(worn: string) {
  useEffect(() => {
    const skin = forumSkin(worn)
    if (!skin?.workshop) return
    let gone = false
    fetch(`/api/forum/skins/${skin.id}`)
      .then(res => (res.ok ? res.json() : null))
      .then((published: { version: number | null; css: string | null } | null) => {
        if (gone || !published) return
        const kept = storedLive()
        const mine = kept?.skin === skin.id ? kept : null
        if (mine?.draft) return
        if (published.css && published.version != null) {
          if (mine?.version !== published.version || mine.css !== published.css) {
            setLiveSkin({ skin: skin.id, version: published.version, css: published.css })
          }
        } else if (mine) {
          setLiveSkin(null)
        }
      })
      .catch(() => {
        // Offline or the server is down: what is kept here carries on.
      })
    return () => {
      gone = true
    }
  }, [worn])
}

/**
 * Wraps the forum and carries the chosen skin as an attribute. It takes no
 * room of its own. `fonts` is the class that makes a skin's typefaces available.
 */
export default function ForumSkinRoot({ fonts, children }: { fonts?: string; children: React.ReactNode }) {
  // Arriving from another page of the site, the script below has already been and gone.
  useLayoutEffect(() => {
    wear(storedSkin())
  }, [])
  usePublishedSkin(useForumSkin())
  return (
    // The attribute is put on outside React, so the server's copy and the browser's may differ.
    <div id={ROOT_ID} className={fonts} style={{ display: 'contents' }} suppressHydrationWarning>
      <script dangerouslySetInnerHTML={{ __html: BOOT }} />
      {children}
    </div>
  )
}

/** On Settings: pick how the club looks. It changes at once, and changes back as easily. */
export function ForumSkinPicker() {
  const current = useForumSkin()
  // Settings has already asked who this is; this reads the same answer.
  const { data: me } = useSWR<{ member?: { handle?: string; binaryAdmin?: boolean } }>(
    '/api/forum/me',
    (url: string) => fetch(url).then(res => (res.ok ? res.json() : {})),
    { revalidateOnFocus: false },
  )
  const mayRework = (by: string | null) =>
    Boolean(me?.member) &&
    (Boolean(me?.member?.binaryAdmin) || (Boolean(by) && me?.member?.handle?.toLowerCase() === by?.toLowerCase()))
  return (
    <section className="forum-skins">
      <h2 className="forum-skins-title">Skin</h2>
      <p className="forum-skins-hint">
        How the club looks to you on this device. Nobody else sees your choice, and it changes back the same way.
      </p>
      <div className="forum-skins-list" role="radiogroup" aria-label="Skin">
        {FORUM_SKINS.map(skin => (
          <label key={skin.id} className={skin.id === current ? 'forum-skin is-on' : 'forum-skin'}>
            <input
              type="radio"
              name="forum-skin"
              value={skin.id}
              checked={skin.id === current}
              onChange={() => setForumSkin(skin.id)}
            />
            <span className="forum-skin-copy">
              <span className="forum-skin-name">
                {skin.name}
                {skin.by && (
                  <span className="forum-skin-by">
                    {' '}by <Link href={`/forum/u/${skin.by}`}>@{skin.by}</Link>
                  </span>
                )}
              </span>
              <span className="forum-skin-about">{skin.about}</span>
              {skin.workshop && mayRework(skin.by) && (
                <span className="forum-skin-workshop">
                  <Link href={`/forum/skins/${skin.id}`}>Open its workshop</Link>
                </span>
              )}
            </span>
          </label>
        ))}
      </div>
    </section>
  )
}
