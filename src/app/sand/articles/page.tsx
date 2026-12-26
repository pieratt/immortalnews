import SandChatFeedPage from '../SandChatFeedPage'

export const dynamic = 'force-dynamic'

export const metadata = {
  title: 'Primer',
  description: 'Every chat that made a Primer on Wvrld.',
}

export default function SandArticlesPage() {
  return (
    <SandChatFeedPage
      types={['research']}
      nav="articles"
      recentLabel="Recent Primers:"
    />
  )
}
