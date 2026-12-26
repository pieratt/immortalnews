/**
 * Backfill: convert every existing link-dump post into a Zine object.
 *
 * For each `from-post-N` artifact (and any text chat) whose source content is
 * two or more URLs, this injects a zine request into the thread — as though
 * the maker asked for it — converts the artifact type in place, and generates
 * the zine through the real HTTP API (so asset verification, validation, and
 * message persistence all behave exactly like a composer request).
 *
 * The post's own non-URL text (the Post.comment) becomes the zine headline.
 *
 * Usage: node --import tsx scripts/backfill-zines.ts [--dry-run] [--only slug]
 */
import { PrismaClient } from '@prisma/client'

const prisma = new PrismaClient()
const BASE = process.env.ZINE_BASE_URL || 'http://localhost:3000'
const DRY_RUN = process.argv.includes('--dry-run')
const onlyIndex = process.argv.indexOf('--only')
const ONLY_SLUG = onlyIndex > -1 ? process.argv[onlyIndex + 1] : null

const URL_RE = /https?:\/\/[^\s<>"')\]]+/gi

type Candidate = {
  artifactId: string
  userId: string
  slug: string
  username: string
  title: string
  headline: string
  urls: string[]
}

async function collectCandidates(): Promise<Candidate[]> {
  const artifacts = await prisma.artifact.findMany({
    where: {
      visibility: { in: ['public', 'unlisted'] },
      type: { in: ['page', 'text'] },
    },
    include: {
      userProfile: { select: { username: true } },
      conversation: { include: { messages: { orderBy: { createdAt: 'asc' }, take: 1 } } },
    },
    orderBy: { createdAt: 'asc' },
  })

  const candidates: Candidate[] = []
  for (const artifact of artifacts) {
    if (ONLY_SLUG && artifact.slug !== ONLY_SLUG) continue
    let urls: string[] = []
    let headline = ''

    const postNumber = /^from-post-(\d+)$/.exec(artifact.slug)?.[1]
    if (postNumber) {
      const post = await prisma.post.findFirst({
        where: {
          userProfileId: artifact.userProfileId,
          OR: [{ publicNumber: Number(postNumber) }, { id: Number(postNumber) }],
        },
        include: {
          replies: {
            where: { urlId: { not: null } },
            orderBy: { createdAt: 'asc' },
            select: { url: { select: { url: true } } },
          },
        },
      })
      if (!post) continue
      urls = [...new Set(post.replies.flatMap(reply => (reply.url ? [reply.url.url] : [])))]
      headline = (post.comment || '').replace(URL_RE, ' ').replace(/\s+/g, ' ').trim()
    } else {
      // Plain chats qualify when the maker's own first message is a link dump.
      const firstUser = artifact.conversation?.messages.find(message => message.role === 'user')
      if (!firstUser) continue
      urls = [...new Set(firstUser.content.match(URL_RE) || [])]
      headline = firstUser.content.replace(URL_RE, ' ').replace(/\s+/g, ' ').trim()
    }

    if (urls.length < 2) continue
    candidates.push({
      artifactId: artifact.id,
      userId: artifact.userId,
      slug: artifact.slug,
      username: artifact.userProfile.username,
      title: artifact.title,
      headline: headline.slice(0, 120),
      urls,
    })
  }
  return candidates
}

async function convertToZine(candidate: Candidate): Promise<string> {
  const cookie = `wvrld-maker-guest=${candidate.userId}`
  const patch = await fetch(`${BASE}/api/artifacts/${candidate.artifactId}`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json', Cookie: cookie },
    body: JSON.stringify({ type: 'zine' }),
  })
  if (!patch.ok) return `patch failed ${patch.status}`

  const headlineLine = candidate.headline
    ? ` Use "${candidate.headline.replace(/"/g, "'")}" as the zine's headline.`
    : ''
  const prompt = [
    `Build a zine from this link dump: one carousel walk through every URL, following the zine post contract and using only the VERIFIED LINK ASSETS supplied with this request.${headlineLine}`,
    '',
    candidate.headline,
    ...candidate.urls,
  ].filter(Boolean).join('\n')

  const generate = await fetch(`${BASE}/api/artifacts/${candidate.artifactId}/generate`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Cookie: cookie },
    body: JSON.stringify({
      prompt,
      displayPrompt: 'Turn these links into a zine.',
      provider: 'openai',
      model: 'gpt-5.4-mini',
    }),
    signal: AbortSignal.timeout(600_000),
  })
  if (!generate.ok) {
    const body = await generate.json().catch(() => ({} as { error?: string }))
    return `generate failed ${generate.status}: ${body.error || 'unknown'}`
  }
  return 'ok'
}

void (async () => {
  const candidates = await collectCandidates()
  console.log(`candidates=${candidates.length} dryRun=${DRY_RUN}`)
  for (const candidate of candidates) {
    console.log(`- @${candidate.username}/${candidate.slug} urls=${candidate.urls.length} headline="${candidate.headline.slice(0, 50)}"`)
  }
  if (DRY_RUN) return

  let done = 0
  for (const candidate of candidates) {
    const started = Date.now()
    let result = await convertToZine(candidate)
    if (result !== 'ok') {
      console.log(`RETRY @${candidate.username}/${candidate.slug} after: ${result}`)
      result = await convertToZine(candidate)
    }
    done += 1
    console.log(`[${done}/${candidates.length}] @${candidate.username}/${candidate.slug} → ${result} (${Math.round((Date.now() - started) / 1000)}s)`)
  }
  console.log('BACKFILL_COMPLETE')
})().catch(error => {
  console.error('BACKFILL_FAILED', error)
  process.exitCode = 1
}).finally(() => prisma.$disconnect())
