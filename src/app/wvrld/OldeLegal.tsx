import type { ReactNode } from 'react'

/**
 * Centered editorial column for the public policy pages.
 * The title is the page's name, which carrier review looks for.
 */
export default function OldeLegal({
  title,
  lede,
  children,
}: {
  title: string
  lede: string
  children: ReactNode
}) {
  return (
    <article className="olde-legal">
      <p className="olde-legal-kicker">wvrld · September 26, 2026</p>
      <h1>{title}</h1>
      <p className="olde-legal-lede">{lede}</p>
      {children}
    </article>
  )
}

export function OldeLegalSection({
  heading,
  children,
}: {
  heading: string
  children: ReactNode
}) {
  return (
    <section className="olde-legal-section">
      <h2>{heading}</h2>
      <div className="olde-legal-cols">{children}</div>
    </section>
  )
}
