/**
 * The line the page opens with: something in the arts that happened on
 * this date. A stopgap while the idea is tried: a couple of weeks'
 * worth, written from memory and not checked against a source. A date
 * with no line here shows the date alone.
 *
 * Keyed by month and day (`12-26`). Each reads on from "On this date in {year}, ".
 */
export const IMMORTAL_ON_THIS_DATE: Record<string, { year: number; text: string }> = {
  '12-20': { year: 1946, text: 'Frank Capra’s It’s a Wonderful Life had its premiere in New York.' },
  '12-21': { year: 1937, text: 'Walt Disney’s Snow White and the Seven Dwarfs premiered in Los Angeles.' },
  '12-22': { year: 1808, text: 'Beethoven premiered his Fifth and Sixth Symphonies in a single concert in Vienna.' },
  '12-23': { year: 1888, text: 'Vincent van Gogh cut off part of his ear in Arles, after a quarrel with Paul Gauguin.' },
  '12-24': { year: 1818, text: '“Silent Night” was sung for the first time, in a church in Oberndorf, Austria.' },
  '12-25': { year: 1734, text: 'the first part of Bach’s Christmas Oratorio was first performed, in Leipzig.' },
  '12-26': { year: 1606, text: 'Shakespeare’s King Lear was played before King James at Whitehall, its first recorded performance.' },
  '12-27': { year: 1904, text: 'J. M. Barrie’s Peter Pan opened at the Duke of York’s Theatre in London.' },
  '12-28': { year: 1895, text: 'the Lumière brothers held their first paid public film screening, at the Grand Café in Paris.' },
  '12-29': { year: 1916, text: 'James Joyce’s A Portrait of the Artist as a Young Man was published in New York.' },
  '12-30': { year: 1865, text: 'Rudyard Kipling was born in Bombay.' },
  '12-31': { year: 1869, text: 'Henri Matisse was born in Le Cateau-Cambrésis, in the north of France.' },
  '01-01': { year: 1919, text: 'J. D. Salinger was born in New York.' },
}

/** The line for a day (`2026-12-26`), or null where there is none. */
export function immortalOnThisDate(day: string): string | null {
  const fact = IMMORTAL_ON_THIS_DATE[day.slice(5)]
  return fact ? `On this date in ${fact.year}, ${fact.text}` : null
}
