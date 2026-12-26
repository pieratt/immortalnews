import type { Metadata, Viewport } from 'next'
import Link from 'next/link'
import { wvrldPrivacyPath, wvrldSmsPath, wvrldTermsPath } from '@/lib/wvrldRoutes'
import { getArtifactUser, getArtifactAdminActor } from '@/lib/artifactAuth'
import { canEditMakerAesthetic } from '@/lib/makerSettingsAuth'
import { prisma } from '@/lib/prisma'
import { oldeAvatarSrc, oldePageView } from '@/lib/oldeTech'
import { OLDE_ASPECTS, OLDE_SIM_WALL_IDS, oldeAspectDefaultMap, oldeAspectWalls, oldeAvatarHistory, oldeAvatarCrops, oldeAvatarCropStyle, oldeBannerCrops, oldeBannerHistory, oldeFolderHidden, oldeFolderWallCrops, oldeFolderWallLibrary, oldeFolderWalls, oldeProfileHandle, oldeSimWalls } from '@/lib/oldeTechShared'
import { oldeWallpaperOrPaper } from '@/lib/oldeWallpaper'
import { binarySimThemes } from '@/lib/binaryLab'
import OldeNav from './OldeNav'
import OldeLeftRail from './OldeLeftRail'
import OldeActivityBridge from './OldeActivityBridge'
import OldePasteCatcher from './OldePasteCatcher'
import OldePendingPoster from './OldePendingPoster'
import OldeExtensionHandoff from './OldeExtensionHandoff'
import { OldeViewProvider } from './oldeView'
import { OldeDeskProvider } from './oldeDeskLive'
import OldeMembersHost from './OldeMembersHost'
import { loadOldeDeskUsers, oldeDeskUserCards } from './OldeUserCard'
import { loadOldeAmazonCatalog } from '@/lib/oldeAmazon'
import './wvrld.css'

export const metadata: Metadata = {
  title: {
    default: 'wvrld',
    absolute: 'wvrld',
  },
  description: 'Other people’s thoughts, faithfully recorded.',
  openGraph: {
    images: [
      {
        url: '/opengraph/3x/Asset 61@3x-8.png',
        width: 3600,
        height: 1890,
      },
    ],
  },
  twitter: {
    card: 'summary_large_image',
    images: ['/opengraph/3x/Asset 61@3x-8.png'],
  },
}

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  minimumScale: 1,
  viewportFit: 'cover',
  themeColor: [
    { media: '(prefers-color-scheme: light)', color: '#000000' },
    { media: '(prefers-color-scheme: dark)', color: '#000000' },
  ],
}

export const dynamic = 'force-dynamic'

export default async function OldeTechLayout({ children }: { children: React.ReactNode }) {
  const viewer = await getArtifactUser()
  const member =
    viewer?.email && viewer.profile
      ? {
          handle: oldeProfileHandle(viewer.profile),
          name: viewer.profile.title || viewer.profile.username,
          avatarSrc: oldeAvatarSrc(viewer.profile),
          email: viewer.email,
          phone: viewer.phone || '',
          textInNumber: process.env.TWILIO_PHONE_NUMBER || '',
          avatarUrl: viewer.profile.avatarUrl ?? null,
          avatarHistory: oldeAvatarHistory(viewer.profile),
          avatarCrops: oldeAvatarCrops(viewer.profile),
          headerUrl: viewer.profile.headerUrl ?? null,
          bannerHistory: oldeBannerHistory(viewer.profile),
          bannerCrops: oldeBannerCrops(viewer.profile),
          wallpaper: oldeWallpaperOrPaper(viewer.profile),
          description: viewer.profile.description ?? null,
          website: viewer.profile.website ?? null,
          location: viewer.profile.location ?? null,
          highlightBg: viewer.profile.highlightBg ?? null,
          highlightInk: viewer.profile.highlightInk ?? null,
          folderWalls: oldeFolderWalls(viewer.profile),
          folderHidden: oldeFolderHidden(viewer.profile),
          folderLibrary: oldeFolderWallLibrary(viewer.profile),
          folderCrops: oldeFolderWallCrops(viewer.profile),
          aspectWalls: oldeAspectWalls(viewer.profile),
          simWalls: oldeSimWalls(viewer.profile),
        }
      : null

  // The admin body-swap dropdown: only offered when the REAL identity is a
  // site admin, listing every member the admin can act as.
  const adminActor = await getArtifactAdminActor()
  const inhabitHandles = adminActor
    ? (
        await prisma.userProfile.findMany({
          where: { user: { email: { not: null } } },
          select: { slug: true, username: true },
          orderBy: { username: 'asc' },
        })
      ).map(profile => oldeProfileHandle(profile))
    : null

  const view = await oldePageView()
  const [aspectOwnerRow, house, amazonCatalog, deskUsers] = await Promise.all([
    prisma.userProfile.findFirst({
      where: { OR: [{ slug: 'pieratt' }, { username: 'pieratt' }] },
      select: { slug: true, username: true, title: true, avatarUrl: true, imageHistory: true },
    }),
    prisma.userProfile.findUnique({
      where: { id: 1 },
      select: { id: true, slug: true, username: true, imageHistory: true },
    }),
    loadOldeAmazonCatalog(),
    loadOldeDeskUsers(),
  ])
  const houseHandle = house ? oldeProfileHandle(house) : 'wvrld'
  const houseAspectWalls = oldeAspectWalls(house)
  const houseSimWalls = oldeSimWalls(house)
  const houseSimThemes = binarySimThemes(house)
  const houseAspectCrops = oldeFolderWallCrops(house)
  const houseLibrary = oldeFolderWallLibrary(house)
  const siteTypes = Boolean(
    house
    && (
      (viewer && canEditMakerAesthetic({ viewer, targetProfile: house }))
      || (adminActor && canEditMakerAesthetic({ viewer: adminActor, targetProfile: house }))
    ),
  )
  const ownerHandle = aspectOwnerRow ? oldeProfileHandle(aspectOwnerRow) : 'pieratt'
  const aspectOwner = {
    handle: ownerHandle,
    name: aspectOwnerRow?.title?.trim() || 'Pieratt',
    src: oldeAvatarSrc(aspectOwnerRow ?? { slug: 'pieratt' }),
    style: oldeAvatarCropStyle(aspectOwnerRow),
  }
  const aspectDefaults = oldeAspectDefaultMap(house)

  return (
    <div className="olde">
      <script
        dangerouslySetInnerHTML={{
          __html:
            "try{document.documentElement.setAttribute('data-olde-quote-font','montreal')}catch(e){}",
        }}
      />
      <OldeActivityBridge />
      <OldePasteCatcher enabled={Boolean(member)} />
      <OldeNav member={member} inhabit={inhabitHandles} />
      <OldeViewProvider initial={view} aspectOwner={aspectOwner} aspectDefaults={aspectDefaults} amazonCatalog={amazonCatalog}>
        <OldeDeskProvider>
          <OldePendingPoster enabled={Boolean(member)} />
          <OldeExtensionHandoff enabled={Boolean(member)} />
          <div className="olde-frame">
          <OldeLeftRail
            member={
              member
                ? {
                    handle: member.handle,
                    name: member.name,
                    email: member.email,
                    phone: member.phone,
                    textInNumber: member.textInNumber,
                    avatarUrl: member.avatarUrl,
                    avatarHistory: member.avatarHistory,
                    avatarCrops: member.avatarCrops,
                    headerUrl: member.headerUrl,
                    bannerHistory: member.bannerHistory,
                    bannerCrops: member.bannerCrops,
                    wallpaper: member.wallpaper,
                    description: member.description,
                    website: member.website,
                    location: member.location,
                    highlightBg: member.highlightBg,
                    highlightInk: member.highlightInk,
                    folderWalls: member.folderWalls,
                    folderHidden: member.folderHidden,
                    folderLibrary: siteTypes
                      ? {
                          ...member.folderLibrary,
                          ...Object.fromEntries(
                            [...OLDE_ASPECTS.map(aspect => aspect.id), ...OLDE_SIM_WALL_IDS].flatMap(id => {
                              const urls = houseLibrary[id]
                              return urls ? [[id, urls]] : []
                            }),
                          ),
                        }
                      : member.folderLibrary,
                    folderCrops: siteTypes
                      ? { ...member.folderCrops, ...houseAspectCrops }
                      : member.folderCrops,
                    aspectWalls: siteTypes ? houseAspectWalls : member.aspectWalls,
                    simWalls: siteTypes ? houseSimWalls : member.simWalls,
                    aspectHandle: siteTypes ? houseHandle : member.handle,
                    siteTypes,
                    houseAspectWalls: siteTypes ? {} : houseAspectWalls,
                    houseAspectCrops: siteTypes ? {} : houseAspectCrops,
                    houseSimWalls: siteTypes ? {} : houseSimWalls,
                    simThemes: houseSimThemes,
                    binaryAdmin: Boolean(adminActor),
                  }
                : null
            }
          />
          <main className="olde-main">
            {children}
            <div className="olde-page-fade" aria-hidden />
          </main>
          </div>
          <OldeMembersHost>{oldeDeskUserCards(deskUsers)}</OldeMembersHost>
        </OldeDeskProvider>
      </OldeViewProvider>
      <nav className="olde-legal-corner" aria-label="Legal">
        <Link href={wvrldPrivacyPath()}>Privacy</Link>
        <Link href={wvrldTermsPath()}>Terms</Link>
        <Link href={wvrldSmsPath()}>SMS</Link>
      </nav>
    </div>
  )
}
