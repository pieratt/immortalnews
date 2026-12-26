import Link from 'next/link'
import {
  artifactEditProposalLabel,
  parseArtifactEditProposal,
} from '@/lib/artifactEditProposal'

export default function ArtifactEditProposalCard({
  content,
  href,
}: {
  content: string
  href: string
}) {
  const proposal = parseArtifactEditProposal(content)
  if (!proposal) return <p>Revision proposal unavailable.</p>

  return (
    <Link className="artifact-edit-proposal-card" href={href}>
      <span className="artifact-edit-proposal-kind">
        {proposal.target === 'prompt' ? 'PROMPT.md' : 'INDEX.html'}
      </span>
      <strong>{artifactEditProposalLabel(proposal.target)}</strong>
      {proposal.summary ? (
        <span className="artifact-edit-proposal-summary">{proposal.summary}</span>
      ) : (
        <span className="artifact-edit-proposal-instruction">{proposal.instruction}</span>
      )}
      {proposal.summary ? (
        <span className="artifact-edit-proposal-asked">Asked: {proposal.instruction}</span>
      ) : null}
      <span className="artifact-edit-proposal-open">Open revised code →</span>
    </Link>
  )
}
