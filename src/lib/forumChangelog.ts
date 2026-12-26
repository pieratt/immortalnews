/**
 * What has changed on Exploders Club, newest first, in members' words.
 * Add a day at the top whenever something they would notice ships. The nav shows a dot
 * until a member has opened the changelog since the newest day here.
 */
export type ForumChange = {
  /** The day it went live, YYYY-MM-DD. */
  date: string
  items: string[]
}

export const FORUM_CHANGELOG: ForumChange[] = [
  {
    date: '2026-12-18',
    items: [
      'Type @ in a post or reply and pick a member from the list to fill in their name.',
      'Names in posts are blue instead of bold.',
      'Highlight some words in a post, then press Reply, to quote just those words.',
    ],
  },
  {
    date: '2026-12-17',
    items: [
      'This changelog, with a dot next to it in the nav when there is something new.',
      'Highlight some words in a chat line, then press reply, to quote just those words.',
      'Pictures are never cropped any more. In posts, in the chatroom and on the front page they are only made smaller, so you see all of each one.',
      'Chat lines can be replied to. The line you are answering shows above yours: click it to jump back to it.',
      'The emoji and reply row in the chat sits above a line instead of over its words.',
      'The last post column on the front page lines up in Safari.',
    ],
  },
  {
    date: '2026-12-15',
    items: [
      'Announcements: flag a post as one for a day, a week or a month, and its title shows inverted on the front page until then.',
      'Points: give a post +1. Your total shows next to Profile.',
      'Drag the edge of the chat pane to make it wider or narrower.',
      'The chat stays at its latest line, opens on its own only on the front page, and closes with the → arrow.',
    ],
  },
  {
    date: '2026-12-14',
    items: [
      'A chatroom, in a pane on the right of every page.',
      'Edit or delete your own chat lines. A deleted line leaves nothing behind.',
      'Emoji reactions, link embeds and picture thumbnails in the chat.',
    ],
  },
  {
    date: '2026-12-13',
    items: [
      'Reactions replace the heart: put any emoji under a post, with counts and who put them there. Bomb, ponder, heart and pray are always to hand, and the face opens the full picker.',
      'Each thread’s latest picture shows at the end of its row on the front page.',
      'New type: headlines in Favorit Extended, posts in Favorit, and Broadsheet’s spacing brought into the main look.',
    ],
  },
  {
    date: '2026-12-12',
    items: [
      'Links in posts turn into tweets, videos and page cards. Paste a link on the new post page to start a post from it.',
      'Skins have a workshop, where whoever made one says what should change and sees it happen.',
    ],
  },
  {
    date: '2026-12-11',
    items: [
      'A dot on threads with something new since you last looked, view counts, and who was last around.',
      'The nav tells you when someone answers your posts.',
      'Write @name to link to a member’s page.',
      'A Members page: everyone, their website, a line about them, and when they were last here.',
      'Several pictures in one post sit side by side.',
      'Spoilers: hide words or pictures behind a box until someone presses it.',
      'Every member has two invitations. An invitation can be anonymous, and you can see who invited whom.',
      'Skins, starting with Broadsheet, made from a brief by @whereskap.',
      'New posts have a Title field of their own, and Settings a page of its own.',
    ],
  },
  {
    date: '2026-12-09',
    items: ['Reading and posting on a phone got comfortable.'],
  },
  {
    date: '2026-12-08',
    items: [
      'A new post shows on the board the moment it is made.',
      'Click a picture in a post to see it full size.',
      'Links to the forum introduce themselves as Exploders Club, with the bomb.',
      'Favorites is no longer a topic.',
    ],
  },
  {
    date: '2026-12-07',
    items: ['Delete your own posts, and sign in with your name.'],
  },
  {
    date: '2026-12-05',
    items: ['The bomb: pick it up and throw it, into a court of its own.'],
  },
  {
    date: '2026-12-04',
    items: [
      'The forum moved to exploders.club and became Exploders Club. Old fffforum links still land.',
      'Invite people with a short link.',
      'A dash at the start of a line makes a list, and editing a post has the same tools as replying.',
    ],
  },
]

export const FORUM_CHANGES_LATEST = FORUM_CHANGELOG[0].date

/** The day as the changelog prints it: Dec 17, 2026. */
export function forumChangeDay(date: string): string {
  const [year, month, day] = date.split('-').map(Number)
  return new Date(Date.UTC(year, month - 1, day)).toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    timeZone: 'UTC',
  })
}

/** Whether there is a day newer than the last one this member saw. Never seen counts as news. */
export function forumChangesNews(seen: string | null, latest = FORUM_CHANGES_LATEST): boolean {
  return !seen || seen < latest
}
