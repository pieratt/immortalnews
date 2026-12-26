/**
 * One-shot repair: link posts that carry a pasted IMAGE URL (e.g.
 * pbs.twimg.com/media/…?format=jpg) become proper picture entries — the
 * image pulled onto our Cloudinary, the print-room curator run for
 * attribution — exactly what the quotes API does for new pastes now.
 * Companion links (the tweet the image came from, a page) stay behind as
 * the entry's source rows. Also re-mirrors hotlinked tweet avatars.
 *
 * Needs env + the react-server condition (the AI gateway is server-only):
 *
 *   NODE_OPTIONS=--conditions=react-server npx tsx scripts/fix-oldetech-image-posts.ts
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
  const { mirrorOldeImage, resolveAttribution } = await import('../src/lib/oldeTech')
  const { parseOldeLinks, isOldeImageUrl } = await import('../src/lib/oldeLinks')
  const { shouldRunImageIntake, runImageIntake, mergeImageIntake } = await import(
    '../src/lib/imageIntake'
  )
  const { ensureQuoteImages } = await import('../src/lib/quoteImages')
  const prisma = new PrismaClient()

  try {
    const quotes = await prisma.quote.findMany({
      orderBy: { createdAt: 'desc' },
      take: 200,
    })

    for (const quote of quotes) {
      const links = parseOldeLinks(quote.links)

      // ── Repair 1: an image-URL link claims the post as a picture entry;
      //    companion links (the tweet it came from) stay as source rows ──
      const imageLink = links.find(link => isOldeImageUrl(link.url))
      if (!quote.imageUrl && imageLink) {
        // The unfurl usually mirrored a preview already — reuse it.
        const mirrored =
          (imageLink.image?.includes('res.cloudinary.com') ? imageLink.image : null) ||
          (await mirrorOldeImage(imageLink.url))
        if (!mirrored) {
          console.warn(`#${quote.id}: image pull failed, left as a link post`)
          continue
        }
        const companions = links.filter(link => link !== imageLink)
        let posted = {
          authorName: '',
          workTitle: '',
          workKind: '',
          workYear: '',
          citation: quote.citation ?? '',
        }
        if (shouldRunImageIntake({ imageUrl: mirrored, ...posted })) {
          const intake = await runImageIntake({
            imageUrl: mirrored,
            caption: quote.comment ?? quote.text,
            userId: quote.userId,
          })
          if (intake) posted = { ...posted, ...mergeImageIntake(posted, intake) }
        }
        const { authorId, workId } = await resolveAttribution(posted)
        await prisma.quote.update({
          where: { id: quote.id },
          data: {
            imageUrl: mirrored,
            links: companions.length
              ? (companions as unknown as Prisma.InputJsonValue)
              : Prisma.DbNull,
            citation: posted.citation || null,
            authorId,
            workId,
          },
        })
        if (workId) {
          await prisma.quoteWork.updateMany({
            where: { id: workId, imageUrl: null },
            data: { imageUrl: mirrored },
          })
        }
        await ensureQuoteImages({ authorId, workId })
        console.log(
          `#${quote.id}: now a picture entry${posted.authorName ? ` — ${posted.authorName}${posted.workTitle ? `, ${posted.workTitle}` : ''}` : ' (unattributed)'}`,
        )
        continue
      }

      // ── Repair 2: tweet avatars that stayed hotlinked (pbs.twimg) ──
      const stale = links.filter(link => link.tweet?.avatar?.includes('pbs.twimg.com'))
      if (stale.length) {
        const next = await Promise.all(
          links.map(async link => {
            if (!link.tweet?.avatar?.includes('pbs.twimg.com')) return link
            const mirrored = await mirrorOldeImage(link.tweet.avatar)
            return mirrored ? { ...link, tweet: { ...link.tweet, avatar: mirrored } } : link
          }),
        )
        await prisma.quote.update({
          where: { id: quote.id },
          data: { links: next as unknown as Prisma.InputJsonValue },
        })
        console.log(`#${quote.id}: re-mirrored ${stale.length} tweet avatar(s)`)
      }
    }
  } finally {
    await prisma.$disconnect()
  }
}

main().catch(error => {
  console.error(error)
  process.exit(1)
})
