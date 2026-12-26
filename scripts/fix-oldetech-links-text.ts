/**
 * One-off heal: every links post created before smart sorting wrote stray
 * prose into `text` (the composer's leftover never became a remark on edit).
 * By construction those posts should carry text '' — the list is the
 * passage — so any non-empty text on a links row is the poster's remark.
 *
 *   npx tsx scripts/fix-oldetech-links-text.ts
 */
import { Prisma, PrismaClient } from '@prisma/client'

const prisma = new PrismaClient()

prisma.quote
  .findMany({
    where: {
      text: { not: '' },
      NOT: { links: { equals: Prisma.DbNull } },
    },
    select: { id: true, text: true, comment: true },
  })
  .then(async rows => {
    for (const row of rows) {
      await prisma.quote.update({
        where: { id: row.id },
        data: {
          text: '',
          comment: row.comment || row.text,
        },
      })
      console.log(`healed quote ${row.id}: text -> comment (${JSON.stringify(row.text.slice(0, 40))})`)
    }
    console.log(`${rows.length} row(s) healed`)
  })
  .finally(() => prisma.$disconnect())
