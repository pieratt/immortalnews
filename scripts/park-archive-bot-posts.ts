/**
 * Park the radios' live posts into the private queue
 * so they start empty and Pieratt can approve or delete them.
 * so the radios start empty and Pieratt can approve or delete them.
 *
 *   npx tsx scripts/park-archive-bot-posts.ts
 */
import { parkArchiveBotPostsInQueue, pendingQueueCount } from '../src/lib/archiveQueue'

parkArchiveBotPostsInQueue()
  .then(async results => {
    const pending = await pendingQueueCount()
    console.log(JSON.stringify({ parked: results, pending }, null, 2))
  })
  .catch(error => {
    console.error(error)
    process.exit(1)
  })
  .finally(async () => {
    const { prisma } = await import('../src/lib/prisma')
    await prisma.$disconnect()
  })
