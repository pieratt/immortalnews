'use client'

import { useRouter } from 'next/navigation'
import {
  SHELF_LOOKS,
  SHELF_LOOK_COOKIE,
  SHELF_LOOK_LABEL,
  type ShelfLook,
} from '@/lib/shelfLook'

/**
 * Switches every shelf page between its looks and remembers the choice
 * for a year. Each look styles the buttons through `className`; the one
 * in use also carries `is-on`.
 */
export default function ShelfLookSwitch({
  look,
  className,
}: {
  look: ShelfLook
  className?: string
}) {
  const router = useRouter()

  const choose = (next: ShelfLook) => {
    document.cookie = `${SHELF_LOOK_COOKIE}=${next}; path=/; max-age=31536000; samesite=lax`
    // A `?look=` in the address would outrank the cookie just set.
    const url = new URL(window.location.href)
    if (url.searchParams.has('look')) {
      url.searchParams.delete('look')
      router.replace(`${url.pathname}${url.search}`)
    }
    router.refresh()
  }

  return (
    <>
      {SHELF_LOOKS.map(name => (
        <button
          key={name}
          type="button"
          className={`${className ?? ''}${name === look ? ' is-on' : ''}`.trim()}
          aria-pressed={name === look}
          onClick={() => choose(name)}
        >
          {SHELF_LOOK_LABEL[name]}
        </button>
      ))}
    </>
  )
}
