'use client'

import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { useRouter } from 'next/navigation'
import {
  BINARY_COLUMN_WIDTH,
  BINARY_GRID_PAGE,
  BINARY_ROW_GAP,
  packBinaryMasonry,
  type BinaryItem,
  type BinaryProduct,
  type BinarySimThemes,
} from '@/lib/binaryLab'
import BinaryCard from './BinaryCard'
import {
  BINARY_ITEMS_EVENT,
  type BinaryItemsDetail,
} from './binarySubmission'

function groupItems(items: BinaryItem[]): BinaryItem[][] {
  const groups = new Map<number, BinaryItem[]>()
  const order: number[] = []
  for (const item of items) {
    const group = groups.get(item.id)
    if (group) group.push(item)
    else {
      groups.set(item.id, [item])
      order.push(item.id)
    }
  }
  return order.map(id => groups.get(id) ?? []).filter(group => group.length > 0)
}

function itemKey(item: BinaryItem) {
  return `${item.id}:${item.slot}`
}

function BinaryMasonryFeed({
  groups,
  product,
  canDelete,
  simThemes,
}: {
  groups: BinaryItem[][]
  product: BinaryProduct
  canDelete: boolean
  simThemes?: BinarySimThemes
}) {
  const feedRef = useRef<HTMLDivElement>(null)
  const [width, setWidth] = useState(BINARY_COLUMN_WIDTH)
  const [pages, setPages] = useState(1)
  const [ratios, setRatios] = useState<Record<string, number>>({})

  useLayoutEffect(() => {
    const el = feedRef.current
    if (!el) return
    const read = () => {
      const styles = getComputedStyle(el)
      const pad = Number.parseFloat(styles.paddingLeft) + Number.parseFloat(styles.paddingRight)
      setWidth(Math.max(0, el.clientWidth - pad))
    }
    read()
    if (typeof ResizeObserver === 'undefined') return
    const observer = new ResizeObserver(read)
    observer.observe(el)
    return () => observer.disconnect()
  }, [])

  useEffect(() => {
    setPages(1)
  }, [groups[0]?.[0]?.id, groups.length])

  const reportAspect = useCallback((key: string, ratio: number) => {
    if (!Number.isFinite(ratio) || ratio <= 0) return
    setRatios(prev => (prev[key] === ratio ? prev : { ...prev, [key]: ratio }))
  }, [])

  const visible = groups.slice(0, pages * BINARY_GRID_PAGE)
  const more = groups.length > visible.length
  const byKey = useMemo(() => {
    const map = new Map<string, BinaryItem[]>()
    for (const group of visible) map.set(String(group[0].id), group)
    return map
  }, [visible])

  const pack = useMemo(() => {
    const units = visible.map(group => {
      const cards = product === 'text' ? group.slice(0, 1) : group
      return {
        key: String(group[0].id),
        aspects: cards.map(item => ratios[itemKey(item)] ?? (product === 'text' ? 0.72 : 1)),
      }
    })
    return packBinaryMasonry(units, width, {
      gap: BINARY_ROW_GAP,
      wide: product !== 'text',
    })
  }, [visible, ratios, width, product])

  return (
    <div ref={feedRef} className={`olde-feed olde-binary-feed is-${product} is-masonry`}>
      <div className="olde-binary-masonry" style={{ height: pack.height }}>
        {pack.slots.map(slot => {
          const group = byKey.get(slot.key) ?? []
          const cards = product === 'text' ? group.slice(0, 1) : group
          return (
            <div
              key={slot.key}
              className={`olde-thread olde-binary-stack${cards.length > 1 ? ' is-gallery' : ''}${
                slot.kind !== 'single' ? ` is-${slot.kind}` : ''
              }${group[0]?.pending ? ' is-pending' : ''}`}
              style={{
                left: slot.x,
                top: slot.y,
                width: slot.width,
                height: slot.height,
              }}
            >
              {cards.map((item, index) => {
                const tile = slot.tiles[index]
                return (
                  <BinaryCard
                    key={itemKey(item)}
                    item={item}
                    product={product}
                    canDelete={canDelete}
                    simThemes={simThemes}
                    frame={{
                      width: tile?.width ?? slot.width,
                      height: tile?.height ?? slot.height,
                      x: tile?.x ?? 0,
                      y: tile?.y ?? 0,
                    }}
                    onAspect={ratio => reportAspect(itemKey(item), ratio)}
                  />
                )
              })}
            </div>
          )
        })}
      </div>
      {more ? (
        <button
          type="button"
          className="olde-feed-more"
          aria-label="More posts"
          onClick={() => setPages(count => count + 1)}
        >
          More
        </button>
      ) : null}
    </div>
  )
}

export default function BinaryBoard({
  groups,
  product,
  canDelete = false,
  simThemes,
  view: _view,
  live = true,
}: {
  groups: BinaryItem[][]
  product: BinaryProduct
  canDelete?: boolean
  simThemes?: BinarySimThemes
  view: 'feed' | 'grid'
  live?: boolean
}) {
  const router = useRouter()
  const [incoming, setIncoming] = useState<BinaryItem[]>([])

  useEffect(() => {
    if (!live) return
    const onItems = (event: Event) => {
      const detail = (event as CustomEvent<BinaryItemsDetail>).detail
      if (!detail?.items?.length) return
      if (detail.product && detail.product !== product) return
      setIncoming(detail.items)
      router.refresh()
    }
    window.addEventListener(BINARY_ITEMS_EVENT, onItems)
    return () => window.removeEventListener(BINARY_ITEMS_EVENT, onItems)
  }, [live, product, router])

  const shown = useMemo(() => {
    const live = groupItems(incoming)
    if (!live.length) return groups
    const seen = new Set(live.map(group => group[0].id))
    return [...live, ...groups.filter(group => !seen.has(group[0].id))]
  }, [groups, incoming])

  if (!shown.length) {
    return <p className="olde-empty">Nothing in the library under those picks.</p>
  }

  return (
    <BinaryMasonryFeed
      groups={shown}
      product={product}
      canDelete={canDelete}
      simThemes={simThemes}
    />
  )
}
