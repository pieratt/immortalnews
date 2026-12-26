/**
 * Cut existing multi-name QuoteAuthor rows down to their primary creator.
 * "Marcus Aurelius, Ryan Holiday, and Gregory Hays" merges into (or
 * renames to) "Marcus Aurelius"; translators / editors / foreword
 * writers lose their accidental profiles.
 *
 * Dry run by default — prints the plan. Pass --apply to write.
 *   npx tsx scripts/prune-author-credits.ts
 *   npx tsx scripts/prune-author-credits.ts --apply
 */
import { prisma } from '../src/lib/prisma'
import { oldePrimaryCreator, oldeSlugify } from '../src/lib/oldeTechShared'

const APPLY = process.argv.includes('--apply')

async function mergeAuthor(sourceId: number, targetId: number) {
  // Works move to the target author; a slug clash means the same work
  // already exists there — repoint its quotes and drop the duplicate.
  const works = await prisma.quoteWork.findMany({ where: { authorId: sourceId } })
  for (const work of works) {
    const clash = await prisma.quoteWork.findUnique({
      where: { authorId_slug: { authorId: targetId, slug: work.slug } },
    })
    if (clash) {
      await prisma.quote.updateMany({
        where: { workId: work.id },
        data: { workId: clash.id },
      })
      // Backfill anything the surviving row is missing.
      await prisma.quoteWork.update({
        where: { id: clash.id },
        data: {
          ...(clash.kind == null && work.kind != null ? { kind: work.kind } : {}),
          ...(clash.year == null && work.year != null ? { year: work.year } : {}),
          ...(clash.imageUrl == null && work.imageUrl != null
            ? { imageUrl: work.imageUrl }
            : {}),
        },
      })
      await prisma.quoteWork.delete({ where: { id: work.id } })
    } else {
      await prisma.quoteWork.update({
        where: { id: work.id },
        data: { authorId: targetId },
      })
    }
  }

  await prisma.quote.updateMany({
    where: { authorId: sourceId },
    data: { authorId: targetId },
  })

  // Keep the target's imagery; backfill only what it lacks.
  const [source, target] = await Promise.all([
    prisma.quoteAuthor.findUnique({ where: { id: sourceId } }),
    prisma.quoteAuthor.findUnique({ where: { id: targetId } }),
  ])
  if (source && target) {
    await prisma.quoteAuthor.update({
      where: { id: targetId },
      data: {
        ...(target.imageUrl == null && source.imageUrl != null
          ? { imageUrl: source.imageUrl }
          : {}),
        ...(target.headerUrl == null && source.headerUrl != null
          ? { headerUrl: source.headerUrl }
          : {}),
      },
    })
  }

  await prisma.quoteAuthor.delete({ where: { id: sourceId } })
}

async function main() {
  const authors = await prisma.quoteAuthor.findMany({ orderBy: { id: 'asc' } })
  const bySlug = new Map(authors.map(author => [author.slug, author]))

  let renames = 0
  let merges = 0

  for (const author of authors) {
    // Skip rows a prior merge in this run already deleted.
    if (bySlug.get(author.slug)?.id !== author.id) continue

    const primary = oldePrimaryCreator(author.name)
    if (!primary || primary === author.name) continue
    const slug = oldeSlugify(primary)
    if (!slug) continue

    const target = slug === author.slug ? null : bySlug.get(slug)

    if (target) {
      const quotes = await prisma.quote.count({ where: { authorId: author.id } })
      console.log(
        `merge  "${author.name}" (#${author.id}, ${quotes} quotes) → "${target.name}" (#${target.id})`,
      )
      if (APPLY) await mergeAuthor(author.id, target.id)
      bySlug.delete(author.slug)
      merges += 1
    } else {
      console.log(`rename "${author.name}" (#${author.id}) → "${primary}" [${slug}]`)
      if (APPLY) {
        await prisma.quoteAuthor.update({
          where: { id: author.id },
          data: { name: primary, slug },
        })
      }
      bySlug.delete(author.slug)
      bySlug.set(slug, { ...author, name: primary, slug })
      renames += 1
    }
  }

  console.log(
    `${APPLY ? 'applied' : 'dry run (pass --apply to write)'} — ${renames} renames, ${merges} merges, ${authors.length} authors scanned`,
  )
}

main()
  .catch(error => {
    console.error(error)
    process.exitCode = 1
  })
  .finally(() => prisma.$disconnect())
