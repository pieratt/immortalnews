import SandChatFeedPage from '../SandChatFeedPage'

export const dynamic = 'force-dynamic'

export const metadata = {
  title: 'Moodboards',
  description: 'Every chat that made a Moodboard on Wvrld.',
}

export default function SandGalleriesPage() {
  return (
    <SandChatFeedPage
      types={['gallery']}
      nav="galleries"
      recentLabel="Recent Moodboards:"
    />
  )
}
