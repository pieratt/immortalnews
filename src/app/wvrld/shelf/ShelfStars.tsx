'use client'

import { useEffect, useState } from 'react'
import { StarIcon } from '@/components/icons'

/**
 * The owner's one-to-five rating, shown under the label. Visitors see it
 * only once it is set. The owner always sees five stars to click; the
 * same star again clears it.
 */
export default function ShelfStars({
  quoteId,
  rating,
  editable,
  ns = 'shelf',
}: {
  quoteId: number
  rating: number | null
  editable: boolean
  /** Class-name prefix of the look drawing these stars. */
  ns?: string
}) {
  const [value, setValue] = useState<number | null>(rating)
  const [hover, setHover] = useState<number | null>(null)

  useEffect(() => {
    setValue(rating)
  }, [rating])

  if (!editable && !value) return null
  const shown = hover ?? value ?? 0

  const choose = async (next: number) => {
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

  if (!editable) {
    return (
      <span className={`${ns}-stars`} role="img" aria-label={`Rated ${value} of 5`}>
        {[1, 2, 3, 4, 5].map(n => (
          <span key={n} className={`${ns}-star${n <= shown ? ' is-on' : ''}`}>
            <StarIcon size={16} />
          </span>
        ))}
      </span>
    )
  }

  return (
    <span
      className={`${ns}-stars is-live${value ? '' : ' is-unset'}`}
      role="group"
      aria-label={value ? `Your rating: ${value} of 5` : 'Rate this'}
      onMouseLeave={() => setHover(null)}
    >
      {[1, 2, 3, 4, 5].map(n => (
        <button
          key={n}
          type="button"
          className={`${ns}-star${n <= shown ? ' is-on' : ''}`}
          aria-label={`${n} star${n === 1 ? '' : 's'}`}
          aria-pressed={value != null && value >= n}
          onMouseEnter={() => setHover(n)}
          onFocus={() => setHover(n)}
          onBlur={() => setHover(null)}
          onClick={() => void choose(n)}
        >
          <StarIcon size={16} />
        </button>
      ))}
    </span>
  )
}
