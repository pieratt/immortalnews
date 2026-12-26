import crypto from 'crypto'
import { NextResponse } from 'next/server'
import { getArtifactUser } from '@/lib/artifactAuth'
import { cloudinaryUploadBytes } from '@/lib/cloudinaryUpload'
import { OLDE_UPLOAD_FOLDER } from '@/lib/oldeTechShared'

export const runtime = 'nodejs'

const MAX_BYTES = 12 * 1024 * 1024

function sniffImageMime(bytes: Buffer): string | null {
  if (bytes.length < 12) return null
  if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return 'image/jpeg'
  if (bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47) {
    return 'image/png'
  }
  if (bytes[0] === 0x47 && bytes[1] === 0x49 && bytes[2] === 0x46) return 'image/gif'
  if (
    bytes[0] === 0x52
    && bytes[1] === 0x49
    && bytes[2] === 0x46
    && bytes[3] === 0x46
    && bytes[8] === 0x57
    && bytes[9] === 0x45
    && bytes[10] === 0x42
    && bytes[11] === 0x50
  ) {
    return 'image/webp'
  }
  if (bytes.toString('ascii', 4, 8) === 'ftyp') {
    const brand = bytes.toString('ascii', 8, 12)
    if (['heic', 'heif', 'mif1', 'msf1'].includes(brand)) return 'image/heic'
  }
  return null
}

/** POST /api/uploads — one picture for a picture entry. Members only. */
export async function POST(request: Request) {
  const viewer = await getArtifactUser()
  if (!viewer?.email || !viewer.profile) {
    return NextResponse.json({ error: 'login_required' }, { status: 401 })
  }

  const form = await request.formData()
  const file = form.get('file')
  if (!(file instanceof File)) {
    return NextResponse.json({ error: 'Choose an image' }, { status: 400 })
  }
  if (file.size > MAX_BYTES) {
    return NextResponse.json({ error: `${file.name || 'Picture'} is larger than 12 MB` }, { status: 400 })
  }

  try {
    const bytes = Buffer.from(await file.arrayBuffer())
    const mime = file.type.startsWith('image/') ? file.type : sniffImageMime(bytes)
    if (!mime) {
      return NextResponse.json({ error: `${file.name || 'That file'} is not an image` }, { status: 400 })
    }
    const hash = crypto.createHash('sha256').update(bytes).digest('hex')
    const uploaded = await cloudinaryUploadBytes(bytes, mime, hash, OLDE_UPLOAD_FOLDER)
    return NextResponse.json({ url: uploaded.secureUrl })
  } catch (error) {
    console.error('olde picture upload failed', error)
    return NextResponse.json(
      { error: 'The picture would not take — try again.' },
      { status: 502 },
    )
  }
}
