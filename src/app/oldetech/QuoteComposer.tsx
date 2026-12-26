'use client'

import { useEffect, useRef, useState } from 'react'
import Link from 'next/link'
import { oldeProfilePath } from '@/lib/oldeTechShared'
import { extractOldeUrls, oldeFaviconSrc } from '@/lib/oldeLinks'
import { OLDE_LOGIN_EVENT } from './OldeNav'
import { OLDE_COMPOSE_EVENT, type OldeComposeDetail } from './oldeCompose'
import {
  newOldeArtifactId,
  submitOldeQuote,
  type OldeSubmission,
} from './oldeSubmission'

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
  viewerBanner,
  replyToId,
  mode = 'text',
}: {
  accessLocked: boolean
  viewerHandle?: string | null
  viewerName?: string | null
  viewerBanner: string
  replyToId?: number
  /** Steered by the Type filter: Images posts pictures, Video/Music prime a url paste. */
  mode?: 'text' | 'image' | 'link'
}) {
  const isReply = Boolean(replyToId)
  const imageMode = mode === 'image' && !isReply
  const linkMode = mode === 'link' && !isReply
  // Replies default to plain talk; "Add reference" switches to the
  // librarian-parsed quote input. Top-level posts are always references.
  const [withReference, setWithReference] = useState(!isReply)
  const [text, setText] = useState('')
  const detectedLinks = linkMode ? extractOldeUrls(text) : []
  const [image, setImage] = useState<File | null>(null)
  const [preview, setPreview] = useState('')
  const fileInputRef = useRef<HTMLInputElement>(null)
  const textRef = useRef<HTMLTextAreaElement>(null)
  /** Last fired submit — lets the utility bar's "Try again" and STOP find us. */
  const lastSubmitRef = useRef<{ artifactId: string; input: OldeSubmission } | null>(null)

  // Grow with the note, up to 600px — a paste of a long passage becomes a
  // tall working surface; past that the custom scrollbar takes over.
  useEffect(() => {
    const el = textRef.current
    if (!el) return
    el.style.height = 'auto'
    el.style.height = `${Math.min(el.scrollHeight, 600)}px`
  }, [text, imageMode])

  // A site-wide paste drops into this box once the drawer has opened.
  useEffect(() => {
    const onCompose = (event: Event) => {
      const detail = (event as CustomEvent<OldeComposeDetail>).detail
      if (detail?.text) {
        setText(prev => (prev.trim() ? `${prev}\n${detail.text}` : detail.text!))
      }
      if (detail?.image) setImage(detail.image)
      requestAnimationFrame(() => textRef.current?.focus())
    }
    window.addEventListener(OLDE_COMPOSE_EVENT, onCompose)
    return () => window.removeEventListener(OLDE_COMPOSE_EVENT, onCompose)
  }, [])

  useEffect(() => {
    if (!image) {
      setPreview('')
      return
    }
    const url = URL.createObjectURL(image)
    setPreview(url)
    return () => URL.revokeObjectURL(url)
  }, [image])

  // Fire a submit and hand the narration to the utility bar. The composer
  // clears immediately — the member can keep browsing (or posting); a STOP
  // or a login wall puts the words back where they were.
  const fire = (input: OldeSubmission) => {
    const artifactId = newOldeArtifactId()
    lastSubmitRef.current = { artifactId, input }
    void submitOldeQuote(input, artifactId).then(outcome => {
      if (outcome === 'stopped' || outcome === 'login') {
        // Put the words back — unless the member already started a new entry.
        setText(prev => (prev.trim() ? prev : input.text))
        setImage(prev => prev ?? input.image ?? null)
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

  const submit = (event: React.FormEvent) => {
    event.preventDefault()
    // A picture entry needs its picture — Post without one opens the picker.
    if (imageMode && !image) {
      fileInputRef.current?.click()
      return
    }
    if (linkMode && !extractOldeUrls(text).length) return
    if (!text.trim() && !image) return
    if (accessLocked) {
      window.dispatchEvent(new Event(OLDE_LOGIN_EVENT))
      return
    }
    fire({
      text,
      image,
      ...(linkMode ? { links: true } : {}),
      ...(replyToId ? { replyToId, plain: !withReference } : {}),
    })
    setText('')
    setImage(null)
    if (fileInputRef.current) fileInputRef.current.value = ''
  }

  return (
    <form
      // Top-level composer pins beneath the banner strip in a short form;
      // reply composers stay in the flow.
      className={`olde-composer${isReply ? '' : ' olde-composer-lock'}`}
      onSubmit={submit}
      id={replyToId ? 'reply' : undefined}
    >
      <div className="olde-quote-body">
        <div className="olde-composer-main">
          <textarea
            ref={textRef}
            id="olde-quote-text"
            className="olde-composer-text"
            placeholder={
              // One voice for every post type; only plain replies differ.
              isReply && !withReference
                ? 'reply'
                : '⌘v your favorite quotes, images, tweets...'
            }
            value={text}
            onChange={e => setText(e.target.value)}
            onKeyDown={e => {
              // Enter posts (Cmd/Ctrl+Return included); Shift+Enter stays a
              // newline for multi-line passages. IME composition is left alone.
              if (e.key !== 'Enter' || e.shiftKey || e.nativeEvent.isComposing) return
              e.preventDefault()
              e.currentTarget.form?.requestSubmit()
            }}
            maxLength={2000}
            rows={1}
            required={!image && !linkMode}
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

          {preview && (
            <div className="olde-composer-picture">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={preview} alt="" className="olde-composer-picture-img" />
              <button
                type="button"
                className="olde-action olde-composer-picture-remove"
                onClick={() => {
                  setImage(null)
                  if (fileInputRef.current) fileInputRef.current.value = ''
                }}
              >
                Remove picture
              </button>
            </div>
          )}

          <input
            ref={fileInputRef}
            type="file"
            accept="image/*"
            className="olde-composer-file"
            onChange={e => setImage(e.target.files?.[0] ?? null)}
          />
          {imageMode && !image && (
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
          {/* Post button sits in the banner's exact slot; hovering reveals the
              poster's banner behind an inverted label. */}
          <button
            type="submit"
            className="olde-btn olde-composer-post"
            style={{ '--olde-post-banner': `url("${viewerBanner}")` } as React.CSSProperties}
          >
            <span className="olde-post-label">
              {isReply
                ? withReference
                  ? 'Reply with Reference'
                  : 'Reply'
                : 'Post'}
            </span>
          </button>
          {viewerHandle && (
            <div className="olde-credit-id">
              <p className="olde-credit-eyebrow">
                posting as{' '}
                <Link href={oldeProfilePath(viewerHandle)} className="olde-quote-handle">
                  @{viewerHandle}
                </Link>
              </p>
              {viewerName && (
                <p className="olde-credit-name">
                  <Link href={oldeProfilePath(viewerHandle)} className="olde-quote-handle">
                    {viewerName}
                  </Link>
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
