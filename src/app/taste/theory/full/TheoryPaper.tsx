import { Geist, Geist_Mono } from 'next/font/google'
import Link from 'next/link'
import {
  BuildFigure,
  CornerFigure,
  CornerTable,
  GridFigure,
  ListFigure,
  RoomFigure,
  RoomTable,
  Worksheet,
  WorkedSum,
} from './TheoryFigures'
import './theory.css'

/** The paper's reading face, and the face for its apparatus: numbers, labels, the contents. */
const sans = Geist({ subsets: ['latin'], variable: '--tf-face-sans', display: 'swap' })
const mono = Geist_Mono({ subsets: ['latin'], variable: '--tf-face-mono', display: 'swap' })

/** Every section, in order, as the contents list and the section heads both give it. */
const SECTIONS = {
  p1: { n: '1', label: 'Proposition', title: 'A situation is for something.' },
  p2: { n: '2', label: 'Proposition', title: 'Its intentions do not weigh the same.' },
  p3: { n: '3', label: 'Proposition', title: 'Each intention has a floor.' },
  p4: { n: '4', label: 'Proposition', title: 'A choice serves each intention to some degree.' },
  therefore: { n: '5', label: 'Therefore', title: 'Meeting every floor is appropriate. Clearing them is taste.' },
  studies: { n: '6', label: 'Studies', title: 'Three things, taken into three rooms.' },
  funeral: { n: '6.1', label: '', title: 'A funeral' },
  bath: { n: '6.2', label: '', title: 'A child’s bath' },
  jeep: { n: '6.3', label: '', title: 'A Jeep' },
  corner: { n: '7', label: 'Corollary', title: 'The larger room gets the last word.' },
  follows: { n: '8', label: 'What follows', title: 'What follows' },
  number: { n: '9', label: 'What kind of number this is', title: 'What kind of number this is' },
  notes: { n: '', label: '', title: 'The trail, and how this was made' },
} as const
type SectionId = keyof typeof SECTIONS
const SUBSECTIONS: Partial<Record<SectionId, SectionId[]>> = { studies: ['funeral', 'bath', 'jeep'] }
const TOP: SectionId[] = ['p1', 'p2', 'p3', 'p4', 'therefore', 'studies', 'corner', 'follows', 'number', 'notes']

function Contents() {
  const entry = (id: SectionId) => (
    <a href={`#${id}`}>
      <span className="tf-n">{SECTIONS[id].n}</span>
      <span className="tf-toc-title">{SECTIONS[id].title}</span>
    </a>
  )
  return (
    <nav className="tf-toc" aria-labelledby="contents">
      <h2 id="contents">Contents</h2>
      <ol>
        {TOP.map((id) => (
          <li key={id}>
            {entry(id)}
            {SUBSECTIONS[id] && (
              <ol>
                {SUBSECTIONS[id]!.map((sub) => (
                  <li key={sub}>{entry(sub)}</li>
                ))}
              </ol>
            )}
          </li>
        ))}
      </ol>
    </nav>
  )
}

/** A section: its number and kind, then, for the steps of the argument, the step itself, stated once. */
function Section({ id, statement = true, children }: { id: SectionId; statement?: boolean; children: React.ReactNode }) {
  const s = SECTIONS[id]
  return (
    <section className="tf-section" id={id}>
      <h2>
        <span className="tf-n">{s.n}</span>
        {s.label}
      </h2>
      {statement && <p className="tf-step">{s.title}</p>}
      {children}
    </section>
  )
}

function Subsection({ id, children }: { id: SectionId; children: React.ReactNode }) {
  return (
    <div className="tf-subsection" id={id}>
      <h3>
        <span className="tf-n">{SECTIONS[id].n}</span>
        {SECTIONS[id].title}
      </h3>
      {children}
    </div>
  )
}

/** A pointer to a figure or table on the page. */
const R = ({ to, children }: { to: string; children: React.ReactNode }) => (
  <a className="tf-ref" href={`#${to}`}>
    {children}
  </a>
)

/** A variable with its index, set the way a journal sets it. */
const V = ({ v, i = 'i' }: { v: string; i?: string }) => (
  <>
    <i>{v}</i>
    {/* An index that is a number is set upright. */}
    <sub className={/^\d+$/.test(i) ? 'tf-upright' : undefined}>{i}</sub>
  </>
)

export default function TheoryPaper() {
  return (
    <article className={`tf ${sans.variable} ${mono.variable}`}>
      <Worksheet>
        <header className="tf-head">
          <div className="tf-kicker">A working paper</div>
          <h1>A Theory of Taste</h1>
          <div className="tf-byline">Ben Pieratt, with Claude &middot; Draft, December 2026</div>
          <p className="tf-earlier">
            This is the long draft, written first. It counts floors and scores what clears them. The short version,{' '}
            <Link href="/taste/theory">p(taste)</Link>, drops the floors and adds up one number.
          </p>
          <p className="tf-lede">Taste is a measure of a subject&rsquo;s success within an environment&rsquo;s intent.</p>
          <p className="tf-intro">
            That sentence comes apart into four propositions. The first three describe the environment&rsquo;s intent,
            and the fourth the subject&rsquo;s success. Each needs only the ones before it. Together they tell
            appropriate from tasteful and put a number on the difference. Then they are worked through for three
            things, a rubber duck, a tuxedo and a golden retriever, each taken into three rooms: a funeral, a
            child&rsquo;s bath and a Jeep.
          </p>
        </header>

        <Contents />

        <Section id="p1">
          <p>No situation is neutral. Each one is for something, and usually for more than one thing:</p>
          <ul className="tf-examples">
            <li>A gallery is for (a) the work and (b) the people who come to look at it.</li>
            <li>An office party is for (a) letting off steam and (b) still being able to face each other on Monday.</li>
            <li>A funeral is for (a) the bereaved and (b) the dead.</li>
            <li>A child&rsquo;s bath is for (a) play and (b) getting clean.</li>
            <li>A trail ride is for (a) the drive and (b) the people in the other Jeeps.</li>
            <li>A street corner is for (a) getting where you are going and (b) leaving each other alone.</li>
          </ul>
          <p>
            Look closer and every list grows. At a funeral the bereaved need comfort without distraction, and the dead
            are owed respect. The day keeps a custom too: nothing should call attention to itself. And it includes you,
            who have to get through it as well. Call each of these an intention.
          </p>
          <ListFigure caption="Six situations, each listed along a line by what it is for. The last four, looked at more closely, are the rooms of §6 and §7. Nothing is weighed or scored yet." />
        </Section>

        <Section id="p2">
          <p>
            A funeral is more for the bereaved than for you, and more for the dead than for the custom. Give each
            intention a weight, <i>w</i>: its share of what is at stake. The shares add up to 1.
          </p>
          <BuildFigure
            stage="weigh"
            caption="The funeral’s list, each intention drawn as wide as its weight. The widths sum to 1."
          />
        </Section>

        <Section id="p3">
          <p>
            Below some threshold an intention is let down: the bereaved are distracted, the dead slighted, the custom
            broken. Call that threshold its floor, <i>f</i>: the least that would pass without complaint. Floors differ.
            The custom&rsquo;s is high. Yours is low, because people put up with a lot to be there.
          </p>
          <BuildFigure
            stage="floor"
            caption="A floor on each intention, drawn as a heavy rule: the least that would pass without complaint, on a scale from 0, not served at all, to 1, served as well as anything could be."
          />
        </Section>

        <Section id="p4">
          <p>
            Now bring in a choice: a tuxedo. Go down the list and score how well it serves each intention, <i>s</i>, on
            the same scale as the floors. It is black and formal, which shows the dead respect. But black tie is for
            evenings and celebrations: a few people will wonder where you are going afterwards, and the custom notices
            the satin. It clears every floor, two of them by nothing at all.
          </p>
          <p>These are four small questions, and each is easier to answer than &ldquo;is it tasteful?&rdquo;</p>
          <BuildFigure
            stage="score"
            caption={
              <>
                A tuxedo, scored against each intention. Gray is the part of a column that meets its floor; hatching is
                the part that clears it. Drawn from <R to="table-1">Table&nbsp;1</R>, column tux.
              </>
            }
          />
        </Section>

        <Section id="therefore">
          <p>
            A choice that misses any floor fails, whatever it does elsewhere: surplus on one line does not buy back a
            miss on another. A choice that reaches every floor is appropriate, and its taste is how much of the room
            above the floors it fills:
          </p>
          <div
            className="tf-formula"
            role="math"
            aria-label="T equals the sum, over every intention, of its weight times its score less its floor, divided by the sum of its weight times one less its floor"
          >
            <i>T</i> ={' '}
            <span className="tf-frac">
              <span>
                &Sigma; <V v="w" /> (<V v="s" /> &minus; <V v="f" />)
              </span>
              <span>
                &Sigma; <V v="w" /> (1 &minus; <V v="f" />)
              </span>
            </span>
          </div>
          <p className="tf-cond">
            when every <V v="s" /> &ge; <V v="f" />
          </p>
          <p>
            <i>T</i> is 0 for a choice that only just meets every floor, and 1 for one that could not be better. For
            the tuxedo, with one term for each line of <R to="fig-4">Fig.&nbsp;4</R>:
          </p>
          <WorkedSum />
          <p>
            Where tasteful starts is a convention, like where tall starts. Put it at a half, and every choice lands in
            one of three bins: tasteless if it misses a floor, appropriate if it clears them all with <i>T</i> under a
            half, tasteful if <i>T</i> is a half or more. Those are the three buttons on the{' '}
            <Link href="/taste">Play</Link> page. The tuxedo is appropriate.
          </p>
          <p>
            That is the definition, term for term. The subject is the choice. The environment is the list. Its intent
            is the weights and the floors. Success is the scores, read against the floors. The measure is <i>T</i>.
          </p>
          <p>
            This is how a p(doom) estimate is built: one unanswerable question is broken into lines, each line gets a
            number, and the numbers are combined. A p(doom) multiplies its lines, because they form a chain and every
            link has to hold. Here the floors are the chain: miss one and the choice fails. Above the floors the lines
            sit side by side, so the surplus adds.
          </p>
        </Section>

        <Section id="studies">
          <p>
            A rubber duck, a tuxedo and a golden retriever: a toy, a garment and an animal. Each is taken into a
            funeral, a child&rsquo;s bath and a Jeep out on a trail ride. A room keeps its list, its weights and its
            floors from one thing to the next, and only the scores change. That is the definition taken literally: the
            environment&rsquo;s intent holds still while the subject changes.
          </p>
          <p>
            <R to="fig-5">Fig.&nbsp;5</R> shows all nine. Read across a row and the thing holds still while the verdict
            changes. Read down a column and the room holds still while the thing changes. Every row and every column
            has more than one verdict, and the funeral has all three.
          </p>
          <GridFigure
            caption={
              <>
                Nine studies. Things down the side, rooms across the top. Each panel is drawn as in Fig.&nbsp;4 with its
                labels taken off, and carries its verdict: <i>T</i> for a choice that clears every floor, the number of
                floors missed for one that does not. A dashed box is a shortfall, the part of a floor a thing does not
                reach. Drawn from Tables 1 to 3, and redrawn when they change.
              </>
            }
          />

          <Subsection id="funeral">
            <p>
              The room from Figs. 2 to 4. The duck misses three floors: a bath toy reads as a joke, and a joke at a
              funeral lets down the bereaved, the dead and the custom at once. The tuxedo just clears. The golden
              retriever is tasteful, which may surprise. The bereaved are the heaviest line, and a calm dog serves them
              better than anything else on this page; some funeral homes now keep a dog for that reason. Its weak line
              is the custom, and it sits exactly on that floor.
            </p>
            <RoomFigure
              room="funeral"
              n={6}
              caption={
                <>
                  The three things at a funeral, each drawn as in Fig.&nbsp;4 and given its verdict. Numbers from{' '}
                  <R to="table-1">Table&nbsp;1</R>.
                </>
              }
            />
            <RoomTable
              room="funeral"
              n={1}
              caption="A funeral, worked, with a column of scores for each thing. Every number is an estimate: change any of them and every figure drawn from it changes."
            />
          </Subsection>

          <Subsection id="bath">
            <p>
              The duck is the most obvious choice in the grid and one of the most tasteful. It gives the child something
              to play with and the parent something to wash around, and it keeps the water in the tub. The tuxedo is
              absurd, and appropriate: a parent in black tie can still get a child clean, and no floor is missed. The
              golden retriever is the child&rsquo;s favourite and nobody else&rsquo;s. It scores 0.9 on the
              child&rsquo;s line and misses the parent&rsquo;s floor, bedtime&rsquo;s and the house&rsquo;s.
            </p>
            <RoomFigure
              room="bath"
              n={7}
              caption={
                <>
                  The three things in a child&rsquo;s bath. Numbers from <R to="table-2">Table&nbsp;2</R>.
                </>
              }
            />
            <RoomTable room="bath" n={2} caption="A child’s bath, worked." />
          </Subsection>

          <Subsection id="jeep">
            <p>
              Jeep owners leave rubber ducks on each other&rsquo;s Jeeps, and many line up the ones they get along the
              dashboard. Out on a trail ride, among other Jeeps, the heaviest line is the other owners, looking for one
              of their own, and nothing answers them like a duck. The golden retriever riding along is nearly as good.
              The tuxedo misses the trail&rsquo;s floor, because it cannot take mud.
            </p>
            <RoomFigure
              room="jeep"
              n={8}
              caption={
                <>
                  The three things in a Jeep on a trail ride. Numbers from <R to="table-3">Table&nbsp;3</R>.
                </>
              }
            />
            <RoomTable room="jeep" n={3} caption="A Jeep on a trail ride, worked." />
          </Subsection>
        </Section>

        <Section id="corner">
          <p>
            Now drive the Jeep into town and park it on a street corner. The ducks have not moved. The room has. Three
            lines came with the Jeep and keep their floors: the drive, the owner and the other owners. The trail stayed
            behind. Two lines arrived: passers-by, who want to be left alone, and the custom of a street, which asks
            grown-ups to look like grown-ups. The ducks leave passers-by alone and miss the custom&rsquo;s floor. Among
            Jeeps they were tasteful. On the corner they are tasteless.
          </p>
          <CornerFigure
            n={9}
            caption={
              <>
                (a) The ducks on a trail ride, as in Fig.&nbsp;8a. (b) The same ducks on a street corner. The other
                owners&rsquo; column narrows from 0.35 to 0.10, too narrow now for its name, and is marked with its
                line number, 5. Two columns arrive, and the ducks fall short of one. Numbers from{' '}
                <R to="table-3">Tables&nbsp;3</R> and <R to="table-4">4</R>.
              </>
            }
          />
          <p>
            <i>Proof.</i> Nothing here depends on ducks. When a choice comes into view of more people, their lines join
            its list, and that does two things, both already in the propositions. The lines that were there lose
            weight, because a weight is a share (§2) and there are more lines to share it: the other owners go from
            0.35 to 0.10. And the new lines bring floors (§3), which a choice has to clear whatever it scores
            elsewhere. Exactly: <i>T</i> is the average of a list&rsquo;s parts, each weighted by its room,{' '}
            <i>R</i> = &Sigma; <i>w</i>(1 &minus; <i>f</i>):
          </p>
          <div
            className="tf-formula"
            role="math"
            aria-label="T equals R1 T1 plus R2 T2, over R1 plus R2"
          >
            <i>T</i> ={' '}
            <span className="tf-frac">
              <span>
                <V v="R" i="1" />
                <V v="T" i="1" /> + <V v="R" i="2" />
                <V v="T" i="2" />
              </span>
              <span>
                <V v="R" i="1" /> + <V v="R" i="2" />
              </span>
            </span>
          </div>
          <p className="tf-cond">part 1 the lines that were there, part 2 the lines that joined</p>
          <p>
            The more weight the newcomers carry, the larger <V v="R" i="2" />, and the closer <i>T</i> comes to{' '}
            <V v="T" i="2" />, the score on lines the choice was never made for. If it misses a floor in part 2 there is
            no <i>T</i> at all. <span className="tf-qed">&#8718;</span>
          </p>
          <p>
            So a subculture&rsquo;s verdict holds only where the subculture is the whole room. Wherever a larger room
            can see in, it decides: the context outranks the thing, and the larger context outranks the smaller.
          </p>
          <p>
            This is the cell most open to argument, and the argument is one number. Lower the custom&rsquo;s floor in{' '}
            <R to="table-4">Table&nbsp;4</R> to 0.1, as someone who finds the ducks merely goofy would, and they pass:
            appropriate, <i>T</i>&nbsp;=&nbsp;0.41.
          </p>
          <CornerTable
            n={4}
            caption="The Jeep on a street corner, scored for the ducks. Lines 1, 4 and 5 came from Table 3 and keep their floors."
          />
        </Section>

        <Section id="follows" statement={false}>
          <ol className="tf-follows">
            <li>
              <p>
                <strong>Taste is not a property of the object.</strong> The duck is tasteful in a bath and on a
                dashboard, and tasteless at a funeral: the top row of <R to="fig-5">Fig.&nbsp;5</R>. The duck did not
                change. The table did.
              </p>
            </li>
            <li>
              <p>
                <strong>Appropriate is not tasteful.</strong> Appropriateness asks whether anything failed. Taste asks
                how far past the floors a choice went. At the funeral the tuxedo and the dog both clear every floor, and
                only the dog fills more than half the room. Etiquette is a set of floors, written down for the
                situations that come up most.
              </p>
            </li>
            <li>
              <p>
                <strong>Absurd is not tasteless.</strong> A tuxedo at bath time is absurd, and it misses no one&rsquo;s
                floor (<R to="fig-7">Fig.&nbsp;7b</R>). The ducks on the street corner are not tasteless for being
                absurd. They are tasteless because the street has a floor that they miss.
              </p>
            </li>
            <li>
              <p>
                <strong>Taste is not novelty.</strong> The duck in the bath is the most expected choice in the grid and
                one of the most tasteful. Nothing on the bath&rsquo;s list asks to be surprised. Where a room does want
                surprise, at an opening say, surprise is a line like any other.
              </p>
            </li>
            <li>
              <p>
                <strong>Coherent is not tasteful.</strong> Coherence is the same measure turned inward: each part of a
                choice scored against the rest of it. A tuxedo with studs, cummerbund and patent shoes is perfectly
                coherent, and it still cannot take mud. Coherence usually helps, because most lists include a line that
                wants a choice to read as one thing. It is part of a line, not the sum.
              </p>
            </li>
            <li>
              <p>
                <strong>Preference is one line.</strong> It is the chooser&rsquo;s own line, read alone. A child would
                have the dog in the bath every night. Vulgarity is surplus on your own line, paid for with someone
                else&rsquo;s floor.
              </p>
            </li>
            <li>
              <p>
                <strong>Good taste is a record.</strong> A person&rsquo;s taste is the <i>T</i> of their choices across
                many situations. Keeping it high takes all four propositions: seeing the lines other people miss,
                weighing them as the situation does rather than as you would, knowing where the floors are, and finding
                or making something that clears them. The first three are judgment and the last is craft. A critic
                needs the judgment; a maker needs both. Etiquette covers the situations whose tables are written down.
                Taste shows where nobody has written one.
              </p>
            </li>
            <li>
              <p>
                <strong>A disagreement about taste is a disagreement about a line.</strong> Two people who judge one
                choice differently are using different lists, weights, floors or scores, and the table shows which.
                Whether a dog belongs at a funeral comes down to the custom&rsquo;s floor. At 0.6 the golden retriever
                just clears it. Raise it to 0.7 in <R to="table-1">Table&nbsp;1</R>, as a stricter family would, and the
                dog is tasteless, and so is the tuxedo. Funerals have begun to let dogs in. In these terms, that is a
                floor coming down.
              </p>
            </li>
            <li>
              <p>
                <strong>Elegance and slop are the two ends.</strong> An elegant choice clears many floors by a lot at
                once, especially floors that pull against each other. The duck in the bath is a small example: the
                child wants to play, bedtime wants calm, and it serves both. Slop is made without a table, and when it
                clears a floor it does so by luck.
              </p>
            </li>
          </ol>
        </Section>

        <Section id="number" statement={false}>
          <p>
            <i>T</i> is the same kind of number as p(doom): a guess with a structure. Every weight, floor and score on
            this page was set by hand. The structure does not make the guess right. It makes it explicit, so that a
            disagreement can be found on a line, and it makes it measurable, because each input could be collected
            instead of guessed.
          </p>
          <p>
            Measuring would mean asking. Have the people in a situation share out 100 points among its intentions, say
            where &ldquo;would pass without complaint&rdquo; starts, and rate a choice against each line. That swaps one
            person&rsquo;s guesses for many people&rsquo;s estimates. It is better, and it is still estimates.
          </p>
          <p>
            Verifying would mean the theory risking something. It makes two claims that could turn out false. People
            asked separately should write similar tables for the same situation; if they do not, the table belongs to
            whoever writes it, not to the situation. And verdicts worked out from those tables should predict the
            verdicts people give directly, such as the votes Taste.Tennis collects. Neither test has been run. This
            paper offers the method, not the proof.
          </p>
          <p>Still open, and under both: who gets to write the list.</p>
        </Section>

        <footer className="tf-colophon" id="notes">
          <h2>The trail</h2>
          <ol className="tf-trail">
            <li>
              <span>Sep 2024</span>Taste is the aesthetic of wisdom, the artful use of information.
            </li>
            <li>
              <span>Oct 2024</span>Taste is a quantity of category.
            </li>
            <li>
              <span>Dec 2025</span>Taste can&rsquo;t be an attribute of an entity.
            </li>
            <li>
              <span>Mar 2026</span>Taste is an expression of care.
            </li>
            <li>
              <span>Aug 2026</span>Taste is an envelope.
            </li>
            <li>
              <span>Now</span>Taste is a measure of a subject&rsquo;s success within an environment&rsquo;s intent.
            </li>
          </ol>

          <h2>How this was made</h2>
          <p>
            The theory is Ben Pieratt&rsquo;s, worked out in notes to himself over two years. The dated lines above are
            from those notes. The floors came later, from his question of whether meeting a threshold and surpassing it
            should count differently. The duck, the tuxedo, the Jeep, the bath and the street corner are his examples;
            the golden retriever is from the Taste.Tennis deck. Claude, an AI model made by Anthropic, read the notes,
            set the argument out as propositions, drew the figures and built the page. Every weight, floor and score in
            the tables is an estimate, set by hand to show the method.
          </p>
        </footer>
      </Worksheet>
    </article>
  )
}
