export const ARTIFACT_EDIT_PROPOSAL_PROVIDER = 'artifact-edit-proposal'

export type ArtifactEditProposalTarget = 'prompt' | 'html'

export type ArtifactEditProposal = {
  version: 1
  target: ArtifactEditProposalTarget
  instruction: string
  /** One or two sentences naming concrete changes — shown on the chat card. */
  summary?: string
  source?: string
  baseRevisionId: string | null
}

export function parseArtifactEditProposal(content: string): ArtifactEditProposal | null {
  try {
    const value = JSON.parse(content) as Partial<ArtifactEditProposal>
    if (value.version !== 1) return null
    if (value.target !== 'prompt' && value.target !== 'html') return null
    if (typeof value.instruction !== 'string' || !value.instruction.trim()) return null
    if (value.source !== undefined && typeof value.source !== 'string') return null
    if (value.summary !== undefined && typeof value.summary !== 'string') return null
    if (value.baseRevisionId !== null && typeof value.baseRevisionId !== 'string') return null
    return {
      version: 1,
      target: value.target,
      instruction: value.instruction.trim(),
      ...(typeof value.summary === 'string' && value.summary.trim()
        ? { summary: value.summary.trim().slice(0, 280) }
        : {}),
      ...(typeof value.source === 'string' ? { source: value.source } : {}),
      baseRevisionId: value.baseRevisionId || null,
    }
  } catch {
    return null
  }
}

export function artifactEditProposalLabel(target: ArtifactEditProposalTarget) {
  return target === 'prompt' ? 'PROMPT revision' : 'HTML revision'
}

/** Compare proposal drafts to the live source after normalizing whitespace. */
export function normalizeEditSource(value: string) {
  return value.replace(/\r\n/g, '\n').replace(/[ \t]+\n/g, '\n').trim()
}

export function editSourcesMatch(a: string, b: string) {
  return normalizeEditSource(a) === normalizeEditSource(b)
}
