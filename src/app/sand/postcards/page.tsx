import SandChatFeedPage from '../SandChatFeedPage'

export const dynamic = 'force-dynamic'

export const metadata = {
  title: 'Postcard',
  description: 'Every chat that made a Postcard on Wvrld.',
}

export default function SandPostcardsPage() {
  return (
    <SandChatFeedPage
      types={['postcard']}
      nav="postcards"
      recentLabel="Recent Postcard:"
    />
  )
}
