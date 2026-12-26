import { loadSandActivityFeed } from '@/lib/sandActivity'
import ActivityFeed from '../ActivityFeed'
import SandSiteChatsNav from '../SandSiteChatsNav'
import '../sand.css'

export const dynamic = 'force-dynamic'

export const metadata = {
  title: 'Activity',
  description: 'Everyone posting, replying, and summoning twins on Wvrld.',
}

/** Site-wide activity table. */
export default async function SandActivityPage() {
  const rows = await loadSandActivityFeed({ take: 100 })

  return (
    <main className="public-thing-shell chat-only is-nav-collapsed">
      <aside className="public-thing-projects">
        <div className="sand-projects-scroll">
          <SandSiteChatsNav active="activity" />
        </div>
      </aside>

      <section className="public-chat-stage sand-front-stage" data-theme="front">
        <div className="public-chat-page sand-site-page">
          <header className="sand-site-page-head">
            <h1>Activity</h1>
            <p>Posts, replies, and twin summons across Wvrld.</p>
          </header>
          <ActivityFeed rows={rows} />
        </div>
      </section>
    </main>
  )
}
