/** @type {import('tailwindcss').Config} */
module.exports = {
  content: [
    './src/pages/**/*.{js,ts,jsx,tsx,mdx}',
    './src/components/**/*.{js,ts,jsx,tsx,mdx}',
    './src/app/**/*.{js,ts,jsx,tsx,mdx}',
  ],
  theme: {
    extend: {
      fontFamily: {
        sans: ['system-ui', '-apple-system', 'BlinkMacSystemFont', 'Segoe UI', 'sans-serif'],
      },
      fontSize: {
        s: '10px',    // Small - numbers, icons
        m: '12px',    // Medium - default everything
        l: '24px',    // Large - page headers only
        base: '12px', // Default base
      },
      fontWeight: {
        regular: '400',
        bold: '700',
      },
      spacing: {
        '2': '8px',   // Element spacing
        '4': '16px',  // Side padding
      },
      width: {
        'content': '480px',    // Content width inside main column
        'main': '512px',       // Main column width
        'playlist-thumb': '480px',
      },
      height: {
        'playlist-thumb': '80px',
      },
      colors: {
        pagebg: 'var(--c1)',        // Background = C1
        pagetext: 'var(--c2)',       // Text = C2
        cardbg: 'var(--c1)',         // Card background = C1
        cardtext: 'var(--c2)',       // Card text = C2
        pillbg: 'var(--c1)',         // Pill background = C1
        pilltext: 'var(--c2)',       // Pill text = C2
        'c1': 'var(--c1)',           // C1 = background color
        'c2': 'var(--c2)',           // C2 = foreground color
        'c2-10': 'var(--c2-10)',     // 10% C2 opacity
        'c2-20': 'var(--c2-20)',     // 20% C2 opacity
        'c2-30': 'var(--c2-30)',     // 30% C2 opacity
      },
      opacity: {
        '10': '0.1',
        '20': '0.2',
        '30': '0.3',
      },
    },
  },
  plugins: [],
} 