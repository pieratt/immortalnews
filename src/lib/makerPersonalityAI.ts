import { generateAI } from '@/lib/ai/gateway'
import { AIGatewayError } from '@/lib/ai/types'
import { prisma } from '@/lib/prisma'
import {
  normalizeAesthetic,
  type MakerAesthetic,
} from '@/lib/makerAesthetic'

/**
 * Personality notes used to restyle each maker's page chrome. Wvrld chrome is
 * now global — keep the conversation, freeze visual tokens, and only refresh
 * the stored stylePrompt / chat history.
 */
export async function interpretPersonalityPromptWithAI(
  prompt: string,
  current: MakerAesthetic,
  userId?: string,
): Promise<{ aesthetic: MakerAesthetic; reply: string }> {
  const cleaned = prompt.trim().slice(0, 500)
  const reply = await personalityNoteReply(cleaned, userId).catch(() => (
    'Noted. Wvrld page chrome is shared for everyone — this stays as a personality note for your AI.'
  ))

  const aesthetic = normalizeAesthetic({
    ...current,
    stylePrompt: cleaned,
    vibe: cleaned,
    personalityChat: [
      ...(current.personalityChat || []),
      { role: 'user' as const, content: cleaned },
      { role: 'assistant' as const, content: reply },
    ].slice(-12),
  })

  return { aesthetic, reply }
}

async function personalityNoteReply(prompt: string, userId?: string) {
  if (!userId) {
    return 'Noted. Wvrld page chrome is shared for everyone — this stays as a personality note for your AI.'
  }

  try {
    const preference = await prisma.aIProviderPreference.findUnique({ where: { userId } })
    const provider = preference?.provider === 'anthropic' ? 'anthropic' : 'openai'
    const model = preference?.model || (provider === 'anthropic' ? 'claude-sonnet-4-6' : 'gpt-4.1-mini')
    const completion = await generateAI({
      provider,
      model,
      responseFormat: 'text',
      capabilities: ['text'],
      maxOutputTokens: 120,
      credential: { userId },
      messages: [
        {
          role: 'system',
          content: `You acknowledge a short personality note for a Wvrld profile AI.
Wvrld page chrome/stylesheets are global and cannot be customized per user.
Objects (generated HTML) can still be styled however the maker asks.
Reply in one short natural sentence. Do not mention JSON, themes, anchors, or CSS.`,
        },
        { role: 'user', content: prompt },
      ],
      timeoutMs: 10_000,
    })
    const text = completion.text?.trim().slice(0, 280)
    return text || 'Noted. Wvrld page chrome is shared for everyone — this stays as a personality note for your AI.'
  } catch (error) {
    if (error instanceof AIGatewayError && error.code === 'insufficient_balance') {
      return 'Noted. Wvrld page chrome is shared for everyone — this stays as a personality note for your AI.'
    }
    throw error
  }
}
