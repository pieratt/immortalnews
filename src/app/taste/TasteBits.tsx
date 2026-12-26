'use client'

import { SCORE_WORDS } from '@/lib/tasteScore'

/** Three-segment score display — white fills on black. Pass onSet to make it an editor. */
export function ScoreSegments({
  score,
  onSet,
  size = 14,
}: {
  score: number
  onSet?: (s: number) => void
  size?: number
}) {
  return (
    <div style={{ display: 'inline-flex', gap: 3 }} title={onSet ? 'click to change your score' : undefined}>
      {[1, 2, 3].map((s) => (
        <div
          key={s}
          onClick={onSet ? () => onSet(s) : undefined}
          title={SCORE_WORDS[s - 1]}
          style={{
            width: size,
            height: size,
            borderRadius: 3,
            background: s <= score ? '#fff' : '#333',
            cursor: onSet ? 'pointer' : 'default',
          }}
        />
      ))}
    </div>
  )
}

/** White image pill: context + choice flush inside one rounded white tile. */
export function PairPill({
  contextUrl,
  choiceUrl,
  contextAlt,
  choiceAlt,
  imgSize,
  pad,
  radius,
}: {
  contextUrl: string
  choiceUrl: string
  contextAlt: string
  choiceAlt: string
  imgSize: number
  pad: number
  radius: number
}) {
  return (
    <div
      style={{
        display: 'flex',
        background: '#fff',
        borderRadius: radius,
        padding: pad,
        overflow: 'hidden',
      }}
    >
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={contextUrl} alt={contextAlt} style={{ width: imgSize, height: imgSize, display: 'block' }} />
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={choiceUrl} alt={choiceAlt} style={{ width: imgSize, height: imgSize, display: 'block' }} />
    </div>
  )
}

/**
 * The shareable unit: a rounded card with the Taste.Tennis mark burned into
 * the top strip so any screenshot of results carries the brand.
 */
export function ShareFrame({ children, right }: { children: React.ReactNode; right?: string }) {
  return (
    <div style={{ background: '#111', borderRadius: 16, overflow: 'hidden' }}>
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          padding: '12px 18px',
          borderBottom: '1px solid rgba(255,255,255,0.1)',
        }}
      >
        <span style={{ fontWeight: 700, fontSize: 13, letterSpacing: 2, color: '#fff' }}>TASTE.TENNIS</span>
        <span style={{ fontSize: 11, color: '#777', letterSpacing: 1 }}>{right ?? 'aenternet.com/taste'}</span>
      </div>
      <div style={{ padding: '4px 18px 14px' }}>{children}</div>
    </div>
  )
}
