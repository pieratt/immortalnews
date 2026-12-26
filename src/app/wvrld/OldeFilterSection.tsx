'use client'

import { useState } from 'react'
import Link from 'next/link'
import {
  oldeToggleQuery,
  oldeAnyFilter,
  oldeTabKinds,
  oldeEraSortValue,
  type OldeFilterDim,
  type OldeFilterState,
} from '@/lib/oldeTechShared'

export type OldeFilterOption = {
  value: string
  label: string
  count: number
  /** Optional portrait (source faces) — hidden by house CSS but kept for parity. */
  face?: string | null
  /** Optional platform brand color (Source rows) — lights the row on hover. */
  brand?: string
  /** Optional pictogram leading the row (Type rows). */
  emoji?: string
  /** Branded favicon lozenge — used instead of emoji when present. */
  icon?: string
}

/**
 * One header-index filter list (Type, Sources, Posted By, Years) — the
 * shared four-brightness treatment: rest 0.85, picked or relevant 1,
 * incompatible with the current picks 0.5, hover always 1. Every option
 * stays clickable so picks combine into an AND across dimensions.
 *
 * Long lists take a `limit` (Name 5, Year 5) so the index stays
 * shallow; a ↘ / ↗ toggle reveals the rest.
 */
export default function OldeFilterSection({
  title,
  dim,
  options,
  basePath,
  state,
  relevantValues,
  className = '',
  limit,
  inline = false,
}: {
  title: string
  dim: OldeFilterDim
  options: OldeFilterOption[]
  basePath: string
  state: OldeFilterState
  /** Values in this dimension compatible with the picks in the others. */
  relevantValues: Set<string>
  className?: string
  /** Cap the visible rows; omitted means show every option. */
  limit?: number
  /** One comma-delimited row instead of a column — no caret, no cap. */
  inline?: boolean
}) {
  const [open, setOpen] = useState(false)
  if (!options.length) return null
  const selected = state[dim] ?? []
  const tabKinds = dim === 'kind' ? oldeTabKinds(state.tab) : []
  const anyFilter = oldeAnyFilter(state)
  const ranked = [...options].sort(
    dim === 'era'
      ? (a, b) => oldeEraSortValue(b.value) - oldeEraSortValue(a.value) || b.count - a.count
      : (a, b) => b.count - a.count || a.label.localeCompare(b.label),
  )
  /* Inline: the whole dimension on one comma-delimited row —
     "Members: @pieratt 29, /followsophia 11, …" — same filter-toggle
     links and brightness rules, no caret. */
  if (inline) {
    return (
      <section className={`olde-sources olde-head-aside olde-index-line ${className}`.trim()}>
        <p className="olde-index-line-row">
          <span className="olde-section-head">{title}:</span>{' '}
          {ranked.map((option, index) => {
            const on =
              selected.includes(option.value) || tabKinds.some(kind => kind === option.value)
            const dimmed = !on && (selected.length > 0 || !relevantValues.has(option.value))
            const lit = !on && !dimmed && anyFilter
            return (
              <span key={option.value} className="olde-index-line-item">
                {index > 0 ? ', ' : ''}
                <Link
                  href={`${basePath}${oldeToggleQuery(state, dim, option.value)}`}
                  className={`olde-rail-source-link olde-filter-toggle${on ? ' is-on' : ''}${lit ? ' is-lit' : ''}${dimmed ? ' is-dim' : ''}`}
                >
                  {option.label} <span className="olde-rail-count">{option.count}</span>
                </Link>
              </span>
            )
          })}
        </p>
      </section>
    )
  }

  const capped = limit != null && ranked.length > limit
  const shown =
    capped && !open
      ? [
          ...ranked.slice(0, limit),
          ...ranked.slice(limit).filter(option => selected.includes(option.value)),
        ].filter((option, index, all) => all.findIndex(item => item.value === option.value) === index)
      : ranked

  return (
    <section className={`olde-sources olde-head-aside ${className}`.trim()}>
      <div className="olde-section-head-row">
        <h2 className="olde-section-head">{title}</h2>
        {capped && (
          <button
            type="button"
            className={`olde-rail-more${open ? ' is-open' : ''}`}
            onClick={() => setOpen(v => !v)}
            aria-expanded={open}
            aria-label={open ? 'Show less' : 'Show all'}
          >
            {open ? '↗' : '↘'}
          </button>
        )}
      </div>
      <ul className="olde-rail-list olde-profile-sources">
        {shown.map(option => {
          const on = selected.includes(option.value) || tabKinds.some(kind => kind === option.value)
          const dimmed = !on && (selected.length > 0 || !relevantValues.has(option.value))
          const lit = !on && !dimmed && anyFilter
          return (
            <li key={option.value}>
              <Link
                href={`${basePath}${oldeToggleQuery(state, dim, option.value)}`}
                className={`olde-rail-source-link olde-filter-toggle${on ? ' is-on' : ''}${lit ? ' is-lit' : ''}${dimmed ? ' is-dim' : ''}`}
                style={
                  option.brand
                    ? ({ '--olde-rail-brand': option.brand } as React.CSSProperties)
                    : undefined
                }
              >
                {option.icon ? (
                  /* eslint-disable-next-line @next/next/no-img-element */
                  <img src={option.icon} alt="" className="olde-rail-favicon" />
                ) : option.emoji ? (
                  <span className="olde-rail-emoji" aria-hidden="true">
                    {option.emoji}
                  </span>
                ) : null}
                {option.face && (
                  /* eslint-disable-next-line @next/next/no-img-element */
                  <img src={option.face} alt="" className="olde-source-face" />
                )}
                {option.label}
              </Link>
              <span className="olde-rail-end">
                <span className="olde-rail-count">{option.count}</span>
              </span>
            </li>
          )
        })}
      </ul>
    </section>
  )
}
