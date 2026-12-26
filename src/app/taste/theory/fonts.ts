import { Geist, Geist_Mono } from 'next/font/google'

/** The reading face, and the face for numbers and labels. */
export const sans = Geist({ subsets: ['latin'], variable: '--tt-face-sans', display: 'swap' })
export const mono = Geist_Mono({ subsets: ['latin'], variable: '--tt-face-mono', display: 'swap' })
