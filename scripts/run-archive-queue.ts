/**
 * Fill the Pieratt-only suggestion queue (private drafts, not public radio posts).
 *
 *   npx tsx scripts/run-archive-queue.ts
 *   npx tsx scripts/run-archive-queue.ts --grid --count 2
 *   npx tsx scripts/run-archive-queue.ts --count 4
 *   npx tsx scripts/run-archive-queue.ts --reboot
 *   npx tsx scripts/run-archive-queue.ts --target
 */
import { fillArchiveQueue, pendingQueueCount, rebootArchiveQueue } from '../src/lib/archiveQueue'
import { ensureArchiveBotProfiles, type ArchiveSlot } from '../src/lib/archiveBot'

const reboot = process.argv.includes('--reboot')
const target = process.argv.includes('--target')
const grid = process.argv.includes('--grid')
const countArg = process.argv.find(arg => arg.startsWith('--count='))
const countFlag = process.argv.indexOf('--count')
const perHandle = countArg
  ? Number(countArg.slice('--count='.length))
  : countFlag >= 0
    ? Number(process.argv[countFlag + 1])
    : 1

const slot: ArchiveSlot | undefined = grid ? 'grid' : undefined

async function main() {
  const created = await ensureArchiveBotProfiles()
  if (created.length) console.log(JSON.stringify({ created }))
  const results = reboot
    ? await rebootArchiveQueue()
    : await fillArchiveQueue({
        perHandle: Number.isFinite(perHandle) && perHandle > 0 ? perHandle : 1,
        slot,
        upToTarget: target,
      })
  const pending = await pendingQueueCount()
  console.log(JSON.stringify({ pending, reboot, target, slot, results }, null, 2))
}

main()
  .catch(error => {
    console.error(error)
    process.exit(1)
  })
  .finally(async () => {
    const { prisma } = await import('../src/lib/prisma')
    await prisma.$disconnect()
  })
