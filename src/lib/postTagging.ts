import type { Prisma } from '@prisma/client'
import {
  POST_NAV_TAG_CATEGORY,
  POST_NAV_TAGS,
  normalizePostNavTagSlugs,
  type PostNavTagSlug,
} from '@/lib/postNavTags'

type PrismaTx = Prisma.TransactionClient

export async function ensurePostNavTags(tx: PrismaTx) {
  await Promise.all(
    POST_NAV_TAGS.map((tag, index) =>
      tx.tag.upsert({
        where: { slug: tag.slug },
        update: {
          label: tag.label,
          category: POST_NAV_TAG_CATEGORY,
          enabled: true,
          sortOrder: (index + 1) * 10,
        },
        create: {
          slug: tag.slug,
          label: tag.label,
          category: POST_NAV_TAG_CATEGORY,
          enabled: true,
          sortOrder: (index + 1) * 10,
        },
      }),
    ),
  )
}

export async function replacePostNavTags(
  tx: PrismaTx,
  postId: number,
  value: unknown,
): Promise<PostNavTagSlug[]> {
  const slugs = normalizePostNavTagSlugs(value)
  await ensurePostNavTags(tx)
  const tags = await tx.tag.findMany({
    where: { category: POST_NAV_TAG_CATEGORY, slug: { in: slugs } },
    select: { id: true },
  })

  await tx.postTag.deleteMany({
    where: { postId, tag: { category: POST_NAV_TAG_CATEGORY } },
  })

  if (tags.length > 0) {
    await tx.postTag.createMany({
      data: tags.map(tag => ({ postId, tagId: tag.id })),
      skipDuplicates: true,
    })
  }

  return slugs
}
