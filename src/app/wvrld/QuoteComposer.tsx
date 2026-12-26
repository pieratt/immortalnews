'use client'

import { useEffect, useRef, useState } from 'react'
import { useRouter } from 'next/navigation'
import {
  isOldeAiHandle,
  oldeAiAspectName,
  oldeMarkedName,
  oldePrefixedHandle,
  oldePosterHandles,
} from '@/lib/oldeTechShared'
import { extractOldeUrls, oldeFaviconSrc } from '@/lib/oldeLinks'
import { OLDE_FIND_SOURCE, oldeFindPrompt, type OldeFindResult, type OldeFindScope } from '@/lib/oldeFindShared'
import { OLDE_LOGIN_EVENT } from './OldeNav'
import {
  OLDE_COMPOSE_EVENT,
  readOldeDraft,
  writeOldeDraft,
  clearOldeDraft,
  type OldeComposeDetail,
} from './oldeCompose'
import {
  newOldeArtifactId,
  submitOldeQuote,
  type OldeSubmission,
  type OldeSubmitOutcome,
} from './oldeSubmission'
import { imagesFromClipboard } from './oldeImageFile'
import OldePicRemove from './OldePicRemove'

type DraftPic = { id: string; file: File }

function picKey(file: File) {
  return `${file.size}:${file.type || file.name}`
}

/**
 * Single-bucket input: one big box, parsed and researched by AI on the
 * server. The precise attribution fields live on the posted quote's Emend
 * form, for corrections when the librarian misreads.
 *
 * A picture can ride along (or stand alone): it uploads on post and the
 * print-room curator identifies its origin the way the librarian sources
 * a passage.
 *
 * Shaped like the quote it's about to become: the poster's banner + name
 * head the form, matching the keeper credit under every quote.
 */
export default function QuoteComposer({
  accessLocked,
  viewerHandle,
  viewerName,
  viewerBanner: _viewerBanner,
  replyToId,
  mode = 'text',
  embedded = false,
  submitPost,
  newArtifactId,
  findDesk = null,
  findLive = false,
  postOnPaste = false,
}: {
  accessLocked: boolean
  viewerHandle?: string | null
  viewerName?: string | null
  viewerBanner: string
  replyToId?: number
  /** Steered by the Type filter: Images posts pictures, Video/Music prime a url paste. */
  mode?: 'text' | 'image' | 'link'
  /** In-post comment: sits inside the unit, not the page composer. */
  embedded?: boolean
  /** Binary (and similar) can file somewhere other than /api/quotes. */
  submitPost?: (input: OldeSubmission, artifactId: string) => Promise<OldeSubmitOutcome>
  newArtifactId?: () => string
  /** Folder this Add files into: words with no url search it by name. */
  findDesk?: OldeFindScope | null
  /** Search while the name is typed; without it, Enter searches. */
  findLive?: boolean
  /** A pasted picture is posted at once, without waiting for Enter. */
  postOnPaste?: boolean
}) {
  const isReply = Boolean(replyToId)
  const imageMode = mode === 'image' && !isReply
  const linkMode = mode === 'link' && !isReply
  // The shelves' Art tab posts a picture and searches too: a name finds a work, a paste hangs one.
  const finder = linkMode || imageMode ? findDesk : null
  const router = useRouter()
  const posterChoices = oldePosterHandles(viewerHandle)
  // Replies default to plain talk; "Add reference" switches to the
  // librarian-parsed quote input. Top-level posts are always references.
  const [withReference, setWithReference] = useState(!isReply)
  const [text, setText] = useState('')
  const [swapping, setSwapping] = useState(false)
  const detectedLinks = linkMode ? extractOldeUrls(text) : []
  const [pics, setPics] = useState<DraftPic[]>([])
  const [previews, setPreviews] = useState<{ id: string; url: string }[]>([])
  const fileInputRef = useRef<HTMLInputElement>(null)
  const textRef = useRef<HTMLTextAreaElement>(null)
  /** Last fired submit — lets the utility bar's "Try again" and STOP find us. */
  const lastSubmitRef = useRef<{ artifactId: string; input: OldeSubmission } | null>(null)
  const skipDraftWrite = useRef(true)
  const [found, setFound] = useState<{
    query: string
    state: 'loading' | 'done' | 'error'
    results: OldeFindResult[]
  } | null>(null)
  const [pick, setPick] = useState(0)
  const findSeq = useRef(0)

  useEffect(() => {
    skipDraftWrite.current = true
    const saved = readOldeDraft(replyToId)
    setText(prev => (prev === saved ? prev : saved))
  }, [replyToId])

  useEffect(() => {
    if (skipDraftWrite.current) {
      skipDraftWrite.current = false
      return
    }
    writeOldeDraft(text, replyToId)
  }, [text, replyToId])

  useEffect(() => {
    const flush = () => writeOldeDraft(text, replyToId)
    window.addEventListener('pagehide', flush)
    return () => window.removeEventListener('pagehide', flush)
  }, [text, replyToId])

  async function inhabitAs(handle: string) {
    if (!handle || handle === viewerHandle || swapping) return
    writeOldeDraft(text, replyToId)
    setSwapping(true)
    try {
      const res = await fetch('/api/inhabit', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ handle }),
      })
      if (res.ok) router.refresh()
    } finally {
      setSwapping(false)
    }
  }

  function posterName(handle: string) {
    if (handle === viewerHandle && viewerName) {
      return isOldeAiHandle(handle) ? oldeMarkedName(viewerName, handle) : viewerName
    }
    if (handle === 'pieratt') return 'pieratt'
    return oldeMarkedName(oldeAiAspectName(handle) || handle, handle)
  }

  // Grow with the note, up to 800px — a paste of a long passage becomes a
  // tall working surface; past that a quiet custom scrollbar takes over.
  // Recalc when the drawer is shown: measuring while display:none locks
  // the box to a single line.
  useEffect(() => {
    const el = textRef.current
    if (!el) return
    const grow = () => {
      if (!el.getClientRects().length) return
      el.style.height = 'auto'
      el.style.height = `${Math.min(el.scrollHeight, 800)}px`
    }
    grow()
    const watch = new IntersectionObserver(grow)
    watch.observe(el)
    return () => watch.disconnect()
  }, [text, imageMode, pics.length])

  function addPics(files: File[]) {
    if (!files.length) return
    setPics(prev => {
      const have = new Set(prev.map(pic => picKey(pic.file)))
      const extra: DraftPic[] = []
      for (const file of files) {
        const key = picKey(file)
        if (have.has(key)) continue
        have.add(key)
        extra.push({ id: crypto.randomUUID(), file })
      }
      return extra.length ? [...prev, ...extra] : prev
    })
  }

  function dropPic(id: string) {
    setPics(prev => prev.filter(pic => pic.id !== id))
    if (fileInputRef.current) fileInputRef.current.value = ''
  }

  // A site-wide paste drops into this box once the drawer has opened.
  useEffect(() => {
    const onCompose = (event: Event) => {
      const el = textRef.current
      if (!el?.getClientRects().length) return
      const detail = (event as CustomEvent<OldeComposeDetail>).detail
      if (detail?.text) {
        setText(prev => (prev.trim() ? `${prev}\n${detail.text}` : detail.text!))
      }
      const files = detail?.images?.length
        ? detail.images
        : detail?.image
          ? [detail.image]
          : []
      if (files.length) addPics(files)
      requestAnimationFrame(() => el.focus())
    }
    window.addEventListener(OLDE_COMPOSE_EVENT, onCompose)
    return () => window.removeEventListener(OLDE_COMPOSE_EVENT, onCompose)
  }, [])

  // A picture pasted into a box that posts on paste goes straight out.
  const pastedRef = useRef(false)
  useEffect(() => {
    if (!pastedRef.current || !pics.length) return
    pastedRef.current = false
    textRef.current?.form?.requestSubmit()
  }, [pics])

  useEffect(() => {
    const next = pics.map(pic => ({ id: pic.id, url: URL.createObjectURL(pic.file) }))
    setPreviews(next)
    return () => next.forEach(item => URL.revokeObjectURL(item.url))
  }, [pics])

  // Fire a submit and hand the narration to the utility bar. The composer
  // clears immediately — the member can keep browsing (or posting); a STOP
  // or a login wall puts the words back where they were.
  const fire = (input: OldeSubmission) => {
    const artifactId = (newArtifactId || newOldeArtifactId)()
    lastSubmitRef.current = { artifactId, input }
    void (submitPost || submitOldeQuote)(input, artifactId).then(outcome => {
      if (outcome === 'stopped' || outcome === 'login') {
        // Put the words back — unless the member already started a new entry.
        setText(prev => (prev.trim() ? prev : input.text))
        setPics(prev => {
          if (prev.length) return prev
          const files = input.images?.length
            ? input.images
            : input.image
              ? [input.image]
              : []
          return files.map(file => ({ id: crypto.randomUUID(), file }))
        })
      }
    })
  }

  // The bar's "Try again" without a stashed payload (upload-phase failures)
  // asks the composer that fired the submit to resubmit it.
  useEffect(() => {
    const onRetry = (event: Event) => {
      const detail = (event as CustomEvent<{ artifactId?: string }>).detail
      const last = lastSubmitRef.current
      if (!last || !detail?.artifactId || detail.artifactId !== last.artifactId) return
      fire(last.input)
    }
    window.addEventListener('sand:retry-generation', onRetry)
    return () => window.removeEventListener('sand:retry-generation', onRetry)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  useEffect(() => {
    findSeq.current++
    setFound(null)
  }, [finder])

  useEffect(() => {
    if (!text.trim()) {
      findSeq.current++
      setFound(null)
    }
  }, [text])

  // Search as the name is typed: a short pause in the typing asks.
  useEffect(() => {
    if (!finder || !findLive || accessLocked || pics.length) return
    const query = text.trim()
    if (extractOldeUrls(text).length) {
      findSeq.current++
      setFound(null)
      return
    }
    if (query.length < 2 || found?.query === query) return
    const timer = window.setTimeout(() => void runFind(query), 350)
    return () => window.clearTimeout(timer)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [text, finder, findLive, accessLocked, pics.length])

  async function runFind(query: string) {
    if (!finder) return
    const seq = ++findSeq.current
    setPick(0)
    setFound({ query, state: 'loading', results: [] })
    try {
      const res = await fetch(
        `/api/quotes/find?desk=${encodeURIComponent(finder)}&q=${encodeURIComponent(query)}`,
        { cache: 'no-store' },
      )
      if (seq !== findSeq.current) return
      if (res.status === 401) {
        setFound(null)
        window.dispatchEvent(new Event(OLDE_LOGIN_EVENT))
        return
      }
      const data = await res.json().catch(() => null)
      if (seq !== findSeq.current) return
      const results: OldeFindResult[] = Array.isArray(data?.results) ? data.results : []
      setFound({ query, state: res.ok ? 'done' : 'error', results })
    } catch {
      if (seq === findSeq.current) setFound({ query, state: 'error', results: [] })
    }
  }

  function addFound(result: OldeFindResult) {
    findSeq.current++
    setFound(null)
    // A work of art is filed as its page and its picture: the picture is what hangs.
    fire({
      text: result.desk === 'art' && result.image ? `${result.url}\n${result.image}` : result.url,
      links: true,
    })
    clearOldeDraft(replyToId)
    setText('')
  }

  const submit = (event: React.FormEvent) => {
    event.preventDefault()
    // In a searchable folder, words without a url are a name to look up:
    // the first Enter searches, the next Enter files the highlighted hit.
    if (finder && !pics.length && text.trim() && !extractOldeUrls(text).length) {
      if (accessLocked) {
        window.dispatchEvent(new Event(OLDE_LOGIN_EVENT))
        return
      }
      const query = text.trim()
      if (found?.query === query) {
        if (found.state === 'loading') return
        const chosen = found.results[pick]
        if (found.state === 'done' && chosen) {
          addFound(chosen)
          return
        }
      }
      void runFind(query)
      return
    }
    // A picture entry needs its picture — Post without one opens the picker.
    if (imageMode && !pics.length && !extractOldeUrls(text).length) {
      fileInputRef.current?.click()
      return
    }
    if (linkMode && !extractOldeUrls(text).length) return
    if (!text.trim() && !pics.length) return
    if (accessLocked) {
      window.dispatchEvent(new Event(OLDE_LOGIN_EVENT))
      return
    }
    const files = pics.map(pic => pic.file)
    fire({
      text,
      image: files[0] ?? null,
      images: files,
      ...(linkMode ? { links: true } : {}),
      ...(replyToId ? { replyToId, plain: !withReference } : {}),
    })
    clearOldeDraft(replyToId)
    setText('')
    setPics([])
    if (fileInputRef.current) fileInputRef.current.value = ''
  }

  return (
    <form
      // Top-level composer pins beneath the banner strip in a short form;
      // reply composers stay in the flow.
      className={`olde-composer${isReply ? '' : ' olde-composer-lock'}${embedded ? ' olde-composer-embed' : ''}${finder && found ? ' is-finding' : ''}`}
      onSubmit={submit}
      id={replyToId ? `reply-${replyToId}` : undefined}
    >
      <div className="olde-quote-body">
        <div className="olde-composer-main">
          <textarea
            ref={textRef}
            id={replyToId ? `olde-quote-text-${replyToId}` : 'olde-quote-text'}
            className="olde-composer-text"
            placeholder={
              // One voice for every post type; only plain replies differ.
              isReply && !withReference
                ? embedded
                  ? 'comment'
                  : 'reply'
                : finder
                  ? oldeFindPrompt(finder)
                  : '⌘v your favorite quotes, images, tweets, chats...'
            }
            autoFocus={embedded}
            value={text}
            onChange={e => setText(e.target.value)}
            onPaste={e => {
              const pasted = imagesFromClipboard(e.clipboardData)
              if (!pasted.length) return
              e.preventDefault()
              e.stopPropagation()
              if (postOnPaste) pastedRef.current = true
              addPics(pasted)
              const clip = e.clipboardData.getData('text/plain').trim()
              if (clip) setText(prev => (prev.trim() ? `${prev}\n${clip}` : clip))
            }}
            onKeyDown={e => {
              const hits = found?.state === 'done' ? found.results.length : 0
              if (hits && (e.key === 'ArrowDown' || e.key === 'ArrowUp')) {
                e.preventDefault()
                setPick(at => (at + (e.key === 'ArrowDown' ? 1 : hits - 1)) % hits)
                return
              }
              // Enter posts (Cmd/Ctrl+Return included); Shift+Enter stays a
              // newline for multi-line passages. IME composition is left alone.
              if (e.key !== 'Enter' || e.shiftKey || e.nativeEvent.isComposing) return
              e.preventDefault()
              e.currentTarget.form?.requestSubmit()
            }}
            maxLength={2000}
            rows={1}
            required={!pics.length && !linkMode}
          />

          {linkMode && detectedLinks.length > 0 && (
            <ul className="olde-link-list olde-composer-links">
              {detectedLinks.map(url => (
                <li key={url} className="olde-link-item">
                  <span className="olde-link-row">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={oldeFaviconSrc(url, 32)}
                      alt=""
                      className="olde-link-favicon"
                      width={16}
                      height={16}
                    />
                    <span className="olde-link-title">{url.replace(/^https?:\/\//i, '')}</span>
                  </span>
                </li>
              ))}
            </ul>
          )}

          {finder && found && (
            <div className="olde-find" aria-live="polite">
              {found.state === 'loading' ? (
                <p className="olde-find-note">Looking for “{found.query}”…</p>
              ) : found.state === 'error' ? (
                <p className="olde-find-note">The search did not answer — press Enter to try again.</p>
              ) : !found.results.length ? (
                <p className="olde-find-note">Nothing found for “{found.query}”. Try other words, or paste a link.</p>
              ) : (
                <ul className="olde-find-list" role="listbox" aria-label="Results">
                  {found.results.map((result, index) => (
                    <li key={result.url} role="option" aria-selected={index === pick}>
                      <button
                        type="button"
                        className={`olde-find-row${index === pick ? ' is-picked' : ''}`}
                        onMouseEnter={() => setPick(index)}
                        onClick={() => addFound(result)}
                      >
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img
                          src={result.image || oldeFaviconSrc(result.url, 64)}
                          alt=""
                          className={`olde-find-thumb${result.image ? '' : ' is-favicon'}`}
                          loading="lazy"
                          onError={event => {
                            const img = event.currentTarget
                            const fallback = oldeFaviconSrc(result.url, 64)
                            if (img.src === fallback) return
                            img.src = fallback
                            img.classList.add('is-favicon')
                          }}
                        />
                        <span className="olde-find-text">
                          <span className="olde-find-title">{result.title}</span>
                          {result.subtitle || result.desk ? (
                            <span className="olde-find-sub">
                              {[result.desk ? OLDE_FIND_SOURCE[result.desk] : null, result.subtitle].filter(Boolean).join(' · ')}
                            </span>
                          ) : null}
                        </span>
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          )}

          {previews.length > 0 && (
            <div className="olde-composer-pics">
              {previews.map(item => (
                <div key={item.id} className="olde-composer-pic">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={item.url} alt="" className="olde-composer-picture-img" />
                  <OldePicRemove onClick={() => dropPic(item.id)} />
                </div>
              ))}
            </div>
          )}

          <input
            ref={fileInputRef}
            type="file"
            accept="image/*"
            multiple
            className="olde-composer-file"
            onChange={e => addPics(Array.from(e.target.files ?? []))}
          />
          {imageMode && !pics.length && (
            <button
              type="button"
              className="olde-action olde-composer-attach"
              onClick={() => fileInputRef.current?.click()}
            >
              Add a picture
            </button>
          )}
        </div>

        <div className="olde-quote-head olde-credit olde-credit-keeper">
          <button type="submit" className="olde-btn olde-composer-post">
            <span className="olde-post-label">
              {isReply
                ? withReference
                  ? 'Reply with Reference'
                  : embedded
                    ? 'Comment'
                    : 'Reply'
                : 'Post'}
            </span>
          </button>
          {viewerHandle && (
            <div className="olde-credit-id">
              <p className="olde-credit-eyebrow">
                posting as {oldePrefixedHandle(viewerHandle)}
              </p>
              {posterChoices.length > 1 ? (
                <select
                  className="olde-composer-as"
                  value={viewerHandle}
                  disabled={swapping}
                  aria-label="Post as"
                  onChange={event => void inhabitAs(event.target.value)}
                >
                  {posterChoices.map(handle => (
                    <option key={handle} value={handle}>
                      {posterName(handle)}
                    </option>
                  ))}
                </select>
              ) : (
                <p className="olde-credit-name olde-composer-as-name">
                  {viewerName
                    ? isOldeAiHandle(viewerHandle)
                      ? oldeMarkedName(viewerName, viewerHandle)
                      : viewerName
                    : oldePrefixedHandle(viewerHandle)}
                </p>
              )}
            </div>
          )}
        </div>
        {isReply && (
          <div className="olde-composer-foot">
            <button
              type="button"
              className="olde-action olde-composer-toggle"
              onClick={() => setWithReference(v => !v)}
            >
              {withReference ? 'Just a comment' : 'Add reference'}
            </button>
          </div>
        )}
      </div>
    </form>
  )
}
