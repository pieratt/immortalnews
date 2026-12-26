'use client'

import { Box } from '../TheoryFigures'
import {
  BARE,
  FUNERAL,
  INSIDER,
  linesOf,
  LOVED,
  order,
  OUTSIDER,
  PLAIN,
  pTaste,
  UNDUCKED,
  type Choice,
} from '../scenes'

const SITE = 'aenternet.com/taste/theory'
const p = (c: Choice) => (pTaste(linesOf(c)) ?? 0).toFixed(2)
const share = (n: number) => n.toFixed(2).replace(/0$/, '')

function Card({
  id,
  title,
  foot,
  alone,
  children,
}: {
  id: string
  title: string
  foot: string
  alone: boolean
  children: React.ReactNode
}) {
  return (
    <section className={alone ? 'tc only' : 'tc'} id={id}>
      <header>
        <span className="tc-mark">p(taste)</span>
        <span className="tc-url">{SITE}</span>
      </header>
      <h2>{title}</h2>
      <div className="tc-body">{children}</div>
      <footer>{foot}</footer>
    </section>
  )
}

/** The four tries, as Fig. 1 has them: where the duck is, then what is known about it. */
const TRIES: [Choice, string, string][] = [
  [PLAIN, 'at a funeral', 'no reason given'],
  [LOVED, 'at a funeral', 'the dead loved ducks'],
  [OUTSIDER, 'on a Jeep', 'you don’t own one'],
  [INSIDER, 'on a Jeep', 'you own one too'],
]

/** One rubber duck, four times: a box and its number for each. */
function Four({ width, height }: { width: number; height: number }) {
  return (
    <div className="tc-three">
      {TRIES.map(([c, where, what]) => (
        <div key={c.key} className="tc-try">
          <Box choice={c} width={width} height={height} />
          <div className="tc-p">{p(c)}</div>
          <div className="tc-at">
            <b>{where}</b>
            <br />
            {what}
          </div>
        </div>
      ))}
    </div>
  )
}

/** The funeral's parts, biggest first, as the box beside the sum draws them. */
const ROWS = order(
  FUNERAL.parts.map((part) => part.share),
  'weight',
).map((i) => ({ part: FUNERAL.parts[i], does: PLAIN.does[i] }))

/** Both places, each three ways: with no duck, with a duck whose reason is not seen, and with one whose reason is. */
const SIX: [string, Choice[]][] = [
  ['at a funeral', [BARE, PLAIN, LOVED]],
  ['on a Jeep', [UNDUCKED, OUTSIDER, INSIDER]],
]

function Six() {
  return (
    <div className="tc-nine tc-six">
      <span />
      {['no duck', 'a duck, reason unseen', 'a duck, reason seen'].map((head) => (
        <span key={head} className="head">
          {head}
        </span>
      ))}
      {SIX.flatMap(([where, tries]) => [
        <span key={where} className="thing">
          {where}
        </span>,
        ...tries.map((c) => (
          <div key={c.key} className="cell">
            <Box choice={c} width={230} height={200} />
            <span className="tc-p">{p(c)}</span>
          </div>
        )),
      ])}
    </div>
  )
}

/** One situation, three ways, side by side. */
function Three({ panels }: { panels: [string, Choice][] }) {
  return (
    <div className="tc-two tc-trio">
      {panels.map(([label, c]) => (
        <div key={c.key} className="tc-panel">
          <div className="tc-cap">
            <span>{label}</span>
            <span className="tc-p">{p(c)}</span>
          </div>
          <Box choice={c} width={450} height={300} names />
        </div>
      ))}
    </div>
  )
}

const CARDS: Record<string, (alone: boolean) => React.ReactNode> = {
  duck: (alone) => (
    <Card
      key="duck"
      id="duck"
      alone={alone}
      title="One rubber duck."
      foot="Taste is how well a choice does by what its situation is for."
    >
      <Six />
    </Card>
  ),

  funeral: (alone) => (
    <Card key="funeral" id="funeral" alone={alone} title="A rubber duck at a funeral." foot="Multiply across. Add down.">
      <div className="tc-how">
        <div className="tc-sum">
          <span className="name head">a funeral is for</span>
          <span className="head">how much</span>
          <span />
          <span className="head">how well</span>
          <span />
          <span />
          {ROWS.flatMap(({ part, does }, i) => [
            <span key={`${i}n`} className="name">
              {part.layer === 0 ? 'the rubber duck itself' : part.name}
            </span>,
            <span key={`${i}w`}>{share(part.share)}</span>,
            <span key={`${i}x`} className="op">
              &times;
            </span>,
            <span key={`${i}s`}>{does.toFixed(1)}</span>,
            <span key={`${i}e`} className="op">
              =
            </span>,
            <span key={`${i}p`}>{(part.share * does).toFixed(2)}</span>,
          ])}
          <span className="total label">p(taste)</span>
          <span className="total">{p(PLAIN)}</span>
        </div>
        <Box choice={PLAIN} width={640} height={400} names products />
      </div>
    </Card>
  ),

  loved: (alone) => (
    <Card
      key="loved"
      id="loved"
      alone={alone}
      title="One funeral, three ways."
      foot="A choice can’t be scored until you know what it’s for."
    >
      <Three
        panels={[
          ['No duck', BARE],
          ['A duck, nobody says why', PLAIN],
          ['Their duck', LOVED],
        ]}
      />
    </Card>
  ),

  jeep: (alone) => (
    <Card
      key="jeep"
      id="jeep"
      alone={alone}
      title="One Jeep on your street, three ways."
      foot="Whoever is judging is one of the parts. The widest column is you."
    >
      <Three
        panels={[
          ['No duck', UNDUCKED],
          ['A duck, you don’t own a Jeep', OUTSIDER],
          ['A duck, you own one too', INSIDER],
        ]}
      />
    </Card>
  ),

  // The picture a link to the page unfurls with.
  og: (alone) => (
    <section key="og" className={alone ? 'tc og only' : 'tc og'} id="og">
      <div className="tc-og-head">
        <h2>
          p(taste) <span>of a rubber duck</span>
        </h2>
        <div className="tc-og-by">
          A theory of taste
          <br />
          Ben Pieratt, with Claude
        </div>
      </div>
      <div className="tc-body">
        <Four width={250} height={190} />
      </div>
    </section>
  ),
}

export default function Cards({ only }: { only?: string }) {
  const alone = !!only && only in CARDS
  const ids = alone ? [only!] : Object.keys(CARDS)
  return <div className={alone ? undefined : 'tc-list'}>{ids.map((id) => CARDS[id](alone))}</div>
}
