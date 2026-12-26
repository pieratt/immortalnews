/**
 * What Immortal opens with, under anything an editor has put on the
 * page: passages from Ben's Kindle notes (wvrld_seed, exported April
 * 2026), word for word, each leading out to its book; and his own
 * Wvrld posts, by id, so pictures and films stand among them.
 *
 * It is set out as if the page had been going a few days: the first
 * list is today's page, the next yesterday's, and so on back, thirty
 * things to a day. Each is in page order, and its first is the day's
 * feature. Take a line out and it is off the page.
 */

export type ImmortalSeed =
  | { text: string; by: string; work: string; href: string }
  /** A Wvrld post, by its id. For a picture, `ratio` is its height over its width. */
  | { post: number; ratio?: number }

const amazon = (asin: string) => `https://www.amazon.com/dp/${asin}`

const MASTER = { by: 'Iain McGilchrist', work: 'The Master and His Emissary', href: amazon('B07NS35S76') }
const MATTER = { by: 'Iain McGilchrist', work: 'The Matter With Things', href: amazon('B09KY5B3QL') }
const TRICKSTER = { by: 'Lewis Hyde', work: 'Trickster Makes This World', href: amazon('B005KJV3RU') }
const GIFT = { by: 'Lewis Hyde', work: 'The Gift', href: amazon('B002GKGB00') }
const SHADOW = { by: 'Gene Wolfe', work: 'Shadow & Claw', href: amazon('B008S0E77Q') }
const SWORD = { by: 'Gene Wolfe', work: 'Sword & Citadel', href: amazon('B008S0E8B6') }
const URTH = { by: 'Gene Wolfe', work: 'The Urth of the New Sun', href: amazon('B008S0EA14') }
const GREATEST = { by: 'Will Durant', work: 'The Greatest Minds and Ideas of All Time', href: amazon('B0036QVP1I') }
const STORY = { by: 'Will Durant', work: 'The Story of Philosophy', href: amazon('B0B9RG22BL') }
const INSECURITY = { by: 'Alan Watts', work: 'The Wisdom of Insecurity', href: amazon('B005YNPBH0') }
const MYTH = { by: 'Alan Watts', work: 'Myth and Ritual in Christianity', href: amazon('B0CCNJG38X') }
const WOOD = { by: 'T. S. Eliot', work: 'The Sacred Wood', href: amazon('B0CWCK5SNV') }
const WENTZU = { by: 'Wen-tzu', work: 'Understanding the Mysteries', href: amazon('B00GGPPA94') }
const GITA = { by: 'Eknath Easwaran', work: 'The Bhagavad Gita', href: amazon('B004DI7R5G') }
const MAGUS = { by: 'John Fowles', work: 'The Magus', href: amazon('B0081BTOJS') }
const STAR = { by: 'Olaf Stapledon', work: 'Star Maker', href: amazon('B0061QGKEC') }
const MANIAC = { by: 'Benjamin Labatut', work: 'The MANIAC', href: amazon('B0BRMK6615') }
const STARS = { by: 'Alfred Bester', work: 'The Stars My Destination', href: amazon('B0054LNIQS') }
const SERPENT = { by: 'Jeffrey J. Kripal', work: 'The Serpent’s Gift', href: amazon('B002KW4JP8') }
const TIDES = { by: 'Pat Conroy', work: 'The Prince of Tides', href: amazon('B0BK9DDBR7') }
const COURAGE = { by: 'Ichiro Kishimi and Fumitake Koga', work: 'The Courage to Be Disliked', href: amazon('B078MDSV8T') }
const WANTS = { by: 'Kevin Kelly', work: 'What Technology Wants', href: amazon('B0043EV51W') }

/** One list a day, today first. */
export const IMMORTAL_SEED: ImmortalSeed[][] = [
  [
    {
      text: 'Let’s not forget that it was with music that Orpheus once moved stones.',
      ...MASTER,
    },
    {
      text: 'We believe that we invent symbols. The truth is that they invent us; we are their creatures, shaped by their hard, defining edges.',
      ...SHADOW,
    },
    { post: 1308, ratio: 1.528 },
    {
      text: 'The agile mind is pleased to find what it was not looking for.',
      ...TRICKSTER,
    },
    { post: 1302, ratio: 1.032 },
    { post: 641 },
    {
      text: 'Faith has no preconceptions; it is a plunge into the unknown. Belief clings, but faith lets go. In this sense of the word, faith is the essential virtue of science, and likewise of any religion that is not self-deception.',
      ...INSECURITY,
    },
    { post: 1295, ratio: 1.517 },
    {
      text: 'Accumulated love becomes good fortune, accumulated hatred becomes calamity.',
      ...WENTZU,
    },
    { post: 1290, ratio: 1.701 },
    {
      text: 'A friend once heard Ginsberg lecture on prophecy; at the end of the talk a young man asked, “Mr. Ginsberg, how does one become a prophet?” Ginsberg replied, “Tell your secrets.”',
      ...TRICKSTER,
    },
    { post: 1279, ratio: 0.896 },
    {
      text: 'Nothing so cleanses the dross out of a man as the creation of beauty or the pursuit of truth, and if the two are merged in one with him, as they were with Dante, he must be purified.',
      ...GREATEST,
    },
    { post: 1277, ratio: 1.42 },
    {
      text: 'The progress of an artist is a continual self-sacrifice, a continual extinction of personality.',
      ...WOOD,
    },
    { post: 1260, ratio: 1.277 },
    { post: 1311 },
    {
      text: 'Picasso says, “from errors one gets to know the personality.”',
      ...TRICKSTER,
    },
    { post: 1246, ratio: 1.333 },
    {
      text: 'A crowd is not the sum of the individuals who compose it. Rather it is a species of animal, without language or real consciousness, born when they gather, dying when they depart.',
      ...SHADOW,
    },
    { post: 1239, ratio: 1.361 },
    {
      text: 'Technology, after all, is a human excretion, and should not be considered as something Other. It is a part of us, just like the web is part of the spider.',
      ...MANIAC,
    },
    { post: 1235, ratio: 1.218 },
    {
      text: 'I no longer want to study mystical literature. I now want to write it.',
      ...SERPENT,
    },
    { post: 1201, ratio: 1.173 },
    { post: 1129 },
    {
      text: 'We sail in and out of Time, then back again. There is only one ship, the captain says. All the ships we hail between the galaxies or the suns are this ship.',
      ...URTH,
    },
    { post: 1194, ratio: 1.5 },
    {
      text: 'She saw the world through a dazzling prism of authentic imagination.',
      ...TIDES,
    },
    { post: 1193, ratio: 0.667 },
  ],
  [
    { post: 1276, ratio: 0.701 },
    {
      text: 'In a free market the people are free, the ideas are locked up.',
      ...GIFT,
    },
    { post: 1185, ratio: 1.0 },
    {
      text: 'There shines not the sun, neither moon nor star, Nor flash of lightning, nor fire lit on earth. The Self is the light reflected by all. He shining, everything shines after him.',
      ...GITA,
    },
    { post: 1184, ratio: 1.299 },
    { post: 393 },
    {
      text: 'The only certainty, it seems to me, is that those who believe they are certainly right are certainly wrong.',
      ...MASTER,
    },
    { post: 1180, ratio: 1.241 },
    {
      text: 'I was trapped in admiration for what I had once admired, as a fly in amber remains the captive of some long-vanished pine.',
      ...SHADOW,
    },
    { post: 1179, ratio: 0.546 },
    {
      text: 'All evil is disharmony: between man and nature, or man and men, or man and himself.',
      ...STORY,
    },
    { post: 1178, ratio: 1.0 },
    {
      text: 'The desire to consume is a kind of lust. We long to have the world flow through us like air or food.',
      ...GIFT,
    },
    { post: 1176, ratio: 1.451 },
    {
      text: 'No poet, no artist of any art, has his complete meaning alone. His significance, his appreciation is the appreciation of his relation to the dead poets and artists.',
      ...WOOD,
    },
    { post: 298 },
    {
      text: 'You look as if you have fallen from the sky, but I know you are only the wing of some poor bird.',
      ...SWORD,
    },
    { post: 1175, ratio: 1.327 },
    {
      text: 'Science tells us how to heal and how to kill; it reduces the death rate in retail and then kills us wholesale in war; but only wisdom—desire coordinated in the light of all experience—can tell us when to heal and when to kill.',
      ...STORY,
    },
    { post: 1146, ratio: 1.305 },
    {
      text: 'According to this analysis, the ego dies every night. Every morning we pick up our desires where we left off: the same person, yet a little different too.',
      ...GITA,
    },
    { post: 1122, ratio: 1.227 },
    {
      text: 'Having ready answers means you don’t understand; understanding here means never letting go of the questions. Unknowing will turn out to be a sign not of weakness, but of wisdom.',
      ...MATTER,
    },
    { post: 1120, ratio: 0.75 },
    {
      text: 'Gully Foyle is my name And Terra is my nation. Deep space is my dwelling place And death’s my destination.',
      ...STARS,
    },
    { post: 62 },
    { post: 1119, ratio: 0.679 },
    {
      text: 'The Achilles of scientific scholarship will never catch up with the tortoise of the subject, because it must ever stop to split hairs, and to split split hairs ad infinitum.',
      ...MYTH,
    },
    { post: 1115, ratio: 0.753 },
    {
      text: 'Dorcas drew back. “Magic, you mean?” “There is no magic. There is only knowledge, more or less hidden.”',
      ...SHADOW,
    },
  ],
  [
    {
      text: 'To put it still more plainly: the desire for security and the feeling of insecurity are the same thing. To hold your breath is to lose your breath.',
      ...INSECURITY,
    },
    {
      text: 'In the general course of human life, attention should be minute, while aspiration should be great; knowledge should be round, while action should be straight; abilities should be many, while concerns should be few.',
      ...WENTZU,
    },
    { post: 1111, ratio: 1.241 },
    {
      text: 'Some one said: “The dead writers are remote from us because we know so much more than they did.” Precisely, and they are that which we know.',
      ...WOOD,
    },
    { post: 1110, ratio: 1.2 },
    {
      text: 'Anything contained within a boundary must contain as well its own exhaustion.',
      ...GIFT,
    },
    { post: 1107, ratio: 1.414 },
    {
      text: 'Nothing attracted Duchamp like a chance to poke a hole in the platitudes of common sense—his own or his culture’s. “I force myself to contradict myself,” he famously said, “so as to avoid conforming to my own taste.”',
      ...TRICKSTER,
    },
    { post: 100 },
    { post: 1106, ratio: 1.47 },
    {
      text: 'Experience is forever in motion, ramifying and unpredictable. In order for us to know anything at all, that thing must have enduring properties.',
      ...MASTER,
    },
    { post: 1094, ratio: 1.348 },
    {
      text: 'I am the offering and the fire which consumes it, and the one to whom it is offered.',
      ...GITA,
    },
    { post: 1084, ratio: 1.128 },
    {
      text: 'Even today we are so precariously established in enlightenment that we can yet feel, as if in memory, the fearful groping of those many years.',
      ...GREATEST,
    },
    { post: 1072, ratio: 1.0 },
    {
      text: 'In a tale from Lithuania, for example, riches that the fairies have given to mortals turn to paper as soon as they are measured or counted.',
      ...GIFT,
    },
    { post: 1059, ratio: 1.25 },
    {
      text: 'When the nebulae were at their prime, the whole cosmos reverberated with their talk.',
      ...STAR,
    },
    { post: 1051, ratio: 1.294 },
    {
      text: 'Pain brought me to myself. Perhaps that is what pain is for, or perhaps it is only the chain forged to bind us to the eternal present, forged in a smithy we can but guess at, by a smith we do not know.',
      ...URTH,
    },
    { post: 1050, ratio: 1.181 },
    {
      text: 'The courage to be happy also includes the courage to be disliked. When you have gained that courage, your interpersonal relationships will all at once change into things of lightness.',
      ...COURAGE,
    },
    { post: 226 },
    { post: 1048, ratio: 1.25 },
    {
      text: 'Even the tiniest disposable item with a bar code shares a thin sliver of our collective mind.',
      ...WANTS,
    },
    { post: 1041, ratio: 1.085 },
    {
      text: 'Justice is not mere strength, but harmonious strength—desires and men falling into that order which constitutes intelligence and organization; justice is not the right of the stronger, but the effective harmony of the whole.',
      ...STORY,
    },
    { post: 1033, ratio: 1.0 },
    {
      text: 'Sattva binds us to happiness; rajas binds us to action. Tamas, distorting our understanding, binds us to delusion.',
      ...GITA,
    },
  ],
  [
    { post: 1240, ratio: 0.526 },
    {
      text: 'The truth was I was not a cynic by nature; only by revolt. I had got away from what I hated, but I hadn’t found where I loved, and so I pretended that there was nowhere to love.',
      ...MAGUS,
    },
    { post: 1032, ratio: 1.0 },
    {
      text: 'Attention is not just another ‘function’ alongside other cognitive functions. Its ontological status is of something prior to functions and even to things.',
      ...MASTER,
    },
    { post: 1030, ratio: 1.316 },
    {
      text: 'Life, after all, is not a high thing, and in many ways is the reverse of purity. I am wise now, if not much older, and I know it is better to have all things, high and low, than to have the high only.',
      ...SHADOW,
    },
    { post: 1028, ratio: 1.0 },
    {
      text: 'I leaped into the air and capered as the goats do on the mountainside, for I knew that I was a child, and that no man can be a man who is not.',
      ...SWORD,
    },
    { post: 143 },
    { post: 1027, ratio: 1.397 },
    {
      text: 'In the invention of traps, trickster is a technician of appetite and a technician of instinct.',
      ...TRICKSTER,
    },
    {
      text: 'We who are worn are seldom aware that, seeming ourselves to ourselves, we are yet Demiurge, Paraclete, or Fiend to another.',
      ...SHADOW,
    },
    { post: 994, ratio: 0.562 },
    {
      text: 'Yet there is a road to it, a guide to excellence, which may save many detours and delays: it is the middle way, the golden mean.',
      ...STORY,
    },
    { post: 991, ratio: 1.397 },
    {
      text: 'My quarrel is only with an excessive and misplaced rationalism which has never been subjected to the judgment of reason, and is in conflict with it.',
      ...MASTER,
    },
    { post: 988, ratio: 1.25 },
    {
      text: 'But his torture deepened him; now he passed from easy comedies and simple characters to complex personalities moving through intricate tragedies to black inevitable destinies. He became through despair the greatest poet of all.',
      ...GREATEST,
    },
    { post: 970, ratio: 1.491 },
    {
      text: 'You can establish the theory that your body is a movement in an unbroken process which includes all suns and stars, and yet continue to feel separate and lonely.',
      ...INSECURITY,
    },
    {
      text: 'Spacial proximity becomes social life through an exchange of gifts.',
      ...GIFT,
    },
    { post: 963, ratio: 0.667 },
    { post: 334 },
    {
      text: 'Where we reckon our substance by our acquisitions, the gifts of the gifted man are powerless to make him substantial.',
      ...GIFT,
    },
    { post: 958, ratio: 0.843 },
    {
      text: 'To be able to hear, much less write, such a symphony men had to discover new noises—the vibrations of catgut, the sound of air in a tube, and the hum of a plucked wire.',
      ...INSECURITY,
    },
    { post: 906, ratio: 1.515 },
    {
      text: 'The poet’s mind is in fact a receptacle for seizing and storing up numberless feelings, phrases, images, which remain there until all the particles which can unite to form a new compound are present together.',
      ...WOOD,
    },
    { post: 902, ratio: 0.667 },
    {
      text: 'Perhaps it would be better, then, to say that those who work the edge between what can and can’t be said do not escape from shame but turn toward it and engage with it.',
      ...TRICKSTER,
    },
  ],
]
