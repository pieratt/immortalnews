import type { SVGProps } from 'react'

export type IconProps = Omit<SVGProps<SVGSVGElement>, 'children'> & { size?: number }

function Icon({ size = 18, children, ...props }: IconProps & { children: React.ReactNode }) {
  return (
    <svg width={size} height={size} viewBox="0 0 18 18" fill="currentColor" aria-hidden {...props}>
      {children}
    </svg>
  )
}

const line = {
  fill: 'none',
  stroke: 'currentColor',
  strokeWidth: 1.6,
  strokeLinecap: 'round',
  strokeLinejoin: 'round',
} as const

const puff = { stroke: 'currentColor', strokeWidth: 1.5, strokeLinejoin: 'round' } as const

export const HeartIcon = (p: IconProps) => (
  <Icon {...p}>
    <path
      {...puff}
      d="M9 14.3c-.3 0-.6-.1-.86-.27C5.2 12.1 3.2 10 3.2 7.35A2.95 2.95 0 019 6.05a2.95 2.95 0 015.8 1.3c0 2.65-2 4.75-4.94 6.68-.26.17-.56.27-.86.27z"
    />
  </Icon>
)

export const CheckIcon = (p: IconProps) => (
  <Icon {...p}>
    <path {...line} d="M4.4 9.6l3 3 6.2-6.4" />
  </Icon>
)

export const SearchIcon = (p: IconProps) => (
  <Icon {...p}>
    <circle {...line} strokeWidth={1.7} cx="8" cy="8" r="4.8" />
    <path {...line} strokeWidth={1.9} d="M11.6 11.6l2.8 2.8" />
  </Icon>
)

export const HomeIcon = (p: IconProps) => (
  <Icon {...p}>
    <path {...puff} d="M9 3.5L14.4 8.1v6.4H3.6V8.1z" />
    <path {...puff} d="M7.3 14.5h3.4V10H7.3z" />
  </Icon>
)

export const PersonIcon = (p: IconProps) => (
  <Icon {...p}>
    <circle {...puff} cx="9" cy="6.15" r="2.55" />
    <path {...puff} d="M4.1 15.2c.45-2.35 2.15-3.55 4.9-3.55s4.45 1.2 4.9 3.55" />
  </Icon>
)

export const StarIcon = (p: IconProps) => (
  <Icon {...p}>
    <path
      {...puff}
      d="M9 3.4l1.45 3.05 3.35.45-2.45 2.3.65 3.3L9 11.2l-3 1.35.65-3.3-2.45-2.3 3.35-.45z"
    />
  </Icon>
)

export const PlusIcon = (p: IconProps) => (
  <Icon {...p}>
    <path {...line} d="M9 4.7v8.6M4.7 9h8.6" />
  </Icon>
)

export const PadlockIcon = (p: IconProps) => (
  <Icon {...p}>
    <path {...line} d="M6.15 8.15V6.35a2.85 2.85 0 015.7 0v1.8" />
    <path {...puff} d="M5.05 8.15h7.9c.75 0 1.35.6 1.35 1.35v4.15c0 .75-.6 1.35-1.35 1.35H5.05c-.75 0-1.35-.6-1.35-1.35V9.5c0-.75.6-1.35 1.35-1.35z" />
  </Icon>
)

export const ForumIcon = (p: IconProps) => (
  <Icon {...p}>
    <path {...puff} d="M4.2 4.4h9.6c.7 0 1.25.55 1.25 1.25v5.1c0 .7-.55 1.25-1.25 1.25H8.1L5.2 14.6v-2.6H4.2c-.7 0-1.25-.55-1.25-1.25v-5.1c0-.7.55-1.25 1.25-1.25z" />
  </Icon>
)

export const BoltIcon = (p: IconProps) => (
  <Icon {...p}>
    <path {...puff} d="M10.35 2.9L5.15 9.85h3.05L6.75 15.1l6.35-7.05H9.95z" />
  </Icon>
)

export const InfoIcon = (p: IconProps) => (
  <Icon {...p}>
    <path {...line} d="M6.5 6.7a2.5 2.5 0 114.2 1.85c-.95.8-1.7 1.3-1.7 2.45" />
    <circle cx="9" cy="13.75" r="1" />
  </Icon>
)

export const DotsIcon = (p: IconProps) => (
  <Icon {...p}>
    <circle cx="4.4" cy="9" r="1.45" />
    <circle cx="9" cy="9" r="1.45" />
    <circle cx="13.6" cy="9" r="1.45" />
  </Icon>
)

export const ArrowRightIcon = (p: IconProps) => (
  <Icon {...p}>
    <path {...line} d="M3.8 9h10.2M10.2 5.1L14.1 9l-3.9 3.9" />
  </Icon>
)
