import type { ArtifactPostType } from '@/lib/artifactTypes'

/**
 * The short, opinionated model menu. Client-safe (no node imports) — the
 * composer renders it directly and the generation routes validate against it.
 * Both providers always appear in the menu; entries whose provider has no
 * stored API key render locked until the key is added in settings.
 */
export type CuratedModelProvider = 'anthropic' | 'openai'

export type CuratedModel = {
  id: string
  provider: CuratedModelProvider
  /** Display name, chat-app style: "Fable", "Sol", "Mini". */
  name: string
  /** Vendor family shown dimly beside the name. */
  vendor: string
  /** One-line guidance shown in the menu. */
  note: string
  tier: 'flagship' | 'everyday'
}

/**
 * IDs must be real provider API model strings — Sand BYOK calls OpenAI /
 * Anthropic directly. Display names (Fable / Sol) stay friendly in the menu.
 */
export const CURATED_MODELS: readonly CuratedModel[] = [
  { id: 'claude-opus-4-6', provider: 'anthropic', name: 'Fable', vendor: 'Claude', note: 'Best design and research', tier: 'flagship' },
  { id: 'gpt-4.1', provider: 'openai', name: 'Sol', vendor: 'GPT', note: 'Best design and research', tier: 'flagship' },
  { id: 'claude-sonnet-4-6', provider: 'anthropic', name: 'Sonnet', vendor: 'Claude', note: 'Balanced quality and speed', tier: 'everyday' },
  { id: 'gpt-4.1-mini', provider: 'openai', name: 'Mini', vendor: 'GPT', note: 'Fast, low cost', tier: 'everyday' },
  { id: 'claude-haiku-4-5', provider: 'anthropic', name: 'Haiku', vendor: 'Claude', note: 'Fastest, lowest cost', tier: 'everyday' },
]

/** Older menu / preference ids → current curated API models. */
const CURATED_MODEL_ALIASES: Record<string, string> = {
  'claude-fable-5': 'claude-opus-4-6',
  'gpt-5.6-sol': 'gpt-4.1',
}

export function resolveCuratedModelId(model: string): string {
  return CURATED_MODEL_ALIASES[model] || model
}

export function findCuratedModel(provider: string, model: string): CuratedModel | null {
  const resolved = resolveCuratedModelId(model)
  return CURATED_MODELS.find(item => item.provider === provider && item.id === resolved) || null
}

/** Object types that always default to a flagship model (never Mini/Haiku). */
export const FLAGSHIP_TYPES: ReadonlySet<ArtifactPostType> = new Set([
  'page',
  'scroll',
  'postcard',
  'research',
  'gallery',
  'zine',
  'blank',
])

/**
 * The preset carries the model assumption:
 * - Surf (page / legacy zine) → Sol, then Fable
 * - Primer / Moodboard / Sandbox / other objects → Fable, then Sol
 * - Plain chat (text) only → Mini, then Haiku
 * With no keys at all the notional default still renders — locked — so the
 * menu teaches what's there.
 */
export function defaultCuratedModel(
  postType: ArtifactPostType,
  unlockedProviders: readonly CuratedModelProvider[],
): CuratedModel {
  const preferredIds = postType === 'text'
    ? ['gpt-4.1-mini', 'claude-haiku-4-5']
    : postType === 'page' || postType === 'zine' || postType === 'scroll' || postType === 'postcard'
      ? ['gpt-4.1', 'claude-opus-4-6']
      : ['claude-opus-4-6', 'gpt-4.1']
  const candidates = preferredIds
    .map(id => CURATED_MODELS.find(item => item.id === id)!)
  return candidates.find(item => unlockedProviders.includes(item.provider)) || candidates[0]
}
