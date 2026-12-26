import type { ArtifactEditProposalTarget } from './artifactEditProposal'

export type SandEditProposalTarget = ArtifactEditProposalTarget

export type SandEditIntent = {
  target: ArtifactEditProposalTarget
}

/** Surgical edits to an existing Prompt/HTML source. */
const EDIT_VERB =
  /\b(?:update|change|edit|rewrite|revise|improve|fix|tweak|adjust|refactor|restyle|redesign|replace|remove|add)\b/i

/** Author / ship a Prompt or HTML revision as a reviewable object. */
const AUTHOR_VERB =
  /\b(?:build|create|publish|make|write|draft|generate|craft|spin\s*up|produce|author)\b/i

const PROMPT_TARGET = /\b(?:prompt\.md|prompts?|instructions?|recipe)\b/i
const HTML_TARGET = /\b(?:html|index\.html|markup|css|stylesheet|javascript|code|dom)\b/i

/**
 * Detect explicit requests to author a Prompt/HTML revision on an existing
 * object. Ambiguous "update this" requests keep using the normal rebuild flow.
 */
export function detectSandEditIntent(
  prompt: string,
  options?: { hasObject?: boolean },
): SandEditIntent | null {
  const text = prompt.replace(/\s+/g, ' ').trim()
  if (!text || !options?.hasObject) return null
  if (!EDIT_VERB.test(text) && !AUTHOR_VERB.test(text)) return null

  const promptMatch = PROMPT_TARGET.exec(text)
  const htmlMatch = HTML_TARGET.exec(text)
  if (!promptMatch && !htmlMatch) return null

  // "make a Primer / gallery" is object creation — those words are not Prompt.md.
  // Only treat "prompt" / "prompt.md" / instructions / recipe as the X-ray target.
  if (promptMatch && htmlMatch) {
    return { target: (promptMatch.index || 0) <= (htmlMatch.index || 0) ? 'prompt' : 'html' }
  }
  return { target: promptMatch ? 'prompt' : 'html' }
}
