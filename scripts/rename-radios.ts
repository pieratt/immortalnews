/**
 * soul → followsophia, mind → drstrangeloop, beauty → dienew.
 * Names, usernames, and slugs all use the new handles.
 */
import { Prisma } from '@prisma/client'
import { prisma } from '../src/lib/prisma'

const RENAMES = [
  { from: ['soul', 'followsofia'], to: 'followsophia', title: 'followsophia' },
  { from: ['mind', 'brewmaker'], to: 'drstrangeloop', title: 'drstrangeloop' },
  { from: ['beauty', 'art'], to: 'dienew', title: 'dienew' },
] as const

const CLIP_KEYS: Record<string, string> = {
  soul: 'followsophia',
  followsofia: 'followsophia',
  followsophia: 'followsophia',
  mind: 'drstrangeloop',
  brewmaker: 'drstrangeloop',
  beauty: 'dienew',
  art: 'dienew',
}

async function renameProfile(from: readonly string[], to: string, title: string) {
  const existing = await prisma.userProfile.findFirst({
    where: {
      OR: [...from, to].flatMap(handle => [{ slug: handle }, { username: handle }]),
    },
    include: { user: true },
  })
  if (!existing) {
    console.log(`skip profile ${from.join('/')} — not found`)
    return
  }
  if (existing.slug === to && existing.username === to) {
    await prisma.userProfile.update({
      where: { id: existing.id },
      data: { title },
    })
    console.log(`${from[0]} already ${to} { id: ${existing.id} }`)
    return
  }
  const taken = await prisma.userProfile.findFirst({
    where: { OR: [{ slug: to }, { username: to }], NOT: { id: existing.id } },
    select: { id: true },
  })
  if (taken) {
    const quotes = await prisma.quote.count({ where: { userProfileId: taken.id } })
    if (quotes > 0) {
      throw new Error(`target @${to} already belongs to profile ${taken.id} with ${quotes} quotes`)
    }
    const parked = `${to}__retired_${taken.id}`
    await prisma.userProfile.update({
      where: { id: taken.id },
      data: { slug: parked, username: parked },
    })
    console.log(`parked empty @${to} as ${parked}`)
  }
  const temp = `${to}__renaming`
  await prisma.userProfile.update({
    where: { id: existing.id },
    data: { slug: temp, username: temp },
  })
  await prisma.userProfile.update({
    where: { id: existing.id },
    data: { slug: to, username: to, title },
  })
  const oldEmail = existing.user.email
  const nextEmail = `benpieratt+${to}@gmail.com`
  if (oldEmail !== nextEmail) {
    const emailTaken = await prisma.user.findUnique({
      where: { email: nextEmail },
      select: { id: true },
    })
    if (!emailTaken) {
      await prisma.user.update({
        where: { id: existing.userId },
        data: { email: nextEmail },
      })
    }
  }
  console.log(`${from[0]} → ${to} { profiles: 1 }`)
}

async function remapQueueFrom() {
  for (const { from, to } of RENAMES) {
    const result = await prisma.quote.updateMany({
      where: { queueFrom: { in: [...from] } },
      data: { queueFrom: to },
    })
    if (result.count) console.log(`queueFrom ${from[0]} → ${to} { quotes: ${result.count} }`)
  }
}

async function remapClaims() {
  for (const { from, to } of RENAMES) {
    const result = await prisma.archiveQueueClaim.updateMany({
      where: { handle: { in: [...from] } },
      data: { handle: to },
    })
    if (result.count) console.log(`claims ${from[0]} → ${to} { ${result.count} }`)
  }
}

function remapClusterBag(value: unknown): Prisma.InputJsonValue | null {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null
  const src = value as Record<string, unknown>
  const next: Record<string, unknown> = {}
  let changed = false
  for (const [key, entry] of Object.entries(src)) {
    const mapped = CLIP_KEYS[key] ?? key
    if (mapped !== key) changed = true
    if (next[mapped] == null) next[mapped] = entry
  }
  return changed ? (next as Prisma.InputJsonValue) : null
}

async function remapClipClusters() {
  const clips = await prisma.archiveClip.findMany({
    where: { clusters: { not: Prisma.DbNull } },
    select: { urlId: true, clusters: true },
  })
  let n = 0
  for (const clip of clips) {
    const next = remapClusterBag(clip.clusters)
    if (!next) continue
    await prisma.archiveClip.update({
      where: { urlId: clip.urlId },
      data: { clusters: next },
    })
    n += 1
  }
  if (n) console.log(`CLIP clusters remapped { ${n} }`)
}

async function main() {
  for (const row of RENAMES) {
    await renameProfile(row.from, row.to, row.title)
  }
  await remapQueueFrom()
  await remapClaims()
  await remapClipClusters()
}

main()
  .catch(error => {
    console.error(error)
    process.exitCode = 1
  })
  .finally(() => prisma.$disconnect())
