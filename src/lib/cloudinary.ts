/**
 * Cloudinary URL transformation helpers
 * 
 * These functions add transformation parameters to Cloudinary URLs
 * to serve appropriately sized images for different contexts.
 */

export type AvatarSize = 'full' | 'large' | 'medium' | 'small' | 'thumbnail'

export type OptimizedImageOptions = {
  width?: number
  height?: number
}

const AVATAR_SIZES = {
  full: { width: 1200, height: 1200 },   // Original quality for full-page displays (1:1 square)
  large: { width: 800, height: 800 },    // Header displays (2x for retina) (1:1 square)
  medium: { width: 400, height: 400 },   // Standard header (1:1 square)
  small: { width: 224, height: 224 },    // Preview (2x for retina) (1:1 square)
  thumbnail: { width: 64, height: 64 }   // Sidebar thumbnails (2x for retina) (1:1 square)
}

/**
 * Transforms a Cloudinary URL to include size optimizations
 * @param url - The original Cloudinary URL
 * @param size - The desired size preset
 * @returns Optimized Cloudinary URL with transformations
 */
export function getOptimizedAvatarUrl(url: string | null | undefined, size: AvatarSize = 'large'): string | null {
  if (!url) return null
  
  // Only transform Cloudinary URLs
  if (!url.includes('cloudinary.com')) return url
  
  const { width, height } = AVATAR_SIZES[size]
  
  // Cloudinary URL format: https://res.cloudinary.com/{cloud}/image/upload/{transformations}/{public_id}
  // We insert transformations after '/upload/'
  const uploadIndex = url.indexOf('/upload/')
  if (uploadIndex === -1) return url
  
  // Build transformation string:
  // c_fill - crops/scales to exact dimensions
  // g_auto - automatically focuses on the most interesting part
  // f_auto - automatically serves best format (webp, avif, etc.)
  // fl_preserve_transparency - keep PNG/WebP alpha; f_auto would
  // otherwise flatten to JPEG on a white/black matte.
  // q_auto - automatically optimizes quality
  // ar_1:1 - maintains 1:1 square aspect ratio
  const transformation = `c_fill,w_${width},h_${height},g_auto,f_auto,q_auto,fl_preserve_transparency,b_transparent,ar_1:1`
  
  const beforeTransform = url.substring(0, uploadIndex + 8) // includes '/upload/'
  const afterTransform = url.substring(uploadIndex + 8)
  
  return `${beforeTransform}${transformation}/${afterTransform}`
}

export function getOptimizedImageUrl(
  url: string | null | undefined,
  { width = 420, height = 540 }: OptimizedImageOptions = {},
): string | null {
  if (!url) return null
  if (!url.includes('cloudinary.com')) return url

  const uploadIndex = url.indexOf('/upload/')
  if (uploadIndex === -1) return url

  const transformation = `c_limit,w_${width},h_${height},f_auto,q_auto,fl_preserve_transparency,b_transparent`
  const beforeTransform = url.substring(0, uploadIndex + 8)
  const afterTransform = url.substring(uploadIndex + 8)

  return `${beforeTransform}${transformation}/${afterTransform}`
}

/** Posted pictures are shown in a column about 600px wide. 1200 covers a retina screen. */
export const OLDE_POSTED_PICTURE_WIDTH = 1200

/**
 * Delivery URL for a picture someone posted. Avatars already do this.
 * The stored upload stays the original; only the bytes sent to a visitor shrink.
 * A URL that already carries a transformation is left alone.
 */
export function oldePostedPictureUrl(url: string | null | undefined): string {
  if (!url) return ''
  if (!url.includes('cloudinary.com')) return url
  const uploadIndex = url.indexOf('/upload/')
  if (uploadIndex === -1) return url
  const after = url.slice(uploadIndex + 8)
  const first = after.split('/')[0] ?? ''
  if (first.includes(',') || /^[a-z]{1,3}_/.test(first)) return url
  const transformation = `c_limit,w_${OLDE_POSTED_PICTURE_WIDTH},f_auto,q_auto`
  return `${url.slice(0, uploadIndex + 8)}${transformation}/${after}`
}

/**
 * Upload configuration for avatar images
 * These settings should be used when uploading new avatars
 */
export const AVATAR_UPLOAD_CONFIG = {
  folder: 'avatars',
  // Eager transformations - Cloudinary generates these sizes on upload (1:1 square aspect ratio)
  eager: [
    { width: 800, height: 800, crop: 'fill', gravity: 'auto', format: 'auto', quality: 'auto' },
    { width: 400, height: 400, crop: 'fill', gravity: 'auto', format: 'auto', quality: 'auto' },
    { width: 224, height: 224, crop: 'fill', gravity: 'auto', format: 'auto', quality: 'auto' },
    { width: 64, height: 64, crop: 'fill', gravity: 'auto', format: 'auto', quality: 'auto' }
  ],
  // Format settings
  format: 'auto', // Let Cloudinary choose best format (WebP, AVIF, etc.)
  quality: 'auto', // Let Cloudinary optimize quality
}

