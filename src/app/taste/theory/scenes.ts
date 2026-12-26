/**
 * The numbers behind p(taste). Every one is a guess, set by hand.
 *
 * A situation has six layers, the same six every time (see LAYERS), from the
 * thing itself out to where on earth it is. A layer holds one part or
 * several: a funeral's humans are the family, the dead and you. Each part has
 * a share, no share is 0, and the shares add up to 1. A choice does right by
 * each part to some degree, from 0 to 1. p(taste) is each share times how
 * well the choice does by that part, added up.
 *
 * The page follows one rubber duck. At a funeral, twice: once with nobody
 * knowing why it is there, once where the dead loved rubber ducks. Then on
 * the dashboard of a Jeep parked on your street, twice: judged by someone who
 * owns a Jeep, and by someone who doesn't (see LOVED, CURB). Each place is
 * also tried with no duck at all (BARE, UNDUCKED), to have something to
 * compare the duck with.
 *
 * The longer version of the page also had nine tries: three things (a rubber
 * duck, a tuxedo, a golden retriever) in three situations (a funeral, a
 * child's bath, a Jeep on a trail ride), and the same Jeep parked downtown.
 * Those numbers are kept here for later posts. A situation keeps its parts
 * and its shares from one thing to the next, and a thing keeps how good it is
 * of its kind from one situation to the next.
 */

/** One thing a situation is for. */
export interface Part {
  /** As a table names it, starting the sentence `wants` finishes: "the family". */
  name: string
  /** Under a column there is only room for a word or two. */
  short?: string
  wants: string
  /** Which of the six layers it is in, counted from 0, the thing itself. */
  layer: number
  /** How much of the situation it is. A situation's shares add up to 1. */
  share: number
}

export interface Situation {
  key: string
  /** "a funeral" */
  name: string
  /** Heads its table: "A funeral" is for... */
  title: string
  /** Where a thing is when it is there: "at a funeral". */
  at: string
  parts: Part[]
}

/** One of the three things taken from situation to situation. */
export interface Thing {
  key: 'duck' | 'tux' | 'dog' | 'none'
  name: string
  short: string
}

export interface Choice {
  /** `${situation}.${thing}`: also the key of its numbers in the worksheet. */
  key: string
  thing: Thing
  situation: Situation
  /** The thing in the situation, said in full. */
  label: string
  /** How well it does by each part, in the situation's order: 0 does it wrong, 1 could not do better. */
  does: number[]
  /** What sets it apart from another try of the same thing in the same situation. Heads its column in their table. */
  col?: string
}

/** One line of the sum: a part's share, and how well a choice does by it. */
export interface Line {
  share: number
  does: number
}

/**
 * p(taste): each share times how well the choice does by that part, added up.
 * Shares count as shares of their own total, so a half-edited table still
 * answers between 0 and 1.
 */
export function pTaste(lines: Line[]): number | null {
  const total = lines.reduce((sum, l) => sum + l.share, 0)
  if (!(total > 0)) return null
  return lines.reduce((sum, l) => sum + l.share * l.does, 0) / total
}

export const linesOf = (c: Pick<Choice, 'situation' | 'does'>): Line[] =>
  c.situation.parts.map((part, i) => ({ share: part.share, does: c.does[i] }))

export const round2 = (n: number) => Math.round(n * 100 + 1e-9) / 100

/** Under a column there is only room for a word or two. */
export const shortName = (part: Part) => part.short ?? part.name

/* The things ---------------------------------------------------------- */

export const DUCK: Thing = { key: 'duck', name: 'a rubber duck', short: 'duck' }
export const TUX: Thing = { key: 'tux', name: 'a tuxedo', short: 'tux' }
export const DOG: Thing = { key: 'dog', name: 'a golden retriever', short: 'dog' }

/** No duck at all: what a situation gets when nothing is added to it. */
export const NOTHING: Thing = { key: 'none', name: 'nothing', short: 'nothing' }

/** A toy, a suit and an animal, in the order of the rows of Fig. 5. */
export const THINGS = [DUCK, TUX, DOG]

/* The six layers ------------------------------------------------------ */

/**
 * Every situation has the same six layers, each inside the next, from the
 * thing being judged out to where on earth it is. Only what fills them
 * changes. A situation's parts are listed in this order.
 */
export const LAYERS: { name: string; asks: string }[] = [
  { name: 'subject', asks: 'the thing being judged' },
  { name: 'human', asks: 'who is there, one by one' },
  { name: 'occasion', asks: 'what everyone came for' },
  { name: 'place', asks: 'whose room it is' },
  { name: 'culture', asks: 'the crowd it belongs to, and its habits' },
  { name: 'geography', asks: 'where on earth' },
]

/** Two ways to line up a situation's parts: biggest share first, or from the thing itself outward. */
export type View = 'weight' | 'nest'

/** The order to draw parts in. By weight, equal shares keep their nesting order. */
export function order(shares: number[], view: View): number[] {
  const all = shares.map((_, i) => i)
  return view === 'nest' ? all : all.sort((a, b) => shares[b] - shares[a] || a - b)
}

/* The situations ------------------------------------------------------ */

const ITSELF = { name: 'the thing itself', short: 'itself', wants: 'is a good one of its kind, or isn’t', layer: 0 }

export const FUNERAL: Situation = {
  key: 'funeral',
  name: 'a funeral',
  title: 'A funeral',
  at: 'at a funeral',
  parts: [
    { ...ITSELF, share: 0.05 },
    { name: 'the family', wants: 'need comfort', layer: 1, share: 0.25 },
    { name: 'the dead', wants: 'are owed respect', layer: 1, share: 0.2 },
    { name: 'you', wants: 'have to get through the day', layer: 1, share: 0.05 },
    { name: 'the service', short: 'service', wants: 'is for saying goodbye', layer: 2, share: 0.1 },
    { name: 'the church', wants: 'has its own rules', layer: 3, share: 0.1 },
    { name: 'tradition', wants: 'wants nothing to stand out', layer: 4, share: 0.2 },
    { name: 'the town', short: 'town', wants: 'will hear about it', layer: 5, share: 0.05 },
  ],
}

export const BATH: Situation = {
  key: 'bath',
  name: 'a child’s bath',
  title: 'A child’s bath',
  at: 'in a child’s bath',
  parts: [
    { ...ITSELF, share: 0.1 },
    { name: 'the child', wants: 'wants to play', layer: 1, share: 0.3 },
    { name: 'the parent', wants: 'needs the child clean and safe', layer: 1, share: 0.15 },
    { name: 'bedtime', wants: 'wants calm', layer: 2, share: 0.15 },
    { name: 'the house', wants: 'wants the water to stay in the tub', layer: 3, share: 0.15 },
    { name: 'family habit', wants: 'has a way baths go', layer: 4, share: 0.1 },
    { name: 'the country', short: 'country', wants: 'has its own idea of a bath', layer: 5, share: 0.05 },
  ],
}

/** A Jeep out on a trail ride, among other Jeeps. */
export const JEEP: Situation = {
  key: 'jeep',
  name: 'a Jeep on a trail ride',
  title: 'A trail ride',
  at: 'on a Jeep',
  parts: [
    { ...ITSELF, share: 0.1 },
    { name: 'other Jeep owners', short: 'other owners', wants: 'look for one of their own', layer: 1, share: 0.3 },
    { name: 'the owner', wants: 'wants to enjoy it', layer: 1, share: 0.1 },
    { name: 'the drive', wants: 'has to stay safe', layer: 2, share: 0.1 },
    { name: 'the trail', wants: 'covers everything in mud', layer: 3, share: 0.1 },
    { name: 'Jeep culture', wants: 'has its own jokes', layer: 4, share: 0.25 },
    { name: 'the desert', short: 'desert', wants: 'is hot, and hard on everything', layer: 5, share: 0.05 },
  ],
}

/**
 * The same Jeep, parked downtown. The ducks, the owner and Jeep culture came
 * along. The other humans are strangers now, and Jeep culture is a smaller
 * part of a street corner than of a trail ride: city manners are the bigger
 * culture there.
 */
export const STREET: Situation = {
  key: 'street',
  name: 'the same Jeep, parked downtown',
  title: 'A street corner',
  at: 'parked downtown',
  parts: [
    { ...ITSELF, share: 0.1 },
    { name: 'strangers', wants: 'are walking by and didn’t ask', layer: 1, share: 0.3 },
    { name: 'the owner', wants: 'wants to enjoy it', layer: 1, share: 0.1 },
    { name: 'errands', wants: 'need a parking spot', layer: 2, share: 0.1 },
    { name: 'the street', wants: 'is shared', layer: 3, share: 0.1 },
    { name: 'city manners', wants: 'say keep it to yourself', layer: 4, share: 0.15 },
    { name: 'Jeep culture', wants: 'has its own jokes', layer: 4, share: 0.1 },
    { name: 'the city', short: 'city', wants: 'has to look at it', layer: 5, share: 0.05 },
  ],
}

/** Listed in Fig. 2 and split in Fig. 3. Nothing is tried in it. */
export const GALLERY: Situation = {
  key: 'gallery',
  name: 'a gallery opening',
  title: 'A gallery opening',
  at: 'at a gallery opening',
  parts: [
    { ...ITSELF, share: 0.1 },
    { name: 'the artist', wants: '', layer: 1, share: 0.2 },
    { name: 'the visitors', wants: '', layer: 1, share: 0.1 },
    { name: 'the owners', wants: '', layer: 1, share: 0.1 },
    { name: 'the work on the walls', short: 'the work', wants: '', layer: 2, share: 0.2 },
    { name: 'the gallery', wants: '', layer: 3, share: 0.1 },
    { name: 'the art world, this year', short: 'art world', wants: '', layer: 4, share: 0.15 },
    { name: 'the city it’s in', short: 'city', wants: '', layer: 5, share: 0.05 },
  ],
}

/** Fig. 2 and Fig. 3: the same six layers, in four situations. */
export const LISTED = [GALLERY, FUNERAL, BATH, JEEP]

/** The columns of Fig. 5, and the order of the tries. */
export const ROOMS = [FUNERAL, BATH, JEEP]

/* The choices --------------------------------------------------------- */

const choice = (
  situation: Situation,
  thing: Thing,
  label: string,
  does: number[],
  variant?: { key: string; col: string },
): Choice => ({
  key: [situation.key, thing.key, variant?.key].filter(Boolean).join('.'),
  thing,
  situation,
  label,
  does,
  col: variant?.col,
})

/**
 * The nine tries, situation by situation. Each list runs through the
 * situation's parts in order. The first number is the thing itself, and a
 * thing keeps it wherever it goes.
 */
export const STUDIES: Choice[] = [
  choice(FUNERAL, DUCK, 'a rubber duck at a funeral', [0.8, 0, 0.1, 0.4, 0.2, 0.1, 0, 0.2]),
  choice(FUNERAL, TUX, 'a tuxedo at a funeral', [0.8, 0.6, 0.6, 0.4, 0.6, 0.6, 0.5, 0.4]),
  choice(FUNERAL, DOG, 'a golden retriever at a funeral', [0.9, 0.9, 0.9, 0.8, 0.7, 0.3, 0.2, 0.8]),
  choice(BATH, DUCK, 'a rubber duck in a child’s bath', [0.8, 0.9, 0.8, 0.7, 0.9, 0.9, 0.8]),
  choice(BATH, TUX, 'a tuxedo, worn to give a child a bath', [0.8, 0.5, 0.5, 0.5, 0.6, 0.5, 0.6]),
  choice(BATH, DOG, 'a golden retriever in a child’s bath', [0.9, 0.8, 0.1, 0.1, 0, 0, 0]),
  choice(JEEP, DUCK, 'rubber ducks on a Jeep’s dashboard', [0.8, 1, 0.8, 0.6, 0.9, 1, 0.4]),
  choice(JEEP, TUX, 'a tuxedo, worn on a trail ride', [0.8, 0.2, 0.3, 0.5, 0, 0.2, 0.2]),
  choice(JEEP, DOG, 'a golden retriever riding along', [0.9, 0.7, 0.9, 0.9, 0.9, 0.6, 0.8]),
]

/** The ducks again, with the Jeep parked downtown. */
export const CORNER = choice(STREET, DUCK, 'the same ducks, parked downtown', [0.8, 0.3, 0.8, 0.4, 0.3, 0.2, 1, 0.4])

/* One duck, and no duck ----------------------------------------------- */

/** The same funeral with nothing on the coffin. Safe, and about nobody in particular. */
export const BARE = choice(FUNERAL, NOTHING, 'a funeral with no duck', [0.6, 0.4, 0.3, 0.4, 0.4, 0.7, 0.9, 0.4], {
  key: '',
  col: 'no duck',
})

/** A rubber duck on the coffin, and nobody says why. */
export const PLAIN: Choice = { ...STUDIES[0], col: 'no reason' }

/**
 * The same duck at the same funeral, split the same way. One fact is new: the
 * dead collected rubber ducks, and the family chose this one.
 */
export const LOVED = choice(
  FUNERAL,
  DUCK,
  'the same duck, where the dead loved rubber ducks',
  [0.8, 0.8, 1, 0.8, 0.8, 0.2, 0.1, 0.2],
  { key: 'loved', col: 'loved ducks' },
)

/**
 * A Jeep with ducks on its dashboard, parked on your street. You are the one
 * judging, so you are one of the humans, and on an ordinary street the
 * biggest part.
 */
export const CURB: Situation = {
  key: 'curb',
  name: 'a Jeep parked on your street',
  title: 'Your street',
  at: 'on a Jeep',
  parts: [
    { ...ITSELF, share: 0.1 },
    { name: 'you', wants: 'are the one looking', layer: 1, share: 0.4 },
    { name: 'people walking by', short: 'passersby', wants: 'didn’t ask', layer: 1, share: 0.05 },
    { name: 'the owner', wants: 'wants to enjoy it', layer: 1, share: 0.05 },
    { name: 'an ordinary day', short: 'the day', wants: 'asks for nothing special', layer: 2, share: 0.05 },
    { name: 'the street', wants: 'is shared', layer: 3, share: 0.05 },
    { name: 'city manners', wants: 'say keep it to yourself', layer: 4, share: 0.15 },
    { name: 'Jeep culture', wants: 'has its own jokes', layer: 4, share: 0.1 },
    { name: 'the city', short: 'city', wants: 'has to look at it', layer: 5, share: 0.05 },
  ],
}

/** Every part but you, which is the one number the two judges differ on. */
const onTheCurb = (you: number) => [0.8, you, 0.2, 0.8, 0.4, 0.2, 0.2, 1, 0.4]

/** You don't own a Jeep, and don't know what the ducks are for. */
export const OUTSIDER = choice(CURB, DUCK, 'ducks on a Jeep, seen by someone who doesn’t own one', onTheCurb(0.1), {
  key: 'out',
  col: 'no Jeep',
})

/** You own a Jeep, and the ducks say hello. */
export const INSIDER = choice(CURB, DUCK, 'ducks on a Jeep, seen by a Jeep owner', onTheCurb(1), {
  key: 'in',
  col: 'own a Jeep',
})

/** The same Jeep with nothing on the dashboard. It is the same to you whether you own a Jeep or not. */
export const UNDUCKED = choice(CURB, NOTHING, 'a Jeep with no duck', [0.5, 0.5, 0.6, 0.6, 0.6, 0.6, 0.8, 0.4, 0.6], {
  key: '',
  col: 'no duck',
})

/** The four tries of the duck itself. */
export const FOUR = [PLAIN, LOVED, OUTSIDER, INSIDER]

export const CHOICES = [...STUDIES, CORNER, BARE, LOVED, UNDUCKED, OUTSIDER, INSIDER]

export const study = (room: Situation, thing: Thing) =>
  STUDIES.find((c) => c.situation === room && c.thing === thing)!
