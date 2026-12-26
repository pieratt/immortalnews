/**
 * One-shot backfill: media link posts (YouTube / Spotify / …) that were
 * filed before source metadata existed get re-unfurled — oEmbed now fills
 * the channel / artist — and attributed the way new posts are: creator as
 * author, video / track as the work, the thumbnail as the work's cover.
 *
 *   npx tsx scripts/fix-oldetech-media-meta.ts
 */
import { readFileSync } from 'fs'

// Load .env then .env.local (later files win) before any lib imports read env.
for (const file of ['.env', '.env.local']) {
  try {
    for (const line of readFileSync(file, 'utf8').split('\n')) {
      const match = line.match(/^\s*([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*?)\s*$/)
      if (match) process.env[match[1]] = match[2].replace(/^(["'])(.*)\1$/, '$2')
    }
  } catch { /* file may not exist */ }
}

async function main() {
  const { PrismaClient, Prisma } = await import('@prisma/client')
  const { resolveOldeLinks, resolveAttribution } = await import('../src/lib/oldeTech')
  const { parseOldeLinks, isOldeMusicUrl, isOldeVideoUrl, oldeMediaYearFromDescription } =
    await import('../src/lib/oldeLinks')
  const { ensureQuoteImages } = await import('../src/lib/quoteImages')
  const prisma = new PrismaClient()

  try {
    const quotes = await prisma.quote.findMany({
      where: { authorId: null },
      orderBy: { createdAt: 'desc' },
      take: 200,
    })

    for (const quote of quotes) {
      const links = parseOldeLinks(quote.links)
      if (!links.some(link => isOldeMusicUrl(link.url) || isOldeVideoUrl(link.url))) continue

      // Same path a fresh post takes — unfurl + oEmbed + mirrors, idempotent.
      const resolved = await resolveOldeLinks(links.map(link => link.url).join('\n'))
      if (!resolved.length) continue

      const media = resolved.find(
        link => link.creator && link.title && (isOldeMusicUrl(link.url) || isOldeVideoUrl(link.url)),
      )
      if (!media) {
        console.warn(`#${quote.id}: still no creator metadata, left alone`)
        continue
      }
      const { authorId, workId } = await resolveAttribution({
        authorName: media.creator,
        workTitle: media.title,
        workKind: isOldeMusicUrl(media.url) ? 'song' : 'video',
        workYear: oldeMediaYearFromDescription(media.description),
      })
      await prisma.quote.update({
        where: { id: quote.id },
        data: {
          links: resolved as unknown as Prisma.InputJsonValue,
          authorId,
          workId,
        },
      })
      if (workId && media.image) {
        await prisma.quoteWork.updateMany({
          where: { id: workId, imageUrl: null },
          data: { imageUrl: media.image },
        })
      }
      await ensureQuoteImages({ authorId, workId })
      console.log(`#${quote.id}: filed under ${media.creator} — ${media.title}`)
    }
  } finally {
    await prisma.$disconnect()
  }
}

main().catch(error => {
  console.error(error)
  process.exit(1)
})
