// API response types for the new schema

/** Per-window layout entry stored in UserProfile.layout */
export interface WindowLayoutEntry {
  x: number
  y: number
  w: number
  h: number
  z: number
  collapsed: boolean
  visibility: 'public' | 'private'
}

/** The canonical desktop layout stored in UserProfile.layout JSON */
export interface DesktopLayout {
  windows: Record<string, WindowLayoutEntry>
  designViewport: { w: number; h: number }
}

export interface UserProfileWithStats {
  id: number
  userId: string
  username: string
  slug: string
  title: string | null
  description: string | null
  avatarUrl: string | null
  avatarUrl2: string | null  // Secondary avatar for click-to-swap
  headerUrl: string | null
  imageHistory?: ImageHistoryItem[]  // Previously used images
  website: string | null
  location: string | null
  generation: number
  role: string
  color1: string
  color2: string
  nightColor1: string | null
  nightColor2: string | null
  lastActiveAt?: string | null
  currentActivity?: string | null
  layout?: Record<string, unknown> | null
  createdAt: string
  isUserProfile?: boolean
  stats: {
    totalURLs: number
    uniqueDomains: number
  }
}

export interface ImageHistoryItem {
  type: 'avatar' | 'header'
  url: string
  publicId: string
  usedAt: string
}

export interface EditorInfo {
  userId: string
  user: {
    id: string
    email: string | null
  }
  userProfile: {
    id: number
    username: string
    slug: string
    title: string | null
    avatarUrl: string | null
    color1: string
    color2: string
    nightColor1?: string | null
    nightColor2?: string | null
  lastActiveAt?: string | null
  currentActivity?: string | null
  layout?: Record<string, unknown> | null
  }
}

export interface LinkWithMetadata {
  id: number
  url: string
  domain: string | null
  title: string | null
  description: string | null
  image1: string | null
  saves: number
  clicks: number
  metadataStatus: 'PENDING' | 'SUCCESS' | 'FAILED'
  createdAt: string
  owner: {
    id: string
    profile: {
      id: number
      username: string
      slug: string
      title: string | null
      avatarUrl: string | null
      color1: string
      color2: string
  lastActiveAt?: string | null
  currentActivity?: string | null
  layout?: Record<string, unknown> | null
    }
  }
  tags: Array<{
    slug: string
    label: string
    category: 'QUALITY' | 'MEDIUM' | 'SIZE' | 'FREE'
  }>
}

// Post data (the unified content model)
export interface PostInfo {
  id: number
  comment: string | null
  createdAt: string
  updatedAt: string
  parentPostId: number | null
  rootPostId: number | null
  userProfile: {
    id: number
    username: string
    slug: string
    title: string | null
    avatarUrl: string | null
    color1: string
    color2: string
    nightColor1?: string | null
    nightColor2?: string | null
  lastActiveAt?: string | null
  currentActivity?: string | null
  layout?: Record<string, unknown> | null
  }
  url: {
    id: number
    url: string
    domain: string | null
    title: string | null
    description: string | null
    image1: string | null
    metadataStatus: string
    saves: number
    clicks: number
  } | null
  replyCount: number
  replies?: PostInfo[]
}

// Grouped links data (replaces PostWithURLs)
export interface GroupedLinks {
  groupId: string  // Generated from URL domain or other grouping
  urls: LinkWithMetadata[]
  canonicalOwner: {
    id: number
    username: string
    slug: string
    title: string | null
    avatarUrl: string | null
    color1: string
    color2: string
    nightColor1?: string | null
    nightColor2?: string | null
  lastActiveAt?: string | null
  currentActivity?: string | null
  layout?: Record<string, unknown> | null
  }
}
