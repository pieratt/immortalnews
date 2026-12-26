import { prisma } from '../src/lib/prisma'

async function main() {
  const jobs = await prisma.embedJob.findMany({
    orderBy: { heartbeatAt: 'desc' },
    take: 5,
  })
  console.log('=== EmbedJob rows ===')
  for (const j of jobs) {
    console.log(JSON.stringify({
      ...j,
      heartbeatAgo: ((Date.now() - j.heartbeatAt.getTime()) / 1000).toFixed(1) + 's',
    }, null, 2))
  }

  console.log('\n=== Image counts per user ===')
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const rows = await prisma.$queryRawUnsafe<any[]>(`
    SELECT
      "userId",
      COUNT(*)::int                                     AS total,
      COUNT("embeddedAt")::int                          AS tried,
      SUM(CASE WHEN array_length("embedding",1) > 0 THEN 1 ELSE 0 END)::int AS usable,
      SUM(CASE WHEN "embeddedAt" IS NOT NULL AND (array_length("embedding",1) IS NULL OR array_length("embedding",1) = 0) THEN 1 ELSE 0 END)::int AS empty_marked,
      SUM(CASE WHEN "embeddedAt" IS NULL THEN 1 ELSE 0 END)::int AS pending
    FROM "Image"
    GROUP BY "userId"
    ORDER BY total DESC
  `)
  console.log(JSON.stringify(rows, null, 2))

  await prisma.$disconnect()
}
main().catch(e => { console.error(e); process.exit(1) })
