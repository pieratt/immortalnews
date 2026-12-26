'use client'

import { useCallback, useEffect, useState } from 'react'
import Link from 'next/link'
import { SCORE_WORDS } from '@/lib/tasteScore'
import { PairPill } from '../../../TasteBits'

type Card = { id: number; slug: string; label: string; imageUrl: string | null }
type CellData = {
  context: Card
  choice: Card
  cell: { n: number; mean: number | null; histogram: number[] }
  yourScore: number | null
}

export default function CellView({ contextSlug, choiceSlug }: { contextSlug: string; choiceSlug: string }) {
  const [data, setData] = useState<CellData | null>(null)
  const [missing, setMissing] = useState(false)
  const [busy, setBusy] = useState(false)

  const load = useCallback(async () => {
    const res = await fetch(
      `/api/taste/cell?context=${encodeURIComponent(contextSlug)}&choice=${encodeURIComponent(choiceSlug)}`
    )
    if (!res.ok) {
      setMissing(true)
      return
    }
    setData(await res.json())
  }, [contextSlug, choiceSlug])

  useEffect(() => {
    load()
  }, [load])

  const vote = useCallback(
    async (score: number) => {
      if (!data || busy) return
      setBusy(true)
      try {
        const res = await fetch('/api/taste/vote', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ contextId: data.context.id, choiceId: data.choice.id, score }),
        })
        const resp = await res.json()
        if (resp.ok) {
          setData((d) =>
            d
              ? {
                  ...d,
                  yourScore: score,
                  cell: { n: resp.cell.n, mean: resp.cell.mean, histogram: resp.cell.histogram },
                }
              : d
          )
        }
      } finally {
        setBusy(false)
      }
    },
    [data, busy]
  )

  if (missing) {
    return (
      <div style={{ textAlign: 'center', padding: '60px 0', fontSize: 14 }}>
        This combination doesn&apos;t exist.
        <div style={{ marginTop: 16 }}>
          <Link href="/taste" style={{ color: '#fff' }}>Back to the game →</Link>
        </div>
      </div>
    )
  }

  if (!data) {
    return <div style={{ textAlign: 'center', padding: 80, fontSize: 13, color: '#777' }}>loading…</div>
  }

  const { context, choice, cell, yourScore } = data
  const maxHist = Math.max(...cell.histogram, 1)

  return (
    <div>
      <div style={{ textAlign: 'center', fontSize: 13, color: '#999', marginBottom: 18 }}>
        How tasteful?
      </div>

      <div style={{ display: 'flex', justifyContent: 'center' }}>
        <PairPill
          contextUrl={context.imageUrl || ''}
          choiceUrl={choice.imageUrl || ''}
          contextAlt={context.label}
          choiceAlt={choice.label}
          imgSize={240}
          pad={14}
          radius={22}
        />
      </div>
      <div style={{ textAlign: 'center', fontSize: 16, marginTop: 14 }}>
        <strong>{choice.label}</strong> <span style={{ color: '#777', fontStyle: 'italic' }}>at</span>{' '}
        <strong>{context.label}</strong>
      </div>

      <div style={{ marginTop: 26 }}>
        <div style={{ display: 'flex', justifyContent: 'center', gap: 10 }}>
          <style>{`
            .taste-cell-btn {
              min-width: 110px; height: 56px;
              padding: 0 14px;
              border: none; border-radius: 12px;
              background: #333; color: #fff;
              font-size: 13px; font-weight: 700; font-family: inherit;
              letter-spacing: 0.5px;
              cursor: pointer;
            }
            .taste-cell-btn:hover:not(:disabled) { background: #666; }
            .taste-cell-btn.active { background: #fff; color: #000; }
            .taste-cell-btn:disabled { opacity: 0.4; cursor: wait; }
          `}</style>
          {[1, 2, 3].map((s) => (
            <button
              key={s}
              className={`taste-cell-btn${yourScore === s ? ' active' : ''}`}
              onClick={() => vote(s)}
              disabled={busy}
            >
              {SCORE_WORDS[s - 1]}
            </button>
          ))}
        </div>
        <div style={{ textAlign: 'center', fontSize: 12, color: '#777', marginTop: 10 }}>
          {yourScore !== null
            ? `Your score: ${SCORE_WORDS[yourScore - 1]}. Click to change it.`
            : 'You haven\u2019t judged this one yet.'}
        </div>
      </div>

      <div style={{ marginTop: 34, textAlign: 'center' }}>
        {cell.n === 0 ? (
          <div style={{ fontSize: 13, color: '#777' }}>No votes yet. The record starts with you.</div>
        ) : (
          <>
            <div style={{ display: 'flex', justifyContent: 'center', alignItems: 'flex-end', gap: 10, height: 80 }}>
              {cell.histogram.map((count, i) => {
                const isYours = yourScore !== null && i + 1 === yourScore
                return (
                  <div
                    key={i}
                    style={{ width: 110, display: 'flex', flexDirection: 'column', justifyContent: 'flex-end', height: '100%' }}
                  >
                    <div style={{ fontSize: 11, color: '#777', marginBottom: 3 }}>{count > 0 ? count : ''}</div>
                    <div
                      style={{
                        height: Math.max(4, (count / maxHist) * 56),
                        background: isYours ? '#fff' : '#444',
                        borderRadius: 3,
                      }}
                    />
                  </div>
                )
              })}
            </div>
            <div style={{ display: 'flex', justifyContent: 'center', gap: 10, marginTop: 4 }}>
              {[1, 2, 3].map((s) => (
                <div
                  key={s}
                  style={{
                    width: 110,
                    fontSize: 11,
                    color: s === yourScore ? '#fff' : '#666',
                    fontWeight: s === yourScore ? 700 : 400,
                  }}
                >
                  {SCORE_WORDS[s - 1]}
                </div>
              ))}
            </div>
            <div style={{ fontSize: 13, color: '#999', marginTop: 12 }}>
              The crowd says <strong style={{ color: '#fff' }}>{cell.mean}</strong> across {cell.n} vote
              {cell.n === 1 ? '' : 's'}.
            </div>
          </>
        )}
      </div>

      <div style={{ textAlign: 'center', marginTop: 40 }}>
        <Link
          href="/taste"
          style={{
            display: 'inline-block',
            padding: '12px 36px',
            borderRadius: 10,
            background: '#fff',
            color: '#000',
            fontSize: 13,
            fontWeight: 700,
            letterSpacing: 2,
            textDecoration: 'none',
          }}
        >
          CONTINUE PLAYING →
        </Link>
      </div>
    </div>
  )
}
