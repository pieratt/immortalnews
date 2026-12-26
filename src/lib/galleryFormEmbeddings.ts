import 'server-only'

import OpenAI from 'openai'
import { captionAndEmbedFormBatch } from '@/lib/karpathyEmbed'
import { cosineSim, kmeans } from '@/lib/kmeans'
import type {
  GalleryCuratedPage,
  GalleryFormTheme,
  GalleryImage,
} from '@/lib/galleryImages'

type EmbeddedGalleryImage = {
  image: GalleryImage
  caption: string
  embedding: number[]
}

type FormCluster = {
  id: number
  centroid: number[]
  members: EmbeddedGalleryImage[]
}

type FormLabel = {
  id: number
  name: string
  edge: string
  thesis: string
}

function uniquePageImages(pages: Array<{ page: GalleryCuratedPage }>) {
  const seen = new Set<string>()
  const images: GalleryImage[] = []
  for (const { page } of pages) {
    for (const image of [...page.featured, ...page.supplementary]) {
      if (!image.url || seen.has(image.url)) continue
      seen.add(image.url)
      images.push(image)
    }
  }
  return images
}

function clusterCount(size: number) {
  if (size < 12) return 0
  if (size < 24) return 2
  if (size < 32) return 3
  return 4
}

function cleanLabel(value: unknown, fallback: string, max = 90) {
  if (typeof value !== 'string') return fallback
  return value.trim().replace(/^["']|["']$/g, '').slice(0, max) || fallback
}

async function nameFormClusters(topic: string, clusters: FormCluster[]): Promise<FormLabel[]> {
  const fallback = clusters.map(cluster => ({
    id: cluster.id,
    name: `Visual thread ${cluster.id + 1}`,
    edge: `rhymes with ${topic} through shared form`,
    thesis: 'Images gathered across different subjects meet through a shared visual structure.',
  }))
  const apiKey = process.env.OPENAI_API_KEY
  if (!apiKey || !clusters.length) return fallback

  const blocks = clusters.map(cluster => {
    const samples = cluster.members
      .slice(0, 7)
      .map(member => `- ${member.caption}`)
      .join('\n')
    return `Cluster ${cluster.id} (${cluster.members.length} images):\n${samples}`
  }).join('\n\n')

  try {
    const client = new OpenAI({ apiKey, timeout: 20_000, maxRetries: 1 })
    const response = await client.chat.completions.create({
      model: 'gpt-4o-mini',
      temperature: 0.65,
      max_tokens: 900,
      response_format: { type: 'json_object' },
      messages: [
        {
          role: 'system',
          content: `You are naming FORM relationships inside an image gallery.

The clusters were created from appearance-only captions and deliberately mix unrelated subjects. Name what visually binds each cluster: composition, palette, silhouette, light, texture, geometry, repetition, scale, or image treatment. Never name the shared topic, character, franchise, artist, object category, or source site.

For every cluster return:
- name: a vivid 2–5 word visual shelf label
- edge: an explicit lower-case relationship phrase completing "${topic} ___"; 3–9 words, describing the formal rhyme rather than saying merely "shares this look"
- thesis: one short sentence explaining the recurring visual construction

Read all clusters together and keep their names and edges meaningfully distinct. Return JSON exactly as {"themes":[{"id":0,"name":"...","edge":"...","thesis":"..."}]}. Include every supplied id.`,
        },
        { role: 'user', content: blocks },
      ],
    })
    const parsed = JSON.parse(response.choices[0]?.message?.content || '{}') as {
      themes?: Array<{ id?: number; name?: string; edge?: string; thesis?: string }>
    }
    const byId = new Map((parsed.themes || [])
      .filter(theme => typeof theme.id === 'number')
      .map(theme => [theme.id as number, theme]))
    return fallback.map(item => {
      const named = byId.get(item.id)
      return {
        id: item.id,
        name: cleanLabel(named?.name, item.name, 70),
        edge: cleanLabel(named?.edge, item.edge, 90),
        thesis: cleanLabel(named?.thesis, item.thesis, 220),
      }
    })
  } catch (error) {
    console.error('[gallery-form] cluster naming failed', error)
    return fallback
  }
}

/**
 * Compare every unique image gathered for the hub, related topics, and source
 * material by appearance-only Karpathy captions. Spherical k-means makes the
 * resulting Form pages independent of the Keyword pages that supplied them.
 */
export async function buildGalleryFormThemesFromEmbeddings(opts: {
  topic: string
  pages: Array<{ page: GalleryCuratedPage }>
  onProgress?: (done: number, total: number) => Promise<void> | void
}): Promise<GalleryFormTheme[]> {
  const images = uniquePageImages(opts.pages)
  const requestedK = clusterCount(images.length)
  if (!requestedK) return []

  const embedded = await captionAndEmbedFormBatch(
    images.map(image => image.url),
    5,
    opts.onProgress,
  )
  const records: EmbeddedGalleryImage[] = embedded.results.flatMap((result, index) => {
    if (!result.caption || !result.embedding) return []
    return [{
      image: images[index],
      caption: result.caption,
      embedding: result.embedding,
    }]
  })
  const k = Math.min(requestedK, clusterCount(records.length))
  if (k < 2) return []

  const grouped = kmeans(records.map(record => record.embedding), k, { seed: 4107 })
  const clusters: FormCluster[] = grouped.clusters
    .map((memberIndexes, id) => ({
      id,
      centroid: grouped.centroids[id],
      members: memberIndexes
        .map(index => records[index])
        .sort((a, b) =>
          cosineSim(b.embedding, grouped.centroids[id])
          - cosineSim(a.embedding, grouped.centroids[id]),
        ),
    }))
    .filter(cluster => cluster.members.length >= 3)
    .sort((a, b) => b.members.length - a.members.length)
    .map((cluster, id) => ({ ...cluster, id }))
  if (clusters.length < 2) return []

  const labels = await nameFormClusters(opts.topic, clusters)
  const labelById = new Map(labels.map(label => [label.id, label]))
  return clusters.map((cluster, themeIndex) => {
    const label = labelById.get(cluster.id) || labels[themeIndex]
    const imagesBySimilarity = cluster.members.map(member => member.image)
    const withIds = imagesBySimilarity.map((image, imageIndex) => ({
      ...image,
      id: image.id || `f${themeIndex + 1}-${imageIndex}`,
    }))
    return {
      name: label?.name || `Visual thread ${themeIndex + 1}`,
      edge: label?.edge || `rhymes with ${opts.topic} through shared form`,
      page: {
        thesis: label?.thesis || '',
        featured: withIds.slice(0, 24),
        supplementary: withIds.slice(24),
      },
    }
  })
}
