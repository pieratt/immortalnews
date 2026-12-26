import SandChatFeedPage from '../SandChatFeedPage'

export const dynamic = 'force-dynamic'

export const metadata = {
  title: 'Scroll',
  description: 'Every chat that made a Scroll on Wvrld.',
}

export default function SandScrollsPage() {
  return (
    <SandChatFeedPage
      types={['scroll']}
      nav="scrolls"
      recentLabel="Recent Scroll:"
    />
  )
}
