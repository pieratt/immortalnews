import Link from 'next/link'

/**
 * The mark: three black lobes and the spectrum band (the drawing in
 * `public/wvrld-chrome.svg`, lobes in black). It is the way home. Each
 * look places it with its own class.
 */
export default function ShelfMark({ className = 'shelf-mark' }: { className?: string }) {
  return (
    <Link href="/" className={className} aria-label="wvrld home" title="wvrld">
      <svg viewBox="0 0 11.45 5.31" aria-hidden focusable="false">
        <defs>
          <linearGradient
            id="shelf-mark-band"
            x1="1.01"
            y1="2.65"
            x2="10.58"
            y2="2.65"
            gradientUnits="userSpaceOnUse"
          >
            <stop offset=".05" stopColor="#eb3535" />
            <stop offset=".29" stopColor="#ffff2a" />
            <stop offset=".52" stopColor="#2bc16c" />
            <stop offset=".74" stopColor="#13a7e0" />
            <stop offset=".89" stopColor="#4d3da0" />
          </linearGradient>
        </defs>
        <path
          fill="#000"
          d="M7.59,1.73H3.86c.19-1.01,.72-1.73,1.86-1.73s1.68,.72,1.86,1.73ZM1.95,5.31c1.14,0,1.68-.73,1.86-1.73H.08c.19,1.01,.73,1.73,1.87,1.73Zm3.77,0c1.14,0,1.68-.73,1.86-1.73H3.86c.19,1.01,.72,1.73,1.86,1.73Zm3.77,0c1.14,0,1.68-.72,1.87-1.73h-3.73c.19,1.01,.72,1.73,1.86,1.73Zm0-5.31c-1.14,0-1.68,.72-1.86,1.73h3.73c-.19-1.01-.73-1.73-1.87-1.73ZM1.95,0C.81,0,.27,.72,.08,1.73H3.82c-.19-1.01-.72-1.73-1.86-1.73Z"
        />
        <path
          fill="url(#shelf-mark-band)"
          d="M11.36,1.73H.08c-.05,.29-.08,.6-.08,.92s.03,.63,.08,.92H11.36c.05-.29,.08-.6,.08-.92s-.03-.63-.08-.92Z"
        />
      </svg>
    </Link>
  )
}
