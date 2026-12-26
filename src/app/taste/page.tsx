'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import Link from 'next/link'
import { SCORE_WORDS } from '@/lib/tasteScore'
import { PairPill, ScoreSegments, ShareFrame } from './TasteBits'

type Card = { id: number; slug: string; label: string; imageUrl: string | null }
type Pair = { context: Card; choice: Card }
type Cell = { n: number; mean: number; yourScore: number }
type HistoryRow = { pair: Pair; score: number; cell: Cell | null }

export default function TasteGame() {
  const [pair, setPair] = useState<Pair | null>(null)
  const [done, setDone] = useState(false)
  const [progress, setProgress] = useState<{ voteCount: number; totalCells: number } | null>(null)
  const [history, setHistory] = useState<HistoryRow[]>([])
  const [busy, setBusy] = useState(false)
  const [loading, setLoading] = useState(true)
  const pairRef = useRef<Pair | null>(null)
  pairRef.current = pair

  const loadPair = useCallback(async (prev?: Pair | null) => {
    const qs =
      prev
        ? `?prevContext=${prev.context.id}&prevChoice=${prev.choice.id}`
        : ''
    const res = await fetch(`/api/taste/pair${qs}`)
    const data = await res.json()
    if (data.done) {
      setDone(true)
      setPair(null)
    } else {
      setPair({ context: data.context, choice: data.choice })
    }
    setProgress({ voteCount: data.voteCount, totalCells: data.totalCells })
    setLoading(false)
  }, [])

  useEffect(() => {
    loadPair()
  }, [loadPair])

  // Score = Next. One click: record the vote, grow the profile stack
  // below, and advance to the next ball in the rally.
  const vote = useCallback(
    async (score: number) => {
      const p = pairRef.current
      if (!p || busy) return
      setBusy(true)
      setHistory((h) => [{ pair: p, score, cell: null }, ...h])
      try {
        const res = await fetch('/api/taste/vote', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ contextId: p.context.id, choiceId: p.choice.id, score }),
        })
        const data = await res.json()
        if (data.ok) {
          setHistory((h) =>
            h.map((row) =>
              row.pair === p ? { ...row, cell: { n: data.cell.n, mean: data.cell.mean, yourScore: score } } : row
            )
          )
          setProgress((prev) => (prev ? { ...prev, voteCount: prev.voteCount + 1 } : prev))
        }
        await loadPair(p)
      } finally {
        setBusy(false)
      }
    },
    [busy, loadPair]
  )

  const revote = useCallback(async (row: HistoryRow, score: number) => {
    if (score === row.score) return
    setHistory((h) => h.map((r) => (r === row ? { ...r, score, cell: null } : r)))
    const res = await fetch('/api/taste/vote', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ contextId: row.pair.context.id, choiceId: row.pair.choice.id, score }),
    })
    const data = await res.json()
    if (data.ok) {
      setHistory((h) =>
        h.map((r) =>
          r.pair === row.pair ? { ...r, score, cell: { n: data.cell.n, mean: data.cell.mean, yourScore: score } } : r
        )
      )
    }
  }, [])

  // Keyboard: 1–3 to vote
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (/^[1-3]$/.test(e.key)) vote(Number(e.key))
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [vote])

  if (loading && !pair && !done) {
    return <div style={{ textAlign: 'center', padding: 80, fontSize: 13, color: '#777' }}>loading…</div>
  }

  return (
    <div>
      {done ? (
        <div style={{ textAlign: 'center', padding: '40px 0' }}>
          <div style={{ fontSize: 22, fontWeight: 700, marginBottom: 12 }}>You have judged everything.</div>
          <div style={{ fontSize: 14, color: '#999', marginBottom: 28 }}>
            All {progress?.totalCells ?? 64} combinations, rated. Your taste is now a matter of record.
          </div>
          <div style={{ display: 'flex', gap: 20, justifyContent: 'center', fontSize: 14 }}>
            <Link href="/taste/me" style={{ color: '#fff' }}>See your record</Link>
            <Link href="/taste/stats" style={{ color: '#fff' }}>See the data</Link>
          </div>
        </div>
      ) : pair ? (
        <>
          <div style={{ textAlign: 'center', fontSize: 13, color: '#999', marginBottom: 18 }}>
            How tasteful?
          </div>

          <div style={{ display: 'flex', justifyContent: 'center' }}>
            <PairPill
              contextUrl={pair.context.imageUrl || ''}
              choiceUrl={pair.choice.imageUrl || ''}
              contextAlt={pair.context.label}
              choiceAlt={pair.choice.label}
              imgSize={240}
              pad={14}
              radius={22}
            />
          </div>
          <div style={{ textAlign: 'center', fontSize: 16, marginTop: 14 }}>
            <strong>{pair.choice.label}</strong> <span style={{ color: '#777', fontStyle: 'italic' }}>at</span>{' '}
            <strong>{pair.context.label}</strong>
          </div>

          <div style={{ marginTop: 26 }}>
            <div style={{ display: 'flex', justifyContent: 'center', gap: 10 }}>
              <style>{`
                .taste-score-btn {
                  min-width: 110px; height: 56px;
                  padding: 0 14px;
                  border: none; border-radius: 12px;
                  background: #fff; color: #000;
                  font-size: 13px; font-weight: 700; font-family: inherit;
                  letter-spacing: 0.5px;
                  cursor: pointer;
                }
                .taste-score-btn:hover:not(:disabled) { background: #bbb; }
                .taste-score-btn:disabled { opacity: 0.4; cursor: wait; }
              `}</style>
              {[1, 2, 3].map((s) => (
                <button
                  key={s}
                  className="taste-score-btn"
                  onClick={() => vote(s)}
                  disabled={busy}
                  title={`${s} — ${SCORE_WORDS[s - 1]}`}
                >
                  {SCORE_WORDS[s - 1]}
                </button>
              ))}
            </div>
          </div>
        </>
      ) : null}

      {progress && !done && (
        <div style={{ marginTop: 32, textAlign: 'center', fontSize: 12, color: '#777' }}>
          {progress.voteCount} / {progress.totalCells} judged
          <div style={{ width: 200, height: 3, background: '#222', margin: '8px auto 0', borderRadius: 2 }}>
            <div
              style={{
                width: `${Math.min(100, (progress.voteCount / progress.totalCells) * 100)}%`,
                height: '100%',
                background: '#fff',
                borderRadius: 2,
              }}
            />
          </div>
        </div>
      )}

      {history.length > 0 && (
        <div style={{ marginTop: 40 }}>
          <ShareFrame right="your rally, live">
            {history.map((row, i) => (
              <div
                key={history.length - i}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: 12,
                  padding: '9px 0',
                  borderTop: i === 0 ? 'none' : '1px solid rgba(255,255,255,0.08)',
                }}
              >
                <Link
                  href={`/taste/c/${row.pair.context.slug}/${row.pair.choice.slug}`}
                  title="open this combination"
                  style={{ display: 'block', lineHeight: 0 }}
                >
                  <PairPill
                    contextUrl={row.pair.context.imageUrl || ''}
                    choiceUrl={row.pair.choice.imageUrl || ''}
                    contextAlt={row.pair.context.label}
                    choiceAlt={row.pair.choice.label}
                    imgSize={38}
                    pad={4}
                    radius={9}
                  />
                </Link>
                <div style={{ flex: 1, fontSize: 13, lineHeight: 1.4 }}>
                  <strong>{row.pair.choice.label}</strong> <span style={{ color: '#777' }}>at</span>{' '}
                  <strong>{row.pair.context.label}</strong>
                </div>
                <ScoreSegments score={row.score} onSet={(s) => revote(row, s)} />
                <div style={{ textAlign: 'right', fontSize: 12, minWidth: 72, color: '#999' }}>
                  {row.cell === null ? (
                    <span style={{ color: '#555' }}>…</span>
                  ) : row.cell.n <= 1 ? (
                    <span style={{ color: '#666' }}>first voter</span>
                  ) : (
                    <span>
                      vs {row.cell.mean} <span style={{ color: '#666' }}>({row.cell.n})</span>
                    </span>
                  )}
                </div>
              </div>
            ))}
          </ShareFrame>
          <div style={{ textAlign: 'right', marginTop: 8 }}>
            <Link href="/taste/me" style={{ color: '#777', fontSize: 12 }}>
              full record →
            </Link>
          </div>
        </div>
      )}
    </div>
  )
}
