import SandChatFeedPage from './SandChatFeedPage'

export const dynamic = 'force-dynamic'

export const metadata = {
  title: {
    absolute: 'wwwish you were here',
  },
  description: 'A running conversation of everything being made on wwwish you were here.',
}

/**
 * Sand front page — every maker's conversations collated into one running
 * feed: their call on the right, the AI on the left, iMessage style.
 */
export default function SandFrontPage() {
  return <SandChatFeedPage />
}
