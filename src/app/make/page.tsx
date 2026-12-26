import ArtifactStudio from './ArtifactStudio'
import './studio.css'

export const metadata = {
  title: 'Make a thing',
  description: 'Make and publish small things with AI.',
}

export default async function MakePage({
  searchParams,
}: {
  searchParams: Promise<{ thing?: string; chat?: string; prompt?: string }>
}) {
  const { thing, chat, prompt } = await searchParams
  return (
    <ArtifactStudio
      initialArtifactId={thing}
      initialChatOpen={chat === '1'}
      initialPrompt={prompt || ''}
    />
  )
}
