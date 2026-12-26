'use client'

import { useCallback, useEffect, useRef, useState, type CSSProperties } from 'react'
import Link from 'next/link'
import { oldeProfilePath } from '@/lib/oldeTechShared'
import { submitOldeQuote } from '../oldeSubmission'

type Comment = {
  id: number
  text: string
  cite: string | null
  image: string | null
  at: number
  handle: string
  name: string
  avatar: string
  crop: Record<string, string>
}

type Pic = { id: string; file: File; url: string }

const DAY = new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric' })

/**
 * What is said about a thing, in its window: the comments so far, and
 * under them a place to add one. Anyone signed in can. It is the Add
 * window's own post, pointed at this thing: a pasted picture goes up
 * with it, and "Reference" has it read as a quote or a link rather than
 * as plain talk. What can be done with a comment shows in the corner
 * once there is something to post.
 */
export default function ShelvesTalk({
  thingId,
  signedIn,
  onLeave,
}: {
  thingId: number
  signedIn: boolean
  /** A link to a member's page was followed: the window closes. */
  onLeave: () => void
}) {
  const [comments, setComments] = useState<Comment[] | null>(null)
  const [text, setText] = useState('')
  const [pics, setPics] = useState<Pic[]>([])
  const [reference, setReference] = useState(false)
  const [state, setState] = useState<'idle' | 'posting' | 'failed'>('idle')
  const boxRef = useRef<HTMLTextAreaElement>(null)
  const fileRef = useRef<HTMLInputElement>(null)
  const endRef = useRef<HTMLDivElement>(null)

  const load = useCallback(async () => {
    try {
      const res = await fetch(`/api/shelves/comments?id=${thingId}`, { cache: 'no-store' })
      const data = res.ok ? await res.json() as { comments?: Comment[] } : null
      setComments(now => data?.comments ?? now ?? [])
    } catch {
      setComments(now => now ?? [])
    }
  }, [thingId])
  useEffect(() => void load(), [load])

  // The pictures' previews are let go when they are.
  const picsRef = useRef(pics)
  picsRef.current = pics
  useEffect(() => () => picsRef.current.forEach(pic => URL.revokeObjectURL(pic.url)), [])

  const addPics = (files: File[]) => {
    const images = files.filter(file => file.type.startsWith('image/'))
    if (!images.length) return
    setPics(now => [...now, ...images.map(file => ({
      id: `${file.name}-${file.size}-${Math.random().toString(36).slice(2)}`,
      file,
      url: URL.createObjectURL(file),
    }))])
  }
  const dropPic = (id: string) => setPics(now => now.filter(pic => {
    if (pic.id === id) URL.revokeObjectURL(pic.url)
    return pic.id !== id
  }))

  // The box is as tall as what is in it.
  useEffect(() => {
    const box = boxRef.current
    if (!box) return
    box.style.height = 'auto'
    box.style.height = `${Math.min(box.scrollHeight, 160)}px`
  }, [text])

  const ready = Boolean(text.trim() || pics.length)
  const post = async () => {
    if (!ready || state === 'posting') return
    const files = pics.map(pic => pic.file)
    setState('posting')
    const outcome = await submitOldeQuote({
      text,
      image: files[0] ?? null,
      images: files,
      replyToId: thingId,
      plain: !reference,
    })
    if (outcome !== 'posted') return setState(outcome === 'failed' ? 'failed' : 'idle')
    pics.forEach(pic => URL.revokeObjectURL(pic.url))
    setText('')
    setPics([])
    setReference(false)
    setState('idle')
    await load()
    endRef.current?.scrollIntoView({ block: 'nearest' })
  }

  return (
    <div className="shelves-talk">
      <div className="shelves-talk-thread">
        {comments?.map(comment => (
          <article key={comment.id} className="shelves-talk-one">
            <Link
              className="shelves-detail-face"
              href={oldeProfilePath(comment.handle)}
              style={comment.crop as CSSProperties}
              aria-label={comment.name}
              onClick={onLeave}
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={comment.avatar} alt="" draggable={false} />
            </Link>
            <div className="shelves-talk-words">
              <p className="shelves-talk-who">
                <Link href={oldeProfilePath(comment.handle)} onClick={onLeave}>@{comment.handle}</Link>
                <span>{DAY.format(new Date(comment.at))}</span>
              </p>
              {comment.text ? <p className="shelves-talk-text">{comment.text}</p> : null}
              {comment.cite ? <p className="shelves-talk-cite">{comment.cite}</p> : null}
              {comment.image ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img className="shelves-talk-pic" src={comment.image} alt="" loading="lazy" />
              ) : null}
            </div>
          </article>
        ))}
        {signedIn ? (
          <form
            className="shelves-talk-add"
            onSubmit={event => {
              event.preventDefault()
              void post()
            }}
          >
            <textarea
              ref={boxRef}
              value={text}
              rows={1}
              maxLength={2000}
              placeholder={reference ? 'paste a quote or a link' : 'add comment'}
              aria-label="Add a comment"
              disabled={state === 'posting'}
              onChange={event => {
                setText(event.target.value)
                if (state === 'failed') setState('idle')
              }}
              onPaste={event => {
                const files = Array.from(event.clipboardData.files)
                if (!files.some(file => file.type.startsWith('image/'))) return
                event.preventDefault()
                addPics(files)
              }}
              onKeyDown={event => {
                // Return posts. Shift and return is a new line.
                if (event.key !== 'Enter' || event.shiftKey || event.nativeEvent.isComposing) return
                event.preventDefault()
                void post()
              }}
            />
            {pics.length ? (
              <div className="shelves-talk-pics">
                {pics.map(pic => (
                  <button key={pic.id} type="button" aria-label="Remove this picture" title="Remove" onClick={() => dropPic(pic.id)}>
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={pic.url} alt="" />
                  </button>
                ))}
              </div>
            ) : null}
            <input
              ref={fileRef}
              type="file"
              accept="image/*"
              multiple
              hidden
              onChange={event => {
                addPics(Array.from(event.target.files ?? []))
                event.target.value = ''
              }}
            />
          </form>
        ) : null}
        <div ref={endRef} />
      </div>
      {/* What can be done with a comment, once there is one to post. */}
      {signedIn && (ready || state !== 'idle') ? (
        <p className="shelves-talk-tools">
          {state === 'failed' ? <span>Not posted</span> : null}
          <button type="button" onClick={() => fileRef.current?.click()}>Picture</button>
          <button
            type="button"
            className={reference ? 'is-on' : undefined}
            aria-pressed={reference}
            title="Read it as a quote or a link, not as plain talk"
            onClick={() => setReference(on => !on)}
          >
            Reference
          </button>
          <button type="button" className="is-post" disabled={state === 'posting'} onClick={() => void post()}>
            {state === 'posting' ? 'Posting' : 'Comment'}
          </button>
        </p>
      ) : null}
    </div>
  )
}
