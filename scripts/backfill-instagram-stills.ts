import { readFileSync } from 'fs'
import { prisma } from '../src/lib/prisma'
import { oldeInstagramMediaUrl, oldeInstagramShortcode, parseOldeLinks } from '../src/lib/oldeLinks'

for (const file of ['.env', '.env.local']) {
  try {
    for (const line of readFileSync(file, 'utf8').split('\n')) {
      const match = line.match(/^([^#=]+)=(.*)$/)
      if (!match) continue
      const key = match[1].trim()
      if (process.env[key]) continue
      process.env[key] = match[2].trim().replace(/^['"]|['"]$/g, '')
    }
  } catch {
    /* optional */
  }
}

async function main() {
  const { mirrorOldeImage } = await import('../src/lib/oldeTech')
  const quotes = await prisma.quote.findMany({
    where: { visibility: { in: ['public', 'private'] } },
    select: { id: true, imageUrl: true, links: true },
  })
  let updated = 0
  for (const quote of quotes) {
    const links = parseOldeLinks(quote.links)
    const ig = links.find(link => oldeInstagramShortcode(link.url))
    if (!ig) continue
    const mediaUrl = oldeInstagramMediaUrl(ig.url)
    const still = mediaUrl ? await mirrorOldeImage(mediaUrl) : null
    if (!still || still === quote.imageUrl) continue
    const previous = quote.imageUrl
    const nextLinks = links
      .filter(link => !previous || (link.url !== previous && link.image !== previous))
      .map(link => (
        link.url === ig.url ? { ...link, image: still } : link
      ))
    await prisma.quote.update({
      where: { id: quote.id },
      data: { imageUrl: still, links: nextLinks },
    })
    updated += 1
    console.log(`quote ${quote.id} → ${still}`)
  }
  console.log(`updated ${updated}`)
}

main()
  .catch(err => {
    console.error(err)
    process.exit(1)
  })
  .finally(() => prisma.$disconnect())
