/**
 * Re-hit syndication for quotes that stored a native X clip and no
 * cover still. Mirrors the poster to Cloudinary and writes it onto
 * tweet.poster. Dry run by default.
 *   npx tsx scripts/backfill-tweet-posters.ts
 *   npx tsx scripts/backfill-tweet-posters.ts --apply
 */
import { readFileSync } from 'fs'

for (const file of ['.env', '.env.local']) {
  try {
    for (const line of readFileSync(file, 'utf8').split('\n')) {
      const match = line.match(/^\s*([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*?)\s*$/)
      if (match) process.env[match[1]] = match[2].replace(/^(["'])(.*)\1$/, '$2')
    }
  } catch {
    /* file may not exist */
  }
}

const APPLY = process.argv.includes('--apply')
const LIMIT_ARG = process.argv.find(arg => arg.startsWith('--limit='))
const LIMIT = LIMIT_ARG ? Number.parseInt(LIMIT_ARG.slice('--limit='.length), 10) : 0
const CONCURRENCY = 3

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
  const { prisma } = await import('../src/lib/prisma')
  const { parseOldeLinks } = await import('../src/lib/oldeLinks')
  const { ensureOldeTweetPoster } = await import('../src/lib/oldeTech')

  try {
    const quotes = await prisma.quote.findMany({
      where: { visibility: { in: ['public', 'private'] } },
      select: { id: true, links: true },
    })
    const missing = quotes.filter(quote => {
      const links = parseOldeLinks(quote.links)
      return links.some(link => {
        const tweet = link.tweet
        if (!tweet?.video) return false
        if (tweet.photos?.length) return false
        if (tweet.poster) return false
        return true
      })
    })
    const queue = LIMIT > 0 ? missing.slice(0, LIMIT) : missing
    console.log(
      `${missing.length} video tweets with no poster${LIMIT > 0 ? `, scanning ${queue.length}` : ''}`,
    )

    let fetched = 0
    let wrote = 0
    let failed = 0

    await mapPool(queue, CONCURRENCY, async quote => {
      fetched += 1
      if (fetched % 20 === 0) console.log(`… ${fetched}/${queue.length}`)
      if (!APPLY) {
        console.log(`#${quote.id}  would fetch poster`)
        return
      }
      const poster = await ensureOldeTweetPoster(quote.id)
      if (!poster) {
        failed += 1
        console.log(`#${quote.id}  no poster`)
        return
      }
      wrote += 1
      console.log(`#${quote.id}  → ${poster}`)
      await sleep(80)
    })

    console.log(
      `${APPLY ? 'applied' : 'dry run (pass --apply to write)'} — `
      + `${wrote} posters stored, ${failed} empty, ${fetched} scanned`,
    )
  } finally {
    await prisma.$disconnect()
  }
}

main().catch(error => {
  console.error(error)
  process.exitCode = 1
})
