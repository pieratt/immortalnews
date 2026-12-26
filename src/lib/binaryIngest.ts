/**
 * File a Binary paste as a URL-library row as soon as unfurl is done,
 * then Kubrick / CLIP / cluster fill in behind the utility bar.
 */

import { Prisma } from '@prisma/client'
import { prisma } from '@/lib/prisma'
import {
  isOldeInstagramHotlink,
  isOldeTweetUrl,
  oldeInstagramShortcode,
  stripOldeUrls,
} from '@/lib/oldeLinks'
import { fetchOldeInstagramMedia, fetchOldeTweetPhotos, mirrorOldeImage, resolveOldeLinks } from '@/lib/oldeTech'
import {
  binaryCanonicalInstagramUrl,
  binaryCanonicalTweetUrl,
  binaryExpandImageItems,
  binaryFlag,
  binaryInstagramPictures,
  binaryInstagramPostKey,
  binaryItemFromRow,
  binaryPhaseOf,
  binaryPicturesOf,
  binaryRecordOf,
  binarySeedUrl,
  binarySourceFromUrl,
  mergeBinaryFeedImages,
  type BinaryItem,
  type BinaryPhase,
  type BinaryProduct,
} from '@/lib/binaryLab'
import { runBinaryKubrick } from '@/lib/binaryClassify'
import { assignNearestClipClusters, ensureClipEmbedding } from '@/lib/archiveClip'
import { clearBinaryLibraryCache } from '@/lib/binaryLabLoad'

export type BinaryIngestResult = {
  urlId: number
  items: BinaryItem[]
  phase: BinaryPhase
  fresh: boolean
}

function hostOf(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./, '').toLowerCase()
  } catch {
    return ''
  }
}

function binaryItemsFromRow(
  row: {
    id: number
    url: string
    title: string | null
    image1: string | null
    source: string
    classificationData: unknown
  },
  product: BinaryProduct,
): BinaryItem[] {
  const item = binaryItemFromRow(row)
  if (!item) return []
  if (product === 'image') return binaryExpandImageItems(item)
  return [item]
}

function hasBinaryScores(data: unknown): boolean {
  const record = binaryRecordOf(data)
  const classification = record.classification && typeof record.classification === 'object'
    ? (record.classification as Record<string, unknown>)
    : {}
  return Boolean(
    (classification.metric && typeof classification.metric === 'object')
    || (classification.psycho && typeof classification.psycho === 'object'),
  )
}

function inferBinaryPhase(data: unknown): BinaryPhase {
  return binaryPhaseOf(data) || (hasBinaryScores(data) ? 'done' : 'filed')
}

function asJson(value: Record<string, unknown>): Prisma.InputJsonValue {
  return value as Prisma.InputJsonValue
}

const binaryUrlSelect = {
  id: true,
  url: true,
  title: true,
  image1: true,
  source: true,
  classificationData: true,
  isTrashed: true,
} as const

async function findPriorBinaryUrl(seed: string) {
  const exact = await prisma.uRL.findUnique({
    where: { url: seed },
    select: binaryUrlSelect,
  })
  if (exact) return exact
  const short = oldeInstagramShortcode(seed)
  const key = binaryInstagramPostKey(seed)
  if (!short || !key) return null
  const rows = await prisma.uRL.findMany({
    where: {
      source: 'instagram',
      isTrashed: false,
      OR: [
        { url: { contains: `/p/${short.code}` } },
        { url: { contains: `/reel/${short.code}` } },
        { url: { contains: `/reels/${short.code}` } },
        { url: { contains: `/tv/${short.code}` } },
      ],
    },
    select: binaryUrlSelect,
    orderBy: { id: 'desc' },
    take: 40,
  })
  return rows.find(row => binaryInstagramPostKey(row.url) === key) ?? null
}

const instagramStillInflight = new Map<number, Promise<string | null>>()

function durableBinaryStill(url: string | null | undefined): string {
  const href = typeof url === 'string' ? url.trim() : ''
  if (!href || !/^https?:\/\//i.test(href) || isOldeInstagramHotlink(href)) return ''
  return href
}

function feedOf(data: unknown): Record<string, unknown> {
  if (!data || typeof data !== 'object') return {}
  const feed = (data as { feedItem?: unknown }).feedItem
  return feed && typeof feed === 'object' ? (feed as Record<string, unknown>) : {}
}

/** Mirror a durable still for an Instagram library row. Hotlinked CDNs 403. */
export async function ensureBinaryInstagramStill(id: number): Promise<string | null> {
  const pending = instagramStillInflight.get(id)
  if (pending) return pending
  const work = (async () => {
    const row = await prisma.uRL.findFirst({
      where: { id, isTrashed: false, source: 'instagram' },
      select: { id: true, url: true, image1: true, classificationData: true },
    })
    if (!row) return null
    const existing = binaryInstagramPictures(
      binaryPicturesOf({
        url: row.url,
        image1: row.image1,
        feed: feedOf(row.classificationData),
      }),
    ).find(url => durableBinaryStill(url)) || durableBinaryStill(row.image1)
    if (existing) return existing

    const media = await fetchOldeInstagramMedia(row.url)
    let still = media?.images[0] || ''
    if (!still && row.image1) still = (await mirrorOldeImage(row.image1)) || ''
    if (!still) return null

    const stills = binaryInstagramPictures([still, ...(media?.images ?? [])])
    const merged = mergeBinaryFeedImages(row.classificationData, stills[0] || still, stills)
    await prisma.uRL.update({
      where: { id: row.id },
      data: {
        image1: merged.image1 || still,
        classificationData: asJson(merged.classificationData),
      },
    })
    clearBinaryLibraryCache()
    return still
  })()
  instagramStillInflight.set(id, work)
  try {
    return await work
  } finally {
    instagramStillInflight.delete(id)
  }
}

const instagramAvatarInflight = new Map<number, Promise<string | null>>()

/** Mirror the Instagram account face. Profile CDNs 403 in the browser. */
export async function ensureBinaryInstagramAvatar(id: number): Promise<string | null> {
  const pending = instagramAvatarInflight.get(id)
  if (pending) return pending
  const work = (async () => {
    const row = await prisma.uRL.findFirst({
      where: { id, isTrashed: false, source: 'instagram' },
      select: { id: true, url: true, classificationData: true },
    })
    if (!row) return null
    const feed = feedOf(row.classificationData)
    const existing = durableBinaryStill(
      typeof feed.avatar === 'string' ? feed.avatar : '',
    )
    if (existing) return existing
    const hotlink = typeof feed.authorAvatar === 'string' ? feed.authorAvatar.trim() : ''
    let mirrored = hotlink ? await mirrorOldeImage(hotlink) : null
    if (!mirrored) {
      const media = await fetchOldeInstagramMedia(row.url)
      mirrored = media?.avatar || ''
    }
    if (!mirrored) return null
    const record = binaryRecordOf(row.classificationData)
    await prisma.uRL.update({
      where: { id: row.id },
      data: {
        classificationData: asJson({
          ...record,
          feedItem: {
            ...feed,
            avatar: mirrored,
          },
        }),
      },
    })
    clearBinaryLibraryCache()
    return mirrored
  })()
  instagramAvatarInflight.set(id, work)
  try {
    return await work
  } finally {
    instagramAvatarInflight.delete(id)
  }
}

async function rowForToken(token: string) {
  const rows = await prisma.$queryRaw<Array<{
    id: number
    url: string
    title: string | null
    image1: string | null
    source: string
    classificationData: unknown
    isTrashed: boolean
    userId: string | null
  }>>`
    SELECT id, url, title, image1, source, "classificationData", "isTrashed", "userId"
    FROM "URL"
    WHERE "classificationData"->>'binaryToken' = ${token}
    LIMIT 1
  `
  return rows[0] ?? null
}

export async function lookupBinaryByToken(
  token: string,
  product: BinaryProduct,
): Promise<BinaryIngestResult | null> {
  const row = await rowForToken(token)
  if (!row || row.isTrashed) return null
  return {
    urlId: row.id,
    items: binaryItemsFromRow(row, product),
    phase: inferBinaryPhase(row.classificationData),
    fresh: binaryFlag(row.classificationData, 'binaryFresh'),
  }
}

export async function trashBinaryByToken(token: string, userId: string): Promise<boolean> {
  const row = await rowForToken(token)
  if (!row || row.isTrashed) return false
  if (!binaryFlag(row.classificationData, 'binaryFresh')) return false
  if (row.userId && row.userId !== userId) return false
  await prisma.uRL.update({
    where: { id: row.id },
    data: { isTrashed: true },
  })
  clearBinaryLibraryCache()
  return true
}

export async function fileBinaryPost(input: {
  text: string
  imageUrls: string[]
  product: BinaryProduct
  userId: string
  token: string
}): Promise<BinaryIngestResult> {
  const existing = await lookupBinaryByToken(input.token, input.product)
  if (existing) return existing

  const seed = binarySeedUrl(input.text, input.imageUrls, input.token)
  const tweetUrl = binaryCanonicalTweetUrl(seed) || (isOldeTweetUrl(seed) ? seed : '')
  const igUrl = binaryCanonicalInstagramUrl(seed)
  const [links, photos, instagram] = await Promise.all([
    resolveOldeLinks(input.text.trim() || seed),
    tweetUrl ? fetchOldeTweetPhotos(tweetUrl) : Promise.resolve([] as string[]),
    igUrl ? fetchOldeInstagramMedia(igUrl) : Promise.resolve(null),
  ])
  const tweet = links.find(link => link.tweet)?.tweet
  const leftover = stripOldeUrls(input.text).trim()
  const source = binarySourceFromUrl(seed)
  const pictures = source === 'instagram'
    ? binaryInstagramPictures([
      ...input.imageUrls,
      ...photos,
      ...(instagram?.images ?? []),
      ...links.map(link => link.image).filter((url): url is string => Boolean(url)),
    ])
    : [
      ...input.imageUrls,
      ...photos,
      ...(instagram?.images ?? []),
      ...links.map(link => link.image).filter((url): url is string => Boolean(url)),
    ]
  const handle = instagram?.handle || tweet?.handle || tweet?.name || ''
  const feed: Record<string, unknown> = {
    fullText: tweet?.text || instagram?.text || leftover,
    author: handle,
    title: tweet?.name || instagram?.name || leftover.slice(0, 80),
    thumbnail: instagram?.avatar || tweet?.avatar || '',
    avatar: instagram?.avatar || tweet?.avatar || '',
    images: [],
    parentUrl: instagram?.permalink || tweetUrl || seed,
  }
  const record: Record<string, unknown> = {
    binaryIngest: true,
    binaryPending: true,
    binaryFresh: true,
    binaryToken: input.token,
    binaryPhase: 'filed',
    binaryProduct: input.product,
    feedItem: feed,
  }
  const merged = mergeBinaryFeedImages(record, pictures[0] || null, pictures)

  const prior = await findPriorBinaryUrl(seed)

  if (prior && !prior.isTrashed) {
    const priorRecord = binaryRecordOf(prior.classificationData)
    const alreadyScored = hasBinaryScores(priorRecord)
    const next = mergeBinaryFeedImages(
      {
        ...priorRecord,
        binaryIngest: true,
        binaryToken: input.token,
        binaryProduct: input.product,
        ...(alreadyScored
          ? {}
          : { binaryPending: true, binaryPhase: 'filed' as const }),
      },
      prior.image1,
      merged.images,
    )
    const row = await prisma.uRL.update({
      where: { id: prior.id },
      data: {
        title: prior.title || (typeof feed.title === 'string' ? feed.title : null),
        image1: next.image1,
        classificationData: asJson(next.classificationData),
        isTrashed: false,
      },
    })
    clearBinaryLibraryCache()
    const phase = inferBinaryPhase(row.classificationData)
    return {
      urlId: row.id,
      items: binaryItemsFromRow({
        id: row.id,
        url: row.url,
        title: row.title,
        image1: row.image1,
        source: row.source,
        classificationData: row.classificationData,
      }, input.product),
      phase,
      fresh: false,
    }
  }

  const created = await prisma.uRL.create({
    data: {
      url: seed,
      domain: hostOf(seed) || null,
      title: typeof feed.title === 'string' ? feed.title : null,
      description: tweet?.text || leftover || null,
      image1: merged.image1,
      source,
      userId: input.userId,
      metadataStatus: 'READY',
      classificationData: asJson(merged.classificationData),
    },
  })
  clearBinaryLibraryCache()
  return {
    urlId: created.id,
    items: binaryItemsFromRow({
      id: created.id,
      url: created.url,
      title: created.title,
      image1: created.image1,
      source: created.source,
      classificationData: created.classificationData,
    }, input.product),
    phase: 'filed',
    fresh: true,
  }
}

async function writePhase(
  urlId: number,
  patch: Record<string, unknown>,
): Promise<void> {
  const row = await prisma.uRL.findUnique({
    where: { id: urlId },
    select: { classificationData: true },
  })
  if (!row) return
  const record = {
    ...binaryRecordOf(row.classificationData),
    ...patch,
  }
  await prisma.uRL.update({
    where: { id: urlId },
    data: { classificationData: asJson(record) },
  })
  clearBinaryLibraryCache()
}

export async function enrichBinaryPost(input: {
  urlId: number
  product: BinaryProduct
  userId: string
}): Promise<BinaryIngestResult | null> {
  const row = await prisma.uRL.findUnique({
    where: { id: input.urlId },
    select: {
      id: true,
      url: true,
      title: true,
      image1: true,
      source: true,
      classificationData: true,
      isTrashed: true,
    },
  })
  if (!row || row.isTrashed) return null

  let record = binaryRecordOf(row.classificationData)
  let phase = inferBinaryPhase(record)
  const feed = record.feedItem && typeof record.feedItem === 'object'
    ? { ...(record.feedItem as Record<string, unknown>) }
    : {}
  const pictures = binaryPicturesOf({ url: row.url, image1: row.image1, feed })
  const text = [
    typeof feed.fullText === 'string' ? feed.fullText : '',
    row.title || '',
    row.url,
  ].filter(Boolean).join('\n')

  if (phase === 'filed') {
    const scored = await runBinaryKubrick({
      text,
      imageUrl: pictures[0],
      userId: input.userId,
    })
    if (scored) {
      if (scored.text && !feed.fullText) feed.fullText = scored.text
      if (scored.author && !feed.author) feed.author = scored.author
      if (scored.work && !feed.title) feed.title = scored.work
      record = {
        ...record,
        feedItem: feed,
        classification: {
          metric: scored.metric,
          psycho: scored.psycho,
          people: scored.people,
        },
        people: scored.people,
        binaryPending: false,
        binaryPhase: pictures[0] ? 'classified' : 'done',
      }
    } else {
      record = {
        ...record,
        binaryPending: false,
        binaryPhase: pictures[0] ? 'classified' : 'done',
      }
    }
    await prisma.uRL.update({
      where: { id: row.id },
      data: {
        title: row.title || (typeof feed.title === 'string' ? feed.title : null),
        classificationData: asJson(record),
      },
    })
    clearBinaryLibraryCache()
    phase = binaryPhaseOf(record) || 'classified'
  }

  if (phase === 'classified' && pictures[0]) {
    const embedding = await ensureClipEmbedding(row.id, pictures[0])
    if (embedding?.length) {
      await assignNearestClipClusters(row.id, embedding)
    }
    await writePhase(row.id, { binaryPhase: 'clipped' })
    phase = 'clipped'
  }

  if (phase === 'clipped' || (phase === 'classified' && !pictures[0])) {
    await writePhase(row.id, { binaryPhase: 'done', binaryPending: false })
    phase = 'done'
  }

  const next = await prisma.uRL.findUnique({
    where: { id: row.id },
    select: {
      id: true,
      url: true,
      title: true,
      image1: true,
      source: true,
      classificationData: true,
    },
  })
  if (!next) return null
  return {
    urlId: next.id,
    items: binaryItemsFromRow(next, input.product),
    phase: binaryPhaseOf(next.classificationData) || phase,
    fresh: binaryFlag(next.classificationData, 'binaryFresh'),
  }
}
