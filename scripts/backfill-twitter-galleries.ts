/**
 * Pull every still off each classified Twitter URL. Galleries that only
 * stored the first photo get the rest written into feedItem.images.
 * Dry run by default.
 *   npx tsx scripts/backfill-twitter-galleries.ts
 *   npx tsx scripts/backfill-twitter-galleries.ts --apply
 */
import { readFileSync } from 'fs'

for (const file of ['.env', '.env.local']) {
  try {
    for (const line of readFileSync(file, 'utf8').split('\n')) {
      const match = line.match(/^\s*([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*?)\s*$/)
      if (match) process.env[match[1]] = match[2].replace(/^(["'])(.*)\1$/, '$2')
    }
  } catch { /* file may not exist */ }
}

const APPLY = process.argv.includes('--apply')
const LIMIT_ARG = process.argv.find(arg => arg.startsWith('--limit='))
const LIMIT = LIMIT_ARG ? Number.parseInt(LIMIT_ARG.slice('--limit='.length), 10) : 0
const CONCURRENCY = 4

function sleep(ms: number) {
  return new Promise(resolve => setTimeout(resolve, ms))
}

async function mapPool<T, R>(
  items: T[],
  size: number,
  work: (item: T, index: number) => Promise<R>,
): Promise<R[]> {
  const out: R[] = new Array(items.length)
  let cursor = 0
  async function worker() {
    while (cursor < items.length) {
      const index = cursor
      cursor += 1
      out[index] = await work(items[index], index)
    }
  }
  await Promise.all(Array.from({ length: Math.min(size, items.length) }, () => worker()))
  return out
}

async function main() {
  const { PrismaClient } = await import('@prisma/client')
  const { mergeBinaryFeedImages } = await import('../src/lib/binaryLab')
  const { oldeTweetId } = await import('../src/lib/oldeLinks')
  const { fetchOldeTweetPhotos } = await import('../src/lib/oldeTweetMedia')
  const prisma = new PrismaClient()

  try {
    const rows = await prisma.$queryRawUnsafe<Array<{
      id: number
      url: string
      image1: string | null
      classificationData: unknown
    }>>(`
      SELECT id, url, image1, "classificationData"
      FROM "URL"
      WHERE "isTrashed" = false
        AND source = 'twitter'
        AND "classificationData" IS NOT NULL
        AND COALESCE(("classificationData"->'classification'->'metric'->>'look')::float, 0) >= 0.7
      ORDER BY id ASC
    `)
    const tweets = rows.filter(row => oldeTweetId(row.url))
    const queue = LIMIT > 0 ? tweets.slice(0, LIMIT) : tweets
    console.log(`${tweets.length} image-class twitter permalinks${LIMIT > 0 ? `, scanning ${queue.length}` : ''}`)

    let fetched = 0
    let added = 0
    let changed = 0
    let failed = 0

    await mapPool(queue, CONCURRENCY, async row => {
      const photos = await fetchOldeTweetPhotos(row.url)
      fetched += 1
      if (fetched % 100 === 0) console.log(`… ${fetched}/${queue.length}`)
      if (!photos.length) {
        failed += 1
        return
      }
      const merged = mergeBinaryFeedImages(row.classificationData, row.image1, photos)
      if (photos.length > 1 && !merged.added) {
        console.log(`#${row.id}  already has ${merged.images.length}/${photos.length}  ${row.url}`)
      }
      if (!merged.added) return
      changed += 1
      added += merged.added
      console.log(
        `#${row.id}  ${photos.length} on tweet  +${merged.added} new  ${row.url}`,
      )
      if (!APPLY) return
      await prisma.uRL.update({
        where: { id: row.id },
        data: {
          image1: merged.image1,
          classificationData: merged.classificationData as Prisma.InputJsonValue,
        },
      })
      await sleep(40)
    })

    console.log(
      `${APPLY ? 'applied' : 'dry run (pass --apply to write)'} — `
      + `${changed} posts gained stills, ${added} new images, `
      + `${failed} tweets with no photos, ${fetched} fetched`,
    )
  } finally {
    await prisma.$disconnect()
  }
}

main().catch(error => {
  console.error(error)
  process.exitCode = 1
})