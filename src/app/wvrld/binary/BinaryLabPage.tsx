import Link from 'next/link'
import { defaultAvatarDataUri } from '@/lib/defaultAvatar'
import { getArtifactAdminActor, getArtifactUser } from '@/lib/artifactAuth'
import { prisma } from '@/lib/prisma'
import {
  oldeParseFilterList,
  oldeParseSort,
  oldePageView,
  oldeFilterQuery,
  oldeAvatarSrc,
  oldeIndexOpen,
  type OldeFilterState,
} from '@/lib/oldeTech'
import { isOldeKind } from '@/lib/oldeLinks'
import {
  oldeAvatarCrops,
  oldeBannerSrc,
  oldeFolderHidden,
  oldeFolderWallCrops,
  oldeFolderWalls,
  oldeProfileHandle,
} from '@/lib/oldeTechShared'
import {
  binaryKindCounts,
  binarySelectItems,
  binarySimThemes,
  binarySourceCounts,
  isBinaryMemberFilter,
  isBinaryPlatformKind,
  type BinaryProduct,
} from '@/lib/binaryLab'
import { loadBinaryLibrary } from '@/lib/binaryLabLoad'
import OldePage from '../OldePage'
import OldeCloudNav from '../OldeCloudNav'
import OldeFeedTabs from '../OldeFeedTabs'
import BinaryBoard from './BinaryBoard'
import BinaryComposer from './BinaryComposer'

function binarySwitchHref(product: BinaryProduct, state: OldeFilterState) {
  return `${product === 'text' ? '/binary/text' : '/binary/image'}${oldeFilterQuery({
    ...state,
    member: [],
  })}`
}

function sourceCell(
  basePath: string,
  state: OldeFilterState,
  entry: { value: string; label: string; count: number; avatar: string },
  face: string,
) {
  return {
    href: binaryExclusiveHref(basePath, state, 'src', entry.value),
    name: entry.label,
    count: entry.count,
    active: state.src?.includes(entry.value),
    face,
  }
}

function binaryExclusiveHref(
  basePath: string,
  state: OldeFilterState,
  dimension: 'src' | 'who' | 'member' | 'kind',
  value: string,
) {
  const active = state[dimension]?.includes(value) ?? false
  return `${basePath}${oldeFilterQuery({
    ...state,
    src: [],
    who: [],
    member: [],
    kind: [],
    [dimension]: active ? [] : [value],
  })}`
}

export default async function BinaryLabPage({
  product,
  searchParams,
}: {
  product: BinaryProduct
  searchParams: Promise<{ src?: string; who?: string; member?: string; kind?: string; sort?: string; view?: string }>
}) {
  const params = await searchParams
  const srcSel = oldeParseFilterList(params.src)
  const whoSel = oldeParseFilterList(params.who)
  const memberSel = oldeParseFilterList(params.member).filter(value => isBinaryMemberFilter(product, value))
  const kindSel = oldeParseFilterList(params.kind).filter(value => isOldeKind(value) || isBinaryPlatformKind(value))
  const sort = oldeParseSort(params.sort)
  const view = await oldePageView(params.view)
  const state: OldeFilterState = {
    src: srcSel,
    who: whoSel,
    member: memberSel,
    kind: kindSel,
    sort,
    view,
  }
  const sim = memberSel[0]
  const basePath = product === 'text' ? '/binary/text' : '/binary/image'

  const [library, house, admin, viewer] = await Promise.all([
    loadBinaryLibrary(product),
    prisma.userProfile.findUnique({
      where: { id: 1 },
      select: {
        slug: true,
        username: true,
        avatarUrl: true,
        imageHistory: true,
      },
    }),
    getArtifactAdminActor(),
    getArtifactUser(),
  ])
  const isMember = Boolean(viewer?.email && viewer.profile)
  const canDelete = Boolean(admin?.email && admin.profile)
  const simThemes = binarySimThemes(house)
  const selected = binarySelectItems(library, product, {
    sim,
    src: srcSel,
    who: whoSel,
    kind: kindSel,
    sort,
  })
  const libraryGroups = new Map<number, typeof library>()
  for (const item of library) {
    const group = libraryGroups.get(item.id)
    if (group) group.push(item)
    else libraryGroups.set(item.id, [item])
  }
  const shownGroups = [...new Set(selected.map(item => item.id))]
    .map(id => libraryGroups.get(id) ?? [])
    .filter(group => group.length > 0)
  const kindCounts = binaryKindCounts(library)
  const catalog = binarySourceCounts(library, { min: 1, keep: srcSel })
    .filter(entry => entry.group === 'source')
  const indexOpen = await oldeIndexOpen(
    Boolean(srcSel.length || whoSel.length || memberSel.length),
  )

  const walls = oldeFolderWalls(house)
  const wallCrops = oldeFolderWallCrops(house)
  const hidden = oldeFolderHidden(house)
  const houseFace = house?.avatarUrl
  const allFace = house
    ? {
        src: oldeAvatarSrc(house),
        crop: houseFace ? oldeAvatarCrops(house)[houseFace] ?? null : null,
      }
    : null
  const sourceTabs = catalog.map(entry =>
    sourceCell(
      basePath,
      state,
      entry,
      entry.avatar || defaultAvatarDataUri(entry.value),
    ),
  )

  const identity = (
    <nav className="olde-binary-switch" aria-label="Binary products">
      <Link
        href={binarySwitchHref('text', state)}
        className={`olde-binary-switch-link${product === 'text' ? ' is-active' : ''}`}
      >
        Text
      </Link>
      <Link
        href={binarySwitchHref('image', state)}
        className={`olde-binary-switch-link${product === 'image' ? ' is-active' : ''}`}
      >
        Image
      </Link>
    </nav>
  )

  return (
    <OldePage
      view={view}
      layout="binary"
      product={product}
      sinceId={0}
      fresh={false}
      overlay={
        <OldeCloudNav
          indexOpen={indexOpen}
          accessLocked={!isMember}
          actions={identity}
          composer={
            <BinaryComposer
              product={product}
              accessLocked={!isMember}
              viewerHandle={viewer?.profile ? oldeProfileHandle(viewer.profile) : null}
              viewerName={viewer?.profile?.title ?? null}
              viewerBanner={oldeBannerSrc(viewer?.profile)}
            />
          }
          folders={
            <OldeFeedTabs
              basePath={basePath}
              state={state}
              counts={kindCounts}
              allCount={library.length}
              walls={walls}
              wallCrops={wallCrops}
              hidden={hidden}
              tools={false}
              variant="mega"
              exclusive
              allFace={allFace}
              sources={sourceTabs}
            />
          }
        />
      }
    >
      <BinaryBoard
        groups={shownGroups}
        product={product}
        canDelete={canDelete}
        simThemes={simThemes}
        view={view}
      />
    </OldePage>
  )
}
