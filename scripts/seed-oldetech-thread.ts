/**
 * Scratch seed: one reply and one repost so thread rendering is visible.
 * Safe to re-run (skips if any reply/repost rows already exist).
 *
 *   npx tsx scripts/seed-oldetech-thread.ts
 */
import { PrismaClient } from '@prisma/client'

const prisma = new PrismaClient()

async function main() {
  const existing = await prisma.quote.findFirst({
    where: { OR: [{ replyToId: { not: null } }, { repostOfId: { not: null } }] },
  })
  if (existing) {
    console.log('Thread rows already exist; nothing to do.')
    return
  }

  const [newest, second] = await prisma.quote.findMany({
    where: { visibility: 'public', repostOfId: null },
    orderBy: { createdAt: 'desc' },
    take: 2,
  })
  if (!newest || !second) throw new Error('Need at least two quotes to thread')

  const marcus = await prisma.quoteAuthor.findUnique({ where: { slug: 'marcus-aurelius' } })

  await prisma.quote.create({
    data: {
      userId: newest.userId,
      userProfileId: newest.userProfileId,
      text: 'Confine yourself to the present.',
      authorId: marcus?.id ?? null,
      replyToId: newest.id,
    },
  })
  console.log('Reply created on quote', newest.id)

  await prisma.quote.create({
    data: {
      userId: second.userId,
      userProfileId: second.userProfileId,
      text: '',
      repostOfId: second.id,
    },
  })
  console.log('Repost created of quote', second.id)
}

main()
  .catch(err => {
    console.error(err)
    process.exit(1)
  })
  .finally(() => prisma.$disconnect())
