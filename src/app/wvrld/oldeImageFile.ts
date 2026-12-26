/** Clipboard + upload helpers for picture entries. */

/** Vercel serverless bodies cap at ~4.5 MB; stay under that. */
const MAX_UPLOAD_BYTES = 3.5 * 1024 * 1024
const MAX_EDGE = 2400

/** Raster types we actually post. macOS screenshot paste also carries TIFF. */
const PREFERRED_IMAGE = /^(image\/(png|jpeg|webp|gif|bmp|heic|heif|avif))$/i
const CLIPBOARD_TWIN = /^(image\/(tiff|x-tiff))$/i

/**
 * One File per picture. Clipboard paste often lists the same screenshot
 * twice — once on `files`, again on `items`, and on macOS as PNG + TIFF.
 */
export function uniqueClipboardImages(files: File[]): File[] {
  const seen = new Set<string>()
  const collected: File[] = []
  for (const file of files) {
    if (!isImageFile(file)) continue
    const key = `${file.size}:${file.type || file.name}`
    if (seen.has(key)) continue
    seen.add(key)
    collected.push(file)
  }
  const preferred = collected.filter(isPreferredClipboardImage)
  const pool = preferred.length
    ? keepBestClipboardType(preferred)
    : collected.filter(file => !isClipboardTwin(file))
  return pool
}

/** Screenshots and copied images often live on items, not files. */
export function imagesFromClipboard(data: DataTransfer | null): File[] {
  if (!data) return []
  const collected: File[] = []
  for (const file of data.files) {
    if (isImageFile(file)) collected.push(file)
  }
  for (const item of data.items) {
    if (item.kind !== 'file') continue
    const file = item.getAsFile()
    if (!file) continue
    if (!isImageFile(file) && !item.type.startsWith('image/')) continue
    collected.push(file)
  }
  return uniqueClipboardImages(collected)
}

export function imageFromClipboard(data: DataTransfer | null): File | null {
  return imagesFromClipboard(data)[0] ?? null
}

const CLIPBOARD_TYPE_RANK = [
  'image/png',
  'image/jpeg',
  'image/webp',
  'image/gif',
  'image/bmp',
  'image/heic',
  'image/heif',
  'image/avif',
]

/** One paste is one picture in several encodings, not several pictures. */
function keepBestClipboardType(files: File[]): File[] {
  const types = new Set(files.map(file => file.type).filter(Boolean))
  if (types.size <= 1) return files
  const best = CLIPBOARD_TYPE_RANK.find(type => types.has(type))
  if (!best) return files
  return files.filter(file => file.type === best)
}

function isPreferredClipboardImage(file: File) {
  if (PREFERRED_IMAGE.test(file.type)) return true
  if (isClipboardTwin(file)) return false
  return !file.type && /\.(png|jpe?g|gif|webp|heic|heif|avif)$/i.test(file.name)
}

function isClipboardTwin(file: File) {
  if (CLIPBOARD_TWIN.test(file.type)) return true
  return /\.tif{1,2}$/i.test(file.name)
}

function isImageFile(file: File) {
  if (file.type.startsWith('image/')) return true
  // Chrome clipboard grabs sometimes have an empty type and a generic name.
  return !file.type && /\.(png|jpe?g|gif|webp|heic|heif|tif{1,2}|avif)$/i.test(file.name)
}

/**
 * Shrink a pasted/picked picture so the upload fits the host's body
 * limit. Already-small web images pass through unchanged.
 */
export async function prepareOldeUpload(file: File): Promise<File> {
  const webType = /^(image\/(jpeg|png|webp|gif))$/.test(file.type)
  if (webType && file.size > 0 && file.size <= MAX_UPLOAD_BYTES) return file

  let bitmap: ImageBitmap
  try {
    bitmap = await createImageBitmap(file)
  } catch {
    if (file.size > 0 && file.size <= MAX_UPLOAD_BYTES && (file.type.startsWith('image/') || !file.type)) {
      return file
    }
    throw new Error('That picture would not open — try a JPG or PNG.')
  }

  const scale = Math.min(1, MAX_EDGE / Math.max(bitmap.width, bitmap.height, 1))
  const width = Math.max(1, Math.round(bitmap.width * scale))
  const height = Math.max(1, Math.round(bitmap.height * scale))
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  const ctx = canvas.getContext('2d')
  if (!ctx) {
    bitmap.close()
    throw new Error('The picture would not take — try again.')
  }
  ctx.drawImage(bitmap, 0, 0, width, height)
  bitmap.close()

  for (const quality of [0.84, 0.72, 0.58]) {
    const blob = await canvasBlob(canvas, 'image/jpeg', quality)
    if (blob && blob.size <= MAX_UPLOAD_BYTES) {
      return new File([blob], 'image.jpg', { type: 'image/jpeg' })
    }
  }
  const last = await canvasBlob(canvas, 'image/jpeg', 0.45)
  if (last && last.size <= MAX_UPLOAD_BYTES) {
    return new File([last], 'image.jpg', { type: 'image/jpeg' })
  }
  throw new Error('That picture is too large — try a smaller one.')
}

function canvasBlob(canvas: HTMLCanvasElement, type: string, quality: number) {
  return new Promise<Blob | null>(resolve => {
    canvas.toBlob(resolve, type, quality)
  })
}
