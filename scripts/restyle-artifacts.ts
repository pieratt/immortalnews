/**
 * One-time restyle pass: re-skins existing object artifacts (studio-made pages
 * into Sand's current site-level object style.
 * Content, structure, links and data-embed placeholders are preserved.
 *
 * Usage: npx tsx scripts/restyle-artifacts.ts [--handle pieratt] [--slug some-slug] [--dry-run]
 */
import { loadEnvConfig } from '@next/env'
import OpenAI from 'openai'
import { prisma } from '../src/lib/prisma'
import { extractHtmlDocument, isCompleteHtmlDocument } from '../src/lib/artifacts'
import { buildArtifactSystemPrompt } from '../src/lib/artifactGeneration'
import { SAND_ARTIFACT_AESTHETIC } from '../src/lib/makerAesthetic'

loadEnvConfig(process.cwd())

function isChatFirstSlug(slug: string) {
  return /^from-post-\d+$/.test(slug) || /^chat-[a-z0-9-]+$/.test(slug)
}

const RESTYLE_REQUEST = `Restyle this document to the default Sand style described in your instructions. This is a styling-only pass: keep every piece of content, text, structure, headings, links, and every <div data-embed> placeholder exactly as they are. Change only the visual presentation — colors, backgrounds, fonts, borders. Keep contrast comfortably legible.`

async function main() {
  const args = process.argv.slice(2)
  const valueAfter = (flag: string) => {
    const index = args.indexOf(flag)
    return index >= 0 ? args[index + 1] : undefined
  }
  const dryRun = args.includes('--dry-run')
  const handle = valueAfter('--handle')
  const onlySlug = valueAfter('--slug')

  if (!process.env.OPENAI_API_KEY && !dryRun) throw new Error('OPENAI_API_KEY is required')
  const openai = new OpenAI({ apiKey: process.env.OPENAI_API_KEY || 'dry-run' })

  const artifacts = await prisma.artifact.findMany({
    where: {
      visibility: { in: ['public', 'unlisted'] },
      publishedRevisionId: { not: null },
      ...(onlySlug ? { slug: onlySlug } : {}),
      ...(handle ? { userProfile: { OR: [{ slug: handle }, { username: handle }] } } : {}),
    },
    include: {
      publishedRevision: { select: { id: true, source: true } },
      revisions: { orderBy: { revisionNumber: 'desc' }, take: 1, select: { revisionNumber: true } },
      userProfile: { select: { username: true, slug: true, makerAesthetic: true } },
    },
  })

  // Object pages only — chat-first artifacts never show their document.
  const targets = artifacts.filter(a => !isChatFirstSlug(a.slug) && a.publishedRevision)
  console.log(`restyle targets: ${targets.length}`)

  const model = process.env.ARTIFACT_BACKFILL_MODEL || 'gpt-4.1-mini'
  let done = 0
  const failures: Array<{ slug: string; error: string }> = []

  for (const artifact of targets) {
    const owner = artifact.userProfile
    const label = `@${owner.slug || owner.username}/${artifact.slug}`
    if (dryRun) {
      console.log(`would restyle ${label} — ${artifact.title}`)
      continue
    }
    try {
      const completion = await openai.chat.completions.create({
        model,
        messages: [
          { role: 'system', content: buildArtifactSystemPrompt(SAND_ARTIFACT_AESTHETIC) },
          { role: 'user', content: `CURRENT DOCUMENT:\n${artifact.publishedRevision!.source}\n\nREQUEST:\n${RESTYLE_REQUEST}` },
        ],
        max_completion_tokens: 10000,
      })
      const raw = completion.choices[0]?.message?.content || ''
      const source = extractHtmlDocument(raw)
      if (!isCompleteHtmlDocument(source)) throw new Error('incomplete HTML returned')

      await prisma.$transaction(async tx => {
        const revision = await tx.artifactRevision.create({
          data: {
            artifactId: artifact.id,
            revisionNumber: (artifact.revisions[0]?.revisionNumber || 0) + 1,
            source,
          },
        })
        await tx.artifact.update({
          where: { id: artifact.id },
          data: { currentRevisionId: revision.id, publishedRevisionId: revision.id },
        })
      })
      done++
      console.log(`restyled ${label} — ${artifact.title}`)
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error)
      failures.push({ slug: label, error: message })
      console.error(`failed ${label}: ${message}`)
    }
  }

  console.log(JSON.stringify({ targets: targets.length, restyled: done, failures }, null, 2))
}

main()
  .catch(error => {
    console.error(error)
    process.exitCode = 1
  })
  .finally(async () => {
    await prisma.$disconnect()
  })
