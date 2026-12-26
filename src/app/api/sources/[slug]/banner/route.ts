import crypto from 'crypto'
import { NextRequest, NextResponse } from 'next/server'
import { cloudinaryUploadBytes } from '@/lib/cloudinaryUpload'
import {
  addUploadedImage,
  bannerLibraryJson,
  patchImageLibrary,
  removeImageFromLibrary,
} from '@/lib/oldeImageLibrary'
import { findQuoteAuthor, requireSourceMember } from '@/lib/oldeSourceAuth'
import { oldeAuthorMedia } from '@/lib/oldeTechShared'
import { prisma } from '@/lib/prisma'

const BANNER_FOLDER = 'wvrld/headers'
const MAX_BYTES = 8 * 1024 * 1024

async function authorize(slug: string) {
  const member = await requireSourceMember()
  if ('error' in member) return member
  const author = await findQuoteAuthor(slug)
  if (!author) return { error: NextResponse.json({ error: 'Source not found' }, { status: 404 }) }
  return { author }
}

function jsonOf(author: { headerUrl: string | null; imageHistory: unknown }) {
  return bannerLibraryJson(oldeAuthorMedia(author))
}

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ slug: string }> },
) {
  const { slug } = await params
  const gate = await authorize(slug)
  if ('error' in gate) return gate.error
  const { author } = gate

  const form = await request.formData().catch(() => null)
  const file = form?.get('file')
  if (!(file instanceof File) || !file.type.startsWith('image/')) {
    return NextResponse.json({ error: 'Choose an image file' }, { status: 400 })
  }
  if (file.size > MAX_BYTES) {
    return NextResponse.json({ error: 'Image must be under 8 MB' }, { status: 400 })
  }

  try {
    const bytes = Buffer.from(await file.arrayBuffer())
    const hash = crypto.createHash('sha256').update(bytes).digest('hex')
    const uploaded = await cloudinaryUploadBytes(bytes, file.type, hash, BANNER_FOLDER)
    const next = addUploadedImage(
      { currentUrl: author.headerUrl, imageHistory: author.imageHistory },
      'header',
      uploaded.secureUrl,
    )
    const updated = await prisma.quoteAuthor.update({
      where: { id: author.id },
      data: { headerUrl: next.currentUrl, imageHistory: next.imageHistory },
      select: { headerUrl: true, imageHistory: true },
    })
    return NextResponse.json(jsonOf(updated))
  } catch (uploadError) {
    console.error('Source banner upload failed', uploadError)
    return NextResponse.json({ error: 'Upload failed. Please try again.' }, { status: 502 })
  }
}

export async function PATCH(
  request: NextRequest,
  { params }: { params: Promise<{ slug: string }> },
) {
  const { slug } = await params
  const gate = await authorize(slug)
  if ('error' in gate) return gate.error
  const { author } = gate

  const body = (await request.json().catch(() => ({}))) as {
    url?: unknown
    urls?: unknown
    focusX?: unknown
    focusY?: unknown
    zoom?: unknown
  }
  const patched = patchImageLibrary(
    { currentUrl: author.headerUrl, imageHistory: author.imageHistory },
    'header',
    body,
  )
  if (!patched.ok) {
    return NextResponse.json({ error: patched.error }, { status: patched.status })
  }
  const updated = await prisma.quoteAuthor.update({
    where: { id: author.id },
    data: { headerUrl: patched.currentUrl, imageHistory: patched.imageHistory },
    select: { headerUrl: true, imageHistory: true },
  })
  return NextResponse.json(jsonOf(updated))
}

export async function DELETE(
  request: NextRequest,
  { params }: { params: Promise<{ slug: string }> },
) {
  const { slug } = await params
  const gate = await authorize(slug)
  if ('error' in gate) return gate.error
  const { author } = gate

  const next = removeImageFromLibrary(
    { currentUrl: author.headerUrl, imageHistory: author.imageHistory },
    'header',
    request.nextUrl.searchParams.get('url'),
  )
  const updated = await prisma.quoteAuthor.update({
    where: { id: author.id },
    data: { headerUrl: next.currentUrl, imageHistory: next.imageHistory },
    select: { headerUrl: true, imageHistory: true },
  })
  return NextResponse.json(jsonOf(updated))
}
