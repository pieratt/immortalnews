import { cache } from 'react'
import { prisma } from '@/lib/prisma'
import { oldeAmazonCatalogFromRows } from '@/lib/oldeLinks'

/** One Kindle-library title → Amazon product URL map per request. */
const AMAZON_MEMO_MS = 5 * 60_000
let amazonMemo: { at: number; data: ReturnType<typeof oldeAmazonCatalogFromRows> } | null = null

export const loadOldeAmazonCatalog = cache(async () => {
  const now = Date.now()
  if (amazonMemo && now - amazonMemo.at < AMAZON_MEMO_MS) return amazonMemo.data
  const rows = await prisma.uRL.findMany({
    where: { source: 'kindle' },
    select: { title: true, url: true },
  })
  const data = oldeAmazonCatalogFromRows(rows)
  amazonMemo = { at: now, data }
  return data
})
