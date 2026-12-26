import Link from 'next/link'
import { mono, sans } from './fonts'
import { PairFigure, PairTable, StudyFigure, Worked, Worksheet } from './TheoryFigures'
import './theory.css'

/** Every section, in order, as the contents list and the section heads both give it. */
const SECTIONS: Record<string, { n: string; label: string; title: string }> = {
  questions: { n: '', label: 'Questions', title: 'A definition of taste should answer these.' },
  funeral: {
    n: '1',
    label: 'A rubber duck at a funeral',
    title: 'Split the funeral into parts. Score the duck on each.',
  },
  loved: { n: '2', label: 'The dead loved rubber ducks', title: 'Same duck, same funeral. Now there’s a reason.' },
  jeep: { n: '3', label: 'A rubber duck on a Jeep', title: 'Whoever is judging is one of the parts.' },
  unproven: { n: '', label: 'Not yet proven', title: 'What this page says without showing.' },
}

/**
 * What the page leans on and has not shown. Each is marked where it is used,
 * by its number here, and each is meant to become a post of its own.
 */
const UNPROVEN: React.ReactNode[] = [
  'Taste is a measure of a subject’s success within an environment’s intent. One duck agreeing four times isn’t proof.',
  'A situation can be split into parts with shares, and people asked separately would split it about the same way.',
  'The same six layers cover every situation.',
  'The parts add up. No one part can veto the rest.',
  'A choice is scored by what it’s for, and a reason nobody can see counts as no reason.',
  'Whoever is judging is one of the parts, and usually a big one.',
  'Taste is a different thing from style, appropriateness, coherence and slop, and the parts say how.',
  <>
    The number matches what people say when simply asked “is this tasteful?”, which is what{' '}
    <Link href="/taste">Taste.Tennis</Link> collects.
  </>,
]

/** Marks a claim the page has not shown, and points to it in the list at the end. */
const U = ({ n }: { n: number }) => (
  <a className="tt-unproven" href={`#unproven-${n}`}>
    [unproven&nbsp;{n}]
  </a>
)

function Contents() {
  return (
    <nav className="tt-toc" aria-labelledby="contents">
      <h2 id="contents">Contents</h2>
      <ol>
        {Object.entries(SECTIONS).map(([id, s]) => (
          <li key={id}>
            <a href={`#${id}`}>
              <span className="tt-n">{s.n}</span>
              <span className="tt-toc-title">{s.label}</span>
            </a>
          </li>
        ))}
      </ol>
    </nav>
  )
}

/** A section: its number and name, then the step itself, stated once and large. */
function Section({ id, children }: { id: string; children: React.ReactNode }) {
  const s = SECTIONS[id]
  return (
    <section className="tt-section" id={id}>
      <h2>
        {s.n && <span className="tt-n">{s.n}</span>}
        {s.label}
      </h2>
      <p className="tt-step">{s.title}</p>
      {children}
    </section>
  )
}

/** A pointer to a figure or table on the page. */
const R = ({ to, children }: { to: string; children: React.ReactNode }) => (
  <a className="tt-ref" href={`#${to}`}>
    {children}
  </a>
)

/** The number's name, which never breaks across a line. */
const P = () => <span className="tt-p">p(taste)</span>

export default function TheoryPaper() {
  return (
    <article className={`tt ${sans.variable} ${mono.variable}`}>
      <Worksheet>
        <header className="tt-head">
          <div className="tt-kicker">A theory of taste</div>
          <h1>p(taste)</h1>
          <div className="tt-byline">Ben Pieratt, with Claude &middot; Draft, December 2026</div>
          <p className="tt-lede">
            Taste is a measure of a subject’s success within an environment’s intent. <U n={1} />
          </p>
          <p className="tt-intro">
            Plainly: how well a choice does by what its situation is for. <P /> is that as a number, from 0 to 1.
          </p>
          <p className="tt-intro">
            This page doesn’t prove that. It takes one rubber duck to a funeral and to a Jeep, and works out the
            number each time. What it says without showing is marked <span className="tt-unproven">[unproven]</span>{' '}
            and listed at the end. Each of those is a later post.
          </p>
        </header>

        <StudyFigure
          of="plain"
          n={1}
          title="A rubber duck at a funeral, part by part"
          how={
            <>
              One column for each part of the funeral. Width is the part’s share. Height is how well the duck does by
              it. The number inside a column is one times the other, and the dark area is all of them added up:{' '}
              <P />, from 0 to 1.
            </>
          }
        />
        <p>
          That is one try. Leave the duck out and the funeral gets 0.52. Keep it, at the funeral of someone who loved
          rubber ducks, and it gets 0.61.
        </p>
        <p>The duck never changes. The number does.</p>

        <Contents />

        <Section id="questions">
          <ul className="tt-asks">
            <li>
              <div>What is good taste? What is bad taste?</div>
              <span>later</span>
            </li>
            <li>
              <div>What makes a thing tacky?</div>
              <span>parts 2, 3</span>
            </li>
            <li>
              <div>Why is the same thing fine in one place and tacky in another?</div>
              <span>parts 2, 3</span>
            </li>
            <li>
              <div>Is taste objective or subjective?</div>
              <span>part 3</span>
            </li>
            <li>
              <div>
                How is taste different from style, appropriateness, coherence and slop? <U n={7} />
              </div>
              <span>later</span>
            </li>
            <li>
              <div>Can it be measured?</div>
              <span>part 1</span>
            </li>
          </ul>
          <p>
            The last one is the reason to bother. If taste is a number, work can be scored, the score can be tracked
            over time, and a model can be trained on it.
          </p>
        </Section>

        <Section id="funeral">
          <p>There is a rubber duck on the coffin. Nobody says why.</p>
          <p>
            A funeral is for several things at once. Walk outward from the duck: the thing itself, the humans, the
            occasion, the place, the culture, the geography. Those six layers are the same in every situation.{' '}
            <U n={3} /> What fills them changes.
          </p>
          <pre className="tt-line">
            {`(geography (culture (place (occasion (human (subject))))))
(the town (tradition (the church (the service (the family, the dead, you (a rubber duck))))))`}
          </pre>
          <p>
            Give each part a share of the funeral. <U n={2} /> The family gets 0.25, the dead 0.2, tradition 0.2, on
            down to 0.05 for you. It adds up to 1 because it’s one funeral.
          </p>
          <p>
            Then guess how well the duck does by each part, from 0, does it wrong, to 1, couldn’t do better. Multiply
            across. Add down. <U n={4} />
          </p>
          <Worked of="plain" />
          <p>
            That is <R to="fig-1">Fig.&nbsp;1</R>, written as a sum. It’s a good duck, 0.8: the one tall column. But
            the duck itself is a twentieth of a funeral.
          </p>
          <p>
            <strong>Why the p.</strong> It’s borrowed from p(doom), the number people give for how likely AI is to end
            badly. Nobody can work that out, so they split it into smaller questions, guess at each, and combine the
            guesses. This is the same move. “Is a duck at a funeral tasteful?” starts an argument. “Does it comfort
            the family?” gets an answer.
          </p>
          <p>
            Every number on this page is a guess, set by hand. <U n={8} />
          </p>
        </Section>

        <Section id="loved">
          <p>
            First, no duck at all. A bare coffin does right by tradition and the church, and not much for anyone in
            particular: 0.52. Nobody will mention it.
          </p>
          <p>
            Now one new fact about the duck. The dead collected rubber ducks, a whole shelf of them, and the family
            chose this one.
          </p>
          <p>
            The duck hasn’t changed. The funeral is split the same way. Only the scores move: the dead from 0.1 to
            1.0, the family from 0 to 0.8, the service from 0.2 to 0.8. Tradition still wants nothing to stand out,
            0.1.
          </p>
          <p className="tt-big">No duck, 0.52. A duck, 0.12. Their duck, 0.61.</p>
          <PairFigure
            n={2}
            panels={[
              ['bare', 'no duck'],
              ['plain', 'a duck, and nobody says why'],
              ['loved', 'a duck, and the dead loved rubber ducks'],
            ]}
            title="One funeral, three ways"
            how="It’s one funeral, so the widths match in all three. Only the heights change. The number above a column is how well that choice does by that part."
          />
          <p>
            With its reason, the duck beats no duck. It is the one thing in the room that is about this person, and
            a bare coffin has nothing like it.
          </p>
          <p>
            Without its reason, the same duck is for nothing a funeral is for. That is the sentence at the top of the
            page: the duck succeeds, or doesn’t, at what the situation intends. <U n={1} />
          </p>
          <p>
            So a choice can’t be scored until you know what it’s for. A duck that doesn’t line up with what the dead
            would have wanted is tacky. One that does is the right thing to bring. <U n={5} />
          </p>
          <PairTable
            pair={['bare', 'plain', 'loved']}
            n={1}
            title="The numbers behind the funeral"
            how="Every number is a guess. Type over one and the figures redraw. The parts are listed layer by layer."
          />
        </Section>

        <Section id="jeep">
          <p>
            Jeep owners leave rubber ducks on each other’s Jeeps. It means: nice Jeep, you’re one of us. The duck goes
            on the dashboard.
          </p>
          <p>
            A Jeep like that is parked on your street. You’re the one judging it, so you’re in the situation: one of
            the humans, and on an ordinary street the biggest part, 0.4. <U n={6} /> At the funeral you were 0.05. A
            funeral isn’t about you.
          </p>
          <p>With no duck it’s a Jeep, and you think what you think of Jeeps: 0.56.</p>
          <p>
            Add the duck. If you own a Jeep, it says hello: 1.0. If you don’t, it’s a bath toy in a grown-up’s truck:
            0.1. Between those two, no other number changes.
          </p>
          <p className="tt-big">No duck, 0.56. A duck, 0.35 if you don’t own a Jeep and 0.71 if you do.</p>
          <PairFigure
            n={3}
            panels={[
              ['unducked', 'no duck'],
              ['out', 'a duck, and you don’t own a Jeep'],
              ['in', 'a duck, and you own a Jeep too'],
            ]}
            title="One Jeep on your street, three ways"
            how="Find the column named “you”. It is the widest one, and between (b) and (c) the only one that changes."
          />
          <p>
            Most people don’t own a Jeep, so for most people the duck is tacky. When we call a thing tacky, our own
            column is usually the widest in the box.
          </p>
          <p>
            It is also the funeral again. The duck is on the dashboard for a reason, and the reason is a club. If you
            don’t know the club exists, you can’t see the reason, and you score the duck as if it had none.{' '}
            <U n={5} /> Find out what it means and your 0.1 might become 0.5. Type that into{' '}
            <R to="table-2">Table&nbsp;2</R>: the duck gets 0.51.
          </p>
          <p>
            In both places the duck beats no duck only where its reason is seen. Where it isn’t, no duck wins.
          </p>
          <p>
            Is taste subjective? Partly, and the box shows how much. On this street, 0.4 of it is you. The rest is the
            same whoever looks. <U n={2} />
          </p>
          <PairTable
            pair={['unducked', 'out', 'in']}
            n={2}
            title="The numbers behind the Jeep"
            how="The last two columns differ in one row: you."
          />
        </Section>

        <Section id="unproven">
          <p>Each of these is used above, where its number is. Each is a later post.</p>
          <ol className="tt-open">
            {UNPROVEN.map((claim, i) => (
              <li key={i} id={`unproven-${i + 1}`}>
                <span>{claim}</span>
              </li>
            ))}
          </ol>
        </Section>

        <footer className="tt-colophon" id="notes">
          <h2>How this was made</h2>
          <p>
            The theory is Ben Pieratt’s, from two years of notes to himself. The duck, the funeral, the Jeep, the six
            layers and the name are his. Claude, an AI model made by Anthropic, worked out the arithmetic, drew the
            figures and built the page.
          </p>
        </footer>
      </Worksheet>
    </article>
  )
}
