/**
 * Kubrick-style scores for Binary ingest. Character :: Set :: Task for
 * the lab's Sims, plus the longform / look / instructions product gates.
 */

import { BINARY_ALL_SIMS, binaryScoreMap } from './binaryLab'
import { CURATED_MODELS, type CuratedModel } from './ai/curatedModels'

const METRIC_KEYS = ['longform', 'look', 'instructions', 'mind', 'soul', 'art'] as const

const SIM_ROOMS: Record<string, string> = {
  jung: 'Jung :: consulting room :: how deeply does this belong in a psyche notebook?',
  leguin: 'Le Guin :: writing desk :: how deeply does this belong with true names and worlds?',
  hofstadter: 'Hofstadter :: strange-loop study :: how deeply does this belong with pattern, self-reference, mind?',
  durant: 'Durant :: history library :: how deeply does this belong with civilization, story, the long view?',
  pg: 'PG :: hacker house :: how deeply does this belong with making, essays, startup-clear thought?',
  wintour: 'Wintour :: Vogue pit :: how deeply does this belong on a fashion/culture moodboard?',
  nigo: 'Nigo :: street studio :: how deeply does this belong with clothes, street, Japanese taste?',
  rams: 'Rams :: Braun workshop :: how deeply does this belong with clean industrial form?',
  flw: 'Wright :: drafting room :: how deeply does this belong with architecture, landscape, built form?',
  muir: 'Muir :: trail :: how deeply does this belong with wilderness, earth, the living world?',
  punk: 'Punk :: basement show :: how deeply does this belong with rupture, DIY, anti-polish?',
}

export type BinaryKubrickResult = {
  metric: Record<string, number>
  psycho: Record<string, number>
  people: string[]
  author: string
  work: string
  text: string
}

function clampScore(value: unknown): number {
  const n = Number(value)
  if (!Number.isFinite(n)) return 0
  if (n <= 0) return 0
  if (n >= 1) return 1
  return Math.round(n * 100) / 100
}

function scoreMap(value: unknown, keys: readonly string[]): Record<string, number> {
  const raw = binaryScoreMap(value)
  const out: Record<string, number> = {}
  for (const key of keys) {
    const n = clampScore(raw[key])
    if (n > 0) out[key] = n
  }
  return out
}

export function parseBinaryKubrick(raw: unknown): BinaryKubrickResult | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null
  const record = raw as Record<string, unknown>
  const metric = scoreMap(record.metric, METRIC_KEYS)
  const psycho = scoreMap(record.psycho, BINARY_ALL_SIMS.map(sim => sim.id))
  if (!Object.keys(metric).length && !Object.keys(psycho).length) return null
  const people = Array.isArray(record.people)
    ? record.people.filter((name): name is string => typeof name === 'string' && name.trim().length > 0)
      .map(name => name.trim().slice(0, 80))
      .slice(0, 8)
    : []
  return {
    metric,
    psycho,
    people,
    author: typeof record.author === 'string' ? record.author.trim().slice(0, 80) : '',
    work: typeof record.work === 'string' ? record.work.trim().slice(0, 120) : '',
    text: typeof record.text === 'string' ? record.text.trim().slice(0, 2000) : '',
  }
}

export function binaryKubrickSystemPrompt(): string {
  const rooms = BINARY_ALL_SIMS.map(sim => `- ${sim.id}: ${SIM_ROOMS[sim.id] || sim.label}`).join('\n')
  return [
    'You are scoring one piece of content for a commonplace-book lab.',
    'The method is Kubrick classification: Character :: Set :: Task. Each Sim is a person in a room. Their reaction depth is the score. Do not use keyword lists. Score from the model\'s own knowledge of that character.',
    'Return JSON only, exactly this shape:',
    '{ "metric": { "longform": 0, "look": 0, "instructions": 0, "mind": 0, "soul": 0, "art": 0 }, "psycho": { "jung": 0, "leguin": 0, "hofstadter": 0, "durant": 0, "pg": 0, "wintour": 0, "nigo": 0, "rams": 0, "flw": 0, "muir": 0, "punk": 0 }, "people": [], "author": "", "work": "", "text": "" }',
    'Every score is 0–1. Most scores should be low. Only a real belonging is ≥0.7.',
    'metric.longform: this is a passage worth reading as writing (tweet essay, quote, thread).',
    'metric.look: this is a still worth looking at (photo, fashion, object, landscape).',
    'metric.instructions: this is a how-to, diagram, or tutorial. Keep this low unless it truly is.',
    'metric.mind / soul / art: ranking only, not a product gate.',
    'psycho scores — one room each:',
    rooms,
    'people: named humans visible in the text or image, not brands.',
    'author / work: only when stated or recognized. Blank beats wrong.',
    'text: a highlight passage if the note or tweet has one, else "".',
    'A tweet with a photo can score both longform and look; pick the stronger product honestly.',
  ].join('\n')
}

export function pickBinaryKubrickModel(): CuratedModel | null {
  const order = ['gpt-4.1-mini', 'claude-haiku-4-5', 'claude-sonnet-4-6']
  for (const id of order) {
    const model = CURATED_MODELS.find(item => item.id === id)
    if (model) return model
  }
  return CURATED_MODELS[0] || null
}

export async function runBinaryKubrick(input: {
  text: string
  imageUrl?: string
  userId: string
}): Promise<BinaryKubrickResult | null> {
  const model = pickBinaryKubrickModel()
  if (!model) return null
  try {
    const { generateAI } = await import('@/lib/ai/gateway')
    const generated = await generateAI({
      provider: model.provider,
      model: model.id,
      responseFormat: 'json',
      capabilities: input.imageUrl ? ['text', 'json', 'vision'] : ['text', 'json'],
      maxOutputTokens: 800,
      timeoutMs: 25_000,
      credential: { userId: input.userId, allowServiceCredential: true },
      messages: [
        { role: 'system', content: binaryKubrickSystemPrompt() },
        {
          role: 'user',
          content: input.text.trim()
            ? `NOTE:\n${input.text.trim().slice(0, 6_000)}`
            : 'NOTE: (picture only)',
          ...(input.imageUrl ? { imageUrls: [input.imageUrl] } : {}),
        },
      ],
    })
    let parsed: unknown = generated.text
    try {
      parsed = JSON.parse(generated.text)
    } catch {
      const match = generated.text.match(/\{[\s\S]*\}/)
      if (!match) return null
      try {
        parsed = JSON.parse(match[0])
      } catch {
        return null
      }
    }
    return parseBinaryKubrick(parsed)
  } catch {
    return null
  }
}
