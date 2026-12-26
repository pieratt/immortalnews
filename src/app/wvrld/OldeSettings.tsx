'use client'

import { useEffect, useRef, useState, type CSSProperties } from 'react'
import { useRouter } from 'next/navigation'
import { HexColorInput, HexColorPicker } from 'react-colorful'
import {
  clampOldeBannerCrop,
  isOldeAspectId,
  isOldeFolderId,
  isOldeSimWallId,
  oldeAvatarCropVars,
  oldeAvatarSrc,
  oldeBannerCropVars,
  oldePrefixedHandle,
  oldeProfilePath,
  OLDE_ASPECTS,
  OLDE_BANNER_CROP_DEFAULT,
  OLDE_BANNER_ZOOM_MAX,
  OLDE_CHECKER_BANNER,
  OLDE_DEFAULT_FOLDER_ART,
  OLDE_FOLDER_SLOTS,
  type OldeAspectWalls,
  type OldeBannerCrop,
  type OldeFolderId,
  type OldeFolderWalls,
  type OldeSimWalls,
  type OldeSimWallId,
  type OldeWallSlotId,
} from '@/lib/oldeTechShared'
import {
  announceOldeWallpaper,
  OLDE_WALL_FITS,
  OLDE_WALL_STOCK,
  isOldeWallStock,
  oldeWallImageSrc,
  oldeWallKind,
  defaultOldeWallFit,
  oldeWallNeedsFit,
  oldeWallpaperOrPaper,
  oldeWallStockOf,
  oldeWallTileSize,
  type OldePageWallpaper,
  type OldeWallFit,
} from '@/lib/oldeWallpaper'
import {
  BINARY_ALL_SIMS,
  binarySimTheme,
  type BinarySimId,
  type BinarySimThemes,
} from '@/lib/binaryLab'
import OldeTabFolder from './OldeTabFolder'
import OldeAspectMark from './OldeAspectMark'
import OldePicRemove from './OldePicRemove'
import OldeWindow from './OldeWindow'
import { OLDE_SETTINGS_EVENT } from '@/lib/shelfShared'
import { formatPhone, normalizePhone } from '@/lib/phone'
import OldeSmsConsentCopy from './OldeSmsConsent'
import {
  beginOldeSettingsActivity,
  completeOldeSettingsActivity,
  failOldeSettingsActivity,
} from './oldeSettingsActivity'
import {
  announceOldeHighlight,
  defaultOldeHighlight,
  oldeHighlightVars,
  resolveOldeHighlight,
  sanitizeOldeHex,
  type OldeHighlight,
} from './oldeHighlight'
import '@/app/sand/sand-modals.css'
import { PadlockIcon } from '@/components/icons'

/* Handle/email hygiene, lifted from the sand profile settings. */
function cleanHandleInput(value: string) {
  return value
    .toLowerCase()
    .replace(/['"]/g, '')
    .replace(/[^a-z0-9_-]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .replace(/-{2,}/g, '-')
    .slice(0, 32)
}

function normalizeEmail(value: string) {
  return value.trim().toLowerCase()
}

function moveUrlInList(list: string[], url: string, insertAt: number) {
  const from = list.indexOf(url)
  if (from < 0) return list
  const next = [...list]
  next.splice(from, 1)
  const to = insertAt > from ? insertAt - 1 : insertAt
  next.splice(Math.max(0, Math.min(to, next.length)), 0, url)
  return next
}

function dropInsertIndex(
  event: { clientX: number; clientY: number; currentTarget: EventTarget },
  index: number,
  axis: 'x' | 'y',
) {
  const rect = (event.currentTarget as HTMLElement).getBoundingClientRect()
  const after = axis === 'x'
    ? event.clientX > rect.left + rect.width / 2
    : event.clientY > rect.top + rect.height / 2
  return after ? index + 1 : index
}

/**
 * Settings: avatar, banner, email, username, SMS, feedback, and the passage highlighter —
 * the account controls, olde style. Image uploads hit the shared
 * /api/things endpoints (Cloudinary); login changes ride the same
 * magazine session API as sand. Highlight colors live on the profile.
 *
 * The dialog is a fixed-size card (same box on every tab, the body
 * scrolls), draggable by its head. Source pages reuse the same card
 * and the Avatar / Banner screens; any logged-in member can edit those.
 */
type SettingsTab =
  | 'account'
  | 'invites'
  | 'members'
  | 'avatars'
  | 'background'
  | 'banners'
  | 'folders'
  | 'highlight'
  | 'sms'
  | 'feedback'
const MEMBER_TABS: SettingsTab[] = [
  'account',
  'avatars',
  'background',
  'banners',
  'folders',
  'highlight',
  'invites',
  'sms',
  'feedback',
]
const ADMIN_TABS: SettingsTab[] = ['members']
const SOURCE_TABS: SettingsTab[] = ['account', 'avatars', 'banners']

function settingsTabLabel(name: SettingsTab) {
  switch (name) {
    case 'account':
      return 'Settings'
    case 'invites':
      return 'Invites'
    case 'members':
      return 'Members'
    case 'avatars':
      return 'Avatar'
    case 'background':
      return 'Background'
    case 'banners':
      return 'Banner'
    case 'folders':
      return 'Folders'
    case 'highlight':
      return 'Color'
    case 'sms':
      return 'SMS'
    case 'feedback':
      return 'Feedback'
  }
}
const EMPTY_URLS: string[] = []
const EMPTY_CROPS: Record<string, OldeBannerCrop> = {}
const EMPTY_WALLS: OldeFolderWalls = {}
const EMPTY_ASPECT_WALLS: OldeAspectWalls = {}
const EMPTY_SIM_WALLS: OldeSimWalls = {}
const EMPTY_SIM_THEMES: BinarySimThemes = {}
const EMPTY_HIDDEN: OldeFolderId[] = []
const EMPTY_LIBRARY: Partial<Record<OldeWallSlotId, string[]>> = {}

function isHouseAvatarSlot(id?: string | null): boolean {
  return Boolean(id && (isOldeAspectId(id) || isOldeSimWallId(id)))
}

function OldeWallFace({
  url,
  crop,
  fit = 'flush',
}: {
  url: string
  crop: OldeBannerCrop
  fit?: OldeWallFit
}) {
  const stock = oldeWallStockOf(url)
  const kind = oldeWallKind(url)
  const src = oldeWallImageSrc(url)
  if (kind === 'paper') {
    return (
      <div
        className="olde-wall-swatch"
        style={{ background: stock?.swatch || '#000' }}
        aria-hidden
      />
    )
  }
  if (kind === 'pattern' || url === OLDE_CHECKER_BANNER) {
    return <div className="olde-wall-swatch is-checker" aria-hidden />
  }
  if (!src) {
    return <div className="olde-wall-swatch" aria-hidden />
  }
  if (fit === 'tile') {
    return (
      <div
        className="olde-wall-swatch is-tile"
        style={{
          backgroundImage: `url("${src.replace(/"/g, '\\"')}")`,
          backgroundSize: `${oldeWallTileSize(crop.zoom)}px`,
        }}
        aria-hidden
      />
    )
  }
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={src}
      alt=""
      draggable={false}
      className={fit === 'fit' ? 'is-fit' : undefined}
      style={oldeBannerCropVars(crop)}
    />
  )
}

function OldeWallFitControls({
  fit,
  zoom,
  onFit,
  onZoom,
}: {
  fit: OldeWallFit
  zoom: number
  onFit: (fit: OldeWallFit) => void
  onZoom: (zoom: number) => void
}) {
  return (
    <>
      <div className="olde-wall-fits" role="tablist" aria-label="How the picture sits">
        {OLDE_WALL_FITS.map(option => (
          <button
            key={option.id}
            type="button"
            role="tab"
            aria-selected={fit === option.id}
            title={option.hint}
            className={`olde-wall-fit${fit === option.id ? ' is-on' : ''}`}
            onClick={() => onFit(option.id)}
          >
            {option.label}
          </button>
        ))}
      </div>
      {fit === 'tile' && (
        <label className="olde-banner-zoom">
          <span>Size</span>
          <input
            type="range"
            min={1}
            max={OLDE_BANNER_ZOOM_MAX}
            step={0.01}
            value={zoom}
            onChange={event => onZoom(Number(event.target.value))}
            aria-label="Tile size"
          />
        </label>
      )}
    </>
  )
}

export default function OldeSettings({
  handle,
  name: initialName,
  email: initialEmail = '',
  phone: initialPhone = '',
  textInNumber = '',
  avatarUrl: initialAvatarUrl,
  avatarHistory: initialAvatarHistory = EMPTY_URLS,
  avatarCrops: initialAvatarCrops = EMPTY_CROPS,
  bannerUrl: initialBannerUrl,
  bannerHistory: initialBannerHistory = EMPTY_URLS,
  bannerCrops: initialBannerCrops = EMPTY_CROPS,
  wallpaper: initialWallpaper,
  description: initialDescription = null,
  website: initialWebsite = null,
  location: initialLocation = null,
  highlightBg: initialHighlightBg = null,
  highlightInk: initialHighlightInk = null,
  folderWalls: initialFolderWalls = EMPTY_WALLS,
  folderHidden: initialFolderHidden = EMPTY_HIDDEN,
  folderLibrary: initialFolderLibrary = EMPTY_LIBRARY,
  folderCrops: initialFolderCrops = EMPTY_CROPS,
  aspectWalls: initialAspectWalls = EMPTY_ASPECT_WALLS,
  simWalls: initialSimWalls = EMPTY_SIM_WALLS,
  aspectHandle,
  siteTypes = false,
  houseAspectWalls = EMPTY_ASPECT_WALLS,
  houseAspectCrops = EMPTY_CROPS,
  houseSimWalls = EMPTY_SIM_WALLS,
  simThemes: initialSimThemes = EMPTY_SIM_THEMES,
  binaryAdmin = false,
  label,
  scope = 'member',
  trigger = 'rail',
  startOpen = false,
  onlyTabs,
  onRenamed,
  windowClassName,
  plainCopy = false,
  inline = false,
  style,
}: {
  handle: string
  name: string
  email?: string
  /** Confirmed E.164 cell, or empty. */
  phone?: string
  /** The inbox number texts are sent to. Empty until the server has one. */
  textInNumber?: string
  avatarUrl: string | null
  /** Every avatar they've uploaded, current first (oldeAvatarHistory). */
  avatarHistory?: string[]
  /** Saved framing per avatar url (oldeAvatarCrops). */
  avatarCrops?: Record<string, OldeBannerCrop>
  bannerUrl: string | null
  /** Every banner they've uploaded, current first (oldeBannerHistory). */
  bannerHistory?: string[]
  /** Saved framing per banner url (oldeBannerCrops). */
  bannerCrops?: Record<string, OldeBannerCrop>
  /** Profile page wallpaper (Settings → Background). */
  wallpaper?: OldePageWallpaper
  description?: string | null
  website?: string | null
  location?: string | null
  highlightBg?: string | null
  highlightInk?: string | null
  /** Custom folder wallpapers (Settings → Folders). */
  folderWalls?: OldeFolderWalls
  /** Type folders turned off on this member's page. */
  folderHidden?: OldeFolderId[]
  /** Past wallpapers per folder slot, current first. */
  folderLibrary?: Partial<Record<OldeWallSlotId, string[]>>
  /** Saved framing per folder wallpaper url. */
  folderCrops?: Record<string, OldeBannerCrop>
  /** This desk's Aesthetics / Mind / Soul pictures. */
  aspectWalls?: OldeAspectWalls
  /** Binary sim avatars (Jung, Le Guin, Wintour…). */
  simWalls?: OldeSimWalls
  /** Save type pictures here (Wvrld house when the viewer can dress the site types). */
  aspectHandle?: string
  /** True when Aesthetics / Mind / Soul in this dialog are the site type avatars. */
  siteTypes?: boolean
  /** Wvrld house pictures, used until this member sets their own. */
  houseAspectWalls?: OldeAspectWalls
  houseAspectCrops?: Record<string, OldeBannerCrop>
  /** Wvrld house sim pictures, used until this member sets their own. */
  houseSimWalls?: OldeSimWalls
  /** House-level card colors for every Binary Sim. */
  simThemes?: BinarySimThemes
  /** The real signed-in identity is a site administrator. */
  binaryAdmin?: boolean
  /** When set, the trigger is this word instead of the gear. */
  label?: string
  /** Member account vs a quoted source anyone can dress. */
  scope?: 'member' | 'source'
  /** Rail gear (west) or the 26px desk circle beside ⌘V. */
  trigger?: 'rail' | 'desk'
  /** Open the dialog on first paint (forum /settings). */
  startOpen?: boolean
  /** Show only these screens, for a host that has no use for the rest (the forum). */
  onlyTabs?: string[]
  /** Called instead of going to the wvrld profile when the handle changes. */
  onRenamed?: (handle: string) => void
  /** Extra class on the portaled window, for a host page's own colors. */
  windowClassName?: string
  /** Say what each picture tab does in plain words, with none of wvrld's house terms. */
  plainCopy?: boolean
  /**
   * Lay every screen out in the page, one under another: no button to open it,
   * no window and no tabs (the forum's settings page).
   */
  inline?: boolean
  style?: CSSProperties
}) {
  const router = useRouter()
  const isSource = scope === 'source'
  const typeHandle = aspectHandle || handle
  const everyTab = isSource
    ? SOURCE_TABS
    : binaryAdmin
      ? [...MEMBER_TABS.slice(0, 7), ...ADMIN_TABS, ...MEMBER_TABS.slice(7)]
      : MEMBER_TABS
  const tabs = onlyTabs ? everyTab.filter(name => onlyTabs.includes(name)) : everyTab
  const defaultTab: SettingsTab = isSource ? 'avatars' : 'account'
  const [open, setOpen] = useState(startOpen || inline)
  useEffect(() => {
    if (startOpen) setOpen(true)
  }, [startOpen])
  const [tab, setTab] = useState<SettingsTab>(defaultTab)
  /** In a window one screen shows at a time. In the page, every one this host uses. */
  const shows = (name: SettingsTab) => (inline ? tabs.includes(name) : tab === name)
  // A page section needs a name of its own: the window is already titled Settings, so its
  // first tab can be too, and the forum has a Members page that this list of approved names is not.
  const paneTitle = (name: SettingsTab) =>
    inline ? (
      <h2 className="olde-settings-pane-title">
        {name === 'account' ? 'Account' : name === 'members' ? 'Allowlist' : settingsTabLabel(name)}
      </h2>
    ) : null
  /** What the page says under its Save button: saved, or what went wrong. */
  const [notice, setNotice] = useState('')
  const [highlight, setHighlight] = useState<OldeHighlight>(() =>
    resolveOldeHighlight({ highlightBg: initialHighlightBg, highlightInk: initialHighlightInk }),
  )
  const [highlightDirty, setHighlightDirty] = useState(false)
  const [highlightPart, setHighlightPartKey] = useState<'bg' | 'ink'>('bg')
  const highlightDirtyRef = useRef(false)
  highlightDirtyRef.current = highlightDirty
  const [simThemes, setSimThemes] = useState<BinarySimThemes>(initialSimThemes)
  const [selectedSimId, setSelectedSimId] = useState<BinarySimId>(BINARY_ALL_SIMS[0].id)
  const [simThemePart, setSimThemePart] = useState<'bg' | 'ink'>('bg')
  const [dirtySimThemes, setDirtySimThemes] = useState<BinarySimId[]>([])
  const [simThemeBusy, setSimThemeBusy] = useState(false)

  const [bannerUrl, setBannerUrl] = useState(initialBannerUrl)
  const [avatarUrl, setAvatarUrl] = useState(initialAvatarUrl)
  const [avatars, setAvatars] = useState(initialAvatarHistory)
  const [avatarBusy, setAvatarBusy] = useState<string | null>(null)
  const [banners, setBanners] = useState(initialBannerHistory)
  const [crops, setCrops] = useState(initialBannerCrops)
  const [wallpaper, setWallpaper] = useState<OldePageWallpaper>(
    () => initialWallpaper ?? oldeWallpaperOrPaper(null),
  )
  const wallpaperRef = useRef(wallpaper)
  wallpaperRef.current = wallpaper
  const [wallBusy, setWallBusy] = useState<string | null>(null)
  const cropsRef = useRef(crops)
  cropsRef.current = crops
  const [faceCrops, setFaceCrops] = useState(initialAvatarCrops)
  const faceCropsRef = useRef(faceCrops)
  faceCropsRef.current = faceCrops
  const [imageBusy, setImageBusy] = useState(false)
  const [bannerBusy, setBannerBusy] = useState<string | null>(null)
  const [shelfDrag, setShelfDrag] = useState<{
    kind: 'avatar' | 'banner'
    url: string
  } | null>(null)
  const shelfDragRef = useRef<{
    kind: 'avatar' | 'banner'
    url: string
  } | null>(null)
  const [shelfOver, setShelfOver] = useState<number | null>(null)
  const [walls, setWalls] = useState<OldeFolderWalls>(initialFolderWalls)
  const [aspectWalls, setAspectWalls] = useState<OldeAspectWalls>(initialAspectWalls)
  const [simWalls, setSimWalls] = useState<OldeSimWalls>(initialSimWalls)
  const [hiddenFolders, setHiddenFolders] = useState<OldeFolderId[]>(initialFolderHidden)
  const [folderLibrary, setFolderLibrary] = useState<Partial<Record<OldeWallSlotId, string[]>>>(
    initialFolderLibrary,
  )
  const [wallCrops, setWallCrops] = useState(initialFolderCrops)
  const wallCropsRef = useRef(wallCrops)
  wallCropsRef.current = wallCrops
  const [folderBusy, setFolderBusy] = useState<string | null>(null)
  const folderFileRef = useRef<HTMLInputElement>(null)
  const folderSlotRef = useRef<OldeWallSlotId | null>(null)

  const [loginEmail, setLoginEmail] = useState(initialEmail)
  const [loginHandle, setLoginHandle] = useState(handle)
  const [loginDirty, setLoginDirty] = useState(false)
  const [linkedPhone, setLinkedPhone] = useState(initialPhone)
  const [phoneDraft, setPhoneDraft] = useState(initialPhone ? formatPhone(initialPhone) : '')
  const [phoneCode, setPhoneCode] = useState('')
  const [phoneStep, setPhoneStep] = useState<'idle' | 'code'>('idle')
  const [phoneBusy, setPhoneBusy] = useState(false)
  const [phoneConsent, setPhoneConsent] = useState(false)
  const [feedbackNote, setFeedbackNote] = useState('')
  const [feedbackBusy, setFeedbackBusy] = useState(false)
  const [feedbackSent, setFeedbackSent] = useState(false)

  const [displayName, setDisplayName] = useState(initialName)
  const [description, setDescription] = useState(initialDescription ?? '')
  const [website, setWebsite] = useState(initialWebsite ?? '')
  const [location, setLocation] = useState(initialLocation ?? '')
  const [bioDirty, setBioDirty] = useState(false)
  const [saving, setSaving] = useState(false)

  function imageApi(kind: 'avatar' | 'banner') {
    const root = isSource
      ? `/api/sources/${encodeURIComponent(handle)}`
      : `/api/things/${encodeURIComponent(handle)}`
    return `${root}/${kind}`
  }

  /* ── Forum allowlist (admin): emails + usernames that may Enter. */
  type AllowlistRow = { id: number; kind: 'email' | 'username'; value: string }
  const [allowlist, setAllowlist] = useState<AllowlistRow[] | null>(null)
  const [allowlistDraft, setAllowlistDraft] = useState('')
  const [allowlistBusy, setAllowlistBusy] = useState(false)
  const [allowlistError, setAllowlistError] = useState('')

  /* ── Invitations: a credit balance plus the ledger of invites sent.
     Credits are granted manually for now; zero reads "No invitations
     at this time." ─────────────────────────────────────────────────── */
  const [inviteCredits, setInviteCredits] = useState<number | null>(null)
  const [sentInvites, setSentInvites] = useState<
    { id: number; email: string; status: string; acceptedHandle: string | null }[]
  >([])
  const [inviteEmail, setInviteEmail] = useState('')
  const [inviteNote, setInviteNote] = useState('')
  const [inviteBusy, setInviteBusy] = useState(false)
  const [inviteSent, setInviteSent] = useState('')
  const [inviteCopied, setInviteCopied] = useState(false)
  const [shareUrl, setShareUrl] = useState('')

  function setImageError(message: string) {
    if (message) {
      failOldeSettingsActivity(message)
      setNotice(message)
    }
  }
  function setLoginError(message: string) {
    if (message) {
      failOldeSettingsActivity(message)
      setNotice(message)
    }
  }
  function setBioError(message: string) {
    if (message) {
      failOldeSettingsActivity(message)
      setNotice(message)
    }
  }
  function setInviteError(message: string) {
    if (message) {
      failOldeSettingsActivity(message)
      setNotice(message)
    }
  }

  /* ── Framing: drag the picture in the frame, zoom with the slider.
     Avatars, banners, and folder walls share the same focus/zoom math. */
  type CropKind = 'avatar' | 'banner' | 'folder' | 'wallpaper'
  const cropDrag = useRef<{
    kind: CropKind
    url: string
    slot?: OldeWallSlotId
    startX: number
    startY: number
    startFocusX: number
    startFocusY: number
    overflowX: number
    overflowY: number
  } | null>(null)
  const [cropDragUrl, setCropDragUrl] = useState<string | null>(null)
  const cropSaveTimer = useRef<number | null>(null)

  function cropMapOf(kind: CropKind) {
    if (kind === 'avatar') return faceCrops
    if (kind === 'banner') return crops
    if (kind === 'wallpaper') return { [wallpaper.url]: wallpaper.crop }
    return wallCrops
  }

  function cropOf(kind: CropKind, url: string): OldeBannerCrop {
    if (kind === 'wallpaper') return wallpaperRef.current.crop
    return cropMapOf(kind)[url] ?? clampOldeBannerCrop(null)
  }

  function patchCrops(
    kind: CropKind,
    updater: (prev: Record<string, OldeBannerCrop>) => Record<string, OldeBannerCrop>,
  ) {
    if (kind === 'avatar') setFaceCrops(updater)
    else if (kind === 'banner') setCrops(updater)
    else if (kind === 'wallpaper') {
      const next = updater({ [wallpaperRef.current.url]: wallpaperRef.current.crop })
      const crop = next[wallpaperRef.current.url] ?? wallpaperRef.current.crop
      setWallpaper(prev => {
        const wall = { ...prev, crop }
        wallpaperRef.current = wall
        announceOldeWallpaper(handle, wall)
        return wall
      })
    }
    else setWallCrops(updater)
  }

  async function saveCrop(kind: CropKind, url: string, crop: OldeBannerCrop, slot?: OldeWallSlotId) {
    try {
      if (kind === 'wallpaper') {
        const wall = { ...wallpaperRef.current, crop }
        await fetch(wallpaperApi(), {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            url: wall.url,
            fit: wall.fit,
            focusX: crop.focusX,
            focusY: crop.focusY,
            zoom: crop.zoom,
          }),
        })
        announceOldeWallpaper(handle, wall)
        router.refresh()
        return
      }
      const endpoint = kind === 'folder'
        ? foldersUrl(slot)
        : imageApi(kind === 'avatar' ? 'avatar' : 'banner')
      await fetch(endpoint, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ...(kind === 'folder' && slot ? { id: slot } : {}),
          url,
          focusX: crop.focusX,
          focusY: crop.focusY,
          zoom: crop.zoom,
        }),
      })
      router.refresh()
    } catch {
      /* A missed crop save is recoverable — the next nudge retries. */
    }
  }

  function scheduleCropSave(kind: CropKind, url: string, slot?: OldeWallSlotId) {
    if (cropSaveTimer.current) window.clearTimeout(cropSaveTimer.current)
    cropSaveTimer.current = window.setTimeout(() => {
      cropSaveTimer.current = null
      const crop = kind === 'wallpaper'
        ? wallpaperRef.current.crop
        : (kind === 'avatar'
          ? faceCropsRef.current
          : kind === 'banner'
            ? cropsRef.current
            : wallCropsRef.current)[url]
      if (crop) void saveCrop(kind, url, crop, slot)
    }, 500)
  }

  function beginCropDrag(
    kind: CropKind,
    url: string,
    event: React.PointerEvent<HTMLDivElement>,
    slot?: OldeWallSlotId,
  ) {
    const frame = event.currentTarget
    const img = frame.querySelector('img')
    const rect = frame.getBoundingClientRect()
    const crop = cropOf(kind, url)
    const frameRatio = rect.width / Math.max(rect.height, 1)
    const imgRatio =
      img && img.naturalWidth > 0
        ? img.naturalWidth / img.naturalHeight
        : kind === 'avatar' || (slot && isHouseAvatarSlot(slot))
          ? 1
          : kind === 'folder'
            ? 80 / 60
            : kind === 'wallpaper' && wallpaperRef.current.fit === 'fit'
              ? (img && img.naturalWidth > 0
                ? img.naturalWidth / img.naturalHeight
                : 16 / 9)
              : 16 / 9
    // object-fit: cover fills one axis; the other hangs out. Zoom then
    // scales both, so the leftover is what the drag can spend.
    let coverW = rect.width
    let coverH = rect.height
    if (imgRatio > frameRatio) coverW = rect.height * imgRatio
    else coverH = rect.width / imgRatio
    cropDrag.current = {
      kind,
      url,
      slot,
      startX: event.clientX,
      startY: event.clientY,
      startFocusX: crop.focusX,
      startFocusY: crop.focusY,
      overflowX: Math.max(0, coverW * crop.zoom - rect.width),
      overflowY: Math.max(0, coverH * crop.zoom - rect.height),
    }
    setCropDragUrl(url)
    frame.setPointerCapture(event.pointerId)
    event.preventDefault()
  }

  function moveCropDrag(event: React.PointerEvent<HTMLDivElement>) {
    const drag = cropDrag.current
    if (!drag) return
    const dx = event.clientX - drag.startX
    const dy = event.clientY - drag.startY
    // Dragging the picture right/down reveals what's left/above.
    const focusX = drag.overflowX < 2
      ? drag.startFocusX
      : Math.min(100, Math.max(0, drag.startFocusX - (dx / drag.overflowX) * 100))
    const focusY = drag.overflowY < 2
      ? drag.startFocusY
      : Math.min(100, Math.max(0, drag.startFocusY - (dy / drag.overflowY) * 100))
    patchCrops(drag.kind, prev => ({
      ...prev,
      [drag.url]: { ...(prev[drag.url] ?? clampOldeBannerCrop(null)), focusX, focusY },
    }))
  }

  function endCropDrag() {
    const drag = cropDrag.current
    cropDrag.current = null
    setCropDragUrl(null)
    if (!drag) return
    const crop = drag.kind === 'wallpaper'
      ? wallpaperRef.current.crop
      : (drag.kind === 'avatar'
        ? faceCropsRef.current
        : drag.kind === 'banner'
          ? cropsRef.current
          : wallCropsRef.current)[drag.url]
    void saveCrop(drag.kind, drag.url, crop ?? clampOldeBannerCrop(null), drag.slot)
  }

  function setCropZoom(kind: CropKind, url: string, zoom: number, slot?: OldeWallSlotId) {
    patchCrops(kind, prev => ({
      ...prev,
      [url]: clampOldeBannerCrop({ ...(prev[url] ?? clampOldeBannerCrop(null)), zoom }),
    }))
    scheduleCropSave(kind, url, slot)
  }

  // Re-sync from the server when the modal closes. Skip the first mount
  // so empty default objects don't retrigger setState forever.
  const wasOpen = useRef(false)
  useEffect(() => {
    if (open) {
      wasOpen.current = true
      return
    }
    if (!wasOpen.current) return
    wasOpen.current = false
    setTab(defaultTab)
    const colors = resolveOldeHighlight({
      highlightBg: initialHighlightBg,
      highlightInk: initialHighlightInk,
    })
    setHighlight(colors)
    setHighlightPartKey('bg')
    if (highlightDirtyRef.current) announceOldeHighlight(handle, colors)
    setHighlightDirty(false)
    setSimThemes(initialSimThemes)
    setSelectedSimId(BINARY_ALL_SIMS[0].id)
    setSimThemePart('bg')
    setDirtySimThemes([])
    setLoginEmail(initialEmail)
    setLoginHandle(handle)
    setLoginDirty(false)
    setLinkedPhone(initialPhone)
    setPhoneDraft(initialPhone ? formatPhone(initialPhone) : '')
    setPhoneCode('')
    setPhoneStep('idle')
    setDisplayName(initialName)
    setDescription(initialDescription ?? '')
    setWebsite(initialWebsite ?? '')
    setLocation(initialLocation ?? '')
    setBioDirty(false)
    setBanners(initialBannerHistory)
    setCrops(initialBannerCrops)
    setWallpaper(initialWallpaper ?? oldeWallpaperOrPaper(null))
    setWalls(initialFolderWalls)
    setAspectWalls(initialAspectWalls)
    setSimWalls(initialSimWalls)
    setHiddenFolders(initialFolderHidden)
    setFolderLibrary(initialFolderLibrary)
    setWallCrops(initialFolderCrops)
    setAvatarUrl(initialAvatarUrl)
    setAvatars(initialAvatarHistory)
    setFaceCrops(initialAvatarCrops)
  }, [initialEmail, initialPhone, handle, initialName, initialDescription, initialWebsite, initialLocation, initialHighlightBg, initialHighlightInk, initialBannerHistory, initialBannerCrops, initialWallpaper, initialFolderWalls, initialAspectWalls, initialSimWalls, initialSimThemes, initialFolderHidden, initialFolderLibrary, initialFolderCrops, initialAvatarUrl, initialAvatarHistory, initialAvatarCrops, open, defaultTab])

  /* While picking highlight colors the page must stay fully visible —
     no rest-fade, no dim scrim — so the live passages can be judged. */
  useEffect(() => {
    const live = open && shows('highlight')
    document.documentElement.classList.toggle('olde-highlight-open', live)
    return () => document.documentElement.classList.remove('olde-highlight-open')
  }, [open, tab])

  /* Entering the Invites tab loads the balance and the sent ledger. */
  useEffect(() => {
    if (!open || !shows('invites')) return
    let stale = false
    void (async () => {
      try {
        const response = await fetch('/api/invitations')
        const data = await response.json().catch(() => ({}))
        if (stale) return
        setInviteCredits(typeof data.credits === 'number' ? data.credits : 0)
        setSentInvites(Array.isArray(data.invitations) ? data.invitations : [])
        setShareUrl(typeof data.shareUrl === 'string' ? data.shareUrl : '')
      } catch {
        if (!stale) setInviteCredits(0)
      }
    })()
    return () => {
      stale = true
    }
  }, [open, tab])

  /* Admin Members tab: Exploders Club allowlist. */
  useEffect(() => {
    if (!open || !shows('members') || !binaryAdmin) return
    let stale = false
    void (async () => {
      try {
        const response = await fetch('/api/forum/allowlist')
        const data = await response.json().catch(() => ({}))
        if (stale) return
        if (!response.ok) {
          setAllowlist([])
          setAllowlistError(typeof data.error === 'string' ? data.error : 'Could not load')
          return
        }
        setAllowlist(Array.isArray(data.entries) ? data.entries : [])
        setAllowlistError('')
      } catch {
        if (!stale) {
          setAllowlist([])
          setAllowlistError('Could not load')
        }
      }
    })()
    return () => {
      stale = true
    }
  }, [open, tab, binaryAdmin])

  async function addAllowlistEntry() {
    const value = allowlistDraft.trim()
    if (!value || allowlistBusy) return
    setAllowlistBusy(true)
    setAllowlistError('')
    try {
      const response = await fetch('/api/forum/allowlist', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ value }),
      })
      const data = await response.json().catch(() => ({}))
      if (!response.ok) {
        setAllowlistError(typeof data.error === 'string' ? data.error : 'Could not add')
        return
      }
      if (data.entry) {
        setAllowlist(rows => [...(rows || []), data.entry].sort((a, b) => {
          if (a.kind !== b.kind) return a.kind.localeCompare(b.kind)
          return a.value.localeCompare(b.value)
        }))
      }
      setAllowlistDraft('')
    } catch {
      setAllowlistError('Could not add')
    } finally {
      setAllowlistBusy(false)
    }
  }

  async function removeAllowlistEntry(id: number) {
    if (allowlistBusy) return
    setAllowlistBusy(true)
    setAllowlistError('')
    try {
      const response = await fetch(`/api/forum/allowlist?id=${id}`, { method: 'DELETE' })
      if (!response.ok) {
        const data = await response.json().catch(() => ({}))
        setAllowlistError(typeof data.error === 'string' ? data.error : 'Could not remove')
        return
      }
      setAllowlist(rows => (rows || []).filter(row => row.id !== id))
    } catch {
      setAllowlistError('Could not remove')
    } finally {
      setAllowlistBusy(false)
    }
  }

  async function sendInvite() {
    if (!inviteCredits) {
      setInviteError('No invitations at this time')
      return
    }
    const email = inviteEmail.trim().toLowerCase()
    if (!email || !email.includes('@')) {
      setInviteError('Enter an email address')
      return
    }
    setInviteBusy(true)
    setInviteError('')
    setInviteSent('')
    beginOldeSettingsActivity('Sending invitation…')
    try {
      const response = await fetch('/api/invitations', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          emails: [email],
          message: inviteNote.trim() || undefined,
        }),
      })
      const data = await response.json().catch(() => ({}))
      if (!response.ok) {
        setInviteError(data.error || 'Could not send the invitation')
        return
      }
      if (typeof data.credits === 'number') setInviteCredits(data.credits)
      const result = data.results?.[0]
      if (result?.status === 'already_invited') {
        setInviteError(`${email} has already been invited`)
        return
      }
      if (result?.status === 'no_credits') {
        setInviteError('No invitations at this time')
        return
      }
      setInviteEmail('')
      setInviteNote('')
      setInviteSent(`Invitation sent to ${email}`)
      completeOldeSettingsActivity(`Invitation sent to ${email}`)
      setSentInvites(current => [
        { id: result?.id ?? Date.now(), email, status: 'pending', acceptedHandle: null },
        ...current,
      ])
    } finally {
      setInviteBusy(false)
    }
  }

  async function copyInviteShare() {
    const note = inviteNote.trim()
    let url = shareUrl
    if (!url) {
      if (!inviteCredits) {
        setInviteError('No invitations at this time')
        return
      }
      setInviteBusy(true)
      setInviteError('')
      beginOldeSettingsActivity('Creating invitation…')
      try {
        const response = await fetch('/api/invitations', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            link: true,
            message: note || undefined,
          }),
        })
        const data = await response.json().catch(() => ({}))
        if (!response.ok) {
          setInviteError(data.error || 'Could not create the invitation')
          return
        }
        url = typeof data.shareUrl === 'string' ? data.shareUrl : ''
        if (!url) {
          setInviteError('Could not create the invitation')
          return
        }
        setShareUrl(url)
        if (typeof data.credits === 'number') setInviteCredits(data.credits)
        if (data.created) {
          setSentInvites(current => [
            { id: data.id ?? Date.now(), email: '', status: 'pending', acceptedHandle: null },
            ...current,
          ])
        }
        completeOldeSettingsActivity('Invitation link ready')
      } finally {
        setInviteBusy(false)
      }
    }
    if (!url) return
    const blurb = note
      ? `You're invited to wvrld.\n${note}\n${url}`
      : `You're invited to wvrld.\n${url}`
    try {
      await navigator.clipboard.writeText(blurb)
      setInviteCopied(true)
      window.setTimeout(() => setInviteCopied(false), 1600)
    } catch {
      setInviteError('Could not copy')
    }
  }

  async function uploadAvatar(file: File) {
    setAvatarBusy('add')
    setImageError('')
    beginOldeSettingsActivity('Uploading avatar…')
    try {
      const form = new FormData()
      form.append('file', file)
      const response = await fetch(
        imageApi('avatar'),
        { method: 'POST', body: form },
      )
      const data = await response.json().catch(() => ({}))
      if (!response.ok) {
        setImageError(data.error || 'Upload failed')
        return
      }
      setAvatarUrl(data.avatarUrl || null)
      if (Array.isArray(data.avatars)) setAvatars(data.avatars)
      if (data.crops) setFaceCrops(data.crops)
      completeOldeSettingsActivity('Avatar saved')
      router.refresh()
    } finally {
      setAvatarBusy(null)
    }
  }

  async function useAvatar(url: string) {
    setAvatarBusy(url)
    setImageError('')
    try {
      const response = await fetch(imageApi('avatar'), {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ url }),
      })
      const data = await response.json().catch(() => ({}))
      if (!response.ok) {
        setImageError(data.error || 'Could not switch avatar')
        return
      }
      setAvatarUrl(data.avatarUrl || null)
      if (Array.isArray(data.avatars)) setAvatars(data.avatars)
      if (data.crops) setFaceCrops(data.crops)
      router.refresh()
    } finally {
      setAvatarBusy(null)
    }
  }

  async function removeAvatar(url?: string) {
    setAvatarBusy(url || 'add')
    setImageError('')
    try {
      const qs = url ? `?url=${encodeURIComponent(url)}` : ''
      const response = await fetch(`${imageApi('avatar')}${qs}`, {
        method: 'DELETE',
      })
      const data = await response.json().catch(() => ({}))
      if (!response.ok) {
        setImageError(data.error || 'Could not remove image')
        return
      }
      setAvatarUrl(data.avatarUrl || null)
      if (Array.isArray(data.avatars)) setAvatars(data.avatars)
      if (data.crops) setFaceCrops(data.crops)
      router.refresh()
    } finally {
      setAvatarBusy(null)
    }
  }

  function pickAvatar() {
    const input = document.createElement('input')
    input.type = 'file'
    input.accept = 'image/*'
    input.onchange = () => {
      const file = input.files?.[0]
      if (file) void uploadAvatar(file)
    }
    input.click()
  }

  async function uploadBanner(file: File) {
    setImageBusy(true)
    setImageError('')
    beginOldeSettingsActivity('Uploading banner…')
    try {
      const form = new FormData()
      form.append('file', file)
      const response = await fetch(
        imageApi('banner'),
        { method: 'POST', body: form },
      )
      const data = await response.json().catch(() => ({}))
      if (!response.ok) {
        setImageError(data.error || 'Upload failed')
        return
      }
      setBannerUrl(data.headerUrl || null)
      if (Array.isArray(data.banners)) setBanners(data.banners)
      if (data.crops) setCrops(data.crops)
      completeOldeSettingsActivity('Banner saved')
      router.refresh()
    } finally {
      setImageBusy(false)
    }
  }

  /** Crown a banner from the collection as the current one. */
  async function useBanner(url: string) {
    setBannerBusy(url)
    setImageError('')
    try {
      const response = await fetch(imageApi('banner'), {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ url }),
      })
      const data = await response.json().catch(() => ({}))
      if (!response.ok) {
        setImageError(data.error || 'Could not switch banner')
        return
      }
      setBannerUrl(data.headerUrl || null)
      if (Array.isArray(data.banners)) setBanners(data.banners)
      if (data.crops) setCrops(data.crops)
      router.refresh()
    } finally {
      setBannerBusy(null)
    }
  }

  function foldersUrl(slot?: OldeWallSlotId, query = '') {
    const target = slot && isHouseAvatarSlot(slot) ? typeHandle : handle
    const path = `/api/things/${encodeURIComponent(target)}/folders`
    return query ? `${path}?${query}` : path
  }

  function applyFolderPrefs(data: {
    walls?: unknown
    aspects?: unknown
    sims?: unknown
    hidden?: unknown
    library?: unknown
    crops?: unknown
  }, slot?: OldeWallSlotId) {
    if (data.walls && typeof data.walls === 'object' && (!slot || isOldeFolderId(slot))) {
      setWalls(data.walls as OldeFolderWalls)
    }
    if (data.aspects && typeof data.aspects === 'object' && (!slot || isOldeAspectId(slot))) {
      setAspectWalls(data.aspects as OldeAspectWalls)
    }
    if (data.sims && typeof data.sims === 'object' && (!slot || isOldeSimWallId(slot))) {
      setSimWalls(data.sims as OldeSimWalls)
    }
    if (Array.isArray(data.hidden) && (!slot || isOldeFolderId(slot))) {
      setHiddenFolders(data.hidden as OldeFolderId[])
    }
    if (data.library && typeof data.library === 'object') {
      const lib = data.library as Partial<Record<OldeWallSlotId, string[]>>
      if (slot) {
        setFolderLibrary(prev => {
          const next = { ...prev }
          if (lib[slot]?.length) next[slot] = lib[slot]
          else delete next[slot]
          return next
        })
      } else {
        setFolderLibrary(lib)
      }
    }
    if (data.crops && typeof data.crops === 'object') {
      setWallCrops(prev => ({ ...prev, ...(data.crops as Record<string, OldeBannerCrop>) }))
    }
  }

  function pickFolderWall(id: OldeWallSlotId) {
    folderSlotRef.current = id
    folderFileRef.current?.click()
  }

  async function uploadFolderWall(file: File, id: OldeWallSlotId) {
    setFolderBusy(id)
    setImageError('')
    beginOldeSettingsActivity('Uploading folder wallpaper…')
    try {
      const form = new FormData()
      form.append('file', file)
      form.append('id', id)
      const response = await fetch(foldersUrl(id), {
        method: 'POST',
        body: form,
      })
      const data = await response.json().catch(() => ({}))
      if (!response.ok) {
        setImageError(data.error || 'Upload failed')
        return
      }
      applyFolderPrefs(data, id)
      completeOldeSettingsActivity('Folder wallpaper saved')
      router.refresh()
    } finally {
      setFolderBusy(null)
    }
  }

  async function useFolderWall(id: OldeWallSlotId, url: string) {
    setFolderBusy(id)
    setImageError('')
    try {
      const response = await fetch(foldersUrl(id), {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id, url }),
      })
      const data = await response.json().catch(() => ({}))
      if (!response.ok) {
        setImageError(data.error || 'Could not switch wallpaper')
        return
      }
      applyFolderPrefs(data, id)
      router.refresh()
    } finally {
      setFolderBusy(null)
    }
  }

  async function clearFolderWall(id: OldeWallSlotId) {
    setFolderBusy(id)
    setImageError('')
    try {
      const response = await fetch(foldersUrl(id), {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id, url: null }),
      })
      const data = await response.json().catch(() => ({}))
      if (!response.ok) {
        setImageError(data.error || 'Could not clear wallpaper')
        return
      }
      applyFolderPrefs(data, id)
      router.refresh()
    } finally {
      setFolderBusy(null)
    }
  }

  async function removeFolderWall(id: OldeWallSlotId, url: string) {
    setFolderBusy(id)
    setImageError('')
    try {
      const response = await fetch(
        foldersUrl(id, `id=${encodeURIComponent(id)}&url=${encodeURIComponent(url)}`),
        { method: 'DELETE' },
      )
      const data = await response.json().catch(() => ({}))
      if (!response.ok) {
        setImageError(data.error || 'Could not remove wallpaper')
        return
      }
      applyFolderPrefs(data, id)
      router.refresh()
    } finally {
      setFolderBusy(null)
    }
  }

  async function toggleFolderShown(id: OldeFolderId, shown: boolean) {
    if (id === 'all') return
    setFolderBusy(id)
    setImageError('')
    try {
      const response = await fetch(foldersUrl(id), {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id, hidden: !shown }),
      })
      const data = await response.json().catch(() => ({}))
      if (!response.ok) {
        setImageError(data.error || 'Could not update folder')
        return
      }
      applyFolderPrefs(data, id)
      router.refresh()
    } finally {
      setFolderBusy(null)
    }
  }

  /** Drop a banner from the collection (the current one falls to the next). */
  async function removeBanner(url: string) {
    setBannerBusy(url)
    setImageError('')
    try {
      const response = await fetch(
        `${imageApi('banner')}?url=${encodeURIComponent(url)}`,
        { method: 'DELETE' },
      )
      const data = await response.json().catch(() => ({}))
      if (!response.ok) {
        setImageError(data.error || 'Could not remove banner')
        return
      }
      setBannerUrl(data.headerUrl || null)
      if (Array.isArray(data.banners)) setBanners(data.banners)
      if (data.crops) setCrops(data.crops)
      router.refresh()
    } finally {
      setBannerBusy(null)
    }
  }

  async function persistAvatarOrder(next: string[]) {
    if (next.length < 2 || next.every((url, i) => url === avatars[i])) return
    const prev = avatars
    const prevCurrent = avatarUrl
    setAvatars(next)
    setAvatarUrl(next[0] ?? null)
    setAvatarBusy('reorder')
    setImageError('')
    try {
      const response = await fetch(imageApi('avatar'), {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ urls: next }),
      })
      const data = await response.json().catch(() => ({}))
      if (!response.ok) {
        setAvatars(prev)
        setAvatarUrl(prevCurrent)
        setImageError(data.error || 'Could not reorder avatars')
        return
      }
      setAvatarUrl(data.avatarUrl || null)
      if (Array.isArray(data.avatars)) setAvatars(data.avatars)
      if (data.crops) setFaceCrops(data.crops)
      router.refresh()
    } finally {
      setAvatarBusy(null)
    }
  }

  async function persistBannerOrder(next: string[]) {
    if (next.length < 2 || next.every((url, i) => url === banners[i])) return
    const prev = banners
    const prevCurrent = bannerUrl
    setBanners(next)
    setBannerUrl(next[0] ?? null)
    setBannerBusy('reorder')
    setImageError('')
    try {
      const response = await fetch(imageApi('banner'), {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ urls: next }),
      })
      const data = await response.json().catch(() => ({}))
      if (!response.ok) {
        setBanners(prev)
        setBannerUrl(prevCurrent)
        setImageError(data.error || 'Could not reorder banners')
        return
      }
      setBannerUrl(data.headerUrl || null)
      if (Array.isArray(data.banners)) setBanners(data.banners)
      if (data.crops) setCrops(data.crops)
      router.refresh()
    } finally {
      setBannerBusy(null)
    }
  }

  function beginShelfDrag(
    kind: 'avatar' | 'banner',
    url: string,
    event: React.DragEvent<HTMLElement>,
  ) {
    const target = event.target as HTMLElement
    if (target.closest('button, input, label, a, .olde-banner-crop, .olde-avatar-crop')) {
      event.preventDefault()
      return
    }
    event.dataTransfer.effectAllowed = 'move'
    event.dataTransfer.setData('text/plain', url)
    const drag = { kind, url }
    shelfDragRef.current = drag
    setShelfDrag(drag)
    setShelfOver(null)
  }

  function overShelf(
    kind: 'avatar' | 'banner',
    index: number,
    event: React.DragEvent<HTMLElement>,
    axis: 'x' | 'y',
  ) {
    if (!shelfDragRef.current || shelfDragRef.current.kind !== kind) return
    event.preventDefault()
    event.dataTransfer.dropEffect = 'move'
    setShelfOver(dropInsertIndex(event, index, axis))
  }

  function dropShelf(
    kind: 'avatar' | 'banner',
    index: number,
    event: React.DragEvent<HTMLElement>,
    axis: 'x' | 'y',
  ) {
    event.preventDefault()
    const url = shelfDragRef.current?.kind === kind
      ? shelfDragRef.current.url
      : event.dataTransfer.getData('text/plain')
    shelfDragRef.current = null
    setShelfDrag(null)
    setShelfOver(null)
    if (!url) return
    const list = kind === 'avatar' ? avatars : banners
    const next = moveUrlInList(list, url, dropInsertIndex(event, index, axis))
    if (kind === 'avatar') void persistAvatarOrder(next)
    else void persistBannerOrder(next)
  }

  function endShelfDrag() {
    shelfDragRef.current = null
    setShelfDrag(null)
    setShelfOver(null)
  }

  function shelfTileClass(
    kind: 'avatar' | 'banner',
    url: string,
    index: number,
    current: string | null,
  ) {
    const base = kind === 'avatar' ? 'olde-avatar-tile' : 'olde-banner-tile'
    const on = url === current ? ' is-current' : ''
    const dragging = shelfDrag?.kind === kind && shelfDrag.url === url ? ' is-dragging' : ''
    const dropping = shelfDrag?.kind === kind
      ? shelfOver === index
        ? ' is-drop-before'
        : shelfOver === index + 1
          ? ' is-drop-after'
          : ''
      : ''
    return `${base}${on}${dragging}${dropping}`
  }

  function pickBanner() {
    const input = document.createElement('input')
    input.type = 'file'
    input.accept = 'image/*'
    input.onchange = () => {
      const file = input.files?.[0]
      if (file) void uploadBanner(file)
    }
    input.click()
  }

  function wallpaperApi() {
    return `/api/things/${encodeURIComponent(handle)}/wallpaper`
  }

  function applyWallpaperData(data: {
    wallpaper?: unknown
    banners?: unknown
    headerUrl?: unknown
  }) {
    if (data.wallpaper && typeof data.wallpaper === 'object') {
      const next = data.wallpaper as OldePageWallpaper
      if (typeof next.url === 'string' && next.url) {
        setWallpaper({
          url: next.url,
          fit: next.fit,
          crop: clampOldeBannerCrop(next.crop),
        })
        announceOldeWallpaper(handle, {
          url: next.url,
          fit: next.fit,
          crop: clampOldeBannerCrop(next.crop),
        })
      }
    }
    if (Array.isArray(data.banners)) setBanners(data.banners)
    if (typeof data.headerUrl === 'string' || data.headerUrl === null) {
      setBannerUrl(data.headerUrl)
    }
  }

  async function useWallpaper(url: string, patch?: Partial<OldePageWallpaper>, quiet = false) {
    if (!quiet) setWallBusy(url)
    setImageError('')
    const current = wallpaperRef.current
    const next: OldePageWallpaper = {
      url,
      fit: patch?.fit ?? (current.url === url ? current.fit : defaultOldeWallFit(url)),
      crop: clampOldeBannerCrop(patch?.crop ?? (current.url === url ? current.crop : undefined)),
    }
    setWallpaper(next)
    announceOldeWallpaper(handle, next)
    try {
      const response = await fetch(wallpaperApi(), {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          url,
          fit: next.fit,
          focusX: next.crop.focusX,
          focusY: next.crop.focusY,
          zoom: next.crop.zoom,
        }),
      })
      const data = await response.json().catch(() => ({}))
      if (!response.ok) {
        setWallpaper(current)
        announceOldeWallpaper(handle, current)
        setImageError(data.error || 'Could not switch background')
        return
      }
      applyWallpaperData(data)
      router.refresh()
    } finally {
      setWallBusy(null)
    }
  }

  function scheduleWallpaperSave() {
    if (cropSaveTimer.current) window.clearTimeout(cropSaveTimer.current)
    cropSaveTimer.current = window.setTimeout(() => {
      cropSaveTimer.current = null
      const next = wallpaperRef.current
      void useWallpaper(next.url, next, true)
    }, 500)
  }

  function setWallpaperFit(fit: OldeWallFit) {
    setWallpaper(prev => {
      const next = { ...prev, fit }
      wallpaperRef.current = next
      announceOldeWallpaper(handle, next)
      return next
    })
    scheduleWallpaperSave()
  }

  function setWallpaperZoom(zoom: number) {
    setWallpaper(prev => {
      const next = {
        ...prev,
        crop: clampOldeBannerCrop({ ...prev.crop, zoom }),
      }
      wallpaperRef.current = next
      announceOldeWallpaper(handle, next)
      return next
    })
    scheduleWallpaperSave()
  }

  function beginWallpaperCrop(event: React.PointerEvent<HTMLDivElement>) {
    if (!oldeWallNeedsFit(wallpaper.url) || wallpaper.fit === 'tile') return
    beginCropDrag('wallpaper', wallpaper.url, event)
  }

  async function uploadWallpaper(file: File) {
    setImageBusy(true)
    setImageError('')
    beginOldeSettingsActivity('Uploading background…')
    try {
      const form = new FormData()
      form.append('file', file)
      const response = await fetch(wallpaperApi(), { method: 'POST', body: form })
      const data = await response.json().catch(() => ({}))
      if (!response.ok) {
        setImageError(data.error || 'Upload failed')
        return
      }
      applyWallpaperData(data)
      completeOldeSettingsActivity('Background saved')
      router.refresh()
    } finally {
      setImageBusy(false)
    }
  }

  function pickWallpaper() {
    const input = document.createElement('input')
    input.type = 'file'
    input.accept = 'image/*'
    input.onchange = () => {
      const file = input.files?.[0]
      if (file) void uploadWallpaper(file)
    }
    input.click()
  }

  async function saveLoginFields() {
    if (!loginDirty) return true
    setLoginError('')
    const nextEmail = normalizeEmail(loginEmail)
    if (!nextEmail || !nextEmail.includes('@')) {
      setLoginError('Enter a valid email address')
      return false
    }
    const response = await fetch(`/api/things/${encodeURIComponent(handle)}/profile`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: nextEmail, username: loginHandle }),
    })
    const data = await response.json().catch(() => ({}))
    if (!response.ok) {
      setLoginError(data.error || 'Could not update login')
      return false
    }
    setLoginDirty(false)
    router.refresh()
    return true
  }

  /* Bio / link / whereabouts / highlighter ride the shared profile endpoint. */
  async function saveBioFields() {
    if (!bioDirty && !highlightDirty) return true
    setBioError('')
    const house = defaultOldeHighlight()
    const response = await fetch(`/api/things/${encodeURIComponent(handle)}/profile`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        ...(bioDirty ? { title: displayName, description, website, location } : {}),
        ...(highlightDirty
          ? {
              highlightBg: highlight.bg === house.bg ? '' : highlight.bg,
              highlightInk: highlight.ink === house.ink ? '' : highlight.ink,
            }
          : {}),
      }),
    })
    const data = await response.json().catch(() => ({}))
    if (!response.ok) {
      setBioError(data.error || 'Could not update profile')
      return false
    }
    setBioDirty(false)
    setHighlightDirty(false)
    router.refresh()
    return true
  }

  function paintHighlight(next: OldeHighlight) {
    setHighlight(next)
    setHighlightDirty(true)
    announceOldeHighlight(handle, next)
  }

  function setHighlightPart(key: 'bg' | 'ink', value: string) {
    const hex = sanitizeOldeHex(value)
    if (!hex) return
    paintHighlight({ ...highlight, [key]: hex })
  }

  const selectedSim =
    BINARY_ALL_SIMS.find(sim => sim.id === selectedSimId) ?? BINARY_ALL_SIMS[0]
  const selectedSimTheme = binarySimTheme(selectedSim, simThemes)

  function paintSimTheme(part: 'bg' | 'ink', value: string) {
    const hex = sanitizeOldeHex(value)
    if (!hex) return
    setSimThemes(current => ({
      ...current,
      [selectedSimId]: { ...binarySimTheme(selectedSim, current), [part]: hex },
    }))
    setDirtySimThemes(current =>
      current.includes(selectedSimId) ? current : [...current, selectedSimId],
    )
  }

  async function saveSimTheme() {
    if (!binaryAdmin || simThemeBusy) return
    setSimThemeBusy(true)
    beginOldeSettingsActivity(`Saving ${selectedSim.label}…`)
    try {
      const response = await fetch('/api/binary/themes', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: selectedSimId, ...selectedSimTheme }),
      })
      const data = await response.json().catch(() => ({}))
      if (!response.ok) {
        failOldeSettingsActivity(data.error || 'Could not save Sim colors')
        return
      }
      setDirtySimThemes(current => current.filter(id => id !== selectedSimId))
      completeOldeSettingsActivity(`${selectedSim.label} colors saved`)
      router.refresh()
    } finally {
      setSimThemeBusy(false)
    }
  }

  const phoneMatches =
    Boolean(linkedPhone) && normalizePhone(phoneDraft) === linkedPhone
  const inboxNumber = textInNumber ? formatPhone(textInNumber) : ''

  async function sendPhoneCode() {
    if (phoneBusy || phoneMatches) return
    if (!phoneConsent) {
      failOldeSettingsActivity('Check the box to agree to account texts')
      return
    }
    const next = normalizePhone(phoneDraft)
    if (!next) {
      failOldeSettingsActivity('Enter a mobile number')
      return
    }
    setPhoneBusy(true)
    beginOldeSettingsActivity('Preparing a code…')
    try {
      const response = await fetch(`/api/things/${encodeURIComponent(handle)}/phone`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ phone: next }),
      })
      const data = await response.json().catch(() => ({}))
      if (!response.ok) {
        failOldeSettingsActivity(data.error || 'Could not send the code')
        return
      }
      if (data.linked && data.phone) {
        setLinkedPhone(data.phone)
        setPhoneDraft(formatPhone(data.phone))
        setPhoneCode('')
        setPhoneStep('idle')
        completeOldeSettingsActivity('Phone linked')
        return
      }
      setPhoneDraft(formatPhone(next))
      setPhoneCode(typeof data.code === 'string' ? data.code : '')
      setPhoneStep('code')
      completeOldeSettingsActivity('Text that code from your phone')
    } finally {
      setPhoneBusy(false)
    }
  }

  async function removePhone() {
    if (phoneBusy || !linkedPhone) return
    setPhoneBusy(true)
    beginOldeSettingsActivity('Removing phone…')
    try {
      const response = await fetch(`/api/things/${encodeURIComponent(handle)}/phone`, {
        method: 'DELETE',
      })
      const data = await response.json().catch(() => ({}))
      if (!response.ok) {
        failOldeSettingsActivity(data.error || 'Could not remove the phone')
        return
      }
      setLinkedPhone('')
      setPhoneDraft('')
      setPhoneCode('')
      setPhoneStep('idle')
      setPhoneConsent(false)
      completeOldeSettingsActivity('Phone removed')
      router.refresh()
    } finally {
      setPhoneBusy(false)
    }
  }

  async function sendFeedback() {
    const note = feedbackNote.trim()
    if (feedbackBusy || !note) return
    setFeedbackBusy(true)
    setFeedbackSent(false)
    beginOldeSettingsActivity('Sending…')
    try {
      const response = await fetch('/api/feedback', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ note }),
      })
      const data = await response.json().catch(() => ({}))
      if (!response.ok) {
        failOldeSettingsActivity(data.error || 'Could not send')
        return
      }
      setFeedbackNote('')
      setFeedbackSent(true)
      completeOldeSettingsActivity('Sent')
    } finally {
      setFeedbackBusy(false)
    }
  }

  async function finish() {
    if (saving) return
    if (isSource) {
      setOpen(false)
      return
    }
    setSaving(true)
    setNotice('')
    beginOldeSettingsActivity('Saving…')
    try {
      const bioOk = await saveBioFields()
      const loginOk = await saveLoginFields()
      if (bioOk && loginOk) {
        completeOldeSettingsActivity('Saved')
        if (inline) setNotice('Saved.')
        else setOpen(false)
        if (loginHandle !== handle) {
          if (onRenamed) onRenamed(loginHandle)
          else router.push(oldeProfilePath(loginHandle))
        }
      }
    } finally {
      setSaving(false)
    }
  }

  const openSettings = () => {
    const colors = resolveOldeHighlight({
      highlightBg: initialHighlightBg,
      highlightInk: initialHighlightInk,
    })
    setHighlight(colors)
    setHighlightPartKey('bg')
    setHighlightDirty(false)
    setSimThemes(initialSimThemes)
    setSelectedSimId(BINARY_ALL_SIMS[0].id)
    setSimThemePart('bg')
    setDirtySimThemes([])
    setTab(defaultTab)
    setOpen(true)
  }
  // Member Settings also opens from anywhere on the page (the shelf's
  // "Edit profile"), not only from its own trigger.
  const openSettingsRef = useRef(openSettings)
  openSettingsRef.current = openSettings
  useEffect(() => {
    if (isSource) return
    const onRequest = () => openSettingsRef.current()
    window.addEventListener(OLDE_SETTINGS_EVENT, onRequest)
    return () => window.removeEventListener(OLDE_SETTINGS_EVENT, onRequest)
  }, [isSource])

  const foot = (
            <div className="sand-modal-actions olde-settings-foot">
              {inline ? (
                <span className="olde-settings-notice" role="status">{notice}</span>
              ) : (
                <button type="button" className="sand-modal-btn quiet" onClick={() => setOpen(false)}>
                  cancel
                </button>
              )}
              <button
                type="button"
                className="sand-modal-btn primary"
                disabled={saving}
                onClick={() => void finish()}
              >
                {saving ? 'Saving…' : inline ? 'Save' : 'Done'}
              </button>
            </div>
  )

  const fill = (
          <div className="olde-window-fill">
            {!inline && (
            <div className="olde-settings-head">
              <div className="olde-settings-tabs" role="tablist">
                {tabs.map(name => (
                  <button
                    key={name}
                    type="button"
                    role="tab"
                    aria-selected={tab === name}
                    className={`olde-settings-tab${tab === name ? ' is-on' : ''}`}
                    onClick={() => setTab(name)}
                  >
                    {settingsTabLabel(name)}
                  </button>
                ))}
              </div>
            </div>
            )}

            <div className="olde-settings-body">
              {shows('account') && isSource && (
                <div className="olde-settings-pane">
                  {paneTitle('account')}
                  <label className="sand-modal-field">
                    <span>Name</span>
                    <input
                      type="text"
                      className="sand-modal-input"
                      value={initialName}
                      readOnly
                    />
                  </label>
                  <p className="olde-settings-hint">
                    Any member can change this source&apos;s avatars and banners.
                    The name is the one the library already knows.
                  </p>
                </div>
              )}

              {shows('account') && !isSource && (
                <div className="olde-settings-pane">
                  {paneTitle('account')}
                  <label className="sand-modal-field">
                    <span>Name</span>
                    <input
                      type="text"
                      className="sand-modal-input"
                      value={displayName}
                      maxLength={80}
                      placeholder="Your name"
                      onChange={event => {
                        setDisplayName(event.target.value)
                        setBioDirty(true)
                      }}
                    />
                  </label>
                  <label className="sand-modal-field">
                    <span>Username</span>
                    <input
                      type="text"
                      className="sand-modal-input"
                      value={loginHandle}
                      maxLength={32}
                      onChange={event => {
                        setLoginHandle(cleanHandleInput(event.target.value))
                        setLoginDirty(true)
                      }}
                    />
                  </label>
                  <label className="sand-modal-field">
                    <span>Email</span>
                    <input
                      type="email"
                      className="sand-modal-input"
                      value={loginEmail}
                      placeholder="you@example.com"
                      onChange={event => {
                        setLoginEmail(event.target.value)
                        setLoginDirty(true)
                      }}
                    />
                  </label>
                  <label className="sand-modal-field">
                    <span>Description</span>
                    <textarea
                      className="sand-modal-input olde-settings-bio"
                      value={description}
                      rows={3}
                      maxLength={480}
                      placeholder="A line about you"
                      onChange={event => {
                        setDescription(event.target.value)
                        setBioDirty(true)
                      }}
                    />
                  </label>
                  <label className="sand-modal-field">
                    <span>Link</span>
                    <input
                      type="text"
                      className="sand-modal-input"
                      value={website}
                      maxLength={240}
                      placeholder="yoursite.com"
                      onChange={event => {
                        setWebsite(event.target.value)
                        setBioDirty(true)
                      }}
                    />
                  </label>
                  <label className="sand-modal-field">
                    <span>Location</span>
                    <input
                      type="text"
                      className="sand-modal-input"
                      value={location}
                      maxLength={120}
                      placeholder="City, country"
                      onChange={event => {
                        setLocation(event.target.value)
                        setBioDirty(true)
                      }}
                    />
                  </label>
                  {inline && foot}
                </div>
              )}

              {shows('invites') && (
                <div className="olde-settings-pane">
                  {paneTitle('invites')}
                  {inviteCredits === null ? (
                    <span className="olde-settings-hint">Loading…</span>
                  ) : (
                    <>
                      <p className="olde-settings-hint">
                        {inviteCredits === 0
                          ? 'No invitations at this time.'
                          : inviteCredits === 1
                            ? 'You have 1 invitation to give.'
                            : `You have ${inviteCredits} invitations to give.`}
                      </p>

                      <div className={`olde-invite-desk${inviteCredits === 0 ? ' is-locked' : ''}`}>
                        <div className="olde-invite-desk-head">
                          <span className="olde-invite-desk-title">New invitation</span>
                          <span className="olde-invite-desk-count">
                            {inviteCredits === 1 ? '1 remaining' : `${inviteCredits} remaining`}
                          </span>
                        </div>
                        <label className="sand-modal-field">
                          <span>To</span>
                          <input
                            type="email"
                            className="sand-modal-input"
                            value={inviteEmail}
                            placeholder="friend@example.com"
                            disabled={inviteCredits === 0}
                            onChange={event => setInviteEmail(event.target.value)}
                            onKeyDown={event => {
                              if (event.key === 'Enter') void sendInvite()
                            }}
                          />
                        </label>
                        <label className="sand-modal-field">
                          <span>Note</span>
                          <textarea
                            className="sand-modal-input olde-settings-bio"
                            value={inviteNote}
                            rows={3}
                            maxLength={280}
                            placeholder="A word from you"
                            disabled={inviteCredits === 0}
                            onChange={event => setInviteNote(event.target.value)}
                          />
                        </label>
                        <label className="sand-modal-field">
                          <span>Share link</span>
                          <span className="olde-invite-link-row">
                            <input
                              type="text"
                              className="sand-modal-input"
                              readOnly
                              value={shareUrl}
                              placeholder="Copy to create a link"
                            aria-label="Share link"
                            />
                            <button
                              type="button"
                              className="olde-invite-copy"
                              disabled={inviteBusy}
                              onClick={() => void copyInviteShare()}
                            >
                              {inviteCopied ? 'Copied' : 'Copy'}
                            </button>
                          </span>
                        </label>
                        <span className="olde-settings-actions">
                          <button
                            type="button"
                            className="olde-action"
                            disabled={inviteBusy || inviteCredits === 0}
                            onClick={() => void sendInvite()}
                          >
                            {inviteBusy ? 'Sending…' : 'Send invitation'}
                          </button>
                        </span>
                      </div>

                      {inviteSent && <p className="olde-settings-hint">{inviteSent}</p>}

                      <div className="olde-invite-ledger">
                        <span className="olde-settings-label">Sent</span>
                        {sentInvites.length > 0 ? (
                          <ul>
                            {sentInvites.map(invite => (
                              <li key={invite.id}>
                                <span className="olde-invite-ledger-email">
                                  {invite.email || 'share link'}
                                </span>
                                <span className="olde-invite-ledger-status">
                                  {invite.status === 'accepted'
                                    ? invite.acceptedHandle
                                      ? `joined as @${invite.acceptedHandle}`
                                      : 'joined'
                                    : invite.status}
                                </span>
                              </li>
                            ))}
                          </ul>
                        ) : (
                          <p className="olde-settings-hint">None sent yet.</p>
                        )}
                      </div>
                    </>
                  )}
                </div>
              )}

              {shows('avatars') && (
                <div className="olde-settings-pane">
                  {paneTitle('avatars')}
                  <button
                    type="button"
                    className="olde-settings-add"
                    disabled={Boolean(avatarBusy)}
                    onClick={() => pickAvatar()}
                  >
                    {avatarBusy === 'add' ? 'Working…' : plainCopy ? 'Upload a picture' : 'Add avatar'}
                  </button>
                  {plainCopy ? (
                    <p className="olde-settings-hint">
                      {avatars.length === 0
                        ? 'This is the picture next to your name. You have not uploaded one yet.'
                        : avatars.length === 1
                          ? 'This is the picture next to your name. Drag inside it to reposition, and use the slider to zoom.'
                          : 'The one marked Current is next to your name. Press Use to switch. Drag inside a picture to reposition it, and use the slider to zoom.'}
                    </p>
                  ) : (
                  <p className="olde-settings-hint">
                    Drag a tile to reorder — the first face is current. Drag the
                    picture to set its crop; the slider zooms.
                  </p>
                  )}
                  <div className="olde-avatar-shelf">
                    {avatars.map((url, index) => {
                      const crop = cropOf('avatar', url)
                      return (
                        <div
                          key={url}
                          className={shelfTileClass('avatar', url, index, avatarUrl)}
                          draggable={avatars.length > 1 && !avatarBusy}
                          onDragStart={event => beginShelfDrag('avatar', url, event)}
                          onDragOver={event => overShelf('avatar', index, event, 'y')}
                          onDrop={event => dropShelf('avatar', index, event, 'y')}
                          onDragEnd={endShelfDrag}
                        >
                          <div className="olde-avatar-crop-slot">
                          <div
                            className={`olde-avatar-crop${isSource ? ' is-lozenge' : ''}${cropDragUrl === url ? ' is-dragging' : ''}`}
                            onPointerDown={event => beginCropDrag('avatar', url, event)}
                            onPointerMove={moveCropDrag}
                            onPointerUp={endCropDrag}
                            onPointerCancel={endCropDrag}
                          >
                            {/* eslint-disable-next-line @next/next/no-img-element */}
                            <img
                              src={url}
                              alt=""
                              draggable={false}
                              style={oldeAvatarCropVars(crop)}
                            />
                          </div>
                            <OldePicRemove
                              label="Remove avatar"
                              disabled={Boolean(avatarBusy)}
                              onClick={() => void removeAvatar(url)}
                            />
                          </div>
                          <div className="olde-avatar-tile-meta">
                            <span className="olde-settings-actions">
                              {url === avatarUrl ? (
                                <span className="olde-banner-current">Current</span>
                              ) : (
                                <button
                                  type="button"
                                  className="olde-action"
                                  disabled={Boolean(avatarBusy)}
                                  onClick={() => void useAvatar(url)}
                                >
                                  {avatarBusy === url ? 'Working…' : 'Use'}
                                </button>
                              )}
                            </span>
                            <label className="olde-banner-zoom">
                              <span>Zoom</span>
                              <input
                                type="range"
                                min={1}
                                max={OLDE_BANNER_ZOOM_MAX}
                                step={0.01}
                                value={crop.zoom}
                                onChange={event =>
                                  setCropZoom('avatar', url, Number(event.target.value))
                                }
                                aria-label="Avatar zoom"
                              />
                            </label>
                          </div>
                        </div>
                      )
                    })}
                    {!avatars.length && !plainCopy && (
                      <span className="olde-settings-hint">
                        No avatars yet — without one you keep the house face.
                      </span>
                    )}
                  </div>
                </div>
              )}

              {shows('background') && (
                <div className="olde-settings-pane">
                  {paneTitle('background')}
                  <button
                    type="button"
                    className="olde-settings-add"
                    disabled={imageBusy}
                    onClick={() => pickWallpaper()}
                  >
                    {imageBusy ? 'Working…' : 'Add picture'}
                  </button>
                  <p className="olde-settings-hint">
                    Black, Check, and House stay on the shelf. Flush fills the
                    page, Tile repeats, Fit shows the whole picture. Drag a
                    picture to set the crop — Zoom is gone.
                  </p>
                  <div className="olde-banner-shelf">
                    {OLDE_WALL_STOCK.map(stock => {
                      const current = wallpaper.url === stock.id
                      return (
                        <div
                          key={stock.id}
                          className={`olde-banner-tile${current ? ' is-current' : ''}`}
                        >
                          <div
                            className={`olde-banner-crop olde-wall-crop${
                              current && cropDragUrl === stock.id ? ' is-dragging' : ''
                            }`}
                            onPointerDown={current ? beginWallpaperCrop : undefined}
                            onPointerMove={current ? moveCropDrag : undefined}
                            onPointerUp={current ? endCropDrag : undefined}
                            onPointerCancel={current ? endCropDrag : undefined}
                          >
                            <OldeWallFace
                              url={stock.id}
                              crop={current ? wallpaper.crop : OLDE_BANNER_CROP_DEFAULT}
                              fit={current ? wallpaper.fit : undefined}
                            />
                          </div>
                          <div className="olde-banner-tile-meta">
                            <span className="olde-settings-actions">
                              <span className="olde-wall-name">{stock.label}</span>
                              {current ? (
                                <span className="olde-banner-current">Current</span>
                              ) : (
                                <button
                                  type="button"
                                  className="olde-action"
                                  disabled={Boolean(wallBusy)}
                                  onClick={() => void useWallpaper(stock.id)}
                                >
                                  {wallBusy === stock.id ? 'Working…' : 'Use'}
                                </button>
                              )}
                            </span>
                            {current && oldeWallNeedsFit(stock.id) && (
                              <OldeWallFitControls
                                fit={wallpaper.fit}
                                zoom={wallpaper.crop.zoom}
                                onFit={setWallpaperFit}
                                onZoom={setWallpaperZoom}
                              />
                            )}
                          </div>
                        </div>
                      )
                    })}
                    {[...new Set([
                      ...banners.filter(url => !isOldeWallStock(url)),
                      ...(oldeWallKind(wallpaper.url) === 'image' && !isOldeWallStock(wallpaper.url)
                        ? [wallpaper.url]
                        : []),
                    ])].map(url => {
                      const current = wallpaper.url === url
                      return (
                        <div
                          key={url}
                          className={`olde-banner-tile${current ? ' is-current' : ''}`}
                        >
                          <div
                            className={`olde-banner-crop olde-wall-crop${
                              current && cropDragUrl === url ? ' is-dragging' : ''
                            }`}
                            onPointerDown={current ? beginWallpaperCrop : undefined}
                            onPointerMove={current ? moveCropDrag : undefined}
                            onPointerUp={current ? endCropDrag : undefined}
                            onPointerCancel={current ? endCropDrag : undefined}
                          >
                            <OldeWallFace
                              url={url}
                              crop={current ? wallpaper.crop : (crops[url] ?? OLDE_BANNER_CROP_DEFAULT)}
                              fit={current ? wallpaper.fit : 'flush'}
                            />
                          </div>
                          <div className="olde-banner-tile-meta">
                            <span className="olde-settings-actions">
                              {current ? (
                                <span className="olde-banner-current">Current</span>
                              ) : (
                                <button
                                  type="button"
                                  className="olde-action"
                                  disabled={Boolean(wallBusy)}
                                  onClick={() => void useWallpaper(url)}
                                >
                                  {wallBusy === url ? 'Working…' : 'Use'}
                                </button>
                              )}
                            </span>
                            {current && (
                              <OldeWallFitControls
                                fit={wallpaper.fit}
                                zoom={wallpaper.crop.zoom}
                                onFit={setWallpaperFit}
                                onZoom={setWallpaperZoom}
                              />
                            )}
                          </div>
                        </div>
                      )
                    })}
                  </div>
                </div>
              )}

              {shows('banners') && (
                <div className="olde-settings-pane">
                  {paneTitle('banners')}
                  <button
                    type="button"
                    className="olde-settings-add"
                    disabled={imageBusy}
                    onClick={() => pickBanner()}
                  >
                    {imageBusy ? 'Working…' : plainCopy ? 'Upload a picture' : 'Add banner'}
                  </button>
                  {plainCopy ? (
                    <p className="olde-settings-hint">
                      {banners.length === 0
                        ? 'This is the wide picture across the top of your profile. You have not uploaded one yet. Wide pictures work best, about three times as wide as tall.'
                        : banners.length === 1
                          ? 'This is the wide picture across the top of your profile. Drag inside it to reposition, and use the slider to zoom.'
                          : 'The one marked Current is across the top of your profile. Press Use to switch. Drag inside a picture to reposition it, and use the slider to zoom.'}
                    </p>
                  ) : (
                  <p className="olde-settings-hint">
                    Drag a tile to reorder — the first banner is current. Drag the
                    picture to set its crop; the slider zooms.
                  </p>
                  )}
                  <div className="olde-banner-shelf">
                    {banners.map((url, index) => {
                      const crop = cropOf('banner', url)
                      return (
                        <div
                          key={url}
                          className={shelfTileClass('banner', url, index, bannerUrl)}
                          draggable={banners.length > 1 && !bannerBusy}
                          onDragStart={event => beginShelfDrag('banner', url, event)}
                          onDragOver={event => overShelf('banner', index, event, 'y')}
                          onDrop={event => dropShelf('banner', index, event, 'y')}
                          onDragEnd={endShelfDrag}
                        >
                          <div
                            className={`olde-banner-crop${cropDragUrl === url ? ' is-dragging' : ''}`}
                            onPointerDown={event => beginCropDrag('banner', url, event)}
                            onPointerMove={moveCropDrag}
                            onPointerUp={endCropDrag}
                            onPointerCancel={endCropDrag}
                          >
                            {/* eslint-disable-next-line @next/next/no-img-element */}
                            <img
                              src={url}
                              alt=""
                              draggable={false}
                              style={oldeBannerCropVars(crop)}
                            />
                            <OldePicRemove
                              label="Remove banner"
                              disabled={Boolean(bannerBusy)}
                              onClick={() => void removeBanner(url)}
                            />
                          </div>
                          <div className="olde-banner-tile-meta">
                            <span className="olde-settings-actions">
                              {url === bannerUrl ? (
                                <span className="olde-banner-current">Current</span>
                              ) : (
                                <button
                                  type="button"
                                  className="olde-action"
                                  disabled={Boolean(bannerBusy)}
                                  onClick={() => void useBanner(url)}
                                >
                                  {bannerBusy === url ? 'Working…' : 'Use'}
                                </button>
                              )}
                            </span>
                            <label className="olde-banner-zoom">
                              <span>Zoom</span>
                              <input
                                type="range"
                                min={1}
                                max={OLDE_BANNER_ZOOM_MAX}
                                step={0.01}
                                value={crop.zoom}
                                onChange={event =>
                                  setCropZoom('banner', url, Number(event.target.value))
                                }
                                aria-label="Banner zoom"
                              />
                            </label>
                          </div>
                        </div>
                      )
                    })}
                    {!banners.length && !plainCopy && (
                      <span className="olde-settings-hint">
                        No banners yet — without one you keep the house painting. 3:1 crops best.
                      </span>
                    )}
                  </div>
                </div>
              )}

              {shows('highlight') && (
                <div className="olde-settings-pane olde-settings-pane-highlight">
                  {paneTitle('highlight')}
                  <div className="olde-settings-mark-stage">
                    <blockquote
                      className="olde-quote-text olde-settings-mark-preview"
                      style={oldeHighlightVars(highlight)}
                    >
                      <span className="olde-quote-marklight">
                        <span className="olde-quote-mark-text">
                          In every work of genius we recognize our own rejected thoughts;
                          they come back to us with a certain alienated majesty. Great works
                          of art have no more affecting lesson for us than this.
                        </span>
                      </span>
                    </blockquote>
                    <p className="olde-settings-mark-credit">Ralph Waldo Emerson, Self-Reliance</p>
                  </div>
                  {/* Picker fills the left column; the right column stacks
                      the two color slots, the hex, and reset. */}
                  <div className="olde-settings-color-grid">
                    <HexColorPicker
                      className="olde-settings-picker"
                      color={highlight[highlightPart]}
                      onChange={hex => setHighlightPart(highlightPart, hex)}
                    />
                    <div className="olde-settings-color-side">
                      <div className="olde-settings-pick-row" role="tablist" aria-label="Color to edit">
                        <button
                          type="button"
                          role="tab"
                          aria-selected={highlightPart === 'bg'}
                          className={`olde-settings-pick${highlightPart === 'bg' ? ' is-on' : ''}`}
                          onClick={() => setHighlightPartKey('bg')}
                        >
                          <span
                            className="olde-settings-pick-chip"
                            style={{ background: highlight.bg }}
                            aria-hidden
                          />
                          Highlight
                        </button>
                        <button
                          type="button"
                          role="tab"
                          aria-selected={highlightPart === 'ink'}
                          className={`olde-settings-pick${highlightPart === 'ink' ? ' is-on' : ''}`}
                          onClick={() => setHighlightPartKey('ink')}
                        >
                          <span
                            className="olde-settings-pick-chip"
                            style={{ background: highlight.ink }}
                            aria-hidden
                          />
                          Text
                        </button>
                      </div>
                      <label className="olde-settings-hex">
                        <span>Hex</span>
                        <HexColorInput
                          color={highlight[highlightPart]}
                          prefixed
                          onChange={hex => setHighlightPart(highlightPart, hex)}
                          aria-label={highlightPart === 'bg' ? 'Highlight hex' : 'Text hex'}
                        />
                      </label>
                      <button
                        type="button"
                        className="olde-action olde-settings-color-reset"
                        onClick={() => paintHighlight(defaultOldeHighlight())}
                      >
                        Reset to default
                      </button>
                    </div>
                  </div>
                  {binaryAdmin ? (
                    <section className="olde-settings-sim-theme" aria-label="Binary Sim card colors">
                      <div className="olde-settings-sim-theme-head">
                        <span className="olde-settings-label">Binary Sims</span>
                        <span className="olde-settings-hint">Admin only</span>
                      </div>
                      <div className="olde-settings-sim-picker" role="tablist" aria-label="Sim to edit">
                        {BINARY_ALL_SIMS.map(sim => {
                          const id = sim.id as BinarySimId
                          const photo = simWalls[id] ?? houseSimWalls[id]
                          const crop = photo
                            ? (wallCrops[photo] ?? houseAspectCrops[photo] ?? clampOldeBannerCrop(null))
                            : null
                          const theme = binarySimTheme(sim, simThemes)
                          return (
                            <button
                              key={id}
                              type="button"
                              role="tab"
                              aria-selected={selectedSimId === id}
                              className={`olde-settings-sim-choice${selectedSimId === id ? ' is-on' : ''}`}
                              title={sim.label}
                              onClick={() => {
                                setSelectedSimId(id)
                                setSimThemePart('bg')
                              }}
                            >
                              <span
                                className="olde-settings-sim-face"
                                style={{
                                  background: theme.bg,
                                  color: theme.ink,
                                  ...(crop ? oldeAvatarCropVars(crop) : {}),
                                }}
                                aria-hidden
                              >
                                {photo ? (
                                  // eslint-disable-next-line @next/next/no-img-element
                                  <img src={photo} alt="" />
                                ) : (
                                  sim.label.slice(0, 1)
                                )}
                              </span>
                              <span>{sim.label}</span>
                            </button>
                          )
                        })}
                      </div>
                      <blockquote
                        className="olde-settings-sim-preview"
                        style={oldeHighlightVars(selectedSimTheme)}
                      >
                        <span className="olde-quote-marklight">
                          <span className="olde-quote-mark-text">
                            {selectedSim.label} found this for the Binary library.
                          </span>
                        </span>
                      </blockquote>
                      <div className="olde-settings-color-grid">
                        <HexColorPicker
                          className="olde-settings-picker"
                          color={selectedSimTheme[simThemePart]}
                          onChange={hex => paintSimTheme(simThemePart, hex)}
                        />
                        <div className="olde-settings-color-side">
                          <div className="olde-settings-pick-row" role="tablist" aria-label="Sim color to edit">
                            <button
                              type="button"
                              role="tab"
                              aria-selected={simThemePart === 'bg'}
                              className={`olde-settings-pick${simThemePart === 'bg' ? ' is-on' : ''}`}
                              onClick={() => setSimThemePart('bg')}
                            >
                              <span
                                className="olde-settings-pick-chip"
                                style={{ background: selectedSimTheme.bg }}
                                aria-hidden
                              />
                              Card
                            </button>
                            <button
                              type="button"
                              role="tab"
                              aria-selected={simThemePart === 'ink'}
                              className={`olde-settings-pick${simThemePart === 'ink' ? ' is-on' : ''}`}
                              onClick={() => setSimThemePart('ink')}
                            >
                              <span
                                className="olde-settings-pick-chip"
                                style={{ background: selectedSimTheme.ink }}
                                aria-hidden
                              />
                              Text
                            </button>
                          </div>
                          <label className="olde-settings-hex">
                            <span>Hex</span>
                            <HexColorInput
                              color={selectedSimTheme[simThemePart]}
                              prefixed
                              onChange={hex => paintSimTheme(simThemePart, hex)}
                              aria-label={`${selectedSim.label} ${simThemePart === 'bg' ? 'card' : 'text'} hex`}
                            />
                          </label>
                          <span className="olde-settings-sim-actions">
                            <button
                              type="button"
                              className="olde-action"
                              onClick={() => {
                                setSimThemes(current => ({
                                  ...current,
                                  [selectedSimId]: { bg: selectedSim.bg, ink: selectedSim.ink },
                                }))
                                setDirtySimThemes(current =>
                                  current.includes(selectedSimId)
                                    ? current
                                    : [...current, selectedSimId],
                                )
                              }}
                            >
                              Reset
                            </button>
                            <button
                              type="button"
                              className="olde-btn"
                              disabled={!dirtySimThemes.includes(selectedSimId) || simThemeBusy}
                              onClick={() => void saveSimTheme()}
                            >
                              {simThemeBusy ? 'Saving…' : 'Save Sim'}
                            </button>
                          </span>
                        </div>
                      </div>
                    </section>
                  ) : null}
                </div>
              )}

              {shows('folders') && (
                <div className="olde-settings-pane">
                  {paneTitle('folders')}
                  <p className="olde-settings-hint">
                    {siteTypes
                      ? 'Aesthetics / Mind / Soul pictures are the type avatars on Wvrld and in the feed. Sim pictures are the house avatars on Binary. Drag to crop; the slider zooms. Clear a type or sim to go back to the mark. Type folders below are yours. Uncheck Show to hide a type folder.'
                      : 'Aesthetics / Mind / Soul, Sims, and the type folders take pictures the same way. Drag to crop; the slider zooms. If you don\u2019t set your own, you get the Wvrld house pictures. Clear a type or sim to go back to the house. Uncheck Show to hide a type folder.'}
                  </p>
                  <input
                    ref={folderFileRef}
                    type="file"
                    accept="image/*"
                    hidden
                    onChange={event => {
                      const file = event.target.files?.[0]
                      const id = folderSlotRef.current
                      event.target.value = ''
                      if (file && id) void uploadFolderWall(file, id)
                    }}
                  />
                  <div className="olde-folder-shelf">
                    {OLDE_ASPECTS.map(aspect => {
                      const custom = aspectWalls[aspect.id]
                      const fallback = houseAspectWalls[aspect.id]
                      const photo = custom ?? fallback
                      const live = Boolean(custom)
                      const library = folderLibrary[aspect.id] ?? (custom ? [custom] : [])
                      const extras = library.filter(url => url !== custom)
                      const crop = custom
                        ? cropOf('folder', custom)
                        : fallback
                          ? (houseAspectCrops[fallback] ?? clampOldeBannerCrop(null))
                          : clampOldeBannerCrop(null)
                      return (
                        <div key={aspect.id} className="olde-folder-tile">
                          <div
                            className={`olde-folder-crop${
                              live && cropDragUrl === custom ? ' is-dragging' : ''
                            }${live ? ' is-live' : ''}`}
                            onPointerDown={
                              custom
                                ? event => beginCropDrag('folder', custom, event, aspect.id)
                                : undefined
                            }
                            onPointerMove={custom ? moveCropDrag : undefined}
                            onPointerUp={custom ? endCropDrag : undefined}
                            onPointerCancel={custom ? endCropDrag : undefined}
                          >
                            <OldeAspectMark
                              aspect={aspect}
                              src={photo ?? null}
                              crop={photo ? crop : null}
                            />
                            {photo ? (
                              // eslint-disable-next-line @next/next/no-img-element
                              <img src={photo} alt="" className="olde-folder-crop-probe" />
                            ) : null}
                            {custom ? (
                              <OldePicRemove
                                label="Remove picture"
                                disabled={folderBusy === aspect.id}
                                onClick={() => void removeFolderWall(aspect.id, custom)}
                              />
                            ) : null}
                          </div>
                          <div className="olde-folder-tile-meta">
                            <span className="olde-folder-tile-head">
                              <span className="olde-folder-tile-name">{aspect.label}</span>
                            </span>
                            {live && custom && (
                              <label className="olde-banner-zoom">
                                <span>Zoom</span>
                                <input
                                  type="range"
                                  min={1}
                                  max={OLDE_BANNER_ZOOM_MAX}
                                  step={0.01}
                                  value={crop.zoom}
                                  onChange={event =>
                                    setCropZoom(
                                      'folder',
                                      custom,
                                      Number(event.target.value),
                                      aspect.id,
                                    )
                                  }
                                  aria-label={`${aspect.label} picture zoom`}
                                />
                              </label>
                            )}
                            <span className="olde-settings-actions">
                              <button
                                type="button"
                                disabled={folderBusy === aspect.id}
                                onClick={() => pickFolderWall(aspect.id)}
                              >
                                {folderBusy === aspect.id ? '…' : custom ? 'Add picture' : 'Set'}
                              </button>
                              {custom ? (
                                <button
                                  type="button"
                                  disabled={folderBusy === aspect.id}
                                  onClick={() => void clearFolderWall(aspect.id)}
                                >
                                  Clear
                                </button>
                              ) : null}
                            </span>
                            {extras.length > 0 && (
                              <div className="olde-folder-wall-thumbs">
                                {extras.map(url => (
                                  <span key={url} className="olde-folder-thumb">
                                    <span className="olde-folder-thumb-pic">
                                      {/* eslint-disable-next-line @next/next/no-img-element */}
                                      <img src={url} alt="" />
                                      <OldePicRemove
                                        label="Remove picture"
                                        disabled={folderBusy === aspect.id}
                                        onClick={() => void removeFolderWall(aspect.id, url)}
                                      />
                                    </span>
                                    <span className="olde-settings-actions">
                                      <button
                                        type="button"
                                        disabled={folderBusy === aspect.id}
                                        onClick={() => void useFolderWall(aspect.id, url)}
                                      >
                                        Use
                                      </button>
                                    </span>
                                  </span>
                                ))}
                              </div>
                            )}
                          </div>
                        </div>
                      )
                    })}
                    {BINARY_ALL_SIMS.map(sim => {
                      const id = sim.id as OldeSimWallId
                      const theme = binarySimTheme(sim, simThemes)
                      const custom = simWalls[id]
                      const fallback = houseSimWalls[id]
                      const photo = custom ?? fallback
                      const live = Boolean(custom)
                      const library = folderLibrary[id] ?? (custom ? [custom] : [])
                      const extras = library.filter(url => url !== custom)
                      const crop = custom
                        ? cropOf('folder', custom)
                        : fallback
                          ? (houseAspectCrops[fallback] ?? clampOldeBannerCrop(null))
                          : clampOldeBannerCrop(null)
                      return (
                        <div key={id} className="olde-folder-tile">
                          <div
                            className={`olde-folder-crop${
                              live && cropDragUrl === custom ? ' is-dragging' : ''
                            }${live ? ' is-live' : ''}`}
                            onPointerDown={
                              custom
                                ? event => beginCropDrag('folder', custom, event, id)
                                : undefined
                            }
                            onPointerMove={custom ? moveCropDrag : undefined}
                            onPointerUp={custom ? endCropDrag : undefined}
                            onPointerCancel={custom ? endCropDrag : undefined}
                          >
                            <span
                              className="olde-sim-orb"
                              style={{
                                background: theme.bg,
                                color: theme.ink,
                                ...(photo ? oldeAvatarCropVars(crop) : {}),
                              }}
                            >
                              {photo ? (
                                // eslint-disable-next-line @next/next/no-img-element
                                <img src={photo} alt="" />
                              ) : (
                                sim.label.slice(0, 1)
                              )}
                            </span>
                            {photo ? (
                              // eslint-disable-next-line @next/next/no-img-element
                              <img src={photo} alt="" className="olde-folder-crop-probe" />
                            ) : null}
                            {custom ? (
                              <OldePicRemove
                                label="Remove picture"
                                disabled={folderBusy === id}
                                onClick={() => void removeFolderWall(id, custom)}
                              />
                            ) : null}
                          </div>
                          <div className="olde-folder-tile-meta">
                            <span className="olde-folder-tile-head">
                              <span className="olde-folder-tile-name">{sim.label}</span>
                            </span>
                            {live && custom && (
                              <label className="olde-banner-zoom">
                                <span>Zoom</span>
                                <input
                                  type="range"
                                  min={1}
                                  max={OLDE_BANNER_ZOOM_MAX}
                                  step={0.01}
                                  value={crop.zoom}
                                  onChange={event =>
                                    setCropZoom(
                                      'folder',
                                      custom,
                                      Number(event.target.value),
                                      id,
                                    )
                                  }
                                  aria-label={`${sim.label} picture zoom`}
                                />
                              </label>
                            )}
                            <span className="olde-settings-actions">
                              <button
                                type="button"
                                disabled={folderBusy === id}
                                onClick={() => pickFolderWall(id)}
                              >
                                {folderBusy === id ? '…' : custom ? 'Add picture' : 'Set'}
                              </button>
                              {custom ? (
                                <button
                                  type="button"
                                  disabled={folderBusy === id}
                                  onClick={() => void clearFolderWall(id)}
                                >
                                  Clear
                                </button>
                              ) : null}
                            </span>
                            {extras.length > 0 && (
                              <div className="olde-folder-wall-thumbs">
                                {extras.map(url => (
                                  <span key={url} className="olde-folder-thumb">
                                    <span className="olde-folder-thumb-pic">
                                      {/* eslint-disable-next-line @next/next/no-img-element */}
                                      <img src={url} alt="" />
                                      <OldePicRemove
                                        label="Remove picture"
                                        disabled={folderBusy === id}
                                        onClick={() => void removeFolderWall(id, url)}
                                      />
                                    </span>
                                    <span className="olde-settings-actions">
                                      <button
                                        type="button"
                                        disabled={folderBusy === id}
                                        onClick={() => void useFolderWall(id, url)}
                                      >
                                        Use
                                      </button>
                                    </span>
                                  </span>
                                ))}
                              </div>
                            )}
                          </div>
                        </div>
                      )
                    })}
                    {OLDE_FOLDER_SLOTS.map(slot => {
                      const custom = walls[slot.id]
                      const wallpaper = custom
                      const shown = slot.id === 'all' || !hiddenFolders.includes(slot.id)
                      const library = folderLibrary[slot.id] ?? (custom ? [custom] : [])
                      const extras = library.filter(url => url !== custom)
                      const crop = custom ? cropOf('folder', custom) : clampOldeBannerCrop(null)
                      return (
                        <div
                          key={slot.id}
                          className={`olde-folder-tile${shown ? '' : ' is-hidden'}`}
                        >
                          <div
                            className={`olde-folder-crop${
                              custom && cropDragUrl === custom ? ' is-dragging' : ''
                            }${custom ? ' is-live' : ''}`}
                            onPointerDown={
                              custom
                                ? event => beginCropDrag('folder', custom, event, slot.id)
                                : undefined
                            }
                            onPointerMove={custom ? moveCropDrag : undefined}
                            onPointerUp={custom ? endCropDrag : undefined}
                            onPointerCancel={custom ? endCropDrag : undefined}
                          >
                            <OldeTabFolder
                              id={`settings-${slot.id}`}
                              brand={slot.brand}
                              glyph={slot.id}
                              icon={slot.icon}
                              art={!custom ? OLDE_DEFAULT_FOLDER_ART[slot.id] : undefined}
                              stamp={slot.id === 'chat' && !custom}
                              wallpaper={wallpaper}
                              crop={custom ? crop : undefined}
                              outline={slot.outline}
                              tilt={false}
                            />
                              {custom ? (
                                /* eslint-disable-next-line @next/next/no-img-element */
                                <img src={custom} alt="" className="olde-folder-crop-probe" />
                              ) : null}
                              {custom ? (
                                <OldePicRemove
                                  label="Remove wallpaper"
                                  disabled={folderBusy === slot.id}
                                  onClick={() => void removeFolderWall(slot.id, custom)}
                                />
                              ) : null}
                          </div>
                          <div className="olde-folder-tile-meta">
                            <span className="olde-folder-tile-head">
                              <span className="olde-folder-tile-name">{slot.label}</span>
                              {slot.id !== 'all' && (
                                <label className="olde-folder-tile-show">
                                  <input
                                    type="checkbox"
                                    checked={shown}
                                    disabled={folderBusy === slot.id}
                                    onChange={event =>
                                      void toggleFolderShown(slot.id, event.target.checked)
                                    }
                                  />
                                  Show
                                </label>
                              )}
                            </span>
                            {custom && (
                              <label className="olde-banner-zoom">
                                <span>Zoom</span>
                                <input
                                  type="range"
                                  min={1}
                                  max={OLDE_BANNER_ZOOM_MAX}
                                  step={0.01}
                                  value={crop.zoom}
                                  onChange={event =>
                                    setCropZoom(
                                      'folder',
                                      custom,
                                      Number(event.target.value),
                                      slot.id,
                                    )
                                  }
                                  aria-label={`${slot.label} wallpaper zoom`}
                                />
                              </label>
                            )}
                            <span className="olde-settings-actions">
                              <button
                                type="button"
                                disabled={folderBusy === slot.id}
                                onClick={() => pickFolderWall(slot.id)}
                              >
                                {folderBusy === slot.id ? '…' : custom ? 'Add wallpaper' : 'Set'}
                              </button>
                              {custom ? (
                                <button
                                  type="button"
                                  disabled={folderBusy === slot.id}
                                  onClick={() => void clearFolderWall(slot.id)}
                                >
                                  Clear
                                </button>
                              ) : null}
                            </span>
                            {extras.length > 0 && (
                              <div className="olde-folder-wall-thumbs">
                                {extras.map(url => (
                                  <span key={url} className="olde-folder-thumb">
                                    <span className="olde-folder-thumb-pic">
                                      {/* eslint-disable-next-line @next/next/no-img-element */}
                                      <img src={url} alt="" />
                                      <OldePicRemove
                                        label="Remove wallpaper"
                                        disabled={folderBusy === slot.id}
                                        onClick={() => void removeFolderWall(slot.id, url)}
                                      />
                                    </span>
                                    <span className="olde-settings-actions">
                                      <button
                                        type="button"
                                        disabled={folderBusy === slot.id}
                                        onClick={() => void useFolderWall(slot.id, url)}
                                      >
                                        Use
                                      </button>
                                    </span>
                                  </span>
                                ))}
                              </div>
                            )}
                          </div>
                        </div>
                      )
                    })}
                  </div>
                </div>
              )}

              {shows('sms') && !isSource && (
                <div className="olde-settings-pane">
                  {paneTitle('sms')}
                  <label className="sand-modal-field">
                    <span>Phone</span>
                    <input
                      type="tel"
                      className="sand-modal-input"
                      value={phoneDraft}
                      inputMode="tel"
                      autoComplete="tel"
                      placeholder="(555) 555-5555"
                      onChange={event => {
                        setPhoneDraft(event.target.value)
                        if (phoneStep === 'code') setPhoneStep('idle')
                      }}
                      onKeyDown={event => {
                        if (event.key === 'Enter' && !phoneMatches) {
                          event.preventDefault()
                          void sendPhoneCode()
                        }
                      }}
                    />
                  </label>
                  <p className="olde-settings-hint">
                    {inboxNumber
                      ? phoneMatches
                        ? `Linked. Text a link to ${inboxNumber} and it files on this account.`
                        : `Text a link to ${inboxNumber} and it files on this account.`
                      : 'Add your cell so a text can be matched to this account.'}
                  </p>
                  {!phoneMatches && (
                    <label className="olde-sms-check">
                      <input
                        type="checkbox"
                        checked={phoneConsent}
                        onChange={event => setPhoneConsent(event.target.checked)}
                      />
                      <span>
                        <OldeSmsConsentCopy />
                      </span>
                    </label>
                  )}
                  {phoneStep === 'code' && phoneCode && (
                    <label className="sand-modal-field">
                      <span>Code</span>
                      <input
                        type="text"
                        className="sand-modal-input"
                        value={phoneCode}
                        readOnly
                        aria-label="Link code"
                      />
                    </label>
                  )}
                  {phoneStep === 'code' && phoneCode && inboxNumber && (
                    <p className="olde-settings-hint">
                      {`Text ${phoneCode} to ${inboxNumber} from this phone.`}
                    </p>
                  )}
                  <div className="olde-sms-actions">
                    {phoneMatches ? (
                      <button
                        type="button"
                        className="sand-modal-btn primary"
                        disabled={phoneBusy}
                        onClick={() => void removePhone()}
                      >
                        {phoneBusy ? 'Removing…' : 'Remove'}
                      </button>
                    ) : (
                      <button
                        type="button"
                        className="sand-modal-btn primary"
                        disabled={phoneBusy || !inboxNumber || !phoneConsent}
                        onClick={() => void sendPhoneCode()}
                      >
                        {phoneBusy ? 'Saving…' : phoneStep === 'code' ? 'New code' : 'Link phone'}
                      </button>
                    )}
                  </div>
                </div>
              )}

              {shows('feedback') && !isSource && (
                <div className="olde-settings-pane">
                  {paneTitle('feedback')}
                  <label className="sand-modal-field">
                    <span>Note</span>
                    <textarea
                      className="sand-modal-input olde-feedback-note"
                      value={feedbackNote}
                      rows={8}
                      maxLength={4000}
                      placeholder="A note for the people who make this"
                      onChange={event => {
                        setFeedbackNote(event.target.value)
                        if (feedbackSent) setFeedbackSent(false)
                      }}
                    />
                  </label>
                  <div className="olde-feedback-sender">
                    <span className="olde-feedback-avatar">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={oldeAvatarSrc({ avatarUrl, slug: handle, username: handle })}
                        alt=""
                        style={avatarUrl ? oldeAvatarCropVars(faceCrops[avatarUrl]) : undefined}
                      />
                    </span>
                    <span>sending as {oldePrefixedHandle(handle)}</span>
                  </div>
                  {feedbackSent && <p className="olde-feedback-sent">Sent.</p>}
                  <button
                    type="button"
                    className="sand-modal-btn primary olde-feedback-send"
                    disabled={feedbackBusy || !feedbackNote.trim()}
                    onClick={() => void sendFeedback()}
                  >
                    {feedbackBusy ? 'Sending…' : 'Send'}
                  </button>
                </div>
              )}

              {shows('members') && binaryAdmin && (
                <div className="olde-settings-pane">
                  {paneTitle('members')}
                  <p className="olde-settings-hint">
                    Exploders Club allowlist. An approved email can ask for a sign-in link with no invite.
                  </p>
                  <label className="sand-modal-field">
                    <span>Add email or username</span>
                    <span className="olde-invite-link-row">
                      <input
                        type="text"
                        className="sand-modal-input"
                        value={allowlistDraft}
                        placeholder="friend@email or handle"
                        disabled={allowlistBusy}
                        onChange={event => setAllowlistDraft(event.target.value)}
                        onKeyDown={event => {
                          if (event.key === 'Enter') {
                            event.preventDefault()
                            void addAllowlistEntry()
                          }
                        }}
                      />
                      <button
                        type="button"
                        className="olde-invite-copy"
                        disabled={allowlistBusy || !allowlistDraft.trim()}
                        onClick={() => void addAllowlistEntry()}
                      >
                        {allowlistBusy ? '…' : 'Add'}
                      </button>
                    </span>
                  </label>
                  {allowlistError && <p className="sand-modal-error">{allowlistError}</p>}
                  {allowlist === null ? (
                    <span className="olde-settings-hint">Loading…</span>
                  ) : allowlist.length === 0 ? (
                    <span className="olde-settings-hint">Nobody on the list yet.</span>
                  ) : (
                    <div className="olde-invite-ledger">
                      <span className="olde-settings-label">Approved</span>
                      <ul>
                        {allowlist.map(row => (
                          <li key={row.id}>
                            <span className="olde-invite-ledger-email">
                              {row.kind === 'username' ? `@${row.value}` : row.value}
                            </span>
                            <button
                              type="button"
                              className="sand-modal-btn quiet"
                              disabled={allowlistBusy}
                              onClick={() => void removeAllowlistEntry(row.id)}
                            >
                              Remove
                            </button>
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}
                </div>
              )}
            </div>

            {!inline && foot}
          </div>
  )

  if (inline) {
    return (
      <div className={`olde-settings-inline${windowClassName ? ` ${windowClassName}` : ''}`}>
        {fill}
      </div>
    )
  }

  return (
    <>
      <button
        type="button"
        className={
          trigger === 'desk'
            ? 'olde-feed-tab olde-post-tab olde-source-settings-tab'
            : label
              ? 'olde-west-link olde-west-settings'
              : 'olde-settings-trigger'
        }
        onClick={openSettings}
        title="Settings"
        aria-label={isSource ? 'Source settings' : 'Settings'}
        aria-haspopup="dialog"
        aria-expanded={open}
        style={style}
      >
        {trigger === 'desk' || !label ? (
          <PadlockIcon className="olde-settings-icon" />
        ) : (
          <>
            <PadlockIcon className="olde-west-ico" />
            <span className="olde-west-label">{label}</span>
          </>
        )}
      </button>

      {open && (
        <OldeWindow
          id="settings"
          title={isSource ? 'Source' : 'Settings'}
          open={open}
          onClose={() => setOpen(false)}
          defaultSize={{ w: 500, h: 640 }}
          autoHeight={false}
          cascade={1}
          className={`olde-window olde-window-flush${windowClassName ? ` ${windowClassName}` : ''}`}
        >
          {fill}
        </OldeWindow>
      )}
    </>
  )
}
