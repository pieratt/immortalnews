'use client'

import { useEffect, useState, type KeyboardEvent, type MouseEvent } from 'react'
import { StarIcon } from '@/components/icons'

/**
 * Five upside-down stars. Everyone sees the owner's rating on hover.
 * Only the owner of the post can click a star to set it.
 */
export default function OldeStarRating({
  quoteId,
  rating,
  editable,
}: {
  quoteId: number
  rating: number | null
  editable: boolean
}) {
  const [value, setValue] = useState<number | null>(rating)
  const [hover, setHover] = useState<number | null>(null)

  useEffect(() => {
    setValue(rating)
  }, [rating])

  const shown = hover ?? value ?? 0

  const choose = async (next: number) => {
    if (!editable) return
    const picked = value === next ? null : next
    const previous = value
    setValue(picked)
    setHover(null)
    try {
      const res = await fetch(`/api/quotes/${quoteId}/rating`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ rating: picked }),
      })
      if (!res.ok) setValue(previous)
    } catch {
      setValue(previous)
    }
  }

  const stop = (event: MouseEvent | KeyboardEvent) => {
    event.preventDefault()
    event.stopPropagation()
  }

  return (
    <span
      className={`olde-star-rate${editable ? ' is-live' : ''}`}
      role={editable ? 'group' : 'img'}
      aria-label={value ? `${value} of 5 stars` : 'Not rated'}
      onClick={stop}
      onMouseDown={stop}
    >
      {[1, 2, 3, 4, 5].map(n => {
        const on = n <= shown
        if (!editable) {
          return (
            <span key={n} className={`olde-star${on ? ' is-on' : ''}`}>
              <StarIcon size={16} />
            </span>
          )
        }
        return (
          <button
            key={n}
            type="button"
            className={`olde-star${on ? ' is-on' : ''}`}
            aria-label={`${n} star${n === 1 ? '' : 's'}`}
            aria-pressed={value != null && value >= n}
            onMouseEnter={() => setHover(n)}
            onMouseLeave={() => setHover(null)}
            onFocus={() => setHover(n)}
            onBlur={() => setHover(null)}
            onMouseDown={stop}
            onClick={event => {
              stop(event)
              void choose(n)
            }}
          >
            <StarIcon size={16} />
          </button>
        )
      })}
    </span>
  )
}
