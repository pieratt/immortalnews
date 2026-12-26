'use client'

import { ForumFrame } from '../ForumBoard'
import { useMarkChangesSeen } from '../forumChanges'
import { FORUM_CHANGELOG, forumChangeDay } from '@/lib/forumChangelog'

/** What has changed here, a day at a time, newest first. */
export default function ForumChangelogPage() {
  useMarkChangesSeen()
  return (
    <ForumFrame>
      <div className="forum-page-head">
        <h1>Changelog</h1>
      </div>
      <div className="forum-changes">
        {FORUM_CHANGELOG.map(change => (
          <section key={change.date} className="forum-changes-day">
            <h2>
              <time dateTime={change.date}>{forumChangeDay(change.date)}</time>
            </h2>
            <ul className="forum-md-list">
              {change.items.map(item => <li key={item}>{item}</li>)}
            </ul>
          </section>
        ))}
      </div>
    </ForumFrame>
  )
}
