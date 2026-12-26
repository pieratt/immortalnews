import Link from 'next/link'
import { notFound } from 'next/navigation'
import { getArtifactAdminActor, getArtifactUser } from '@/lib/artifactAuth'
import { binarySimThemes } from '@/lib/binaryLab'
import { loadBinarySimilarGroups } from '@/lib/binaryLabLoad'
import { oldePageView } from '@/lib/oldeTech'
import { oldeBannerSrc, oldeProfileHandle } from '@/lib/oldeTechShared'
import { prisma } from '@/lib/prisma'
import OldePage from '../../../OldePage'
import OldeCloudNav from '../../../OldeCloudNav'
import BinaryBoard from '../../BinaryBoard'
import BinaryComposer from '../../BinaryComposer'

export const dynamic = 'force-dynamic'

export default async function BinarySimilarPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>
  searchParams: Promise<{ slot?: string; view?: string }>
}) {
  const { id: rawId } = await params
  const query = await searchParams
  const seedId = Number.parseInt(rawId, 10)
  if (!Number.isFinite(seedId) || seedId < 1) notFound()

  const slot = typeof query.slot === 'string' && query.slot.trim() ? query.slot.trim() : undefined
  const view = await oldePageView(query.view)

  const [similar, house, admin, viewer] = await Promise.all([
    loadBinarySimilarGroups(seedId, slot),
    prisma.userProfile.findUnique({
      where: { id: 1 },
      select: { slug: true, username: true, imageHistory: true },
    }),
    getArtifactAdminActor(),
    getArtifactUser(),
  ])
  if (!similar.seed) notFound()

  const isMember = Boolean(viewer?.email && viewer.profile)
  const canDelete = Boolean(admin?.email && admin.profile)
  const simThemes = binarySimThemes(house)
  const neighborCount = Math.max(0, similar.groups.reduce((sum, group) => sum + group.length, 0)
    - (similar.groups[0]?.length ?? 0))

  return (
    <OldePage
      view={view}
      layout="binary"
      product="image"
      sinceId={0}
      fresh={false}
      overlay={
        <OldeCloudNav
          accessLocked={!isMember}
          actions={
            <nav className="olde-binary-switch" aria-label="Binary products">
              <Link href="/binary/image" className="olde-binary-switch-link olde-binary-back">
                Image
              </Link>
              <span className="olde-binary-switch-link is-active">Similar</span>
            </nav>
          }
          composer={
            <BinaryComposer
              product="image"
              accessLocked={!isMember}
              viewerHandle={viewer?.profile ? oldeProfileHandle(viewer.profile) : null}
              viewerName={viewer?.profile?.title ?? null}
              viewerBanner={oldeBannerSrc(viewer?.profile)}
            />
          }
          folders={<div className="olde-desk-mix" />}
        />
      }
    >
      <p className="olde-binary-similar-lede">
        {neighborCount
          ? `Visually similar stills · ${neighborCount}`
          : 'CLIP has not found neighbors for this still yet'}
      </p>
      <BinaryBoard
        groups={similar.groups}
        product="image"
        canDelete={canDelete}
        simThemes={simThemes}
        view={view}
        live={false}
      />
    </OldePage>
  )
}

