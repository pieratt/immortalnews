import crypto from 'crypto'
import { NextResponse } from 'next/server'
import { requireSandCreator, sandAccessErrorResponse } from '@/lib/sandAccess'
import { cloudinaryUploadBytes } from '@/lib/cloudinaryUpload'

const MAX_FILES = 24
const MAX_BYTES = 12 * 1024 * 1024

export async function POST(request: Request) {
  const access = await requireSandCreator()
  if (!access.ok) return sandAccessErrorResponse(access.code)

  const form = await request.formData()
  const files = form.getAll('files').filter((value): value is File => value instanceof File)
  if (!files.length) return NextResponse.json({ error: 'Choose at least one image' }, { status: 400 })
  if (files.length > MAX_FILES) {
    return NextResponse.json({ error: `Upload up to ${MAX_FILES} images at once` }, { status: 400 })
  }

  const uploads = []
  for (const file of files) {
    if (!file.type.startsWith('image/')) {
      return NextResponse.json({ error: `${file.name} is not an image` }, { status: 400 })
    }
    if (file.size > MAX_BYTES) {
      return NextResponse.json({ error: `${file.name} is larger than 12 MB` }, { status: 400 })
    }
    const bytes = Buffer.from(await file.arrayBuffer())
    const hash = crypto.createHash('sha256').update(bytes).digest('hex')
    const uploaded = await cloudinaryUploadBytes(bytes, file.type, hash, 'wvrld/sand-posts')
    uploads.push({ name: file.name, url: uploaded.secureUrl, width: uploaded.width, height: uploaded.height })
  }

  return NextResponse.json({ uploads })
}
