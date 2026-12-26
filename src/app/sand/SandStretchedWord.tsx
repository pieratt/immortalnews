/**
 * Horizontally stretched brand word — nav brand or page masthead.
 *
 * Stretch comes from SVG `textLength` + `lengthAdjust="spacingAndGlyphs"`
 * (widens glyph shapes to fill the viewBox). `preserveAspectRatio="none"`
 * then maps that across the layout width.
 */
export function SandStretchedWord({
  className,
  word = 'wv',
  face = 'montreal',
}: {
  className?: string
  word?: 'sand' | 'wv' | 'wvrld'
  /** Front-page masthead can request Optima; SVG needs the face inline. */
  face?: 'montreal' | 'optima'
} = {}) {
  const fontFamily = face === 'optima'
    ? 'Optima, "Optima Regular", Candara, "Gill Sans", "Trebuchet MS", sans-serif'
    : undefined
  const faceClass = face === 'optima' ? 'is-optima' : ''

  if (word === 'wvrld') {
    return (
      <span
        className={['sand-stretched-word', faceClass, className].filter(Boolean).join(' ')}
        aria-hidden="true"
      >
        <svg
          viewBox="0 0 200 16"
          preserveAspectRatio="none"
          width="100%"
          height="100%"
          focusable="false"
        >
          <text
            x="0"
            y="12.5"
            textLength="200"
            lengthAdjust="spacingAndGlyphs"
            style={fontFamily ? { fontFamily, fontWeight: 400 } : undefined}
          >
            <tspan className="sand-stretched-letter is-w">W</tspan>
            <tspan className="sand-stretched-letter is-v">V</tspan>
            <tspan className="sand-stretched-letter is-r">R</tspan>
            <tspan className="sand-stretched-letter is-l">L</tspan>
            <tspan className="sand-stretched-letter is-d" dx="-1">D</tspan>
          </text>
        </svg>
      </span>
    )
  }

  if (word === 'wv') {
    return (
      <span
        className={['sand-stretched-word', faceClass, className].filter(Boolean).join(' ')}
        aria-hidden="true"
      >
        <svg
          viewBox="0 0 120 16"
          preserveAspectRatio="none"
          width="100%"
          height="100%"
          focusable="false"
        >
          <text
            x="0"
            y="12.5"
            textLength="120"
            lengthAdjust="spacingAndGlyphs"
            style={fontFamily ? { fontFamily, fontWeight: 400 } : undefined}
          >
            <tspan className="sand-stretched-letter is-w">W</tspan>
            <tspan className="sand-stretched-letter is-v">V</tspan>
          </text>
        </svg>
      </span>
    )
  }

  return (
    <span className={['sand-stretched-word', className].filter(Boolean).join(' ')} aria-hidden="true">
      <svg
        viewBox="0 0 160 16"
        preserveAspectRatio="none"
        width="100%"
        height="100%"
        focusable="false"
      >
        <text
          x="0"
          y="12.5"
          textLength="160"
          lengthAdjust="spacingAndGlyphs"
        >
          <tspan className="sand-stretched-letter is-s">S</tspan>
          <tspan className="sand-stretched-letter is-a">A</tspan>
          <tspan className="sand-stretched-letter is-n">N</tspan>
          <tspan className="sand-stretched-letter is-d" dx="-1">D</tspan>
        </text>
      </svg>
    </span>
  )
}
