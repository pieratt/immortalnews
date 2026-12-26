/**
 * Fill a Potluck from posts whose addresses are already known, with no
 * call to the X API: each post is read from X's public embed endpoint.
 * For trying the page out, and for threads older than the search reaches.
 *
 *   NODE_OPTIONS=--conditions=react-server npx tsx --env-file=.env --env-file=.env.local \
 *     scripts/potluck-fixture.ts --member pieratt \
 *     https://x.com/pieratt/status/123 https://x.com/someone/status/456 …
 *
 * The first address is the post the thread hangs from; the rest are
 * answers. `--slug abc` refills a potluck that exists; without it a new
 * potluck is made for `--member`, of the kind `--kind` names (books if
 * none). The embed endpoint cuts long posts short.
 */
import { prisma } from '../src/lib/prisma'
import { createPotluck, fillPotluck, loadPotluck, readPotluckPosts } from '../src/lib/potluck'
import { isPotluckKind, xPostIdFromUrl, type PotluckKind } from '../src/lib/potluckShared'
import { xEmbedPost, type XPost } from '../src/lib/potluckX'

async function embedPost(id: string): Promise<XPost> {
  const post = await xEmbedPost(id)
  if (!post) throw new Error(`post ${id}: the embed endpoint would not give it`)
  return post
}

function flag(name: string) {
  const at = process.argv.indexOf(`--${name}`)
  return at >= 0 ? process.argv[at + 1] : undefined
}

async function main() {
  const ids = process.argv.slice(2).map(arg => xPostIdFromUrl(arg)).filter((id): id is string => Boolean(id))
  if (!ids.length) throw new Error('Give the address of the first post, then of each answer.')
  const slug = flag('slug')
  const member = flag('member')

  let potluck = slug ? await prisma.potluck.findUnique({ where: { slug } }) : null
  if (slug && !potluck) throw new Error(`No potluck at ${slug}.`)
  if (!potluck) {
    if (!member) throw new Error('Say whose potluck it is with --member, or which potluck with --slug.')
    const profile = await prisma.userProfile.findFirst({ where: { OR: [{ slug: member }, { username: member }] } })
    if (!profile) throw new Error(`No member named ${member}.`)
    potluck = await createPotluck(profile.userId, isPotluckKind(flag('kind')) ? flag('kind') as PotluckKind : 'books')
  }

  const [root, ...replies] = await Promise.all(ids.map(embedPost))
  await fillPotluck(potluck.id, root, replies)
  console.log(`Filled /potluck/${potluck.slug}: 1 post and ${replies.length} answers. Reading…`)

  for (let rounds = 0; rounds < 20; rounds++) {
    await readPotluckPosts(potluck.id)
    const now = await loadPotluck(potluck.slug)
    const unread = now!.posts.filter(post => post.items === null).length
    console.log(`  ${now!.posts.length - unread} of ${now!.posts.length} read`)
    if (!unread) break
  }

  const done = await loadPotluck(potluck.slug)
  for (const post of done!.posts.sort((a, b) => a.postedAt.getTime() - b.postedAt.getTime())) {
    const items = (post.items ?? []) as { title: string; creator: string; cover: string | null; quote: string }[]
    console.log(`@${post.handle}: ${items.map(item => `${item.title} / ${item.creator}${item.cover ? '' : ' (no cover)'} «${item.quote}»`).join('; ') || '—'}`)
  }
}

main()
  .catch(error => {
    console.error(error instanceof Error ? error.message : error)
    process.exitCode = 1
  })
  .finally(() => prisma.$disconnect())
