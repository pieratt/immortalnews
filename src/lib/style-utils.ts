/**
 * Style Utility Functions
 * Helper functions for consistent styling across the application
 */

import { opacity as opacityTokens, typography } from './design-tokens'

/**
 * Color mixing helper using CSS color-mix
 * @param color - The base color (usually var(--c1) or var(--c2))
 * @param opacity - Opacity value (0-1)
 * @returns CSS color-mix string
 */
export function colorMix(color: string, opacity: number): string {
  return `color-mix(in srgb, ${color} ${opacity * 100}%, transparent)`
}

/**
 * Consistent metadata text styling
 * @param opacity - Opacity value from design tokens ('disabled' | 'secondary' | 'tertiary' | 'primary')
 * @returns Style object for metadata text
 */
export function metaTextStyle(opacity: keyof typeof opacityTokens = 'secondary') {
  return {
    fontFamily: typography.fontFamily.sans,
    fontSize: typography.fontSize.tiny,
    opacity: opacityTokens[opacity]
  }
}

/**
 * Get opacity value from token name
 */
export function getOpacity(level: keyof typeof opacityTokens): number {
  return opacityTokens[level]
}

