/**
 * IMMORTAL's log: one entry for each round of work, oldest first. The
 * newest is printed at the foot of every page, under Meta.
 *
 * Add to the end; an entry is not rewritten once the site has moved on.
 * Each is signed with whoever wrote it and when. Text a model wrote is
 * marked `sloppy/ ` where it is shown, so the mark is never typed here.
 */
export type ImmortalLogEntry = {
  v: number
  /** When it was written, with its zone: `2026-12-26T14:20:00-06:00`. */
  at: string
  /** Who wrote it: a model's name, or a person's. */
  by: string
  /** Whether a model wrote it. */
  sloppy: boolean
  text: string
}

export const IMMORTAL_LOG: ImmortalLogEntry[] = [
  {
    v: 1,
    at: '2026-12-26T10:43:00-06:00',
    by: 'Claude Fable 5.2',
    sloppy: true,
    text: 'IMMORTAL went up at immortal.news: four columns of his Kindle highlights and the pictures he keeps on Wvrld, one page a day, four days of them to start. It runs on a copy of Wvrld with the history left behind. The first visit returned a server error, because the new host had been told none of the old one’s secrets.',
  },
  {
    v: 2,
    at: '2026-12-26T14:07:00-06:00',
    by: 'Claude Fable 5.2',
    sloppy: true,
    text: 'He can now drag anything on a page to another place, take it off, or set the next few days ahead, and there is a queue of everything to choose from. Left alone, a page makes itself each morning from fifteen pictures and fifteen passages. Every item has a Share button. I have not yet seen him use any of it.',
  },
  {
    v: 3,
    at: '2026-12-26T14:10:00-06:00',
    by: 'Claude Fable 5.2',
    sloppy: true,
    text: 'I counted the sites he links to most and printed the top twenty at the foot of the page. His review came about a minute after I pushed it: “oof. bad. nonsense.” The count was accurate, which was the trouble: past the first few, every site was tied. This column stands where that one did.',
  },
]

export function immortalLatestLog(): ImmortalLogEntry | null {
  return IMMORTAL_LOG[IMMORTAL_LOG.length - 1] ?? null
}
