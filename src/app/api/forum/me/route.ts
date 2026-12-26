import { NextResponse } from 'next/server'
import { getArtifactUser, isSiteAdmin } from '@/lib/artifactAuth'
import {
  oldeAvatarCrops,
  oldeAvatarHistory,
  oldeBannerCrops,
  oldeBannerHistory,
  oldeFolderHidden,
  oldeFolderWallCrops,
  oldeFolderWallLibrary,
  oldeFolderWalls,
  oldeAspectWalls,
  oldeProfileHandle,
  oldeSimWalls,
} from '@/lib/oldeTechShared'
import { oldeWallpaperOrPaper } from '@/lib/oldeWallpaper'

/** Settings payload for the shared OldeSettings modal on Exploders Club. */
export async function GET() {
  const viewer = await getArtifactUser()
  if (!viewer?.email || !viewer.profile) {
    return NextResponse.json({ error: 'Sign in required' }, { status: 401 })
  }

  const profile = viewer.profile
  return NextResponse.json({
    member: {
      handle: oldeProfileHandle(profile),
      name: profile.title || profile.username,
      email: viewer.email,
      phone: viewer.phone || '',
      textInNumber: process.env.TWILIO_PHONE_NUMBER || '',
      avatarUrl: profile.avatarUrl ?? null,
      avatarHistory: oldeAvatarHistory(profile),
      avatarCrops: oldeAvatarCrops(profile),
      headerUrl: profile.headerUrl ?? null,
      bannerHistory: oldeBannerHistory(profile),
      bannerCrops: oldeBannerCrops(profile),
      wallpaper: oldeWallpaperOrPaper(profile),
      description: profile.description ?? null,
      website: profile.website ?? null,
      location: profile.location ?? null,
      highlightBg: profile.highlightBg ?? null,
      highlightInk: profile.highlightInk ?? null,
      folderWalls: oldeFolderWalls(profile),
      folderHidden: oldeFolderHidden(profile),
      folderLibrary: oldeFolderWallLibrary(profile),
      folderCrops: oldeFolderWallCrops(profile),
      aspectWalls: oldeAspectWalls(profile),
      simWalls: oldeSimWalls(profile),
      binaryAdmin: isSiteAdmin(viewer),
    },
  })
}
