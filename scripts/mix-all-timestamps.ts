import { prisma } from '../src/lib/prisma'
import { oldeKind } from '../src/lib/oldeLinks'

function shuffle<T>(items: T[]) {
  const next = items.slice()
  for (let i = next.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1))
    const swap = next[i]
    next[i] = next[j]
    next[j] = swap
  }
  return next
}

async function main() {
  const quotes = await prisma.quote.findMany({
    where: { visibility: 'public', replyToId: null },
    select: { id: true, kind: true, imageUrl: true, links: true, createdAt: true },
    orderBy: { createdAt: 'desc' },
  })

  const video: typeof quotes = []
  const music: typeof quotes = []
  const rest: typeof quotes = []
  for (const quote of quotes) {
    const kind = oldeKind(quote)
    if (kind === 'video') video.push(quote)
    else if (kind === 'music') music.push(quote)
    else rest.push(quote)
  }

  const v = shuffle(video)
  const m = shuffle(music)
  const r = shuffle(rest)
  const mixed: typeof quotes = []
  while (v.length || m.length || r.length) {
    if (r.length) mixed.push(r.shift()!)
    if (v.length) mixed.push(v.shift()!)
    if (r.length) mixed.push(r.shift()!)
    if (m.length) mixed.push(m.shift()!)
  }

  const stamps = quotes.map(quote => quote.createdAt).sort((a, b) => b.getTime() - a.getTime())
  for (let i = 0; i < mixed.length; i += 40) {
    const chunk = mixed.slice(i, i + 40)
    await prisma.$transaction(
      chunk.map((quote, offset) =>
        prisma.quote.update({
          where: { id: quote.id },
          data: { createdAt: stamps[i + offset] },
        }),
      ),
    )
  }

  const head = mixed.slice(0, 24).map(quote => `${quote.id}:${oldeKind(quote)}`)
  console.log({
    total: quotes.length,
    video: video.length,
    music: music.length,
    rest: rest.length,
    head,
  })
}

main()
  .catch(error => {
    console.error(error)
    process.exitCode = 1
  })
  .finally(() => prisma.$disconnect())
