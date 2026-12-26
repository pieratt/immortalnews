import { WVRLD_STACK } from '@/lib/wvrldStack'

/** Each service is its own square on the About desk. */
export default function OldeStackGraveyard() {
  return (
    <nav className="olde-about-logos" aria-label="built on">
      {WVRLD_STACK.map(item => (
        <a
          key={item.name}
          href={item.href}
          target="_blank"
          rel="noreferrer"
          className="olde-about-logo"
          title={item.name}
        >
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={item.logo} alt={item.name} />
        </a>
      ))}
    </nav>
  )
}
