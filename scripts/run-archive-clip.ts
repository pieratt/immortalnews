/**
 * Designate every pasteable library image and embed them with Cohere CLIP.
 *
 *   npx tsx scripts/run-archive-clip.ts
 *   npx tsx scripts/run-archive-clip.ts --limit=40
 *   npx tsx scripts/run-archive-clip.ts --text
 */
import fs from 'fs'
import path from 'path'
import { listArchiveClipDesignation } from '../src/lib/archiveBot'
import { flagClipTextDocuments, runArchiveClipPass } from '../src/lib/archiveClip'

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

const limitArg = process.argv.find(arg => arg.startsWith('--limit='))
const limit = limitArg ? Number(limitArg.slice('--limit='.length)) : undefined
const textOnly = process.argv.includes('--text')

async function main() {
  const designated = await listArchiveClipDesignation()
  if (textOnly) {
    const result = await flagClipTextDocuments(designated, {
      limit: Number.isFinite(limit) ? limit : undefined,
    })
    console.log(JSON.stringify(result, null, 2))
    return
  }
  const result = await runArchiveClipPass(designated, {
    limit: Number.isFinite(limit) ? limit : undefined,
  })
  console.log(JSON.stringify({ ...result }, null, 2))
}

main()
  .catch(error => {
    console.error(error)
    process.exit(1)
  })
  .finally(async () => {
    const { prisma } = await import('../src/lib/prisma')
    await prisma.$disconnect()
  })
