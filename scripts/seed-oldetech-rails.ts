/**
 * One-shot: file sample YouTube / Spotify / tweet entries under pieratt so
 * the media rails and the tweet extract have something to render. Safe to
 * re-run — each entry skips if its token already exists.
 *
 *   npx tsx scripts/seed-oldetech-rails.ts
 */
import { PrismaClient } from '@prisma/client'
import { resolveOldeLinks } from '../src/lib/oldeTech'

const prisma = new PrismaClient()

const ENTRIES: { token: string; note: string; comment: string }[] = [
  {
    token: 'seed-olde-rails-youtube-2',
    note: 'https://www.youtube.com/watch?v=jNQXAC9IVRw',
    comment: 'The first one.',
  },
  {
    token: 'seed-olde-rails-spotify-1',
    note: 'https://open.spotify.com/track/2374M0fQpWi3dLnB54qaLX',
    comment: 'On repeat.',
  },
  {
    token: 'seed-olde-rails-tweet-1',
    note: 'https://x.com/jack/status/20',
    comment: 'Where it all started.',
  },
]

async function main() {
  const profile = await prisma.userProfile.findFirst({
    where: { OR: [{ slug: 'pieratt' }, { username: 'pieratt' }] },
  })
  if (!profile) throw new Error('pieratt profile not found')

  for (const entry of ENTRIES) {
    const existing = await prisma.quote.findUnique({ where: { clientToken: entry.token } })
    if (existing) {
      console.log(`${entry.token} already exists (#${existing.id})`)
      continue
    }
    const links = await resolveOldeLinks(entry.note)
    if (!links.length) {
      console.warn(`${entry.token}: unfurl returned no links, skipped`)
      continue
    }
    const quote = await prisma.quote.create({
      data: {
        userId: profile.userId,
        userProfileId: profile.id,
        text: '',
        comment: entry.comment,
        links,
        clientToken: entry.token,
      },
    })
    console.log(`Filed #${quote.id} — ${entry.note}`)
    for (const link of links) {
      console.log(`  - ${link.title || link.host}${link.tweet ? ` [tweet by @${link.tweet.handle}: "${link.tweet.text.slice(0, 60)}"${link.tweet.avatar ? ', avatar mirrored' : ', no avatar'}]` : ''}`)
    }
  }
}

main()
  .catch(error => {
    console.error(error)
    process.exit(1)
  })
  .finally(() => prisma.$disconnect())
