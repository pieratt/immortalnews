/**
 * Taste game setup: seeds the 40 cards (20 contexts + 20 choices) and
 * generates airport-pictogram images for any card missing one via FAL.
 *
 * Run:  npx tsx scripts/taste-setup.ts
 * Env:  FAL_KEY (in .env.local), DATABASE_URL
 *
 * Idempotent — upserts cards by slug, skips images that already exist
 * on disk. Delete public/taste-cards/<slug>.png to force a regeneration.
 */
import { PrismaClient } from '@prisma/client'
import fs from 'fs'
import path from 'path'
import sharp from 'sharp'

// Load .env then .env.local (matching Next.js precedence, no dotenv dep)
for (const file of ['.env', '.env.local']) {
  const p = path.join(process.cwd(), file)
  if (!fs.existsSync(p)) continue
  for (const line of fs.readFileSync(p, 'utf8').split('\n')) {
    const m = line.match(/^\s*([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*)\s*$/)
    if (!m) continue
    let v = m[2]
    if ((v.startsWith('"') && v.endsWith('"')) || (v.startsWith("'") && v.endsWith("'"))) v = v.slice(1, -1)
    process.env[m[1]] = v
  }
}

const prisma = new PrismaClient()

// `rev` bumps a single card's filename when its art is regenerated within
// the same style version — browsers cache aggressively by URL.
type CardSeed = { slug: string; label: string; prompt: string; rev?: number }

// The live matrix is 8 contexts x 8 choices = 64 cells — small enough for
// one player to complete in a sitting, large enough for the discrimination
// and charge statistics to mean something. Everything not in the ACTIVE
// sets stays in the DB (with its votes) but is benched from the game.
const ACTIVE_CONTEXTS = new Set([
  'funeral',
  'church',
  'gallery-opening',
  'first-date',
  'office-party',
  'demolition-derby',
  'trailer-park',
  'the-beach',
])

const ACTIVE_CHOICES = new Set([
  'cigar',
  'tuxedo',
  'pickup-truck',
  'sandals',
  'iphone',
  'glass-of-water',
  'golden-retriever',
  'katana',
])

const CONTEXTS: CardSeed[] = [
  { slug: 'funeral', label: 'A Funeral', prompt: 'a coffin with a single flower on top' },
  { slug: 'drag-queen-funeral', label: "A Drag Queen's Funeral", prompt: 'a coffin wearing a large glamorous wig and a crown' },
  { slug: 'grandpas-funeral-omaha', label: "Grandpa's Funeral in Omaha", prompt: 'a coffin beside a simple church and a cornfield' },
  { slug: 'office-party', label: 'An Office Party', prompt: 'a desktop computer wearing a party hat with confetti' },
  { slug: 'classroom', label: 'A Classroom', prompt: 'a chalkboard and a school desk' },
  { slug: 'first-date', label: 'A First Date', prompt: 'two chairs facing each other across a small table with a heart above' },
  { slug: 'trailer-park', label: 'A Trailer Park', prompt: 'a mobile home trailer with a lawn flamingo' },
  { slug: 'the-woods', label: 'The Woods', prompt: 'three pine trees' },
  { slug: 'the-beach', label: 'The Beach', prompt: 'a beach umbrella and a wave' },
  { slug: 'demolition-derby', label: 'A Demolition Derby', prompt: 'two crashed cars colliding with a star impact burst' },
  { slug: 'gallery-opening', label: 'An Art Gallery Opening', prompt: 'an empty picture frame on a wall with a wine glass' },
  { slug: 'church', label: 'A Church Service', prompt: 'a simple church building with a steeple' },
  { slug: 'courtroom', label: 'A Courtroom', prompt: 'a judge\'s gavel and sound block' },
  { slug: 'job-interview', label: 'A Job Interview', prompt: 'a desk with a necktie and a handshake' },
  { slug: 'wedding', label: 'A Wedding', prompt: 'a wedding cake with two figures on top' },
  { slug: 'nightclub', label: 'A Nightclub', prompt: 'a disco ball with light rays' },
  { slug: 'public-library', label: 'A Public Library', prompt: 'a shelf of books with a shushing finger over lips' },
  { slug: 'hospital-waiting-room', label: 'A Hospital Waiting Room', prompt: 'a row of chairs beneath a medical cross sign' },
  { slug: 'backyard-bbq', label: 'A Backyard BBQ', prompt: 'a kettle barbecue grill with a spatula' },
  { slug: 'yacht-party', label: 'A Yacht Party', prompt: 'a yacht with a cocktail glass' },
]

const CHOICES: CardSeed[] = [
  { slug: 'cigar', label: 'A Cigar', prompt: 'a lit cigar with smoke curls' },
  { slug: 'tuxedo', label: 'A Tuxedo', prompt: 'a tuxedo jacket with a bow tie' },
  { slug: 'pickup-truck', label: 'A Pickup Truck', prompt: 'a large lifted pickup truck' },
  { slug: 'sandals', label: 'Sandals', prompt: 'a pair of flip flop sandals' },
  { slug: 'boombox', label: 'A Boombox', prompt: 'a large boombox stereo with music notes' },
  { slug: 'your-phone', label: 'Your Phone', prompt: 'a person staring down, absorbed in the glowing smartphone in their hand' },
  { slug: 'iphone', label: 'An iPhone', prompt: 'a single modern smartphone object, front view, rounded rectangle with blank screen, floating alone, absolutely no people or human figures', rev: 2 },
  { slug: 'glass-of-water', label: 'A Glass of Water', prompt: 'a plain drinking glass of water' },
  { slug: 'cowboy-hat', label: 'A Cowboy Hat', prompt: 'a cowboy hat' },
  { slug: 'fur-coat', label: 'A Fur Coat', prompt: 'a long fur coat' },
  { slug: 'energy-drink', label: 'An Energy Drink', prompt: 'a tall energy drink can with a lightning bolt' },
  { slug: 'golden-retriever', label: 'A Golden Retriever', prompt: 'a friendly dog sitting with tongue out' },
  { slug: 'sunglasses', label: 'Sunglasses', prompt: 'a pair of sunglasses' },
  { slug: 'katana', label: 'A Katana', prompt: 'a katana sword in its sheath' },
  { slug: 'champagne', label: 'Champagne', prompt: 'a champagne bottle popping its cork' },
  { slug: 'flip-phone', label: 'A Flip Phone', prompt: 'an open flip phone' },
  { slug: 'bible', label: 'A Bible', prompt: 'a thick book with a cross on the cover' },
  { slug: 'leather-pants', label: 'Leather Pants', prompt: 'a pair of tight leather pants' },
  { slug: 'selfie-stick', label: 'A Selfie Stick', prompt: 'a phone on an extended selfie stick' },
  { slug: 'roses', label: 'A Bouquet of Roses', prompt: 'a wrapped bouquet of roses' },
  { slug: 'airpods', label: 'AirPods', prompt: 'a pair of wireless earbuds with their charging case' },
  { slug: 'vape', label: 'A Vape', prompt: 'a vape pen with a vapor cloud' },
]

// Bump when the style prompt changes — versioned filenames force clean
// regeneration without touching older assets.
const STYLE_VERSION = 3

// v3: "no background" made nano banana paint literal checkerboard
// transparency patterns, and some glyphs drifted blue/orange. Solid white
// + strictly-black-ink language pins it down; sharp grayscales the rest.
const STYLE = (subject: string) =>
  `You are a hollywood storyboard artist and we need to show this scene: ${subject}. ` +
  `It should be in a style something like single color isotype pictogram, minimal flat vector, ` +
  `strictly black and white, pure black ink on a plain solid white background, ` +
  `thick uniform stroke weight, AIGA symbol style, architectural scale figure proportions. Thank you!`

const OUT_DIR = path.join(process.cwd(), 'public', 'taste-cards')

async function generateImage(prompt: string): Promise<Buffer> {
  const res = await fetch('https://fal.run/fal-ai/nano-banana', {
    method: 'POST',
    headers: {
      Authorization: `Key ${process.env.FAL_KEY}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      prompt,
      num_images: 1,
      aspect_ratio: '1:1',
      output_format: 'png',
    }),
  })
  if (!res.ok) throw new Error(`FAL ${res.status}: ${await res.text()}`)
  const data = await res.json()
  const url = data?.images?.[0]?.url
  if (!url) throw new Error(`No image in FAL response: ${JSON.stringify(data).slice(0, 300)}`)
  const img = await fetch(url)
  if (!img.ok) throw new Error(`Image download ${img.status}`)
  const raw = Buffer.from(await img.arrayBuffer())
  // Display size is ~258px (516 retina) — 512px keeps files small.
  // Flatten kills any real alpha; grayscale kills color drift.
  return sharp(raw)
    .resize(512, 512, { fit: 'cover' })
    .flatten({ background: '#ffffff' })
    .grayscale()
    .png({ compressionLevel: 9 })
    .toBuffer()
}

async function main() {
  if (!process.env.FAL_KEY) throw new Error('FAL_KEY missing from env')
  fs.mkdirSync(OUT_DIR, { recursive: true })

  const all: Array<CardSeed & { kind: string; active: boolean }> = [
    ...CONTEXTS.map((c) => ({ ...c, kind: 'context', active: ACTIVE_CONTEXTS.has(c.slug) })),
    ...CHOICES.map((c) => ({ ...c, kind: 'choice', active: ACTIVE_CHOICES.has(c.slug) })),
  ]

  for (let i = 0; i < all.length; i++) {
    const card = all[i]
    const ver = card.rev ? `${STYLE_VERSION}.${card.rev}` : `${STYLE_VERSION}`
    const file = path.join(OUT_DIR, `${card.slug}-v${ver}.png`)
    const imageUrl = `/taste-cards/${card.slug}-v${ver}.png`

    // Only active cards need images in the current style
    if (card.active && !fs.existsSync(file)) {
      process.stdout.write(`[${i + 1}/${all.length}] generating ${card.slug} ... `)
      try {
        const buf = await generateImage(STYLE(card.prompt))
        fs.writeFileSync(file, buf)
        console.log(`ok (${Math.round(buf.length / 1024)}kb)`)
      } catch (err) {
        console.log(`FAILED: ${err instanceof Error ? err.message : err}`)
        continue
      }
    }

    await prisma.tasteCard.upsert({
      where: { slug: card.slug },
      update: {
        label: card.label,
        kind: card.kind,
        imagePrompt: card.prompt,
        active: card.active,
        sortOrder: i,
        ...(card.active ? { imageUrl } : {}),
      },
      create: {
        slug: card.slug,
        label: card.label,
        kind: card.kind,
        imagePrompt: card.prompt,
        active: card.active,
        sortOrder: i,
        imageUrl: card.active ? imageUrl : null,
      },
    })
  }

  const counts = await prisma.tasteCard.groupBy({ by: ['kind', 'active'], _count: true })
  console.log(
    '\nSeeded:',
    counts.map((c) => `${c._count} ${c.active ? 'active' : 'benched'} ${c.kind}s`).join(', ')
  )
}

main()
  .catch((e) => {
    console.error(e)
    process.exit(1)
  })
  .finally(() => prisma.$disconnect())
