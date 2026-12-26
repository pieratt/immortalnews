import SandChatFeedPage from '../SandChatFeedPage'

export const dynamic = 'force-dynamic'

export const metadata = {
  title: 'Player',
  description: 'Every chat that made a Player on Wvrld.',
}

export default function SandCollectionsPage() {
  return (
    <SandChatFeedPage
      types={['page', 'zine']}
      nav="collections"
      recentLabel="Recent Player:"
    />
  )
}
