'use client'

import { createContext, useContext, useState } from 'react'
import {
  BARE,
  BATH,
  CHOICES,
  CORNER,
  DUCK,
  FUNERAL,
  INSIDER,
  JEEP,
  LAYERS,
  LISTED,
  LOVED,
  order,
  OUTSIDER,
  PLAIN,
  pTaste,
  ROOMS,
  shortName,
  study,
  THINGS,
  TUX,
  UNDUCKED,
  type Choice,
  type Line,
  type Situation,
  type Thing,
  type View,
} from './scenes'

const f2 = (n: number | null) => (n === null ? '–' : n.toFixed(2))
const f1 = (n: number) => n.toFixed(1)
/** A share as a table shows it: 0.4, 0.35. */
const shareText = (n: number) => n.toFixed(2).replace(/0$/, '')
/** Two decimals, so the server and the browser print the same coordinates. */
const px = (n: number) => Math.round(n * 100) / 100
const cap = (s: string) => s[0].toUpperCase() + s.slice(1)
const clamp01 = (text: string) => Math.min(1, Math.max(0, parseFloat(text) || 0))
const sum = (ns: number[]) => ns.reduce((a, b) => a + b, 0)

/** The situations are named by key across the server/client boundary, where objects arrive as copies. */
export type RoomKey = 'funeral' | 'bath' | 'jeep'
const ROOM: Record<RoomKey, Situation> = { funeral: FUNERAL, bath: BATH, jeep: JEEP }
const LETTER = ['a', 'b', 'c']

/** The tries of the one duck, and of no duck, named by key for the same reason. */
export type TryKey = 'bare' | 'plain' | 'loved' | 'unducked' | 'out' | 'in'
const TRY: Record<TryKey, Choice> = {
  bare: BARE,
  plain: PLAIN,
  loved: LOVED,
  unducked: UNDUCKED,
  out: OUTSIDER,
  in: INSIDER,
}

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
  for (const sit of SITUATIONS) cells[`${sit.key}.w`] = sit.parts.map((part) => shareText(part.share))
  for (const c of CHOICES) cells[`${c.key}.s`] = c.does.map(f1)
  return cells
}
const AUTHORED = authored()

interface Sheet {
  cells: Cells
  set: (key: string, i: number, value: string) => void
  reset: (keys: string[]) => void
  /** Every figure lines its parts up the same way: biggest first, or from the thing itself outward. */
  view: View
  setView: (view: View) => void
}

const SheetContext = createContext<Sheet>({
  cells: AUTHORED,
  set: () => {},
  reset: () => {},
  view: 'weight',
  setView: () => {},
})

/** Holds the numbers for the whole page. */
export function Worksheet({ children }: { children: React.ReactNode }) {
  const [cells, setCells] = useState(AUTHORED)
  const [view, setView] = useState<View>('weight')
  const set = (key: string, i: number, value: string) =>
    setCells((prev) => ({ ...prev, [key]: prev[key].map((v, j) => (j === i ? value : v)) }))
  const reset = (keys: string[]) =>
    setCells((prev) => ({ ...prev, ...Object.fromEntries(keys.map((k) => [k, AUTHORED[k]])) }))
  return <SheetContext.Provider value={{ cells, set, reset, view, setView }}>{children}</SheetContext.Provider>
}

function useSheet() {
  const { cells, set, reset, view } = useContext(SheetContext)
  const lines = (c: Choice): Line[] =>
    cells[`${c.key}.s`].map((v, i) => ({ share: clamp01(cells[`${c.situation.key}.w`][i]), does: clamp01(v) }))
  /** The order a choice's parts are drawn in. */
  const sorted = (c: Choice) => order(lines(c).map((l) => l.share), view)
  /** A choice's lines, ready to draw, in that order. */
  const cols = (c: Choice, scored = true): Col[] => {
    const ls = lines(c)
    return sorted(c).map((i) => {
      const part = c.situation.parts[i]
      const label = part.layer !== 0 ? shortName(part) : c.thing.key === 'none' ? 'nothing' : `the ${c.thing.short}`
      return {
        label,
        tiny: part.layer === 0 ? c.thing.short : label.split(' ').pop()!,
        layer: part.layer,
        w: ls[i].share,
        s: scored ? ls[i].does : undefined,
      }
    })
  }
  const keys = (choices: Choice[]) => [...new Set(choices.flatMap((c) => [`${c.situation.key}.w`, `${c.key}.s`]))]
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
  return { cells, view, lines, sorted, cols, keys, changed, input, reset }
}

/* ------------------------------------------------------------------ */
/* The box                                                             */
/*                                                                     */
/* One picture, used all the way down the page. The base is split      */
/* among the things a situation is for, each as wide as its share      */
/* (Fig. 3). A choice raises a column on each, as tall as it does by   */
/* that part (Fig. 4). The dark part of the box is its p(taste).       */
/* ------------------------------------------------------------------ */

interface Col {
  label: string
  /** One word, for a column too narrow to write across: it is written down the page instead. */
  tiny: string
  /** Which of the six layers the part is in, from 0. */
  layer: number
  w: number
  s?: number
}

const pOf = (cols: Col[]) => pTaste(cols.map((c) => ({ share: c.w, does: c.s ?? 0 })))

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
type Span = ReturnType<typeof spans>[number]

/** A dark column on each part: as wide as its share, as tall as the choice does by it. */
function Columns({
  rows,
  at,
  yOf,
  unit,
  gap = 1.5,
}: {
  rows: Col[]
  at: Span[]
  yOf: (v: number) => number
  unit: number
  gap?: number
}) {
  return (
    <>
      {at.map((c, i) => {
        const s = rows[i].s ?? 0
        if (!(s > 0) || c.wide <= gap) return null
        return (
          <rect key={i} className="fill" x={px(c.x0 + gap / 2)} y={yOf(s)} width={px(c.wide - gap)} height={px(s * unit)} />
        )
      })}
    </>
  )
}

/** How a name fits under a column: on one line, on two, written downward, or not at all. */
function fitOf(col: Col, wide: number, perChar: number, wrap: boolean) {
  const fits = (text: string) => wide > text.length * perChar
  const words = col.label.split(' ')
  // Narrow columns sit side by side, and names written across them would run together.
  if (wide < perChar * 4.6) return wide > 12 ? 'tall' : 'none'
  if (fits(col.label)) return 'flat'
  if (wrap && words.length === 2 && words.every(fits)) return 'two'
  return wide > 12 ? 'tall' : 'none'
}

/** A part's name under its column. A column too narrow for it gets one word, written downward. */
function named(col: Col, key: number, c: Span, y: number, perChar: number, wrap = 0, size = 12) {
  const fit = fitOf(col, c.wide, perChar, wrap > 0)
  if (fit === 'flat')
    return (
      <text key={key} className="name" x={px(c.mid)} y={y} textAnchor="middle">
        {col.label}
      </text>
    )
  if (fit === 'two') {
    const words = col.label.split(' ')
    return (
      <text key={key} className="name" textAnchor="middle">
        <tspan x={px(c.mid)} y={y}>
          {words[0]}
        </tspan>
        <tspan x={px(c.mid)} y={y + wrap}>
          {words[1]}
        </tspan>
      </text>
    )
  }
  return fit === 'tall' ? (
    <text
      key={key}
      className="name"
      textAnchor="end"
      transform={`translate(${px(c.mid + size * 0.35)} ${px(y - size)}) rotate(-90)`}
    >
      {col.tiny}
    </text>
  ) : null
}

/** How far below the base the names reach, when some are written downward. */
function depth(rows: Col[], at: Span[], perChar: number, wrap: boolean) {
  const tall = rows.filter((row, i) => fitOf(row, at[i].wide, perChar, wrap) === 'tall')
  return tall.length ? Math.max(...tall.map((row) => row.tiny.length)) * perChar + 14 : 0
}

function Plot({
  cols: rows,
  scored = true,
  compact,
  panel,
  title,
  note,
  xLabel,
  yLabel,
}: {
  cols: Col[]
  /** Without a choice there is only the base, split into shares. */
  scored?: boolean
  /** A panel in a stack: no braces, no numbers on the columns. */
  compact?: boolean
  /** A panel in a stack that keeps every label: shorter than the full plot, and without the ruler. */
  panel?: boolean
  title?: string
  /** Set at the top right, opposite the title. */
  note?: React.ReactNode
  xLabel?: string
  yLabel?: string
}) {
  const g = compact
    ? { L: 34, PW: 476, TOP: 30, PH: 80, below: 38 }
    : panel
      ? { L: 34, PW: 476, TOP: 44, PH: 120, below: 80 }
      : { L: 60, PW: 440, TOP: 44, PH: 176, below: 128 }
  const y0 = g.TOP + g.PH
  const yOf = (v: number) => px(y0 - v * g.PH)
  const right = g.L + g.PW
  const top = scored ? 0 : y0 - 16
  const total = sum(rows.map((r) => r.w))
  const at = spans(rows, g.L, g.PW)
  const perChar = compact ? 6.3 : 6.1
  const below = Math.max(g.below, Math.ceil(depth(rows, at, perChar, true)))

  return (
    <svg
      className={compact ? 'tt-sci compact' : 'tt-sci'}
      viewBox={`0 ${top} 520 ${y0 + below - top}`}
      aria-hidden="true"
    >
      {title && (
        <text className="title" x={g.L} y={17}>
          {title}
        </text>
      )}
      {note && (
        <text className="note" x={right} y={17} textAnchor="end">
          {note}
        </text>
      )}

      {scored && (
        <>
          <rect className="frame" x={g.L} y={g.TOP} width={g.PW} height={g.PH} />
          <line className="axis" x1={g.L} y1={y0} x2={g.L} y2={g.TOP} />
          {(compact ? [0, 1] : [0, 0.5, 1]).map((v) => (
            <g key={v}>
              <line className="axis" x1={g.L - 5} y1={yOf(v)} x2={g.L} y2={yOf(v)} />
              <text className="num" x={g.L - 9} y={yOf(v) + 4} textAnchor="end">
                {v}
              </text>
            </g>
          ))}
          {!compact && yLabel && (
            <text className="label" textAnchor="middle" transform={`translate(18 ${g.TOP + g.PH / 2}) rotate(-90)`}>
              {yLabel}
            </text>
          )}
          <Columns rows={rows} at={at} yOf={yOf} unit={g.PH} />
          {/* On each column: how well the choice does above it, and share times that inside it. */}
          {!compact &&
            at.map((c, i) => {
              const s = rows[i].s ?? 0
              // Over a narrow column there is only room for ".6".
              const above = c.wide > 30 ? f1(s) : s === 1 ? '1' : s === 0 ? '0' : f1(s).slice(1)
              return (
                c.wide > 14 && (
                  <g key={i}>
                    <text className="num" x={px(c.mid)} y={px(yOf(s) - 7)} textAnchor="middle">
                      {above}
                    </text>
                    {s * g.PH > 22 && c.wide > 34 && total > 0 && (
                      <text className="num inv" x={px(c.mid)} y={px(yOf(s / 2) + 4)} textAnchor="middle">
                        {f2((rows[i].w / total) * s)}
                      </text>
                    )}
                  </g>
                )
              )
            })}
        </>
      )}

      {/* The base: what the situation is for. */}
      <line className="axis" x1={g.L} y1={y0} x2={right} y2={y0} />
      {[g.L, ...at.map((c) => c.x1)].map((bx, i) => (
        <line key={i} className="axis" x1={px(bx)} y1={y0 - (scored ? 0 : 5)} x2={px(bx)} y2={y0 + 5} />
      ))}
      {at.map((c, i) => (
        <g key={i}>
          {named(rows[i], i, c, y0 + 18, perChar, 14)}
          {!compact && c.wide > 30 && (
            <>
              <path className="brace" d={brace(c.x0 + 3, c.x1 - 3, y0 + 40)} />
              <text className="num" x={px(c.mid)} y={y0 + 68} textAnchor="middle">
                {total > 0 ? shareText(rows[i].w / total) : '–'}
              </text>
            </>
          )}
        </g>
      ))}
      {/* A ruler for the widths: the whole base is 1. */}
      {!compact && !panel && (
        <>
          <line className="axis" x1={g.L} y1={y0 + 88} x2={right} y2={y0 + 88} />
          {[0, 0.25, 0.5, 0.75, 1].map((v) => (
            <g key={v}>
              <line className="axis" x1={px(g.L + v * g.PW)} y1={y0 + 88} x2={px(g.L + v * g.PW)} y2={y0 + 93} />
              <text className="num" x={px(g.L + v * g.PW)} y={y0 + 106} textAnchor="middle">
                {v}
              </text>
            </g>
          ))}
          {xLabel && (
            <text className="label" x={g.L + g.PW / 2} y={y0 + 124} textAnchor="middle">
              {xLabel}
            </text>
          )}
        </>
      )}
    </svg>
  )
}

/** The number, as a panel carries it at its top right. */
const pNote = (p: number | null) => (
  <>
    p(taste) = <tspan className="num strong">{f2(p)}</tspan>
  </>
)

/* ------------------------------------------------------------------ */
/* Plates: a figure or a table, with what it shows said above it       */
/* ------------------------------------------------------------------ */

/** What every figure is given: its number, what it shows, how to read it, and anything to add after. */
interface Says {
  n: number
  title: React.ReactNode
  how?: React.ReactNode
  caption?: React.ReactNode
}

/** Switches every figure on the page between its two orders. */
function OrderSwitch() {
  const { view, setView } = useContext(SheetContext)
  return (
    <span className="tt-order" role="group" aria-label="Order of the parts">
      <button type="button" aria-pressed={view === 'weight'} onClick={() => setView('weight')}>
        Biggest first
      </button>
      <button type="button" aria-pressed={view === 'nest'} onClick={() => setView('nest')}>
        Inside out
      </button>
    </span>
  )
}

function Fig({ n, title, how, caption, ordered, children }: Says & { ordered?: boolean; children: React.ReactNode }) {
  const { view } = useContext(SheetContext)
  return (
    <figure className="tt-plate" id={`fig-${n}`}>
      <figcaption>
        <div className="tt-tagrow">
          <span className="tt-label">Fig. {n}</span>
          {ordered && <OrderSwitch />}
        </div>
        <div className="tt-fig-title">{title}</div>
        {(how || ordered) && (
          <div className="tt-how">
            {how}
            {ordered &&
              (view === 'weight'
                ? ' Left to right: the biggest share first.'
                : ' Left to right: from the thing itself out to geography.')}
          </div>
        )}
      </figcaption>
      {children}
      {caption && <div className="tt-after">{caption}</div>}
    </figure>
  )
}

/** One try at a glance: the box, its columns, and the number under it. */
function Mini({ x, y, w, h, rows, big }: { x: number; y: number; w: number; h: number; rows: Col[]; big?: boolean }) {
  const at = spans(rows, x, w)
  const yOf = (v: number) => px(y + h - v * h)
  return (
    <g>
      <Columns rows={rows} at={at} yOf={yOf} unit={h} />
      <rect className="box" x={x} y={y} width={w} height={h} />
      <text className={big ? 'p big' : 'p'} x={px(x + w / 2)} y={y + h + (big ? 34 : 24)} textAnchor="middle">
        {f2(pOf(rows))}
      </text>
    </g>
  )
}

/** One try, drawn in full: every part named, its share under it, how well the duck does above it. */
export function StudyFigure({ of, ...says }: Says & { of: TryKey }) {
  const sheet = useSheet()
  const c = TRY[of]
  return (
    <Fig {...says} ordered>
      <Plot
        cols={sheet.cols(c)}
        note={pNote(pTaste(sheet.lines(c)))}
        xLabel={`share of ${c.situation.name}: the whole width is 1`}
        yLabel="how well it does"
      />
    </Fig>
  )
}

/** Tries in the same situation, one above the other, so the widths line up and only the heights differ. */
export function PairFigure({ panels, ...says }: Says & { panels: [TryKey, string][] }) {
  const sheet = useSheet()
  return (
    <Fig {...says} ordered>
      <div className="tt-stack">
        {panels.map(([key, title], k) => (
          <Plot
            key={key}
            cols={sheet.cols(TRY[key])}
            panel
            title={`(${LETTER[k]}) ${title}`}
            note={pNote(pTaste(sheet.lines(TRY[key])))}
          />
        ))}
      </div>
    </Fig>
  )
}

/** Fig. 1 and Fig. 5 of the longer version: things down the side, situations across the top, a box for each try. */
export function GridFigure({ only, ...says }: Says & { only?: Thing['key'] }) {
  const sheet = useSheet()
  const things = only ? THINGS.filter((thing) => thing.key === only) : THINGS
  const solo = things.length === 1
  const LW = solo ? 0 : 74
  const GAP = solo ? 26 : 18
  const CW = (520 - LW - 2 * GAP) / 3
  const HEAD = 30
  const PH = solo ? 124 : 104
  const ROW = PH + (solo ? 52 : 44)
  const height = HEAD + things.length * ROW - (solo ? 8 : 12)
  return (
    <Fig {...says} ordered>
      <svg className="tt-sci tt-grid" viewBox={`0 0 520 ${height}`} aria-hidden="true">
        {ROOMS.map((room, j) => (
          <text key={room.key} className="head" x={px(LW + j * (CW + GAP) + CW / 2)} y={14} textAnchor="middle">
            {room.at}
          </text>
        ))}
        {things.map((thing, i) => {
          const y = HEAD + i * ROW
          const words = thing.name.replace(/^an? /, '').split(' ')
          return (
            <g key={thing.key}>
              {!solo && (
                <text className="where" x={0} y={y + PH / 2 + (words.length > 1 ? -4 : 4)}>
                  {words.map((word, k) => (
                    <tspan key={word} x={0} dy={k ? 16 : 0}>
                      {word}
                    </tspan>
                  ))}
                </text>
              )}
              {ROOMS.map((room, j) => (
                <Mini
                  key={room.key}
                  x={px(LW + j * (CW + GAP))}
                  y={y}
                  w={px(CW)}
                  h={PH}
                  rows={sheet.cols(study(room, thing))}
                  big={solo}
                />
              ))}
            </g>
          )
        })}
      </svg>
    </Fig>
  )
}

/**
 * Fig. 2: the six layers, one inside the next, and what fills each in four
 * situations. The numbers 1 to 6 mean the same thing all the way down the page.
 */
export function SixFigure(says: Says) {
  const DX = 15
  const STRIP = 27
  const FOOT = 8
  const INNER = 8
  const last = LAYERS.length - 1
  const height = last * (STRIP + FOOT) + STRIP + INNER
  return (
    <Fig {...says}>
      <svg className="tt-sci tt-nest" viewBox={`0 0 520 ${height}`} aria-hidden="true">
        {LAYERS.map((_, k) => {
          // Drawn from the outside in: geography first, the subject last.
          const i = last - k
          const x = k * DX
          const y = k * STRIP
          const w = 520 - 2 * x
          return (
            <g key={i}>
              <rect className="box" x={x} y={y} width={w} height={height - y - k * FOOT} />
              <text className="num" x={x + 10} y={y + 18}>
                {i + 1}
              </text>
              <text className="where" x={x + 24} y={y + 18}>
                {LAYERS[i].name}
              </text>
              <text className="name" x={x + w - 10} y={y + 18} textAnchor="end">
                {LAYERS[i].asks}
              </text>
            </g>
          )
        })}
      </svg>
      <div className="tt-six">
        <table>
          <thead>
            <tr>
              <th />
              {LISTED.map((sit) => (
                <th key={sit.key}>{sit.title}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {LAYERS.map((layer, i) => (
              <tr key={layer.name}>
                <th>
                  <span>{i + 1}</span>
                  {layer.name}
                </th>
                {i === 0 ? (
                  <td colSpan={LISTED.length}>whatever is being judged: a duck, a tuxedo, a dog</td>
                ) : (
                  LISTED.map((sit) => (
                    <td key={sit.key}>
                      {sit.parts
                        .filter((part) => part.layer === i)
                        .map((part) => part.name)
                        .join(', ')}
                    </td>
                  ))
                )}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </Fig>
  )
}

/** Fig. 3: four situations, each one line cut into its parts by share. */
export function SharesFigure(says: Says) {
  const { cells, view } = useSheet()
  const LX = 128
  const RX = 512
  const PITCH = 62
  const FIRST = 38
  const height = FIRST + (LISTED.length - 1) * PITCH + 56
  return (
    <Fig {...says} ordered>
      <svg className="tt-sci" viewBox={`0 0 520 ${height}`} aria-hidden="true">
        <text className="label" x={LX} y={11}>
          &larr; {view === 'weight' ? 'biggest share' : 'the thing itself'}
        </text>
        <text className="label" x={RX} y={11} textAnchor="end">
          {view === 'weight' ? 'smallest' : 'geography'} &rarr;
        </text>
        {LISTED.map((sit, r) => {
          const y = FIRST + r * PITCH
          const typed = cells[`${sit.key}.w`]
          const shares = sit.parts.map((part, i) => (typed ? clamp01(typed[i]) : part.share))
          const rows = order(shares, view).map((i) => ({ part: sit.parts[i], w: shares[i] }))
          const total = sum(shares)
          const at = spans(rows, LX, RX - LX)
          return (
            <g key={sit.key}>
              <text className="where" x={0} y={y + 4}>
                {sit.title[0].toLowerCase() + sit.title.slice(1)}
              </text>
              <line className="axis" x1={LX} y1={y} x2={RX} y2={y} />
              {[LX, ...at.map((c) => c.x1)].map((bx, i) => (
                <line key={i} className="axis" x1={px(bx)} y1={y - 5} x2={px(bx)} y2={y + 5} />
              ))}
              {at.map((c, i) => {
                const { part } = rows[i]
                const name = part.layer === 0 ? 'the thing' : shortName(part)
                return (
                  c.wide > 12 && (
                    <g key={i}>
                      <text className="name" x={px(c.mid)} y={y - 9} textAnchor="middle">
                        {c.wide > name.length * 6.3 ? name : part.layer + 1}
                      </text>
                      {c.wide > 24 && (
                        <text className="num" x={px(c.mid)} y={y + 19} textAnchor="middle">
                          {shareText(rows[i].w / total)}
                        </text>
                      )}
                    </g>
                  )
                )
              })}
            </g>
          )
        })}
        <text className="label" x={LX} y={height - 6}>
          {LAYERS.map((layer, i) => `${i + 1} ${layer.name}`).join(' · ')}
        </text>
      </svg>
    </Fig>
  )
}

const TUXEDO = study(FUNERAL, TUX)

/** Fig. 4: a tuxedo tried against the funeral. */
export function BuildFigure({ scored, ...says }: Says & { scored?: boolean }) {
  const sheet = useSheet()
  return (
    <Fig {...says} ordered>
      <Plot
        cols={sheet.cols(TUXEDO, !!scored)}
        scored={!!scored}
        note={scored ? pNote(pTaste(sheet.lines(TUXEDO))) : undefined}
        xLabel="share of the funeral: the whole width is 1"
        yLabel="how well it does"
      />
    </Fig>
  )
}

/** The sum for one try, written out: across is times, down is plus. */
export function Worked({ of }: { of: TryKey }) {
  const sheet = useSheet()
  const c = TRY[of]
  const { parts } = c.situation
  const all = sheet.lines(c)
  const rows = sheet.sorted(c)
  const lines = rows.map((i) => all[i])
  const itself = `the ${c.thing.name.replace(/^an? /, '')} itself`
  const names = rows.map((i) => (parts[i].layer === 0 ? itself : parts[i].name))
  const total = sum(lines.map((l) => l.share))
  const p = pTaste(lines)
  const part = (l: Line) => (total > 0 ? l.share / total : 0)
  return (
    <div
      className="tt-sum"
      role="math"
      aria-label={`${lines.map((l) => `${shareText(part(l))} times ${f1(l.does)}`).join(', plus ')}, makes ${f2(p)}`}
    >
      <span className="tt-sum-name tt-sum-head">{c.situation.title} is for</span>
      <span className="tt-sum-head">how much</span>
      <span />
      <span className="tt-sum-head">how well</span>
      <span />
      <span />
      {lines.flatMap((l, i) => [
        <span key={`${i}n`} className="tt-sum-name">
          {names[i]}
        </span>,
        <span key={`${i}w`}>{shareText(part(l))}</span>,
        <span key={`${i}x`} className="tt-sum-op">
          &times;
        </span>,
        <span key={`${i}s`}>{f1(l.does)}</span>,
        <span key={`${i}e`} className="tt-sum-op">
          =
        </span>,
        <span key={`${i}p`}>{f2(part(l) * l.does)}</span>,
      ])}
      <span className="tt-sum-total tt-sum-label">p(taste)</span>
      <span className="tt-sum-total">{f2(p)}</span>
    </div>
  )
}

/** Figs. 6 to 8: one situation, the three things in it, one panel each. */
export function RoomFigure({ room, ...says }: Says & { room: RoomKey }) {
  const sheet = useSheet()
  const sit = ROOM[room]
  return (
    <Fig {...says} ordered>
      <div className="tt-stack">
        {THINGS.map((thing, k) => {
          const c = study(sit, thing)
          return (
            <Plot
              key={c.key}
              cols={sheet.cols(c)}
              compact
              title={`(${LETTER[k]}) ${thing.name}`}
              note={pNote(pTaste(sheet.lines(c)))}
            />
          )
        })}
      </div>
    </Fig>
  )
}

/** Fig. 9: the ducks on a trail ride, and the same ducks parked downtown. */
export function CornerFigure(says: Says) {
  const sheet = useSheet()
  const panels: [string, Choice][] = [
    ['(a) on the trail, among Jeeps', study(JEEP, DUCK)],
    ['(b) parked downtown', CORNER],
  ]
  return (
    <Fig {...says} ordered>
      <div className="tt-stack">
        {panels.map(([title, c]) => (
          <Plot key={c.key} cols={sheet.cols(c)} compact title={title} note={pNote(pTaste(sheet.lines(c)))} />
        ))}
      </div>
    </Fig>
  )
}

/**
 * One try as a picture that stands alone, at the size it is given: for the
 * images made from this page.
 */
export function Box({
  choice,
  width,
  height,
  names,
  products,
}: {
  choice: Choice
  width: number
  height: number
  /** Name each part under its column. */
  names?: boolean
  /** Print share times how-well inside each column. */
  products?: boolean
}) {
  const sheet = useSheet()
  const rows = sheet.cols(choice)
  const total = sum(rows.map((r) => r.w))
  const h = height - 4
  const at = spans(rows, 2, width - 4)
  const yOf = (v: number) => px(2 + h * (1 - v))
  const full = height + (names ? 76 : 0)
  return (
    <svg className="tt-sci tt-box" width={width} height={full} viewBox={`0 0 ${width} ${full}`} aria-hidden="true">
      <Columns rows={rows} at={at} yOf={yOf} unit={h} gap={3} />
      <rect className="box" x={2} y={2} width={width - 4} height={h} />
      {products &&
        at.map((c, i) => {
          const s = rows[i].s ?? 0
          return s * h > 40 && c.wide > 54 && total > 0 ? (
            <text key={i} className="num inv" x={px(c.mid)} y={px(yOf(s / 2) + 8)} textAnchor="middle">
              {f2((rows[i].w / total) * s)}
            </text>
          ) : null
        })}
      {names && at.map((c, i) => named(rows[i], i, c, height + 30, 9, 26, 18))}
    </svg>
  )
}

function TableCaption({ n, title, how, keys }: Says & { keys: string[] }) {
  const sheet = useSheet()
  return (
    <figcaption>
      <div className="tt-tagrow">
        <span className="tt-label">Table {n}</span>
        {sheet.changed(keys) && <button onClick={() => sheet.reset(keys)}>Reset</button>}
      </div>
      <div className="tt-fig-title">{title}</div>
      {how && <div className="tt-how">{how}</div>}
    </figcaption>
  )
}

/** A situation's table: its parts, layer by layer, how much each is, then a column of guesses for each thing tried in it. */
function TryTable({ choices, ...says }: Says & { choices: Choice[] }) {
  const sheet = useSheet()
  const sit = choices[0].situation
  const total = sum(sheet.lines(choices[0]).map((l) => l.share))
  return (
    <figure className="tt-plate tt-table" id={`table-${says.n}`}>
      <TableCaption {...says} keys={sheet.keys(choices)} />
      <table>
        <thead>
          {choices.length > 1 && (
            <tr className="tt-span">
              <th colSpan={3} />
              <th colSpan={choices.length} className="tt-spanned">
                how well it does
              </th>
            </tr>
          )}
          <tr>
            <th />
            <th>{sit.title} is for</th>
            <th>how much</th>
            {choices.map((c) => (
              <th key={c.key}>{choices.length > 1 ? (c.col ?? c.thing.short) : 'how well'}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {sit.parts.map((part, i) => {
            const first = i === 0 || sit.parts[i - 1].layer !== part.layer
            return (
              <tr key={part.name} className={first ? 'tt-first' : undefined}>
                <td>{first && part.layer + 1}</td>
                <td>
                  {first && <span className="tt-layer">{LAYERS[part.layer].name}</span>}
                  <b>{cap(part.name)}</b> {part.wants}
                </td>
                <td>{sheet.input(`${sit.key}.w`, i, `How much of ${sit.name} is ${part.name}`)}</td>
                {choices.map((c) => (
                  <td key={c.key}>{sheet.input(`${c.key}.s`, i, `How well ${c.label} does by ${part.name}`)}</td>
                ))}
              </tr>
            )
          })}
        </tbody>
        <tfoot>
          <tr>
            <td />
            <td>p(taste)</td>
            <td>{shareText(total)}</td>
            {choices.map((c) => (
              <td key={c.key}>
                <b>{f2(pTaste(sheet.lines(c)))}</b>
              </td>
            ))}
          </tr>
        </tfoot>
      </table>
    </figure>
  )
}

/** Tables 1 to 3: one situation, with a column of guesses for each thing. */
export function RoomTable({ room, ...says }: Says & { room: RoomKey }) {
  return <TryTable {...says} choices={THINGS.map((thing) => study(ROOM[room], thing))} />
}

/** Table 4: the same Jeep parked downtown, and the ducks tried again. */
export function CornerTable(says: Says) {
  return <TryTable {...says} choices={[CORNER]} />
}

/** The table behind two tries of the one duck in the same situation. */
export function PairTable({ pair, ...says }: Says & { pair: TryKey[] }) {
  return <TryTable {...says} choices={pair.map((key) => TRY[key])} />
}
