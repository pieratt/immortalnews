import type { CSSProperties } from 'react'

export const interviewColumnWidth = 555
export const interviewLinkColumnWidth = 220
export const interviewLinkColumnOffset = -9

/** Edit these once — all interview pages import from here. */
export const interviewPageStyle: CSSProperties = {
  minHeight: '100dvh',
  padding: '28px 20px 72px',
  fontFamily: "'PP Neue Montreal', system-ui, sans-serif",
  fontSize: 16,
  fontWeight: 400,
  lineHeight: 1.35,
  color: '#e8e8e8',
  background: '#000',
}

export const interviewTextSize = {
  display: 40,
  section: 28,
  large: 21,
  medium: 16,
  small: 12,
}

export const interviewTextSizeOptions: Record<'Display' | 'Section' | 'Large' | 'Medium' | 'Small', CSSProperties> = {
  Display: { fontSize: interviewTextSize.display, fontWeight: 700, letterSpacing: '-0.025em' },
  Section: { fontSize: interviewTextSize.section, fontWeight: 700, letterSpacing: '-0.02em' },
  Large: { fontSize: interviewTextSize.large, fontWeight: 600 },
  Medium: { fontSize: interviewTextSize.medium, fontWeight: 400 },
  Small: { fontSize: interviewTextSize.small, fontWeight: 400 },
}

export const interviewTitleStyle: CSSProperties = {
  font: 'inherit',
  fontWeight: 400,
  margin: '0 0 6px',
}

export const interviewLargeTitleStyle: CSSProperties = {
  ...interviewTextSizeOptions.Large,
  lineHeight: 1.05,
}

export const interviewDisplayTitleStyle: CSSProperties = {
  ...interviewTextSizeOptions.Display,
  lineHeight: 1.02,
}

/** Profile masthead name — stretched sans headline. */
export const interviewProfileNameStyle: CSSProperties = {
  display: 'inline-block',
  fontFamily: 'Arial, sans-serif',
  fontSize: 36,
  fontWeight: 400,
  letterSpacing: '-0.04em',
  lineHeight: 1.02,
  transform: 'scaleX(2.2)',
  transformOrigin: 'center',
}

export const interviewMiniProfileNameStyle: CSSProperties = {
  ...interviewProfileNameStyle,
  fontSize: 18,
}

export const interviewSectionHeadingStyle: CSSProperties = {
  ...interviewTextSizeOptions.Section,
  lineHeight: 1.02,
}

export const interviewMastheadStyle: CSSProperties = {
  ...interviewTitleStyle,
  display: 'flex',
  alignItems: 'baseline',
  justifyContent: 'center',
  textAlign: 'center',
}

export const interviewLinkStyle: CSSProperties = {
  color: 'inherit',
  textDecoration: 'none',
}

export const interviewActiveLinkStyle: CSSProperties = {
  ...interviewLinkStyle,
  color: '#f2f2f2',
}

export const interviewQuietLinkStyle: CSSProperties = {
  ...interviewLinkStyle,
  color: '#555',
}

export const interviewQuietTextStyle: CSSProperties = {
  color: '#555',
  ...interviewTextSizeOptions.Small,
}

export const interviewTopNavStyle: CSSProperties = {
  position: 'fixed',
  top: 18,
  right: 30,
  display: 'flex',
  gap: 22,
}

export const interviewHeaderStyle: CSSProperties = {
  marginBottom: 52,
  maxWidth: interviewColumnWidth,
  marginLeft: 'auto',
  marginRight: 'auto',
  textAlign: 'center',
}

export const interviewIntroStyle: CSSProperties = {
  margin: '0 auto',
  maxWidth: 620,
  color: '#555',
  fontSize: 11,
  textAlign: 'center',
}

export const interviewTaglineStyle: CSSProperties = {
  margin: 0,
  ...interviewTextSizeOptions.Medium,
}

export const interviewStatRowStyle: CSSProperties = {
  display: 'flex',
  gap: 22,
  justifyContent: 'center',
  marginTop: 8,
  ...interviewTextSizeOptions.Medium,
}

export const interviewDividerStyle: CSSProperties = {
  margin: '46px 0 48px',
  color: '#e8e8e8',
}

export const interviewSectionStyle: CSSProperties = {
  maxWidth: interviewColumnWidth,
  margin: '0 auto',
}

export const interviewSectionTitleStyle: CSSProperties = {
  marginBottom: 26,
  ...interviewTextSizeOptions.Medium,
}

export const interviewProfileMetaStyle: CSSProperties = {
  display: 'flex',
  gap: 22,
  flexWrap: 'wrap',
  marginBottom: 34,
  ...interviewTextSizeOptions.Medium,
}

export const interviewQuestionGridStyle: CSSProperties = {
  display: 'grid',
  gridTemplateColumns: 'repeat(2, minmax(220px, 1fr))',
  columnGap: 120,
  rowGap: 42,
}

export const interviewQuestionBlockStyle: CSSProperties = {
  minWidth: 0,
}

export const interviewGroupTitleStyle: CSSProperties = {
  display: 'flex',
  gap: 24,
  justifyContent: 'space-between',
  alignItems: 'baseline',
  marginBottom: 6,
}

export const interviewQuestionTitleLinkStyle: CSSProperties = {
  ...interviewActiveLinkStyle,
  display: 'block',
  marginBottom: 8,
  ...interviewTextSizeOptions.Large,
  fontWeight: 600,
  lineHeight: 1.05,
}

export const interviewListStyle: CSSProperties = {
  listStyle: 'none',
  margin: 0,
  padding: 0,
}

export const interviewBottomNavStyle: CSSProperties = {
  display: 'flex',
  gap: 90,
  marginTop: 84,
  ...interviewTextSizeOptions.Medium,
}

export const interviewFlagStyle: CSSProperties = {
  position: 'fixed',
  right: 12,
  bottom: 12,
  opacity: 0.5,
}

export const interviewInputStyle: CSSProperties = {
  display: 'block',
  width: '100%',
  maxWidth: 620,
  border: '1px solid #333',
  borderRadius: 0,
  boxShadow: 'none',
  color: 'inherit',
  background: 'transparent',
  font: 'inherit',
  margin: '0 0 4px',
  outline: 'none',
  padding: '3px 4px',
}

export const interviewButtonStyle: CSSProperties = {
  border: '1px solid currentColor',
  borderRadius: 0,
  background: 'transparent',
  color: 'inherit',
  cursor: 'pointer',
  font: 'inherit',
  padding: '3px 8px',
}
