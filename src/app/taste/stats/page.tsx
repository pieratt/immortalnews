'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'

type CardStat = {
  id: number
  slug: string
  label: string
  imageUrl: string | null
  cellsVoted: number
  discrimination?: number | null
  charge?: number | null
}
type Cell = { n: number; mean: number | null; sd: number | null }
type Stats = {
  totalVotes: number
  totalPlayers: number
  contexts: CardStat[]
  choices: CardStat[]
  cells: Record<string, Cell>
  contested: Array<{
    context?: string
    choice?: string
    contextSlug?: string
    choiceSlug?: string
    n: number
    mean: number | null
    sd: number | null
  }>
}

// mean 1 (tasteless) → black, mean 3 (tasteful) → white
const heat = (mean: number | null) => {
  if (mean === null) return '#0d0d0d'
  const t = (mean - 1) / 2
  const v = Math.round(t * 255)
  return `rgb(${v},${v},${v})`
}

function Thumb({ url, label, size = 20 }: { url: string | null; label: string; size?: number }) {
  return (
    <div style={{ background: '#fff', borderRadius: 5, padding: 2, display: 'inline-block' }}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={url || ''} alt={label} title={label} style={{ width: size, height: size, display: 'block' }} />
    </div>
  )
}

function RankList({ title, sub, rows, field }: { title: string; sub: string; rows: CardStat[]; field: 'discrimination' | 'charge' }) {
  const ranked = rows
    .filter((r) => r[field] !== null && r[field] !== undefined && r.cellsVoted >= 3)
    .sort((a, b) => (b[field] as number) - (a[field] as number))
  const max = ranked.length ? (ranked[0][field] as number) || 1 : 1
  return (
    <section style={{ marginTop: 48 }}>
      <h2 style={{ fontSize: 15, fontWeight: 700, letterSpacing: 2, textTransform: 'uppercase', margin: 0 }}>{title}</h2>
      <p style={{ fontSize: 12, color: '#777', margin: '6px 0 16px' }}>{sub}</p>
      {ranked.length === 0 ? (
        <div style={{ fontSize: 13, color: '#555' }}>Not enough votes yet.</div>
      ) : (
        ranked.map((r) => (
          <div key={r.id} style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '4px 0' }}>
            <Thumb url={r.imageUrl} label={r.label} size={24} />
            <div style={{ width: 180, fontSize: 12 }}>{r.label}</div>
            <div style={{ flex: 1, height: 10, background: '#222', borderRadius: 5 }}>
              <div
                style={{
                  width: `${((r[field] as number) / max) * 100}%`,
                  height: '100%',
                  background: '#fff',
                  borderRadius: 5,
                }}
              />
            </div>
            <div style={{ width: 40, fontSize: 12, textAlign: 'right', fontVariantNumeric: 'tabular-nums' }}>{r[field]}</div>
          </div>
        ))
      )}
    </section>
  )
}

export default function TasteStats() {
  const router = useRouter()
  const [stats, setStats] = useState<Stats | null>(null)
  const [hover, setHover] = useState<string | null>(null)
  const [hoverCard, setHoverCard] = useState<string | null>(null)

  useEffect(() => {
    fetch('/api/taste/stats')
      .then((r) => r.json())
      .then(setStats)
  }, [])

  if (!stats) {
    return <div style={{ textAlign: 'center', padding: 80, fontSize: 13, color: '#777' }}>loading…</div>
  }

  const hoverCell = hover ? stats.cells[hover] : null
  const hoverParts = hover ? hover.split(':').map(Number) : null
  const hoverCtx = hoverParts ? stats.contexts.find((c) => c.id === hoverParts[0]) : null
  const hoverCh = hoverParts ? stats.choices.find((c) => c.id === hoverParts[1]) : null

  return (
    <div>
      <div style={{ textAlign: 'center', marginBottom: 8 }}>
        <div style={{ fontSize: 26, fontWeight: 700 }}>
          {stats.totalVotes} votes · {stats.totalPlayers} judges
        </div>
        <div style={{ fontSize: 12, color: '#777', marginTop: 4 }}>
          Every number on this page is recomputed live from the raw votes. The guts are the product.
        </div>
      </div>

      {/* Heatmap */}
      <section style={{ marginTop: 36 }}>
        <h2 style={{ fontSize: 15, fontWeight: 700, letterSpacing: 2, textTransform: 'uppercase', margin: 0 }}>The Matrix</h2>
        <p style={{ fontSize: 12, color: '#777', margin: '6px 0 14px' }}>
          Rows are contexts, columns are choices. Brighter = the crowd finds it more tasteful there. Near-black = unjudged.
        </p>
        <div style={{ overflowX: 'auto' }}>
          <table style={{ borderCollapse: 'separate', borderSpacing: 3 }}>
            <thead>
              <tr>
                <th />
                {stats.choices.map((ch) => (
                  <th
                    key={ch.id}
                    style={{ padding: 0, lineHeight: 0 }}
                    onMouseEnter={() => setHoverCard(ch.label)}
                    onMouseLeave={() => setHoverCard(null)}
                  >
                    <Thumb url={ch.imageUrl} label={ch.label} />
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {stats.contexts.map((ctx) => (
                <tr key={ctx.id}>
                  <td
                    style={{ padding: '0 4px 0 0', lineHeight: 0 }}
                    onMouseEnter={() => setHoverCard(ctx.label)}
                    onMouseLeave={() => setHoverCard(null)}
                  >
                    <Thumb url={ctx.imageUrl} label={ctx.label} />
                  </td>
                  {stats.choices.map((ch) => {
                    const key = `${ctx.id}:${ch.id}`
                    const cell = stats.cells[key]
                    return (
                      <td key={ch.id} style={{ padding: 0, lineHeight: 0 }}>
                        <div
                          onMouseEnter={() => setHover(key)}
                          onMouseLeave={() => setHover(null)}
                          onClick={() => router.push(`/taste/c/${ctx.slug}/${ch.slug}`)}
                          title={`${ch.label} at ${ctx.label}`}
                          style={{
                            width: 24,
                            height: 24,
                            margin: '0 auto',
                            background: heat(cell?.mean ?? null),
                            borderRadius: 5,
                            outline: hover === key ? '2px solid #f00' : 'none',
                            cursor: 'pointer',
                          }}
                        />
                      </td>
                    )
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div style={{ height: 40, marginTop: 10, fontSize: 13 }}>
          {hoverCell && hoverCtx && hoverCh ? (
            <span>
              <strong>{hoverCh.label}</strong> at <strong>{hoverCtx.label}</strong> —{' '}
              {hoverCell.n === 0 ? (
                <span style={{ color: '#777' }}>unjudged</span>
              ) : (
                <span>
                  mean <strong>{hoverCell.mean}</strong>, sd {hoverCell.sd}, {hoverCell.n} vote{hoverCell.n === 1 ? '' : 's'}
                </span>
              )}
            </span>
          ) : hoverCard ? (
            <strong>{hoverCard}</strong>
          ) : (
            <span style={{ color: '#555' }}>hover a cell</span>
          )}
        </div>
      </section>

      <RankList
        title="Context Discrimination"
        sub="Spread of a context's cell means. High = the room punishes wrong choices hard. Flat = anything goes (the empty swimming pool hypothesis)."
        rows={stats.contexts}
        field="discrimination"
      />

      <RankList
        title="Object Charge"
        sub="How much an object's tastefulness swings across contexts. A glass of water should be inert; a cigar should be volatile."
        rows={stats.choices}
        field="charge"
      />

      <section style={{ marginTop: 48 }}>
        <h2 style={{ fontSize: 15, fontWeight: 700, letterSpacing: 2, textTransform: 'uppercase', margin: 0 }}>Most Contested</h2>
        <p style={{ fontSize: 12, color: '#777', margin: '6px 0 16px' }}>
          Highest disagreement (standard deviation, min. 3 votes). These cells are where taste tribes split.
        </p>
        {stats.contested.length === 0 ? (
          <div style={{ fontSize: 13, color: '#555' }}>Not enough votes yet.</div>
        ) : (
          stats.contested.map((c, i) => (
            <div
              key={i}
              style={{ display: 'flex', gap: 10, padding: '6px 0', fontSize: 13, borderTop: '1px solid rgba(255,255,255,0.08)' }}
            >
              <div style={{ width: 20, color: '#777' }}>{i + 1}.</div>
              <div style={{ flex: 1 }}>
                {c.contextSlug && c.choiceSlug ? (
                  <Link href={`/taste/c/${c.contextSlug}/${c.choiceSlug}`} style={{ color: 'inherit', textDecoration: 'none' }}>
                    <strong>{c.choice}</strong> <span style={{ color: '#777' }}>at</span> <strong>{c.context}</strong>
                  </Link>
                ) : (
                  <>
                    <strong>{c.choice}</strong> <span style={{ color: '#777' }}>at</span> <strong>{c.context}</strong>
                  </>
                )}
              </div>
              <div style={{ color: '#999', fontVariantNumeric: 'tabular-nums' }}>
                sd {c.sd} · mean {c.mean} · {c.n} votes
              </div>
            </div>
          ))
        )}
      </section>
    </div>
  )
}
