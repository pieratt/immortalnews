'use client'

import { createContext, useContext, useState } from 'react'
import {
  BATH,
  CHOICES,
  CORNER,
  DUCK,
  EXAMPLES,
  FUNERAL,
  JEEP,
  judge,
  ROOMS,
  shortName,
  study,
  THINGS,
  TUX,
  type Choice,
  type Intention,
  type Line,
  type Reading,
  type Situation,
} from './scenes'

const f2 = (n: number | null) => (n === null ? '–' : n.toFixed(2))
const f1 = (n: number) => n.toFixed(1)
/** Two decimals, so the server and the browser print the same coordinates. */
const px = (n: number) => Math.round(n * 100) / 100
const cap = (s: string) => s[0].toUpperCase() + s.slice(1)
const clamp01 = (text: string) => Math.min(1, Math.max(0, parseFloat(text) || 0))
const sum = (ns: number[]) => ns.reduce((a, b) => a + b, 0)

/** The rooms are named by key across the server/client boundary, where objects arrive as copies. */
export type RoomKey = 'funeral' | 'bath' | 'jeep'
const ROOM: Record<RoomKey, Situation> = { funeral: FUNERAL, bath: BATH, jeep: JEEP }
const LETTER = ['a', 'b', 'c']

/* ------------------------------------------------------------------ */
/* The worksheet                                                       */
/*                                                                     */
/* Every number in Tables 1 to 4 can be changed, and every figure is   */
/* drawn from whatever the tables say. Cells hold text, so a number    */
/* can be half typed.                                                  */
/* ------------------------------------------------------------------ */

type Cells = Record<string, string[]>

const SITUATIONS = [...new Set(CHOICES.map((c) => c.situation))]

function authored(): Cells {
  const cells: Cells = {}
  for (const sit of SITUATIONS) {
    cells[`${sit.key}.w`] = sit.intentions.map((it) => it.w.toFixed(2))
    cells[`${sit.key}.f`] = sit.intentions.map((it) => it.f.toFixed(1))
  }
  for (const c of CHOICES) cells[`${c.key}.s`] = c.s.map((v) => v.toFixed(1))
  return cells
}
const AUTHORED = authored()

interface Sheet {
  cells: Cells
  set: (key: string, i: number, value: string) => void
  reset: (keys: string[]) => void
}

const SheetContext = createContext<Sheet>({ cells: AUTHORED, set: () => {}, reset: () => {} })

/** Holds the numbers for the whole paper, and the hatching every figure uses. */
export function Worksheet({ children }: { children: React.ReactNode }) {
  const [cells, setCells] = useState(AUTHORED)
  const set = (key: string, i: number, value: string) =>
    setCells((prev) => ({ ...prev, [key]: prev[key].map((v, j) => (j === i ? value : v)) }))
  const reset = (keys: string[]) =>
    setCells((prev) => ({ ...prev, ...Object.fromEntries(keys.map((k) => [k, AUTHORED[k]])) }))
  return (
    <SheetContext.Provider value={{ cells, set, reset }}>
      <svg className="tf-defs" width="0" height="0" aria-hidden="true">
        <defs>
          <pattern id="tf-hatch" width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
            <line x1="0" y1="0" x2="0" y2="6" stroke="#111" strokeWidth="0.9" />
          </pattern>
        </defs>
      </svg>
      {children}
    </SheetContext.Provider>
  )
}

function useSheet() {
  const { cells, set, reset } = useContext(SheetContext)
  const intentions = (sit: Situation): Intention[] =>
    sit.intentions.map((it, i) => ({
      ...it,
      w: clamp01(cells[`${sit.key}.w`][i]),
      f: clamp01(cells[`${sit.key}.f`][i]),
    }))
  const lines = (c: Choice): Line[] =>
    intentions(c.situation).map((it, i) => ({ w: it.w, f: it.f, s: clamp01(cells[`${c.key}.s`][i]) }))
  /** A choice's lines, ready to plot. */
  const cols = (c: Choice, scored = true): Col[] => {
    const ls = lines(c)
    return intentions(c.situation).map((it, i) => ({
      label: shortName(it),
      w: it.w,
      f: it.f,
      s: scored ? ls[i].s : undefined,
    }))
  }
  const keys = (choices: Choice[]) => [
    ...new Set(choices.flatMap((c) => [`${c.situation.key}.w`, `${c.situation.key}.f`, `${c.key}.s`])),
  ]
  const changed = (ks: string[]) => ks.some((k) => cells[k].some((v, i) => clamp01(v) !== clamp01(AUTHORED[k][i])))
  const input = (key: string, i: number, label: string) => (
    <input
      type="number"
      min={0}
      max={1}
      step={key.endsWith('.w') ? 0.05 : 0.1}
      value={cells[key][i]}
      onChange={(e) => set(key, i, e.target.value)}
      aria-label={label}
    />
  )
  return { intentions, lines, cols, keys, changed, input, reset }
}

/* ------------------------------------------------------------------ */
/* The plot                                                            */
/*                                                                     */
/* One figure, built up over the paper. The base of a unit square is   */
/* divided among the things a situation is for, each as wide as its    */
/* weight (Fig. 2). Each gets a floor, a heavy rule at the least that  */
/* would pass (Fig. 3). A choice raises a column on each: gray where   */
/* it meets the floor, hatched where it clears it, a dashed box where  */
/* it falls short (Fig. 4 on). Black line on white, italic variables.  */
/* ------------------------------------------------------------------ */

interface Col {
  label: string
  w: number
  f: number
  s?: number
}

type Stage = 'weigh' | 'floor' | 'score'

/** A curly brace under the span x0..x1, pointing down. */
function brace(x0: number, x1: number, y: number, h = 6) {
  const m = (x0 + x1) / 2
  const q = Math.min(h, (x1 - x0) / 4)
  return `M${px(x0)} ${y}q0 ${h} ${px(q)} ${h}L${px(m - q)} ${y + h}q${px(q)} 0 ${px(q)} ${h}q0 ${-h} ${px(q)} ${-h}L${px(x1 - q)} ${y + h}q${px(q)} 0 ${px(q)} ${-h}`
}

/** Where each column starts and ends along a base from x to x + width. */
function spans(rows: { w: number }[], x: number, width: number) {
  const total = sum(rows.map((r) => r.w))
  let at = x
  return rows.map((r) => {
    const x0 = at
    at += (total > 0 ? r.w / total : 1 / rows.length) * width
    return { x0, x1: at, mid: (x0 + at) / 2, wide: at - x0 }
  })
}

/** Gray to the floor, hatched above it, a dashed box where a score falls short. */
function Columns({
  rows,
  at,
  yOf,
  unit,
}: {
  rows: Col[]
  at: ReturnType<typeof spans>
  yOf: (v: number) => number
  unit: number
}) {
  return (
    <>
      {at.map((c, i) => {
        const s = rows[i].s ?? 0
        const f = rows[i].f
        const met = Math.min(s, f)
        return (
          <g key={i}>
            {met > 0 && <rect className="met" x={px(c.x0)} y={yOf(met)} width={px(c.wide)} height={px(met * unit)} />}
            {s > f && (
              <rect className="surplus" x={px(c.x0)} y={yOf(s)} width={px(c.wide)} height={px((s - f) * unit)} />
            )}
            {s > 0 && <rect className="col" x={px(c.x0)} y={yOf(s)} width={px(c.wide)} height={px(s * unit)} />}
            {s < f && (
              <rect
                className="short"
                x={px(c.x0 + 1)}
                y={yOf(f)}
                width={px(Math.max(0, c.wide - 2))}
                height={px((f - s) * unit)}
              />
            )}
          </g>
        )
      })}
    </>
  )
}

function Floors({ rows, at, yOf }: { rows: Col[]; at: ReturnType<typeof spans>; yOf: (v: number) => number }) {
  return (
    <>
      {at.map((c, i) => (
        <line
          key={i}
          className="floor"
          x1={px(c.x0 + 2)}
          y1={yOf(rows[i].f)}
          x2={px(Math.max(c.x0 + 2, c.x1 - 2))}
          y2={yOf(rows[i].f)}
        />
      ))}
    </>
  )
}

function Plot({
  cols: rows,
  stage,
  compact,
  title,
  note,
}: {
  cols: Col[]
  stage: Stage
  /** A panel in a stack: no braces, no score labels. */
  compact?: boolean
  title?: string
  /** Set at the top right, opposite the title. */
  note?: React.ReactNode
}) {
  const g = compact ? { L: 34, PW: 476, TOP: 30, PH: 80, below: 24 } : { L: 60, PW: 440, TOP: 16, PH: 176, below: 80 }
  const y0 = g.TOP + g.PH
  const yOf = (v: number) => px(y0 - v * g.PH)
  const right = g.L + g.PW
  const top = stage === 'weigh' ? y0 - 16 : 0
  const plotted = stage !== 'weigh'
  const total = sum(rows.map((r) => r.w))
  const at = spans(rows, g.L, g.PW)

  return (
    <svg
      className={compact ? 'tf-sci compact' : 'tf-sci'}
      viewBox={`0 ${top} 520 ${y0 + g.below - top}`}
      aria-hidden="true"
    >
      {title && (
        <text className="title" x={g.L} y={g.TOP - 13}>
          {title}
        </text>
      )}
      {note && (
        <text className="note" x={right} y={g.TOP - 13} textAnchor="end">
          {note}
        </text>
      )}

      {plotted && (
        <>
          {/* The unit square, and its vertical axis. */}
          <path className="frame" d={`M${g.L} ${g.TOP}H${right}V${y0}`} />
          <line className="axis" x1={g.L} y1={y0} x2={g.L} y2={g.TOP} />
          {(compact ? [0, 1] : [0, 0.5, 1]).map((v) => (
            <g key={v}>
              <line className="axis" x1={g.L - 5} y1={yOf(v)} x2={g.L} y2={yOf(v)} />
              <text className="num" x={g.L - 9} y={yOf(v) + 4} textAnchor="end">
                {v}
              </text>
            </g>
          ))}
          {!compact && (
            <text className="label" textAnchor="middle" transform={`translate(18 ${g.TOP + g.PH / 2}) rotate(-90)`}>
              served, <tspan className="var">s</tspan>
            </text>
          )}
        </>
      )}

      {stage === 'score' && <Columns rows={rows} at={at} yOf={yOf} unit={g.PH} />}
      {plotted && <Floors rows={rows} at={at} yOf={yOf} />}

      {/* Floors are labelled until the scores arrive; then the scores are. */}
      {plotted &&
        !compact &&
        at.map((c, i) => {
          const r = rows[i]
          const value = stage === 'floor' ? r.f : (r.s ?? 0)
          const y = (stage === 'floor' ? yOf(r.f) : yOf(Math.max(r.s ?? 0, r.f))) - 8
          return (
            c.wide > 22 && (
              <text key={i} className="num halo" x={px(c.mid)} y={px(y)} textAnchor="middle">
                {f1(value)}
              </text>
            )
          )
        })}

      {/* The base: what the situation is for. */}
      <line className="axis" x1={g.L} y1={y0} x2={right} y2={y0} />
      {[g.L, ...at.map((c) => c.x1)].map((bx, i) => (
        <line key={i} className="axis" x1={px(bx)} y1={y0 - 5} x2={px(bx)} y2={y0 + 5} />
      ))}
      {at.map((c, i) => {
        const label = rows[i].label
        const fits = c.wide > label.length * (compact ? 6.3 : 6.7)
        return (
          <g key={i}>
            <text className="name" x={px(c.mid)} y={y0 + (compact ? 18 : 20)} textAnchor="middle">
              {fits ? label : c.wide > 12 ? i + 1 : ''}
            </text>
            {!compact && c.wide > 30 && (
              <>
                <path className="brace" d={brace(c.x0 + 3, c.x1 - 3, y0 + 28)} />
                <text className="num" x={px(c.mid)} y={y0 + 56} textAnchor="middle">
                  {f2(total > 0 ? rows[i].w / total : null)}
                </text>
              </>
            )}
          </g>
        )
      })}
      {!compact && (
        <text className="label" x={g.L + g.PW / 2} y={y0 + 76} textAnchor="middle">
          weight, <tspan className="var">w</tspan>
        </text>
      )}
    </svg>
  )
}

function verdictNote(r: Reading): React.ReactNode {
  if (r.verdict === 'tasteless') {
    const n = r.unmet.length
    return (
      <>
        <tspan className="verdict">tasteless</tspan>, {n} floor{n === 1 ? '' : 's'} missed
      </>
    )
  }
  if (!r.verdict) return '–'
  return (
    <>
      <tspan className="verdict">{r.verdict}</tspan>, <tspan className="var">T</tspan> = {f2(r.T)}
    </>
  )
}

/* ------------------------------------------------------------------ */
/* Plates: a figure with its caption under it, a table with its        */
/* caption over it                                                     */
/* ------------------------------------------------------------------ */

function Fig({ n, caption, children }: { n: number; caption: React.ReactNode; children: React.ReactNode }) {
  return (
    <figure className="tf-plate" id={`fig-${n}`}>
      {children}
      <figcaption>
        <span className="tf-label">Fig. {n}</span> {caption}
      </figcaption>
    </figure>
  )
}

/** Fig. 1: a handful of situations, each listed by what it is for. */
export function ListFigure({ caption }: { caption: React.ReactNode }) {
  const LX = 118
  const RX = 512
  const PITCH = 46
  const FIRST = 14
  const height = FIRST + (EXAMPLES.length - 1) * PITCH + 30
  return (
    <Fig n={1} caption={caption}>
      <svg className="tf-sci" viewBox={`0 0 520 ${height}`} aria-hidden="true">
        {EXAMPLES.map((ex, r) => {
          const y = FIRST + r * PITCH
          const seg = (RX - LX) / ex.items.length
          return (
            <g key={ex.where}>
              <text className="where" x={0} y={y + 4}>
                {ex.where}
              </text>
              <line className="axis" x1={LX} y1={y} x2={RX} y2={y} />
              {[...ex.items, ''].map((_, i) => (
                <line key={i} className="axis" x1={px(LX + i * seg)} y1={y - 5} x2={px(LX + i * seg)} y2={y + 5} />
              ))}
              {ex.items.map((item, i) => (
                <text key={item} className="name" x={px(LX + (i + 0.5) * seg)} y={y + 21} textAnchor="middle">
                  {item}
                </text>
              ))}
            </g>
          )
        })}
      </svg>
    </Fig>
  )
}

const TUXEDO = study(FUNERAL, TUX)

/** Figs. 2 to 4: the funeral weighed, given floors, and a tuxedo scored against it. */
export function BuildFigure({ stage, caption }: { stage: Stage; caption: React.ReactNode }) {
  const sheet = useSheet()
  const n = { weigh: 2, floor: 3, score: 4 }[stage]
  return (
    <Fig n={n} caption={caption}>
      <Plot cols={sheet.cols(TUXEDO, stage === 'score')} stage={stage} />
    </Fig>
  )
}

/** The formula with the tuxedo's numbers put in, one term per line of Fig. 4. */
export function WorkedSum() {
  const sheet = useSheet()
  const lines = sheet.lines(TUXEDO)
  const r = judge(lines)
  if (r.T === null) {
    return (
      <p className="tf-worked-note">
        With the numbers now in Table&nbsp;1 the tuxedo {r.verdict === 'tasteless' ? 'misses a floor' : 'has nothing at stake'}, so
        there is no <i>T</i> to work out: it is {r.verdict ?? 'unjudged'}.
      </p>
    )
  }
  const terms = lines.map((l) => l.w * (l.s - l.f))
  const rooms = lines.map((l) => l.w * (1 - l.f))
  return (
    <div
      className="tf-worked"
      role="math"
      aria-label={`For the tuxedo, T equals ${f2(sum(terms))} over ${f2(sum(rooms))}, which is ${f2(r.T)}`}
    >
      <i>T</i>
      <span className="tf-eq">=</span>
      <span className="tf-frac">
        <span>{terms.map(f2).join(' + ')}</span>
        <span>{rooms.map(f2).join(' + ')}</span>
      </span>
      <span className="tf-eq">=</span>
      <span className="tf-frac">
        <span>{f2(sum(terms))}</span>
        <span>{f2(sum(rooms))}</span>
      </span>
      <span className="tf-eq">=</span>
      <b>{f2(r.T)}</b>
    </div>
  )
}

/** One study at a glance: a panel of Fig. 4 with its labels taken off. */
function Mini({ x, y, w, h, lines }: { x: number; y: number; w: number; h: number; lines: Line[] }) {
  const rows: Col[] = lines.map((l) => ({ label: '', ...l }))
  const at = spans(rows, x, w)
  const yOf = (v: number) => px(y + h - v * h)
  const r = judge(lines)
  return (
    <g>
      <rect className="frame" x={x} y={y} width={w} height={h} />
      <Columns rows={rows} at={at} yOf={yOf} unit={h} />
      <Floors rows={rows} at={at} yOf={yOf} />
      <line className="axis" x1={x} y1={y + h} x2={x + w} y2={y + h} />
      {[x, ...at.map((c) => c.x1)].map((bx, i) => (
        <line key={i} className="axis" x1={px(bx)} y1={y + h} x2={px(bx)} y2={y + h + 4} />
      ))}
      <text className="verdict" x={x} y={y + h + 20}>
        {r.verdict ?? '–'}
      </text>
      <text className="num" x={x + w} y={y + h + 20} textAnchor="end">
        {r.verdict === 'tasteless' ? `${r.unmet.length} missed` : r.T === null ? '' : f2(r.T)}
      </text>
    </g>
  )
}

/** Fig. 5: the nine studies, things down the side and rooms across the top. */
export function GridFigure({ caption }: { caption: React.ReactNode }) {
  const sheet = useSheet()
  const LW = 70
  const GAP = 18
  const CW = (520 - LW - 2 * GAP) / 3
  const HEAD = 32
  const PH = 64
  const ROW = PH + 58
  const height = HEAD + THINGS.length * ROW - 26
  return (
    <Fig n={5} caption={caption}>
      <svg className="tf-sci tf-grid" viewBox={`0 0 520 ${height}`} aria-hidden="true">
        {ROOMS.map((room, j) => (
          <text key={room.key} className="head" x={px(LW + j * (CW + GAP) + CW / 2)} y={14} textAnchor="middle">
            {room.name}
          </text>
        ))}
        {THINGS.map((thing, i) => {
          const y = HEAD + i * ROW
          const words = thing.name.replace(/^an? /, '').split(' ')
          return (
            <g key={thing.key}>
              <text className="where" x={0} y={y + PH / 2 + (words.length > 1 ? -4 : 4)}>
                {words.map((word, k) => (
                  <tspan key={word} x={0} dy={k ? 16 : 0}>
                    {word}
                  </tspan>
                ))}
              </text>
              {ROOMS.map((room, j) => (
                <Mini
                  key={room.key}
                  x={px(LW + j * (CW + GAP))}
                  y={y}
                  w={px(CW)}
                  h={PH}
                  lines={sheet.lines(study(room, thing))}
                />
              ))}
            </g>
          )
        })}
      </svg>
    </Fig>
  )
}

/** Figs. 6 to 8: one room, the three things in it, one panel each. */
export function RoomFigure({ room, n, caption }: { room: RoomKey; n: number; caption: React.ReactNode }) {
  const sheet = useSheet()
  const sit = ROOM[room]
  return (
    <Fig n={n} caption={caption}>
      <div className="tf-stack">
        {THINGS.map((thing, k) => {
          const c = study(sit, thing)
          return (
            <Plot
              key={c.key}
              cols={sheet.cols(c)}
              stage="score"
              compact
              title={`(${LETTER[k]}) ${thing.name}`}
              note={verdictNote(judge(sheet.lines(c)))}
            />
          )
        })}
      </div>
    </Fig>
  )
}

/** Fig. 9: the ducks on a trail ride, and the same ducks on a street corner. */
export function CornerFigure({ n, caption }: { n: number; caption: React.ReactNode }) {
  const sheet = useSheet()
  const panels: [string, Choice][] = [
    ['(a) on a trail ride, among Jeeps', study(JEEP, DUCK)],
    ['(b) on a street corner', CORNER],
  ]
  return (
    <Fig n={n} caption={caption}>
      <div className="tf-stack">
        {panels.map(([title, c]) => (
          <Plot
            key={c.key}
            cols={sheet.cols(c)}
            stage="score"
            compact
            title={title}
            note={verdictNote(judge(sheet.lines(c)))}
          />
        ))}
      </div>
    </Fig>
  )
}

function Result({ reading }: { reading: Reading }) {
  return (
    <>
      {f2(reading.T)}
      <span className="tf-verdict">{reading.verdict ?? '–'}</span>
    </>
  )
}

function TableCaption({
  n,
  caption,
  keys,
}: {
  n: number
  caption: React.ReactNode
  keys: string[]
}) {
  const sheet = useSheet()
  return (
    <figcaption>
      <span className="tf-label">Table {n}</span> {caption}
      {sheet.changed(keys) && (
        <>
          {' '}
          <button onClick={() => sheet.reset(keys)}>Reset</button>
        </>
      )}
    </figcaption>
  )
}

/** Tables 1 to 3: one room, worked, with a column of scores for each thing. */
export function RoomTable({ room, n, caption }: { room: RoomKey; n: number; caption: React.ReactNode }) {
  const sheet = useSheet()
  const sit = ROOM[room]
  const choices = THINGS.map((thing) => study(sit, thing))
  return (
    <figure className="tf-plate tf-table" id={`table-${n}`}>
      <TableCaption n={n} caption={caption} keys={sheet.keys(choices)} />
      <table>
        <thead>
          <tr className="tf-span">
            <th colSpan={4} />
            <th colSpan={choices.length} className="tf-spanned">
              <i>s</i>
            </th>
          </tr>
          <tr>
            <th />
            <th>Intention</th>
            <th>
              <i>w</i>
            </th>
            <th>
              <i>f</i>
            </th>
            {choices.map((c) => (
              <th key={c.key}>{c.thing.short}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {sit.intentions.map((it, i) => (
            <tr key={it.name}>
              <td>{i + 1}</td>
              <td>
                <b>{cap(it.name)}</b> {it.wants}
              </td>
              <td>{sheet.input(`${sit.key}.w`, i, `Weight for ${it.name}, ${sit.name}`)}</td>
              <td>{sheet.input(`${sit.key}.f`, i, `Floor for ${it.name}, ${sit.name}`)}</td>
              {choices.map((c) => (
                <td key={c.key}>{sheet.input(`${c.key}.s`, i, `Score for ${it.name}, ${c.label}`)}</td>
              ))}
            </tr>
          ))}
        </tbody>
        <tfoot>
          <tr>
            <td />
            <td>
              <i>T</i>, and the verdict
            </td>
            <td />
            <td />
            {choices.map((c) => (
              <td key={c.key}>
                <Result reading={judge(sheet.lines(c))} />
              </td>
            ))}
          </tr>
        </tfoot>
      </table>
    </figure>
  )
}

/** Table 4: the street corner, scored for the ducks. */
export function CornerTable({ n, caption }: { n: number; caption: React.ReactNode }) {
  const sheet = useSheet()
  const sit = CORNER.situation
  return (
    <figure className="tf-plate tf-table" id={`table-${n}`}>
      <TableCaption n={n} caption={caption} keys={sheet.keys([CORNER])} />
      <table>
        <thead>
          <tr>
            <th />
            <th>Intention</th>
            <th>
              <i>w</i>
            </th>
            <th>
              <i>f</i>
            </th>
            <th>{CORNER.thing.short}</th>
          </tr>
        </thead>
        <tbody>
          {sit.intentions.map((it, i) => (
            <tr key={it.name}>
              <td>{i + 1}</td>
              <td>
                <b>{cap(it.name)}</b> {it.wants}
              </td>
              <td>{sheet.input(`${sit.key}.w`, i, `Weight for ${it.name}, ${sit.name}`)}</td>
              <td>{sheet.input(`${sit.key}.f`, i, `Floor for ${it.name}, ${sit.name}`)}</td>
              <td>{sheet.input(`${CORNER.key}.s`, i, `Score for ${it.name}, ${CORNER.label}`)}</td>
            </tr>
          ))}
        </tbody>
        <tfoot>
          <tr>
            <td />
            <td>
              <i>T</i>, and the verdict
            </td>
            <td />
            <td />
            <td>
              <Result reading={judge(sheet.lines(CORNER))} />
            </td>
          </tr>
        </tfoot>
      </table>
    </figure>
  )
}
