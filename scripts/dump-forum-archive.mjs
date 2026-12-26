/**
 * One-shot forum data dump for archival.
 * Writes JSON to Dropbox _Archive — not committed to the repo.
 */
import fs from 'fs'
import path from 'path'
import { PrismaClient } from '@prisma/client'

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

const OUT_DIR =
  process.env.FORUM_DUMP_DIR ||
  path.resolve(
    process.env.HOME || '',
    'Dropbox/Projects/_Archive/wvrld-legacy-2026-08-05',
  )

const prisma = new PrismaClient()

async function safeCount(fn) {
  try {
    return await fn()
  } catch {
    return null
  }
}

async function main() {
  fs.mkdirSync(OUT_DIR, { recursive: true })

  const forumPosts = await prisma.post.findMany({
    where: { kind: 'forum' },
    include: {
      url: true,
      userProfile: {
        select: {
          id: true,
          username: true,
          slug: true,
          title: true,
          description: true,
          avatarUrl: true,
        },
      },
      likes: { select: { id: true, userId: true, createdAt: true } },
    },
    orderBy: { createdAt: 'asc' },
  })

  let forumApps = []
  try {
    forumApps = await prisma.forumApplication.findMany({ orderBy: { createdAt: 'asc' } })
  } catch {
    forumApps = []
  }

  const profiles = await prisma.userProfile.findMany({
    select: {
      id: true,
      username: true,
      slug: true,
      title: true,
      description: true,
      avatarUrl: true,
      headerUrl: true,
      createdAt: true,
    },
    orderBy: { id: 'asc' },
  })

  const counts = {
    forumPosts: forumPosts.length,
    libraryPosts: await safeCount(() => prisma.post.count({ where: { kind: 'library' } })),
    mirrorImages: await safeCount(() => prisma.image.count()),
    mirrorClusters: await safeCount(() => prisma.userCluster.count()),
    sandArtifacts: await safeCount(() => prisma.artifact.count()),
    forumApplications: forumApps.length,
    userProfiles: profiles.length,
  }

  const stamp = new Date().toISOString().replace(/[:.]/g, '-')
  const payload = {
    exportedAt: new Date().toISOString(),
    gitTag: 'archive/pre-sand-focus-2026-08-05',
    counts,
    forumPosts,
    forumApplications: forumApps,
    userProfiles: profiles,
  }

  const outFile = path.join(OUT_DIR, `forum-dump-${stamp}.json`)
  fs.writeFileSync(outFile, JSON.stringify(payload, null, 2))

  const readme = `# WVRLD / Ænternet legacy archive (2026-08-05)

## Git code freeze
Tag: \`archive/pre-sand-focus-2026-08-05\`
Checkout that tag to revive Mirror, Interview, /u profiles, etc.

\`\`\`bash
git checkout archive/pre-sand-focus-2026-08-05
\`\`\`

## This dump
- Forum posts (\`Post.kind='forum'\`) + related URL/likes
- Forum applications (if table existed)
- UserProfile roster (shared identity)
- Counts for library/mirror/sand at export time

Mirror image library + embeddings were **not** requested for restore.
Library posts were **not** dumped for restore.
Sand artifacts remain in the live DB.

## Cloudinary
Sand/forum keep folders:
- \`wvrld/sand-posts\`
- \`wvrld/gallery-assets\`
- \`wvrld/zine-assets\`
- \`wvrld/article-assets\`
- \`avatars\`
- \`headers\`

Legacy Mirror captures (\`wvrld/captures\`) were purged from Cloudinary after this dump.
See \`cloudinary-inventory.json\` in this folder.
`

  fs.writeFileSync(path.join(OUT_DIR, 'RESTORE.md'), readme)
  console.log(JSON.stringify({ outFile, counts }, null, 2))
}

main()
  .catch(err => {
    console.error(err)
    process.exit(1)
  })
  .finally(() => prisma.$disconnect())
