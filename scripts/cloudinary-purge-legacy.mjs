/**
 * Inventory keep-folders + purge legacy Mirror captures from Cloudinary.
 *
 * KEEP: wvrld/sand-posts, gallery/zine/article-assets, avatars, headers
 * PURGE: wvrld/captures
 *
 *   node scripts/cloudinary-purge-legacy.mjs           # inventory keep folders
 *   node scripts/cloudinary-purge-legacy.mjs --purge   # delete wvrld/captures
 */
import fs from 'fs'
import path from 'path'

function loadEnvFile(filePath) {
  if (!fs.existsSync(filePath)) return
  for (const line of fs.readFileSync(filePath, 'utf8').split('\n')) {
    const trimmed = line.trim()
    if (!trimmed || trimmed.startsWith('#')) continue
    const eq = trimmed.indexOf('=')
    if (eq < 0) continue
    const key = trimmed.slice(0, eq)
    let value = trimmed.slice(eq + 1)
    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1)
    }
    if (!process.env[key]) process.env[key] = value
  }
}

loadEnvFile(path.resolve('.env'))
loadEnvFile(path.resolve('.env.local'))

function parseCloudinaryUrl(url) {
  if (!url) return null
  try {
    const u = new URL(url)
    if (u.protocol.replace(':', '') !== 'cloudinary') return null
    return {
      apiKey: decodeURIComponent(u.username),
      apiSecret: decodeURIComponent(u.password),
      cloudName: u.hostname,
    }
  } catch {
    return null
  }
}

const cfg = parseCloudinaryUrl(process.env.CLOUDINARY_URL)
if (!cfg) {
  console.error('CLOUDINARY_URL not configured')
  process.exit(1)
}

const KEEP_PREFIXES = [
  'wvrld/sand-posts',
  'wvrld/gallery-assets',
  'wvrld/zine-assets',
  'wvrld/article-assets',
  'avatars',
  'headers',
]

const PURGE_PREFIXES = ['wvrld/captures']

function basicAuth() {
  return Buffer.from(`${cfg.apiKey}:${cfg.apiSecret}`).toString('base64')
}

async function apiGet(pathname, params = {}) {
  const url = new URL(`https://api.cloudinary.com/v1_1/${cfg.cloudName}${pathname}`)
  for (const [k, v] of Object.entries(params)) url.searchParams.set(k, String(v))
  const res = await fetch(url, { headers: { Authorization: `Basic ${basicAuth()}` } })
  const text = await res.text()
  if (!res.ok) throw new Error(`${pathname} ${res.status}: ${text.slice(0, 300)}`)
  return JSON.parse(text)
}

async function countPrefixQuick(prefix) {
  // One page only — enough for keep-folder sanity checks.
  const page = await apiGet('/resources/image', {
    type: 'upload',
    prefix,
    max_results: 500,
  })
  const pageCount = (page.resources || []).length
  return {
    prefix,
    pageCount,
    hasMore: Boolean(page.next_cursor),
    samples: (page.resources || []).slice(0, 3).map(r => r.public_id),
  }
}

async function deletePrefix(prefix) {
  let deleted = 0
  let nextCursor
  let passes = 0
  do {
    passes += 1
    const url = new URL(
      `https://api.cloudinary.com/v1_1/${cfg.cloudName}/resources/image/upload`,
    )
    url.searchParams.set('prefix', prefix)
    if (nextCursor) url.searchParams.set('next_cursor', nextCursor)

    const res = await fetch(url, {
      method: 'DELETE',
      headers: { Authorization: `Basic ${basicAuth()}` },
    })
    const text = await res.text()
    if (!res.ok) throw new Error(`purge ${prefix} ${res.status}: ${text.slice(0, 400)}`)
    const json = JSON.parse(text)
    const batch = Object.keys(json.deleted || {}).length
    deleted += batch
    nextCursor = json.next_cursor
    console.log(`  pass ${passes}: batch=${batch} total=${deleted} next=${Boolean(nextCursor)}`)
    // Safety: Cloudinary returns partial_deleted etc.; keep going while cursor exists
  } while (nextCursor && passes < 500)
  return deleted
}

async function main() {
  const doPurge = process.argv.includes('--purge')
  console.log('cloud:', cfg.cloudName)

  const inventory = []
  for (const prefix of KEEP_PREFIXES) {
    const row = await countPrefixQuick(prefix)
    inventory.push(row)
    console.log(
      `keep ${prefix}: >=${row.pageCount}${row.hasMore ? '+' : ''} sample=${row.samples[0] || '-'}`,
    )
  }

  // Spot-check purge target exists (1 page only)
  try {
    const captures = await countPrefixQuick('wvrld/captures')
    inventory.push({ ...captures, role: 'purge-target' })
    console.log(
      `purge-target wvrld/captures: >=${captures.pageCount}${captures.hasMore ? '+' : ''} sample=${captures.samples[0] || '-'}`,
    )
  } catch (err) {
    inventory.push({ prefix: 'wvrld/captures', error: String(err) })
    console.log('purge-target wvrld/captures: ERROR', err.message || err)
  }

  const outDir = path.resolve(
    process.env.HOME || '',
    'Dropbox/Projects/_Archive/wvrld-legacy-2026-08-05',
  )
  fs.mkdirSync(outDir, { recursive: true })
  fs.writeFileSync(
    path.join(outDir, 'cloudinary-inventory.json'),
    JSON.stringify(
      {
        at: new Date().toISOString(),
        cloud: cfg.cloudName,
        keep: KEEP_PREFIXES,
        purge: PURGE_PREFIXES,
        inventory,
      },
      null,
      2,
    ),
  )

  if (!doPurge) {
    console.log('\nInventory only. Re-run with --purge to delete:', PURGE_PREFIXES.join(', '))
    return
  }

  for (const prefix of PURGE_PREFIXES) {
    if (KEEP_PREFIXES.some(k => prefix === k || prefix.startsWith(`${k}/`))) {
      throw new Error(`Refusing to purge keep prefix: ${prefix}`)
    }
    console.log(`\nPurging ${prefix} ...`)
    const n = await deletePrefix(prefix)
    console.log(`Done ${prefix}: deleted ${n}`)
  }
}

main().catch(err => {
  console.error(err)
  process.exit(1)
})
