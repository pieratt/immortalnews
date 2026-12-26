/**
 * Design System Tokens
 * Centralized constants for spacing, opacity, sizing, and other design values
 */

export const spacing = {
  xs: '4px',
  sm: '8px',
  md: '12px',
  lg: '20px',
  xl: '32px'
} as const

export const opacity = {
  disabled: 0.3,
  secondary: 0.5,
  tertiary: 0.7,
  primary: 1
} as const

export const borderRadius = {
  none: '0px',
  sm: '2px',
  md: '8px',
  lg: '12px',
  lozenge: '24px',  // Very rounded corners for square avatars
  full: '50%'
} as const

export const sizes = {
  avatar: {
    sm: '24px',  // Small avatars in metadata rows
    md: '64px',
    lg: '128px'
  },
  favicon: {
    sm: '12px',
    md: '16px'
  }
} as const

export const typography = {
  fontFamily: {
    mono: "'Helvetica Now Micro', sans-serif",
    sans: "'Helvetica Now Micro', sans-serif",
    display: "'Helvetica Now Display', sans-serif",
    displayBold: "'Helvetica Now Display', sans-serif",
    serif: "serif"
  },
  fontSize: {
    tiny: '12px',
    large: '18px',
    title: '32px'
  },
  fontWeight: {
    regular: 400,
    bold: 700
  },
  lineHeight: {
    tight: 1.1,
    normal: 1.3,
    relaxed: 1.4
  }
} as const

