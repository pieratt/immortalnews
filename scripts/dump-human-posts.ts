/**
 * Dump every human-authored Sand message into one text file.
 *
 * Usage: npx tsx scripts/dump-human-posts.ts [outfile]
 */
import { writeFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { prisma } from '../src/lib/prisma'
import { visibleUserPrompt } from '../src/lib/artifactFeed'

const SAND_HUMAN_PROVIDERS = [
  'public-chat-user',
  'artifact-generation-user',
  'artifact-generation-prompt',
  // Chat replies often stamp the model provider on the user bubble.
  'openai',
  'anthropic',
] as const

function extractLinks(text: string) {
  const matches = text.match(/https?:\/\/[^\s<>"'`)\]]+/gi) || []
  return [...new Set(matches.map(url => url.replace(/[.,;:!?)]+$/, '')))]
}

function oneLine(text: string) {
  return text.replace(/\s+/g, ' ').trim()
}

type Row = {
  username: string
  title: string
  comment: string
  links: string[]
  when: Date
}

function formatRow(row: Row) {
  const links = row.links.length ? row.links.join(' ') : '(no links)'
  return [
    `@${row.username}`,
    `Title: ${row.title}`,
    `Comment: ${row.comment || '(empty)'}`,
    `Links: ${links}`,
    '',
  ].join('\n')
}

async function main() {
  const outPath = resolve(
    process.cwd(),
    process.argv[2] || `docs/human-posts-${new Date().toISOString().slice(0, 10)}.txt`,
  )

  const rows: Row[] = []

  const sandMessages = await prisma.artifactMessage.findMany({
    where: {
      role: 'user',
      OR: [
        { provider: { in: [...SAND_HUMAN_PROVIDERS] } },
        { authorUserId: { not: null }, provider: null },
      ],
    },
    orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
    select: {
      content: true,
      provider: true,
      createdAt: true,
      authorProfile: { select: { username: true } },
      speakerProfile: { select: { username: true } },
      conversation: {
        select: {
          artifact: {
            select: {
              title: true,
              userProfile: { select: { username: true } },
            },
          },
        },
      },
    },
  })

  for (const message of sandMessages) {
    const artifact = message.conversation?.artifact
    if (!artifact) continue
    const comment = oneLine(visibleUserPrompt(message.content, message.provider))
    if (!comment) continue
    rows.push({
      username: (
        message.authorProfile?.username
        || message.speakerProfile?.username
        || artifact.userProfile.username
        || 'unknown'
      ),
      title: oneLine(artifact.title || 'Untitled'),
      comment,
      links: extractLinks(message.content),
      when: message.createdAt,
    })
  }

  rows.sort((a, b) => a.when.getTime() - b.when.getTime())

  const body = [
    'WVRLD Sand human posts export',
    `Generated: ${new Date().toISOString()}`,
    `Count: ${rows.length}`,
    '',
    'Each entry:',
    '  @username',
    '  Title: …',
    '  Comment: …',
    '  Links: …',
    '────────────────────────────────────────',
    '',
    ...rows.map(formatRow),
  ].join('\n')

  writeFileSync(outPath, `${body}\n`, 'utf8')
  console.log(`Wrote ${rows.length} Sand human posts → ${outPath}`)
  await prisma.$disconnect()
}

main().catch(error => {
  console.error(error)
  process.exit(1)
})
