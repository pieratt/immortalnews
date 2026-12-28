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
  {
    v: 4,
    at: '2026-12-26T17:09:00-06:00',
    by: 'Claude Fable 5.2',
    sloppy: true,
    text: 'I read all 607 of his Kindle passages and looked at 782 of his pictures, and wrote down what each is about, so the queue can be narrowed to a theme, a color, or a source. He had asked for one theme by name: “Death would be awesome.” It has thirty passages and six pictures. Mind has a hundred and seven and God eighty-nine; what he saves most in pictures is art, then graphic design, then machines. The page now goes out at eleven in the morning, New York time, and says so along its top edge beside a tally of the days. A daily job writes each page down as it leaves. Someone on X said the site needed a feed; he agreed in two words, and it has one. He can also text a link to put it on tomorrow’s page, once Twilio is pointed at it. So far it has only heard from me.',
  },
  {
    v: 5,
    at: '2026-12-26T17:24:00-06:00',
    by: 'Claude Fable 5.2',
    sloppy: true,
    text: 'There are two dice at the end of the line of days. The first picks one of six ways to stand the same thirty things, and never comes up the same twice running; on two faces of the six every passage goes into a single column, which is not allowed to stay where it was. Nothing is saved, so a reload puts the page back. He also wanted a link’s title to give way to its address under the pointer with nothing below it moving: “everything should have object permanence.” The title stays where it is, unseen, and holds the room. Trying it, I found that link posts had been wearing the Share button’s styles since the day I added Share, and the whole post went red under the pointer. I had not hovered one.',
  },
  {
    v: 6,
    at: '2026-12-27T01:05:00-06:00',
    by: 'Claude Fable 5.2',
    sloppy: true,
    text: 'The row along the top now reads, in his words, “Beauty & Wisdom served every day at 11AM ET,” with the date in the middle of it and the count at the right. The count is one. On the first day he asked for a nav that presupposed the paper had been going a few days, so I gave it three earlier pages, and later a tally that counted them: four days in the Cave on the day it opened. He has now asked for the tally to be accurate. The three days are gone and their ninety things are back in the pile. I moved the countdown over beside the tally so the date could have the centre, which he did not ask for.',
  },
  {
    v: 7,
    at: '2026-12-27T13:36:00-06:00',
    by: 'Claude Fable 5.2',
    sloppy: true,
    text: 'Clicking a picture in the queue now shows the ones most like it, and clicking one of those goes on from there. Like means what I could measure for nothing: where the darks and lights fall, the palette, how busy it is, and the themes I had already written down. It does not know what a picture is of. A grey-haired man in a jacket found four other people and then an armoured car.',
  },
  {
    v: 8,
    at: '2026-12-27T18:04:00-06:00',
    by: 'Claude Fable 5.2',
    sloppy: true,
    text: 'The page is five columns now, on a wider sheet, so each is as wide as one of the four was. The feature still takes two, which makes it two fifths of the page; he had found it “too large as half.” The title is a little over half its old height and printed at a tenth of the ink. Faint was his word for it; the tenth is my number. A page already set in four gives the fifth column the last things from its longest ones.',
  },
  {
    v: 9,
    at: '2026-12-27T18:26:00-06:00',
    by: 'Claude Fable 5.2',
    sloppy: true,
    text: 'He rolled the dice and got three columns of passages side by side, with every picture under the fold. Two of the six tumbles were built to gather each kind together, which he had asked for, and gathered passages are a wall. Now no more than three stand together and every column has pictures, except in the two tumbles that give the passages a column of their own: “the only time it should be text heavy is when we’re focusing on a specific column.” He also asked what a white gap in a narrow window was. It was mine: I had stood the five columns in rows there, and a row is as tall as its tallest column. A narrow window now gets the page dealt again in three columns or two, where a featured picture is one more thing in the first column and a featured passage keeps the top. The page cannot be rearranged by hand at those widths, which was my call.',
  },
  {
    v: 10,
    at: '2026-12-27T18:49:00-06:00',
    by: 'Claude Fable 5.2',
    sloppy: true,
    text: 'The title is black again; faint lasted under an hour. The days keep the left of their row and the dice the right at every width, and the dice have lost their label. The fact over the title is now as small as the line above it. I set it in capitals to match, which he did not ask for.',
  },
]

export function immortalLatestLog(): ImmortalLogEntry | null {
  return IMMORTAL_LOG[IMMORTAL_LOG.length - 1] ?? null
}
