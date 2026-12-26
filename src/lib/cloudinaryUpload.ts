// Cloudinary server-side upload helper.
//
// Uploads image bytes (or a data URI) and returns the secure URL plus
// the original public_id. We use deterministic public_ids derived from
// the image's sha256 hash so re-uploading the same bytes is a no-op.

import crypto from 'crypto'

const FOLDER = 'wvrld/captures'

function parseCloudinaryUrl(url?: string) {
  if (!url) return null
  try {
    const u = new URL(url)
    if (u.protocol.replace(':', '') !== 'cloudinary') return null
    return {
      apiKey: decodeURIComponent(u.username),
      apiSecret: decodeURIComponent(u.password),
      cloudName: u.hostname,
    }
  } catch { return null }
}

function sign(params: Record<string, string | number>, apiSecret: string): string {
  const sorted = Object.keys(params)
    .sort()
    .map(k => `${k}=${params[k]}`)
    .join('&')
  return crypto.createHash('sha1').update(sorted + apiSecret).digest('hex')
}

export type CloudinaryUploadResult = {
  secureUrl: string
  publicId: string
  width: number
  height: number
  bytes: number
  format: string
}

/** Deterministic delivery URL for a hash-keyed upload (no API call). */
export function cloudinaryHashUrl(bytesHash: string, folder: string = FOLDER): string | null {
  const cfg = parseCloudinaryUrl(process.env.CLOUDINARY_URL)
  if (!cfg?.cloudName || !bytesHash) return null
  return `https://res.cloudinary.com/${cfg.cloudName}/image/upload/${folder}/${bytesHash}`
}

export async function cloudinaryUploadBytes(
  bytes: Buffer | Uint8Array,
  mime: string,
  bytesHash: string,
  folder: string = FOLDER,
): Promise<CloudinaryUploadResult> {
  const cfg = parseCloudinaryUrl(process.env.CLOUDINARY_URL)
  if (!cfg) throw new Error('CLOUDINARY_URL not configured')

  const publicId = `${folder}/${bytesHash}`
  const existingUrl = cloudinaryHashUrl(bytesHash, folder)
  // Same bytes → same public_id. Skip the upload POST when the asset is already there.
  if (existingUrl) {
    const existing = await fetch(existingUrl, {
      method: 'HEAD',
      signal: AbortSignal.timeout(8_000),
    }).catch(() => null)
    if (existing?.ok) {
      const buf = Buffer.isBuffer(bytes) ? bytes : Buffer.from(bytes)
      return {
        secureUrl: existingUrl,
        publicId,
        width: 0,
        height: 0,
        bytes: buf.length,
        format: mime.replace(/^image\//, '') || 'jpg',
      }
    }
  }

  const timestamp = Math.floor(Date.now() / 1000)

  // Cloudinary expects only public_id (no folder when public_id includes path)
  const paramsToSign: Record<string, string | number> = {
    public_id: publicId,
    timestamp,
    overwrite: 'true',
  }
  const signature = sign(paramsToSign, cfg.apiSecret)

  const buf = Buffer.isBuffer(bytes) ? bytes : Buffer.from(bytes)
  const dataUri = `data:${mime};base64,${buf.toString('base64')}`

  const form = new FormData()
  form.append('file', dataUri)
  form.append('api_key', cfg.apiKey)
  form.append('timestamp', String(timestamp))
  form.append('public_id', publicId)
  form.append('overwrite', 'true')
  form.append('signature', signature)

  const url = `https://api.cloudinary.com/v1_1/${cfg.cloudName}/image/upload`
  const res = await fetch(url, { method: 'POST', body: form })
  if (!res.ok) {
    const text = await res.text().catch(() => '')
    throw new Error(`Cloudinary upload failed: ${res.status} ${text.slice(0, 200)}`)
  }
  const json = await res.json() as {
    secure_url: string
    public_id: string
    width: number
    height: number
    bytes: number
    format: string
  }
  return {
    secureUrl: json.secure_url,
    publicId: json.public_id,
    width: json.width,
    height: json.height,
    bytes: json.bytes,
    format: json.format,
  }
}
