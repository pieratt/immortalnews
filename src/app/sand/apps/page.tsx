import SandChatFeedPage from '../SandChatFeedPage'

export const dynamic = 'force-dynamic'

export const metadata = {
  title: 'Sandboxes',
  description: 'Every chat that made a Sandbox on Wvrld.',
}

export default function SandAppsPage() {
  return (
    <SandChatFeedPage
      types={['blank']}
      nav="apps"
      recentLabel="Recent Sandboxes:"
    />
  )
}
