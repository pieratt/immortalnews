'use client'

import { useEffect, useRef, useState } from 'react'
import Link from 'next/link'
import { forumThumb } from '@/lib/forumRows'
import './forum-row-image.css'

const STEP = 700

/**
 * The latest picture posted in a thread, small, at the end of its row.
 * Resting on it runs through every picture in the thread, newest to oldest,
 * and leaving puts the latest back.
 */
export default function ForumRowImage({ images, href, title }: { images: string[]; href: string; title: string }) {
  const [at, setAt] = useState(0)
  const [failed, setFailed] = useState<string[]>([])
  const timer = useRef<number | null>(null)
  const shown = images.filter(image => !failed.includes(image))

  const stop = () => {
    if (timer.current != null) window.clearInterval(timer.current)
    timer.current = null
  }
  useEffect(() => stop, [])

  if (!shown.length) return null
  const start = () => {
    if (shown.length < 2 || timer.current != null) return
    // The others are fetched only once someone asks to see them.
    for (const image of shown.slice(1)) new Image().src = forumThumb(image)
    setAt(1)
    timer.current = window.setInterval(() => setAt(current => current + 1), STEP)
  }
  const rest = () => {
    stop()
    setAt(0)
  }
  const image = shown[at % shown.length]

  return (
    <Link
      href={href}
      className="forum-row-image"
      aria-label={`${title}: ${shown.length === 1 ? 'its picture' : `${shown.length} pictures`}`}
      onMouseEnter={start}
      onMouseLeave={rest}
      onFocus={start}
      onBlur={rest}
    >
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={forumThumb(image)}
        alt=""
        loading="lazy"
        onError={() => setFailed(current => (current.includes(image) ? current : [...current, image]))}
      />
      {shown.length > 1 && <span className="forum-row-image-count" aria-hidden>{shown.length}</span>}
    </Link>
  )
}
