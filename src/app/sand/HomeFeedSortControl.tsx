'use client'

import { useCallback } from 'react'
import { usePathname, useRouter, useSearchParams } from 'next/navigation'

export type HomeFeedSort = 'recent' | 'popular'

/**
 * Front-page Prompts grid sort — RECENT (default) or POPULAR (most likes).
 * Persists in ?sort=popular.
 */
export default function HomeFeedSortControl() {
  const router = useRouter()
  const pathname = usePathname()
  const searchParams = useSearchParams()
  const sort: HomeFeedSort = searchParams.get('sort') === 'popular' ? 'popular' : 'recent'

  const setSort = useCallback((next: HomeFeedSort) => {
    const params = new URLSearchParams(searchParams.toString())
    if (next === 'recent') params.delete('sort')
    else params.set('sort', 'popular')
    const query = params.toString()
    router.replace(query ? `${pathname}?${query}` : pathname, { scroll: false })
  }, [pathname, router, searchParams])

  return (
    <div className="sand-home-feed-sort" role="group" aria-label="Sort">
      <button
        type="button"
        className={sort === 'recent' ? 'active' : undefined}
        aria-pressed={sort === 'recent'}
        onClick={() => setSort('recent')}
      >
        Recent
      </button>
      <button
        type="button"
        className={sort === 'popular' ? 'active' : undefined}
        aria-pressed={sort === 'popular'}
        onClick={() => setSort('popular')}
      >
        Popular
      </button>
    </div>
  )
}
