/**
 * One-shot Olde Tech seed: a few real quotes under the pieratt profile so the
 * feed / profile / source pages have something to render. Safe to re-run
 * (skips if any quotes already exist).
 *
 *   npx tsx scripts/seed-oldetech.ts
 */
import { PrismaClient } from '@prisma/client'

const prisma = new PrismaClient()

function slugify(input: string) {
  return input
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/['’]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 80)
}

const SEEDS = [
  {
    text: 'How we spend our days is, of course, how we spend our lives. What we do with this hour, and that one, is what we are doing.',
    author: 'Annie Dillard',
    work: { title: 'The Writing Life', kind: 'book', year: 1989 },
  },
  {
    text: 'Spend the afternoon. You can’t take it with you.',
    author: 'Annie Dillard',
    work: { title: 'The Writing Life', kind: 'book', year: 1989 },
  },
  {
    text: 'The impediment to action advances action. What stands in the way becomes the way.',
    author: 'Marcus Aurelius',
    work: { title: 'Meditations', kind: 'book', year: null as number | null },
  },
  {
    text: 'We live in capitalism. Its power seems inescapable. So did the divine right of kings. Any human power can be resisted and changed by human beings.',
    author: 'Ursula K. Le Guin',
    work: { title: 'National Book Awards Speech', kind: 'speech', year: 2014 },
  },
]

async function main() {
  const existing = await prisma.quote.count()
  if (existing > 0) {
    console.log(`Quotes already exist (${existing}); nothing to do.`)
    return
  }

  const profile = await prisma.userProfile.findFirst({
    where: { OR: [{ slug: 'pieratt' }, { username: 'pieratt' }] },
  })
  if (!profile) throw new Error('pieratt profile not found')

  for (const seed of SEEDS) {
    const author = await prisma.quoteAuthor.upsert({
      where: { slug: slugify(seed.author) },
      update: {},
      create: { name: seed.author, slug: slugify(seed.author) },
    })
    const work = await prisma.quoteWork.upsert({
      where: { authorId_slug: { authorId: author.id, slug: slugify(seed.work.title) } },
      update: {},
      create: {
        authorId: author.id,
        title: seed.work.title,
        slug: slugify(seed.work.title),
        kind: seed.work.kind,
        year: seed.work.year,
      },
    })
    await prisma.quote.create({
      data: {
        userId: profile.userId,
        userProfileId: profile.id,
        text: seed.text,
        authorId: author.id,
        workId: work.id,
      },
    })
    console.log(`Seeded: ${seed.author} — ${seed.text.slice(0, 40)}…`)
  }
}

main()
  .catch(err => {
    console.error(err)
    process.exit(1)
  })
  .finally(() => prisma.$disconnect())
