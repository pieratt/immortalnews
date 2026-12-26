/**
 * The numbers behind the figures in A Theory of Taste. Every weight, floor
 * and score here is an estimate, set by hand to show the method.
 *
 * Nine studies: three things (a rubber duck, a tuxedo, a golden retriever)
 * taken into three rooms (a funeral, a child's bath, a Jeep). A room keeps its
 * list, weights and floors from one thing to the next; only the scores change.
 * Then the Jeep is parked on a street corner, a larger room, and the ducks on
 * its dashboard are judged again.
 */

/** One thing a situation is for. */
export interface Intention {
  /** As a table names it, starting the sentence `wants` finishes: "the bereaved". */
  name: string
  /** Under a column there is only room for a word or two. */
  short?: string
  wants: string
  /** Its share of what is at stake. */
  w: number
  /** The least that would pass without complaint, from 0 to 1. */
  f: number
}

export interface Situation {
  key: string
  /** "a funeral" */
  name: string
  intentions: Intention[]
}

/** One of the three things taken from room to room. */
export interface Thing {
  key: 'duck' | 'tux' | 'dog'
  name: string
  short: string
}

export interface Choice {
  /** `${situation}.${thing}`: also the key of its scores in the worksheet. */
  key: string
  thing: Thing
  situation: Situation
  /** The thing in the room, said in full. */
  label: string
  /** How well it serves each intention, in the situation's order, from 0 to 1. */
  s: number[]
}

/** One line of the worksheet: an intention's weight and floor, and a choice's score against it. */
export interface Line {
  w: number
  f: number
  s: number
}

export type Verdict = 'tasteless' | 'appropriate' | 'tasteful'

/** Where tasteful starts. A convention, like where tall starts. */
export const TASTEFUL_AT = 0.5

export interface Reading {
  /** The lines whose floor the choice does not reach. */
  unmet: number[]
  /** The share of the room above the floors that the choice fills. Only for a choice that reaches every floor. */
  T: number | null
  verdict: Verdict | null
}

const EPS = 1e-9

/** The room above the floors: Σ w(1 − f). */
export const roomOf = (lines: Line[]) => lines.reduce((sum, l) => sum + l.w * (1 - l.f), 0)

/** How much of that room a choice fills: Σ w(s − f). */
export const surplusOf = (lines: Line[]) => lines.reduce((sum, l) => sum + l.w * (l.s - l.f), 0)

/**
 * Miss any floor and the choice fails, whatever it does elsewhere. Clear
 * them all and its taste is the weighted surplus over the floors, as a share
 * of the weighted room above them.
 */
export function judge(lines: Line[]): Reading {
  const total = lines.reduce((sum, l) => sum + l.w, 0)
  if (!(total > 0)) return { unmet: [], T: null, verdict: null }
  // A line with nothing at stake has no floor worth the name.
  const unmet = lines.flatMap((l, i) => (l.w > 0 && l.s < l.f - EPS ? [i] : []))
  if (unmet.length) return { unmet, T: null, verdict: 'tasteless' }
  const room = roomOf(lines)
  const T = room > EPS ? surplusOf(lines) / room : null
  return { unmet, T, verdict: T !== null && T >= TASTEFUL_AT - EPS ? 'tasteful' : 'appropriate' }
}

export const linesOf = (c: Pick<Choice, 'situation' | 's'>): Line[] =>
  c.situation.intentions.map((it, i) => ({ w: it.w, f: it.f, s: c.s[i] }))

export const round2 = (n: number) => Math.round(n * 100) / 100

/** Under a column there is only room for a word or two. */
export const shortName = (it: Intention) => it.short ?? it.name.replace(/^(the|their) /, '')

/* The things ---------------------------------------------------------- */

export const DUCK: Thing = { key: 'duck', name: 'a rubber duck', short: 'duck' }
export const TUX: Thing = { key: 'tux', name: 'a tuxedo', short: 'tux' }
export const DOG: Thing = { key: 'dog', name: 'a golden retriever', short: 'dog' }

/** A toy, a garment and an animal, in the order of the rows of Fig. 5. */
export const THINGS = [DUCK, TUX, DOG]

/* The rooms ----------------------------------------------------------- */

export const FUNERAL: Situation = {
  key: 'funeral',
  name: 'a funeral',
  intentions: [
    { name: 'the bereaved', wants: 'need comfort without distraction', w: 0.4, f: 0.5 },
    { name: 'the dead', wants: 'are owed respect', w: 0.3, f: 0.4 },
    { name: 'the custom', wants: 'asks that nothing call attention to itself', w: 0.15, f: 0.6 },
    { name: 'you', wants: 'have to get through the day', w: 0.15, f: 0.2 },
  ],
}

export const BATH: Situation = {
  key: 'bath',
  name: 'a child’s bath',
  intentions: [
    { name: 'the child', wants: 'wants to play', w: 0.35, f: 0.3 },
    { name: 'the parent', wants: 'needs them clean and safe', w: 0.4, f: 0.6 },
    { name: 'bedtime', wants: 'asks for calm', w: 0.1, f: 0.4 },
    { name: 'the house', wants: 'would like the water to stay in the tub', w: 0.15, f: 0.2 },
  ],
}

/** A Jeep out on a trail ride, among other Jeeps. */
export const JEEP: Situation = {
  key: 'jeep',
  name: 'a Jeep',
  intentions: [
    { name: 'the drive', wants: 'has to stay safe', w: 0.3, f: 0.7 },
    { name: 'other Jeep owners', short: 'other owners', wants: 'look for one of their own', w: 0.35, f: 0 },
    { name: 'the owner', wants: 'wants to enjoy the ride', w: 0.2, f: 0.2 },
    { name: 'the trail', wants: 'asks for things that can take mud', w: 0.15, f: 0.3 },
  ],
}

/**
 * The same Jeep, parked on a street corner. The drive, the owner and the
 * other owners came with it and keep their floors; the trail stayed behind;
 * passers-by and the street's custom arrived.
 */
export const STREET: Situation = {
  key: 'street',
  name: 'a street corner',
  intentions: [
    { name: 'the drive', wants: 'has to stay safe', w: 0.2, f: 0.7 },
    { name: 'passers-by', wants: 'want to be left alone', w: 0.25, f: 0.3 },
    { name: 'the custom', wants: 'asks grown-ups to look like grown-ups', w: 0.3, f: 0.4 },
    { name: 'the owner', wants: 'wants to enjoy the ride', w: 0.15, f: 0.2 },
    { name: 'other Jeep owners', short: 'other owners', wants: 'look for one of their own', w: 0.1, f: 0 },
  ],
}

/** The columns of Fig. 5, and the order of the studies. */
export const ROOMS = [FUNERAL, BATH, JEEP]

/* The choices --------------------------------------------------------- */

const choice = (situation: Situation, thing: Thing, label: string, s: number[]): Choice => ({
  key: `${situation.key}.${thing.key}`,
  thing,
  situation,
  label,
  s,
})

/** The nine studies, room by room. */
export const STUDIES: Choice[] = [
  choice(FUNERAL, DUCK, 'a rubber duck at a funeral', [0.2, 0.1, 0.1, 0.4]),
  choice(FUNERAL, TUX, 'a tuxedo at a funeral', [0.5, 0.7, 0.6, 0.4]),
  choice(FUNERAL, DOG, 'a golden retriever at a funeral', [0.9, 0.5, 0.6, 0.9]),
  choice(BATH, DUCK, 'a rubber duck in a child’s bath', [0.9, 0.8, 0.7, 0.9]),
  choice(BATH, TUX, 'a tuxedo, worn to give a child a bath', [0.6, 0.7, 0.5, 0.7]),
  choice(BATH, DOG, 'a golden retriever in a child’s bath', [0.9, 0.2, 0.1, 0]),
  choice(JEEP, DUCK, 'a rubber duck on a Jeep’s dashboard', [0.8, 0.9, 0.8, 0.9]),
  choice(JEEP, TUX, 'a tuxedo, worn on a trail ride', [0.9, 0.2, 0.3, 0]),
  choice(JEEP, DOG, 'a golden retriever riding along', [0.8, 0.7, 0.9, 0.9]),
]

/** The ducks again, with the Jeep parked on a street corner. */
export const CORNER = choice(STREET, DUCK, 'the same ducks, the Jeep parked on a street corner', [0.8, 0.7, 0.1, 0.8, 0.9])

export const CHOICES = [...STUDIES, CORNER]

export const study = (room: Situation, thing: Thing) =>
  STUDIES.find((c) => c.situation === room && c.thing === thing)!

/** Fig. 1: situations listed by what they are for, before anything is weighed. */
export const EXAMPLES: { where: string; items: string[] }[] = [
  { where: 'a gallery', items: ['work', 'visitor'] },
  { where: 'an office party', items: ['tonight', 'Monday'] },
  ...[FUNERAL, BATH, JEEP, STREET].map((sit) => ({ where: sit.name, items: sit.intentions.map(shortName) })),
]
