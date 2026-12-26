/**
 * Run archive radios once.
 *
 *   npx tsx scripts/run-archive-bots.ts
 *   npx tsx scripts/run-archive-bots.ts --seed
 */
import { runArchiveBots } from '../src/lib/archiveBot'

const seed = process.argv.includes('--seed')

runArchiveBots({ seed })
  .then(results => {
    console.log(JSON.stringify({ seed, results }, null, 2))
  })
  .catch(error => {
    console.error(error)
    process.exit(1)
  })
  .finally(async () => {
    const { prisma } = await import('../src/lib/prisma')
    await prisma.$disconnect()
  })
