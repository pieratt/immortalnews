import Link from 'next/link'

export type OldeSourceGridItem = {
  href: string
  name: string
  face: string
  count?: number
  active?: boolean
}

/** Lozenge source/people faces for the hidden META index — same 4-col
 *  desk as the folders, no labels. */
export default function OldeSourceGrid({ items }: { items: OldeSourceGridItem[] }) {
  if (items.length === 0) return null
  return (
    <ul className="olde-index-faces" aria-label="Sources">
      {items.map(item => (
        <li key={item.href}>
          <Link href={item.href} className="olde-index-face" title={item.name}>
            {item.face ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={item.face} alt={item.name} />
            ) : null}
          </Link>
        </li>
      ))}
    </ul>
  )
}
