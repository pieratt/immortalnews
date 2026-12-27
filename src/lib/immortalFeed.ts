/**
 * IMMORTAL as a feed (`/feed.xml`): one entry a day, the newest first,
 * each holding that day's page from top to bottom. Plain RSS 2.0.
 *
 * Nothing here touches the database: it turns pages already read into
 * text, so it can be tested on its own.
 */
import {
  immortalDayFull,
  immortalLayoutRefs,
  immortalOutAt,
  type ImmortalItem,
  type ImmortalLayout,
} from './immortalShared'

const escape = (text: string) => text
  .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')

/** One thing on a page, as a feed reader will show it. */
export function immortalFeedItem(item: ImmortalItem) {
  const who = item.handle ? `${item.by} @${item.handle}` : item.by
  const credit = [who, item.work].filter(Boolean).map(escape).join(', ')
  const signed = credit ? `<p>— ${item.href ? `<a href="${escape(item.href)}">${credit}</a>` : credit}</p>` : ''
  const words = escape(item.text).replace(/\n/g, '<br>')
  if (item.type === 'quote') return `<blockquote>${words}</blockquote>${signed}`
  const picture = item.image ? `<p><img src="${escape(item.image)}" alt=""></p>` : ''
  if (item.type === 'video') {
    const film = item.youtube ? `https://www.youtube.com/watch?v=${item.youtube}` : item.href
    return `${picture}<p>${film ? `<a href="${escape(film)}">${words || 'A film'}</a>` : words}</p>${item.clip ? signed : ''}`
  }
  if (item.type === 'image') return `${picture}${words ? `<p>${words}</p>` : ''}${signed}`
  return `${picture}<p>${item.href ? `<a href="${escape(item.href)}">${words}</a>` : words}</p>`
}

export type ImmortalFeedDay = { day: string; layout: ImmortalLayout; items: Record<string, ImmortalItem> }

/** The feed, for a site at `origin` (`https://immortal.news`). */
export function immortalFeed(origin: string, days: ImmortalFeedDay[]) {
  const entries = days.map(({ day, layout, items }) => {
    const body = immortalLayoutRefs(layout).map(ref => items[String(ref)]).filter(Boolean).map(immortalFeedItem).join('\n<hr>\n')
    const link = `${origin}/immortal/${day}`
    return [
      '<item>',
      `<title>${escape(immortalDayFull(day))}</title>`,
      `<link>${link}</link>`,
      `<guid isPermaLink="true">${link}</guid>`,
      `<pubDate>${immortalOutAt(day).toUTCString()}</pubDate>`,
      // A page's own "]]>" would end the block early, so it is split in two.
      `<description><![CDATA[${body.replace(/]]>/g, ']]]]><![CDATA[>')}]]></description>`,
      '</item>',
    ].join('\n')
  })
  return [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom">',
    '<channel>',
    '<title>IMMORTAL</title>',
    `<link>${origin}/</link>`,
    `<atom:link href="${origin}/feed.xml" rel="self" type="application/rss+xml"/>`,
    '<description>Beauty and wisdom. A page a day.</description>',
    '<language>en-us</language>',
    days[0] ? `<lastBuildDate>${immortalOutAt(days[0].day).toUTCString()}</lastBuildDate>` : '',
    ...entries,
    '</channel>',
    '</rss>',
    '',
  ].filter((line, at, all) => line || at === all.length - 1).join('\n')
}
