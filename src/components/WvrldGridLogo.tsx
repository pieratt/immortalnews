import type { CSSProperties } from 'react'

type Props = {
  size?: number
  stroke?: string
  lineFill?: string
  className?: string
  style?: CSSProperties
}

const VIEW = 119.23
const STROKE_W = 2.26

export function WvrldGridLogo({
  size = 48,
  stroke = 'var(--c2)',
  className,
  style,
}: Props) {
  return (
    <svg
      className={className}
      xmlns="http://www.w3.org/2000/svg"
      viewBox={`0 0 ${VIEW} ${VIEW}`}
      width={size}
      height={size}
      aria-hidden
      style={{ display: 'block', ...style }}
    >
      <path
        fill="none"
        stroke={stroke}
        strokeWidth={STROKE_W}
        strokeMiterlimit={10}
        d="M59.61,1.13C27.31,1.13,1.13,27.31,1.13,59.62s26.18,58.49,58.49,58.49,58.49-26.19,58.49-58.49S91.92,1.13,59.61,1.13Zm50.75,54.57H63.53V8.86c24.99,1.9,44.93,21.84,46.83,46.83ZM55.7,8.86V55.7H8.86C10.77,30.7,30.7,10.77,55.7,8.86ZM8.86,63.53H55.7v46.83c-24.99-1.91-44.93-21.84-46.83-46.83Zm54.67,46.83V63.53h46.83c-1.9,24.99-21.84,44.93-46.83,46.83Z"
      />
    </svg>
  )
}
