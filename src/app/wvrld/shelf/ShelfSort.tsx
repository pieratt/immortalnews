'use client'

import { useSearchParams } from 'next/navigation'
import {
  SHELF_SORT_LABEL,
  SHELF_SORT_PARAM,
  shelfSortPick,
  type ShelfSort,
} from '@/lib/shelfShared'

/** The sort in the address, held to the ones this shelf offers. */
export function useShelfSort(choices: readonly ShelfSort[] | undefined): ShelfSort | null {
  const params = useSearchParams()
  if (!choices?.length) return null
  return shelfSortPick(params.get(SHELF_SORT_PARAM), choices)
}

/**
 * Pick how one shelf is ordered. The choice lives in the address
 * (`?order=rated`) so it can be linked, and the grid re-sorts in place:
 * the items are already on the page, so nothing is fetched.
 */
export default function ShelfSortControl({
  choices,
  ns = 'shelf',
}: {
  choices: readonly ShelfSort[]
  /** Class-name prefix of the look drawing this control. */
  ns?: string
}) {
  const current = useShelfSort(choices)
  if (choices.length < 2 || !current) return null

  const pick = (sort: ShelfSort) => {
    const url = new URL(window.location.href)
    // The shelf's own default needs no word in the address.
    if (sort === choices[0]) url.searchParams.delete(SHELF_SORT_PARAM)
    else url.searchParams.set(SHELF_SORT_PARAM, sort)
    window.history.replaceState(null, '', `${url.pathname}${url.search}${url.hash}`)
  }

  return (
    <div className={`${ns}-sort`} role="group" aria-label="Sort">
      {choices.map(sort => (
        <button
          key={sort}
          type="button"
          className={`${ns}-sort-item${sort === current ? ' is-on' : ''}`}
          aria-pressed={sort === current}
          onClick={() => pick(sort)}
        >
          {SHELF_SORT_LABEL[sort]}
        </button>
      ))}
    </div>
  )
}
