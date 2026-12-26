// Color utility functions for user-specific theming
// Each page applies user colors directly via inline styles
//
// Color System:
// - C1 (--c1): Background color (100%)
// - C2 (--c2): Foreground color with opacity variations:
//   - 10% C2: Link windows, URL bars (--c2-10)
//   - 20% C2: Horizontal rules (--c2-20)
//   - 30% C2: Inactive icons (--c2-30)
//   - 100% C2: Active buttons, titles
// - Main column background: 100% C1
// - Page background: 10% C2 on top of 100% C1

export function getSystemUserColors() {
  return {
    color1: '#FAF9FA', // Default background
    color2: '#1F1E1E'  // Default foreground
  }
}

export function getUserColors(user: { color1: string; color2: string }) {
  return {
    color1: user.color1,
    color2: user.color2
  }
}

// Generate color opacity variations using CSS color-mix
export function getColorWithOpacity(color: string, opacity: number): string {
  return `color-mix(in srgb, ${color} ${opacity * 100}%, transparent)`
}

// Predefined opacity levels from design spec
export const colorOpacity = {
  linkWindow: 0.1,  // 10% C2
  hr: 0.2,          // 20% C2
  inactive: 0.3,    // 30% C2
  active: 1.0       // 100% C2
} as const 