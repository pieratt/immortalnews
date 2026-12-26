import { loadEnvConfig } from '@next/env'
import {
  USER_STYLE_PROMPTS,
  DEFAULT_AESTHETIC,
} from '../src/lib/makerAesthetic'
import { interpretPersonalityPromptWithAI } from '../src/lib/makerPersonalityAI'

loadEnvConfig(process.cwd())

void (async () => {
  const { prisma } = await import('../src/lib/prisma')
  const makers = await prisma.userProfile.findMany({
    where: {
      artifacts: {
        some: {
          visibility: 'public',
          publishedRevisionId: { not: null },
          slug: { startsWith: 'from-post-' },
        },
      },
    },
    select: { id: true, username: true, slug: true, makerAesthetic: true },
  })

  let updated = 0
  for (const maker of makers) {
    const handle = maker.slug || maker.username
    const prompt = USER_STYLE_PROMPTS[handle.toLowerCase()]
      || `Give @${handle} a distinctive personal homepage based on their name. Keep it readable, specific, and unlike the other profiles.`
    // Dogfood the same interpreter used by the public Profile settings chat.
    const { aesthetic } = await interpretPersonalityPromptWithAI(
      prompt,
      DEFAULT_AESTHETIC,
    )
    await prisma.userProfile.update({
      where: { id: maker.id },
      data: { makerAesthetic: aesthetic },
    })
    updated += 1
    console.log(`@${handle}`, aesthetic.theme, aesthetic.stylePrompt, aesthetic.accent)
  }
  console.log(JSON.stringify({ makers: makers.length, updated }))
  await prisma.$disconnect()
})()
