/**
 * Re-pair each picture to its archive page by image identity (Tumblr id,
 * Twitter media, Cloudinary sha256). Public posts and private queue drafts.
 * Dry run by default.
 *   npx tsx scripts/stamp-picture-sources.ts
 *   npx tsx scripts/stamp-picture-sources.ts --apply
 */
import { prisma } from '../src/lib/prisma'
import { archiveSourceSeed, stampQuoteArchiveSources } from '../src/lib/archiveBot'
import {
  matchOldePictureSources,
  oldePictureSourceUrl,
  oldeQuotePictures,
  type OldePictureSourceSeed,
} from '../src/lib/oldeLinks'

const APPLY = process.argv.includes('--apply')

async function main() {
  const quotes = await prisma.quote.findMany({
    where: { imageUrl: { not: null } },
    select: { id: true, imageUrl: true, links: true, visibility: true },
    orderBy: { id: 'asc' },
  })
  const [posts, claims] = await Promise.all([
    prisma.archiveBotPost.findMany({
      include: { url: { select: { url: true, image1: true, classificationData: true } } },
    }),
    prisma.archiveQueueClaim.findMany({
      include: { url: { select: { url: true, image1: true, classificationData: true } } },
    }),
  ])

  const seeds: OldePictureSourceSeed[] = []
  const seen = new Set<string>()
  for (const row of [...posts, ...claims]) {
    const seed = archiveSourceSeed(row.url)
    if (!seed || seen.has(seed.page)) continue
    seen.add(seed.page)
    seeds.push(seed)
  }

  console.log(`${quotes.length} picture quotes, ${seeds.length} archive pages`)

  let changed = 0
  for (const quote of quotes) {
    const gallery = oldeQuotePictures(quote)
    const before = gallery.map(url => oldePictureSourceUrl(quote, url))
    // Hashing happens inside stampQuoteArchiveSources on apply. Dry-run
    // only shows fingerprint matches (Tumblr / tweet media ids).
    const matched = matchOldePictureSources(gallery, seeds)
    const next = APPLY ? matched : matched
    const same = before.length === next.length && before.every((url, i) => url === next[i])
    if (same) continue
    changed += 1
    console.log(
      `#${quote.id} ${quote.visibility}  ${gallery.length} pics  ${
        before.filter(Boolean).length
      } → ${next.filter(Boolean).length} linked`,
    )
    if (APPLY) await stampQuoteArchiveSources(quote.id, [], seeds)
  }

  console.log(
    `${APPLY ? 'applied' : 'dry run (pass --apply to write)'} — ${changed} quotes would change`,
  )
}

main()
  .catch(error => {
    console.error(error)
    process.exitCode = 1
  })
  .finally(() => prisma.$disconnect())
