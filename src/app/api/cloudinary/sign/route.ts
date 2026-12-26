import { NextRequest, NextResponse } from 'next/server'
import crypto from 'crypto'
import { requireSandCreator, sandAccessErrorResponse } from '@/lib/sandAccess'

function parseCloudinaryUrl(url?: string) {
  if (!url) return null
  // format: cloudinary://<api_key>:<api_secret>@<cloud_name>
  try {
    const u = new URL(url)
    const protocol = u.protocol.replace(':','')
    if (protocol !== 'cloudinary') return null
    const user = decodeURIComponent(u.username)
    const pass = decodeURIComponent(u.password)
    const cloud = u.hostname
    return { apiKey: user, apiSecret: pass, cloudName: cloud }
  } catch {
    return null
  }
}

export async function POST(request: NextRequest): Promise<NextResponse> {
  try {
    const access = await requireSandCreator()
    if (!access.ok) return sandAccessErrorResponse(access.code)

    const body = await request.json().catch(() => ({})) as { folder?: string }
    const folder = body.folder || 'avatars'

    const parsed = parseCloudinaryUrl(process.env.CLOUDINARY_URL)
    if (!parsed) {
      return NextResponse.json({ error: 'CLOUDINARY_URL not configured' }, { status: 500 })
    }

    const timestamp = Math.floor(Date.now() / 1000)
    
    // Cloudinary signature must include parameters in alphabetical order
    // Only sign the parameters that will be sent (except file and api_key)
    const paramsToSign = {
      folder: folder,
      timestamp: timestamp
    }
    
    // Sort parameters alphabetically and create signature string
    const sortedParams = Object.keys(paramsToSign)
      .sort()
      .map(key => `${key}=${paramsToSign[key as keyof typeof paramsToSign]}`)
      .join('&')
    
    // Append API secret to the string to sign
    const stringToSign = sortedParams + parsed.apiSecret
    const signature = crypto.createHash('sha1').update(stringToSign).digest('hex')

    return NextResponse.json({
      success: true,
      cloudName: parsed.cloudName,
      apiKey: parsed.apiKey,
      timestamp,
      signature,
      folder,
    })
  } catch (e) {
    return NextResponse.json({ error: 'Failed to sign request' }, { status: 500 })
  }
}


