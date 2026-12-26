/**
 * One-shot: file a sample Links entry under pieratt so the Links tab has
 * something to render. Safe to re-run — skips if this token already exists.
 *
 *   npx tsx scripts/seed-oldetech-links.ts
 */
import { PrismaClient } from '@prisma/client'
import { resolveOldeLinks } from '../src/lib/oldeTech'

const prisma = new PrismaClient()
const TOKEN = 'seed-olde-links-1'

async function main() {
  const existing = await prisma.quote.findUnique({ where: { clientToken: TOKEN } })
  if (existing) {
    console.log(`Seed link post already exists (#${existing.id})`)
    return
  }

  const profile = await prisma.userProfile.findFirst({
    where: { OR: [{ slug: 'pieratt' }, { username: 'pieratt' }] },
  })
  if (!profile) throw new Error('pieratt profile not found')

  const note = [
    'A first list.',
    'https://www.theatlantic.com/',
    'https://en.wikipedia.org/wiki/Commonplace_book',
    'https://www.nytimes.com/',
  ].join('\n')

  const links = await resolveOldeLinks(note)
  if (!links.length) throw new Error('unfurl returned no links')

  const quote = await prisma.quote.create({
    data: {
      userId: profile.userId,
      userProfileId: profile.id,
      text: '',
      comment: 'A first list.',
      links,
      clientToken: TOKEN,
    },
  })
  console.log(`Filed link post #${quote.id} with ${links.length} urls`)
  for (const link of links) {
    console.log(`  - ${link.title || link.host} (${link.image ? 'image' : 'no image'})`)
  }
}

main()
  .catch(error => {
    console.error(error)
    process.exit(1)
  })
  .finally(() => prisma.$disconnect())
