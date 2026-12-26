/**
 * Scratch seed: put a poster's remark on the newest attributed text quote so
 * the quote-plus-comment layout is visible. Safe to re-run (skips if any
 * quote already carries a comment).
 *
 *   npx tsx scripts/seed-oldetech-comment.ts
 */
import { PrismaClient } from '@prisma/client'

const prisma = new PrismaClient()

async function main() {
  const existing = await prisma.quote.findFirst({ where: { comment: { not: null } } })
  if (existing) {
    console.log('Quote', existing.id, 'already carries a comment; nothing to do.')
    return
  }

  const target = await prisma.quote.findFirst({
    where: {
      visibility: 'public',
      imageUrl: null,
      repostOfId: null,
      replyToId: null,
      authorId: { not: null },
    },
    orderBy: { createdAt: 'desc' },
  })
  if (!target) throw new Error('No attributed text quote to annotate')

  await prisma.quote.update({
    where: { id: target.id },
    data: {
      comment:
        'been carrying this line around all week — it turns the whole question of productivity into a question of attention',
    },
  })
  console.log('Comment added to quote', target.id)
}

main()
  .then(() => prisma.$disconnect())
  .catch(err => {
    console.error(err)
    return prisma.$disconnect().then(() => process.exit(1))
  })
