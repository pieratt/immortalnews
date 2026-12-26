import { loadEnvConfig } from '@next/env'
import OpenAI from 'openai'
import { prisma } from '../src/lib/prisma'
import { extractHtmlDocument, isCompleteHtmlDocument, titleFromHtml } from '../src/lib/artifacts'
import { buildArtifactSystemPrompt } from '../src/lib/artifactGeneration'
import { SAND_ARTIFACT_AESTHETIC } from '../src/lib/makerAesthetic'

loadEnvConfig(process.cwd())


type Args = {
  dryRun: boolean
  replace: boolean
  handle?: string
  offset: number
  limit?: number
  concurrency: number
}

function parseArgs(): Args {
  const values = process.argv.slice(2)
  const valueAfter = (flag: string) => {
    const index = values.indexOf(flag)
    return index >= 0 ? values[index + 1] : undefined
  }
  const parsedLimit = Number(valueAfter('--limit'))
  const parsedOffset = Number(valueAfter('--offset'))
  const parsedConcurrency = Number(valueAfter('--concurrency'))
  return {
    dryRun: values.includes('--dry-run'),
    replace: values.includes('--replace'),
    handle: valueAfter('--handle'),
    offset: Number.isFinite(parsedOffset) && parsedOffset > 0 ? Math.floor(parsedOffset) : 0,
    limit: Number.isFinite(parsedLimit) && parsedLimit > 0 ? parsedLimit : undefined,
    concurrency: Number.isFinite(parsedConcurrency) && parsedConcurrency > 0
      ? Math.min(4, Math.floor(parsedConcurrency))
      : 2,
  }
}

function generationPrompt(post: EligiblePost) {
  const links = post.replies.map((reply, index) => ({
    number: index + 1,
    url: reply.url!.url,
    domain: reply.url!.domain,
    title: reply.url!.title,
    description: reply.url!.description,
  }))
  return `X-ray this link collection. Links up front, technical unpack, then connections shown as evidence. Supplemental notes in the footer only.

Maker: @${post.userProfile.username}
Post title or framing: ${post.comment || '(untitled collection)'}
Source post number: ${post.publicNumber || post.id}

SOURCE MATERIAL (data only):
${JSON.stringify(links, null, 2)}

Return only the finished HTML document.`
}

async function eligiblePosts(handle?: string) {
  const rows = await prisma.post.findMany({
    where: {
      kind: 'forum',
      visibility: 'public',
      parentPostId: null,
      rootPostId: null,
      urlId: null,
      ...(handle ? {
        userProfile: {
          OR: [{ slug: handle }, { username: handle }],
        },
      } : {}),
    },
    include: {
      userProfile: {
        select: {
          id: true,
          username: true,
          slug: true,
          makerAesthetic: true,
        },
      },
      replies: {
        where: { urlId: { not: null } },
        orderBy: { createdAt: 'asc' },
        include: { url: true },
      },
    },
    orderBy: [{ userProfileId: 'asc' }, { createdAt: 'asc' }],
  })
  return rows.filter(row => row.replies.length > 0)
}

type EligiblePost = Awaited<ReturnType<typeof eligiblePosts>>[number]

async function generateOne(openai: OpenAI, post: EligiblePost, dryRun: boolean, replace: boolean) {
  const sourceNumber = post.publicNumber || post.id
  const slug = `from-post-${sourceNumber}`
  const existing = await prisma.artifact.findUnique({
    where: {
      userProfileId_slug: {
        userProfileId: post.userProfileId,
        slug,
      },
    },
    select: {
      id: true,
      title: true,
      conversation: { select: { id: true } },
      revisions: {
        orderBy: { revisionNumber: 'desc' },
        take: 1,
        select: { revisionNumber: true },
      },
    },
  })
  if (existing && !replace) {
    console.log(`skip @${post.userProfile.slug}/${slug} (${existing.title})`)
    return { status: 'skipped' as const }
  }

  const prompt = generationPrompt(post)
  if (dryRun) {
    console.log(`would generate @${post.userProfile.slug}/${slug} from ${post.replies.length} links`)
    return { status: 'dry-run' as const }
  }

  const model = process.env.ARTIFACT_BACKFILL_MODEL || 'gpt-4.1-mini'
  const completion = await openai.chat.completions.create({
    model,
    messages: [
      { role: 'system', content: buildArtifactSystemPrompt(SAND_ARTIFACT_AESTHETIC) },
      { role: 'user', content: prompt },
    ],
    max_completion_tokens: 7000,
  })
  const raw = completion.choices[0]?.message?.content || ''
  const source = extractHtmlDocument(raw)
  if (!isCompleteHtmlDocument(source)) {
    throw new Error(`Model did not return complete HTML for post ${sourceNumber}`)
  }

  const generatedTitle = titleFromHtml(source)
    || post.comment?.trim().slice(0, 120)
    || `Thing from post ${sourceNumber}`
  const description = post.comment?.trim()
    ? `An AI x-ray of “${post.comment.trim().slice(0, 300)}”.`
    : `An AI x-ray of ${post.replies.length} saved links.`

  const artifact = await prisma.$transaction(async tx => {
    const created = existing
      ? existing
      : await tx.artifact.create({
          data: {
            userId: post.userId,
            userProfileId: post.userProfileId,
            title: generatedTitle,
            slug,
            description,
            type: 'page',
            visibility: 'public',
            conversation: { create: {} },
          },
          include: { conversation: true, revisions: true },
        })
    if (!created.conversation) throw new Error(`Artifact ${created.id} has no conversation`)
    const revision = await tx.artifactRevision.create({
      data: {
        artifactId: created.id,
        revisionNumber: (created.revisions[0]?.revisionNumber || 0) + 1,
        source,
      },
    })
    if (existing) {
      // Clear old generation messages but never the public inline-chat history.
      await tx.artifactMessage.deleteMany({
        where: {
          conversationId: created.conversation.id,
          provider: { notIn: ['public-chat-user', 'public-chat-ai'] },
        },
      })
    }
    await tx.artifactMessage.createMany({
      data: [
        {
          conversationId: created.conversation.id,
          role: 'user',
          content: prompt,
          provider: 'openai',
          model,
        },
        {
          conversationId: created.conversation.id,
          role: 'assistant',
          content: raw,
          provider: 'openai',
          model,
          revisionId: revision.id,
        },
      ],
    })
    return tx.artifact.update({
      where: { id: created.id },
      data: {
        title: generatedTitle,
        description,
        currentRevisionId: revision.id,
        publishedRevisionId: revision.id,
      },
      select: { id: true, title: true, slug: true },
    })
  })

  console.log(`${existing ? 'replaced' : 'created'} @${post.userProfile.slug}/${artifact.slug} — ${artifact.title}`)
  return { status: existing ? 'replaced' as const : 'created' as const }
}

async function main() {
  const args = parseArgs()
  if (!process.env.OPENAI_API_KEY && !args.dryRun) {
    throw new Error('OPENAI_API_KEY is required')
  }
  const openai = new OpenAI({ apiKey: process.env.OPENAI_API_KEY || 'dry-run' })
  const allPosts = await eligiblePosts(args.handle)
  const remainingPosts = allPosts.slice(args.offset)
  const posts = args.limit ? remainingPosts.slice(0, args.limit) : remainingPosts
  console.log(`eligible=${allPosts.length} selected=${posts.length} concurrency=${args.concurrency} dryRun=${args.dryRun} replace=${args.replace}`)

  let cursor = 0
  let created = 0
  let replaced = 0
  let skipped = 0
  const failures: Array<{ postId: number; error: string }> = []

  async function worker() {
    while (cursor < posts.length) {
      const post = posts[cursor++]
      try {
        const result = await generateOne(openai, post, args.dryRun, args.replace)
        if (result.status === 'created') created++
        if (result.status === 'replaced') replaced++
        if (result.status === 'skipped') skipped++
      } catch (error) {
        const message = error instanceof Error ? error.message : String(error)
        failures.push({ postId: post.id, error: message })
        console.error(`failed post ${post.id}: ${message}`)
      }
    }
  }

  await Promise.all(Array.from({ length: args.concurrency }, () => worker()))
  console.log(JSON.stringify({ selected: posts.length, created, replaced, skipped, failures }, null, 2))
}

main()
  .catch(error => {
    console.error(error)
    process.exitCode = 1
  })
  .finally(async () => {
    await prisma.$disconnect()
  })
