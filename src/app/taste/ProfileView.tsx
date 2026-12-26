'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { PairPill, ScoreSegments, ShareFrame } from './TasteBits'
import { computeVerdict, STAT_NOTES } from '@/lib/tasteVerdict'

type Card = { id: number; slug: string; label: string; imageUrl: string | null }
type VoteRow = {
  context: Card
  choice: Card
  score: number
  crowdMean: number | null
  crowdN: number
  createdAt: string
}
type ProfileData = {
  player: { id: string; handle: string | null; createdAt: string; isOwn: boolean } | null
  votes: VoteRow[]
  divergence: number | null
}

export default function ProfileView({ sharedId }: { sharedId?: string }) {
  const [data, setData] = useState<ProfileData | null>(null)
  const [copied, setCopied] = useState(false)

  useEffect(() => {
    const url = sharedId ? `/api/taste/profile?id=${encodeURIComponent(sharedId)}` : '/api/taste/profile'
    fetch(url)
      .then((r) => r.json())
      .then(setData)
  }, [sharedId])

  const revote = async (row: VoteRow, score: number) => {
    if (!data?.player?.isOwn || score === row.score) return
    const res = await fetch('/api/taste/vote', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ contextId: row.context.id, choiceId: row.choice.id, score }),
    })
    const resp = await res.json()
    if (resp.ok) {
      setData((d) =>
        d
          ? {
              ...d,
              votes: d.votes.map((v) =>
                v === row ? { ...v, score, crowdMean: resp.cell.mean, crowdN: resp.cell.n } : v
              ),
            }
          : d
      )
    }
  }

  if (!data) {
    return <div style={{ textAlign: 'center', padding: 80, fontSize: 13, color: '#777' }}>loading…</div>
  }

  if (!data.player || data.votes.length === 0) {
    return (
      <div style={{ textAlign: 'center', padding: '60px 0' }}>
        <div style={{ fontSize: 16, marginBottom: 16 }}>
          {sharedId ? 'This record doesn\u2019t exist.' : 'No record yet.'}
        </div>
        {!sharedId && (
          <Link href="/taste" style={{ color: '#fff', fontSize: 14 }}>
            Start judging →
          </Link>
        )}
      </div>
    )
  }

  const { player, votes, divergence } = data
  const shareUrl = typeof window !== 'undefined' ? `${window.location.origin}/taste/p/${player.id}` : ''
  const verdict = computeVerdict(votes.map((v) => ({ score: v.score, choiceId: v.choice.id })))

  const stats = verdict
    ? [
        { label: 'Generosity', value: verdict.generosity },
        { label: 'Decisiveness', value: `${verdict.decisivenessPct}%` },
        { label: 'Context Sensitivity', value: verdict.sensitivity ?? '—' },
        { label: 'Independence', value: divergence ?? '—' },
      ]
    : null

  return (
    <div>
      <ShareFrame right={player.isOwn ? 'your record' : 'a record'}>
        <div style={{ textAlign: 'center', padding: '18px 0 6px' }}>
          <div style={{ fontSize: 26, fontWeight: 700 }}>
            {votes.length} judgment{votes.length === 1 ? '' : 's'}
          </div>
          {verdict && stats ? (
            <>
              <div style={{ fontSize: 16, marginTop: 6 }}>
                {player.isOwn ? 'You are' : 'This judge is'} <strong>{verdict.verdict}</strong>.
              </div>
              {verdict.statement && (
                <div style={{ fontSize: 13, color: '#999', marginTop: 2, fontStyle: 'italic' }}>{verdict.statement}</div>
              )}
              <div
                style={{
                  display: 'flex',
                  justifyContent: 'center',
                  gap: 0,
                  marginTop: 18,
                  borderTop: '1px solid rgba(255,255,255,0.1)',
                  borderBottom: '1px solid rgba(255,255,255,0.1)',
                }}
              >
                {stats.map((s, i) => (
                  <div
                    key={s.label}
                    style={{
                      flex: 1,
                      padding: '10px 4px',
                      borderLeft: i === 0 ? 'none' : '1px solid rgba(255,255,255,0.1)',
                    }}
                  >
                    <div style={{ fontSize: 18, fontWeight: 700 }}>{s.value}</div>
                    <div style={{ fontSize: 10, color: '#777', textTransform: 'uppercase', letterSpacing: 1, marginTop: 2 }}>
                      {s.label}*
                    </div>
                  </div>
                ))}
              </div>
            </>
          ) : (
            <div style={{ fontSize: 13, color: '#777', marginTop: 6 }}>
              Judge 10 or more to earn a verdict.
            </div>
          )}
        </div>

        <div style={{ marginTop: 8 }}>
          {votes.map((v, i) => {
            const diff = v.crowdMean !== null && v.crowdN > 1 ? v.score - v.crowdMean : null
            return (
              <div
                key={i}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: 12,
                  padding: '9px 0',
                  borderTop: '1px solid rgba(255,255,255,0.08)',
                }}
              >
                <Link
                  href={`/taste/c/${v.context.slug}/${v.choice.slug}`}
                  title="open this combination"
                  style={{ display: 'block', lineHeight: 0 }}
                >
                  <PairPill
                    contextUrl={v.context.imageUrl || ''}
                    choiceUrl={v.choice.imageUrl || ''}
                    contextAlt={v.context.label}
                    choiceAlt={v.choice.label}
                    imgSize={38}
                    pad={4}
                    radius={9}
                  />
                </Link>
                <div style={{ flex: 1, fontSize: 13, lineHeight: 1.4 }}>
                  <strong>{v.choice.label}</strong> <span style={{ color: '#777' }}>at</span> <strong>{v.context.label}</strong>
                </div>
                <ScoreSegments score={v.score} onSet={player.isOwn ? (s) => revote(v, s) : undefined} />
                <div style={{ textAlign: 'right', fontSize: 12, minWidth: 72, color: '#999' }}>
                  {v.crowdMean !== null && v.crowdN > 1 ? (
                    <span>
                      vs {v.crowdMean}
                      {diff !== null && Math.abs(diff) >= 1 && <strong style={{ color: '#fff' }}> {diff > 0 ? '▲' : '▼'}</strong>}
                    </span>
                  ) : (
                    <span style={{ color: '#666' }}>first voter</span>
                  )}
                </div>
              </div>
            )
          })}
        </div>
      </ShareFrame>

      {player.isOwn && (
        <div style={{ textAlign: 'center', marginTop: 16 }}>
          <button
            onClick={() => {
              navigator.clipboard.writeText(shareUrl)
              setCopied(true)
              setTimeout(() => setCopied(false), 1600)
            }}
            style={{
              padding: '9px 22px',
              border: 'none',
              borderRadius: 10,
              background: '#fff',
              color: '#000',
              fontSize: 12,
              fontWeight: 700,
              letterSpacing: 1,
              cursor: 'pointer',
              fontFamily: 'inherit',
            }}
          >
            {copied ? 'COPIED' : 'COPY SHARE LINK'}
          </button>
          <div style={{ fontSize: 11, color: '#666', marginTop: 8 }}>
            Anonymous by default — the link is unguessable, share it or don&apos;t.
          </div>
        </div>
      )}

      {/* Footnotes: what the stats mean */}
      {verdict && (
        <div style={{ marginTop: 36, borderTop: '1px solid rgba(255,255,255,0.1)', paddingTop: 16 }}>
          {STAT_NOTES.map((s) => (
            <p key={s.label} style={{ fontSize: 11, color: '#777', lineHeight: 1.6, margin: '0 0 10px' }}>
              <span style={{ color: '#aaa' }}>* {s.label}</span> — {s.note}
            </p>
          ))}
        </div>
      )}
    </div>
  )
}
