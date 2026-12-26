import {
  File,
  FileText,
  House,
  Image,
  type LucideIcon,
} from 'lucide-react'
import type { OldeFolderId } from '@/lib/oldeTechShared'

/** Lucide only for slots that used to wear emoji. Platform folders
    keep their site favicons, or a house PNG when one ships. */
const OLDE_FOLDER_ICONS: Partial<Record<OldeFolderId, LucideIcon>> = {
  all: House,
  words: FileText,
  images: Image,
  pdf: File,
}

/** Lucide mark for a stock type folder (All is the house). */
export function OldeFolderMark({ id }: { id: OldeFolderId }) {
  const Icon = OLDE_FOLDER_ICONS[id]
  if (!Icon) return null
  return <Icon aria-hidden="true" strokeWidth={1.75} />
}

/** White stroke on dark stock, dark stroke on light stock (chat is white). */
export function oldeFolderMarkTone(brand: string): 'light' | 'ink' {
  const raw = brand.trim().replace('#', '')
  const hex = raw.length === 3 ? raw.split('').map(ch => ch + ch).join('') : raw
  if (!/^[0-9a-fA-F]{6}$/.test(hex)) return 'light'
  const n = parseInt(hex, 16)
  const r = (n >> 16) & 255
  const g = (n >> 8) & 255
  const b = n & 255
  const lum = (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255
  return lum > 0.62 ? 'ink' : 'light'
}
