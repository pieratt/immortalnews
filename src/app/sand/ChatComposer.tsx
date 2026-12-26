'use client'

import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type FormEvent } from 'react'
import { useRouter } from 'next/navigation'
import { WWWISH_PREFIX } from '@/lib/sandRoutes'
import {
  clearGenerationActivity,
  finishGenerationActivity,
  GENERATION_STOPPED_EVENT,
  startGenerationActivity,
  updateGenerationActivity,
  watchGenerationAttempt,
} from '@/lib/generationActivity'
import { clearGenerationRetry, stashGenerationRetry } from '@/lib/generationRetry'
import { resolveSandLinkPreviews } from '@/lib/sandUnfurl'
import {
  ARTIFACT_TYPE_COLORS,
  ARTIFACT_TYPE_LABELS,
  type ArtifactPostType,
} from '@/lib/artifactTypes'
import {
  detectSandObjectIntent,
  type SandObjectBuildType,
} from '@/lib/sandObjectIntent'
import { FAL_IMAGE_MODEL, FAL_IMAGE_PROVIDER } from '@/lib/ai/types'
import { detectSandImageIntent } from '@/lib/sandImageIntent'
import { detectSandEditIntent } from '@/lib/sandEditIntent'
import ArtifactTypeIcon from './ArtifactTypeIcon'
import CopyErrorButton from './CopyErrorButton'
import {
  CURATED_MODELS,
  defaultCuratedModel,
  FLAGSHIP_TYPES,
  type CuratedModel,
  type CuratedModelProvider,
} from '@/lib/ai/curatedModels'
import AiFacetAvatar from './AiFacetAvatar'
import MagazineAuthModal from '@/components/interview/MagazineAuthModal'

const MODEL_GROUPS: Array<{ provider: CuratedModelProvider; label: string }> = [
  { provider: 'anthropic', label: 'Claude' },
  { provider: 'openai', label: 'GPT' },
]


/**
 * Per-type prompt scaffolding. Collection's pre-served design is added
 * server-side (and shown fully in the prompt X-ray); Sandbox (`blank`) has
 * none at all — the user's words go to the model verbatim, and a pasted
 * complete HTML document publishes directly with no model call.
 */
function objectPrompt(type: ArtifactPostType, value: string, images: string[]) {
  if (type === 'gallery') {
    // Topic (+ optional seed uploads) drive a literal multi-source image hunt;
    // the server exports the masonry HTML. Keep the maker's words direct —
    // do not rewrite them into a museum brief.
    return [value.trim(), ...images].filter(Boolean).join('\n')
  }
  if (type === 'research') {
    return `Research this person on the web and write a Primer presenting the findings with direct source links and clear uncertainty.\n\n${value}`
  }
  return value
}

export default function ChatComposer({
  artifactId,
  userAvatarUrl,
  userHandle,
  userAura,
  aiFacet,
  actingAsProfileId,
  variant = 'thread',
  replyToName,
  replyToHuman = false,
  replyParent = null,
  currentObjectType = null,
  accessLocked = false,
  onPosted,
}: {
  /** Omitted on the front page: each submit then creates a fresh post. */
  artifactId?: string
  userAvatarUrl?: string | null
  /** Signed-in handle shown beside the in-box avatar on the front composer. */
  userHandle?: string | null
  userAura?: string
  /** The maker's saved AI facet settings for the thinking-state avatar. */
  aiFacet?: { rotation: number; zoom: number }
  /** Admin-only posting identity selected in the account switcher. */
  actingAsProfileId?: number
  /** 'front' renders the pending exchange below the form, where the new post will land.
   *  'reply' is the lightbox composer (templates included). */
  variant?: 'thread' | 'front' | 'reply'
  /** Reply lightbox: placeholder becomes "reply to {name}". */
  replyToName?: string
  /** Reply lightbox: target is a human @ bubble (AI only via &mention). */
  replyToHuman?: boolean
  /** Footprint of the bubble being replied to (stored on the new message). */
  replyParent?: {
    messageId?: string | null
    excerpt?: string | null
    who?: string | null
    href?: string | null
  } | null
  /** Thread's current object type — used when NL says "rebuild this". */
  currentObjectType?: ArtifactPostType | string | null
  /** Logged-out / uninvited: gate appears only after they try to post. */
  accessLocked?: boolean
  /** Called after a successful post/reply (before refresh). */
  onPosted?: (artifactId: string) => void
}) {
  const replyOnly = variant === 'reply'
  const router = useRouter()
  const formRef = useRef<HTMLFormElement>(null)
  const fileInput = useRef<HTMLInputElement>(null)
  const textareaInput = useRef<HTMLTextAreaElement>(null)
  const lastArtifactRef = useRef<string>('')
  /** Set by the construction bar's STOP for the post this composer submitted. */
  const stopRequestedRef = useRef(false)
  const [postType, setPostType] = useState<ArtifactPostType>(
    artifactId || variant === 'reply' ? 'text' : 'postcard',
  )
  const [value, setValue] = useState('')
  const [files, setFiles] = useState<File[]>([])
  const [working, setWorking] = useState(false)
  const [error, setError] = useState('')
  const [pendingPrompt, setPendingPrompt] = useState('')
  const [failedAttempt, setFailedAttempt] = useState<{ artifactId: string; attemptId: string } | null>(null)
  /** Shared WVRLD password → login/create-user flow, opened on first submit. */
  const [authOpen, setAuthOpen] = useState(false)
  // Model selection: which providers have a stored key, plus the maker's
  // explicit pick. The preset carries the default — switching type resets it.
  const [unlockedProviders, setUnlockedProviders] = useState<CuratedModelProvider[]>([])
  const [falUnlocked, setFalUnlocked] = useState(false)
  const [keysChecked, setKeysChecked] = useState(false)
  const [modelOverride, setModelOverride] = useState<CuratedModel | null>(null)
  // Bottom-right pickers — at most one menu open at a time.
  const [openMenu, setOpenMenu] = useState<'model' | null>(null)
  const [menuGeometry, setMenuGeometry] = useState<{
    placement: 'up' | 'down'
    maxHeight: number
  }>({ placement: 'up', maxHeight: 420 })
  /** NL asked to create/rebuild an object — confirm before building. */
  const [objectOffer, setObjectOffer] = useState<{
    type: SandObjectBuildType
    prompt: string
    kind: 'explicit' | 'rebuild' | 'links'
  } | null>(null)
  /** NL asked to draw / generate an image via FAL. */
  const [imageOffer, setImageOffer] = useState<{
    prompt: string
    imagePrompt: string
    /** True when the maker still needs a FAL key in Settings → API. */
    needsKey: boolean
  } | null>(null)
  /** Existing object request that should create a reviewable code proposal. */
  const [editOffer, setEditOffer] = useState<{
    target: 'prompt' | 'html'
    prompt: string
  } | null>(null)

  // If keys finish loading (or the maker just saved a FAL key), refresh the offer.
  const imageOfferOpen = Boolean(imageOffer)
  const imageOfferNeedsKey = imageOffer?.needsKey
  useEffect(() => {
    if (!imageOfferOpen || !keysChecked) return
    const needsKey = !falUnlocked
    if (imageOfferNeedsKey === needsKey) return
    setImageOffer(prev => (prev ? { ...prev, needsKey } : null))
  }, [falUnlocked, keysChecked, imageOfferOpen, imageOfferNeedsKey])

  useEffect(() => {
    let cancelled = false
    function loadCredentials() {
      fetch('/api/ai/credentials', { cache: 'no-store' })
        .then(response => (response.ok ? response.json() : null))
        .then(data => {
          if (cancelled) return
          const rows = Array.isArray(data?.credentials) ? data.credentials : []
          const active = rows
            .filter((item: { status?: string }) => item.status === 'active')
            .map((item: { provider?: string }) => item.provider)
          setUnlockedProviders([...new Set<CuratedModelProvider>(
            active.filter((item: unknown): item is CuratedModelProvider => (
              item === 'openai' || item === 'anthropic'
            )),
          )])
          setFalUnlocked(active.includes('fal'))
          setKeysChecked(true)
        })
        .catch(() => {
          if (!cancelled) setKeysChecked(true)
        })
    }
    loadCredentials()
    window.addEventListener('sand:credentials-updated', loadCredentials)
    return () => {
      cancelled = true
      window.removeEventListener('sand:credentials-updated', loadCredentials)
    }
  }, [])

  // A pick only sticks while its key exists; otherwise the preset decides.
  const selectedModel = modelOverride && unlockedProviders.includes(modelOverride.provider)
    ? modelOverride
    : defaultCuratedModel(postType, unlockedProviders)
  const selectedModelUnlocked = unlockedProviders.includes(selectedModel.provider)

  function openKeySettings() {
    setOpenMenu(null)
    window.dispatchEvent(new CustomEvent('sand:open-settings'))
  }

  function togglePicker(
    kind: 'model',
    trigger: HTMLButtonElement,
  ) {
    if (openMenu === kind) {
      setOpenMenu(null)
      return
    }
    const rect = trigger.getBoundingClientRect()
    const gutter = 12
    const above = Math.max(0, rect.top - gutter)
    const below = Math.max(0, window.innerHeight - rect.bottom - gutter)
    const desired = kind === 'model' ? 420 : 360
    const placement = below >= desired || below >= above ? 'down' : 'up'
    const available = placement === 'down' ? below : above
    setMenuGeometry({
      placement,
      maxHeight: Math.max(140, Math.min(desired, available)),
    })
    setOpenMenu(kind)
  }

  // Utility-bar "Try again" after a BYOK pause — resubmit the same composer.
  useEffect(() => {
    const onRetry = (event: Event) => {
      const detail = (event as CustomEvent<{ artifactId?: string }>).detail
      if (working) return
      if (detail?.artifactId && lastArtifactRef.current && detail.artifactId !== lastArtifactRef.current) {
        return
      }
      if (failedAttempt) {
        void retryFailed()
        return
      }
      formRef.current?.requestSubmit()
    }
    window.addEventListener('sand:retry-generation', onRetry)
    return () => window.removeEventListener('sand:retry-generation', onRetry)
    // retryFailed closes over failedAttempt/working; rebind when those change.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [failedAttempt, working])

  // Construction-bar STOP for the post this composer submitted — the in-flight
  // submit checks this flag and abandons the whole post.
  useEffect(() => {
    const onStopped = (event: Event) => {
      const detail = (event as CustomEvent<{ artifactId?: string }>).detail
      if (detail?.artifactId && detail.artifactId === lastArtifactRef.current) {
        stopRequestedRef.current = true
      }
    }
    window.addEventListener(GENERATION_STOPPED_EVENT, onStopped)
    return () => window.removeEventListener(GENERATION_STOPPED_EVENT, onStopped)
  }, [])

  // Stay at least three visual rows tall; grow with wrapped text until twenty
  // rows, then let the field scroll.
  useLayoutEffect(() => {
    const field = textareaInput.current
    if (!field) return
    field.style.height = 'auto'
    const styles = window.getComputedStyle(field)
    const lineHeight = Number.parseFloat(styles.lineHeight) || 22
    const verticalPadding = (
      Number.parseFloat(styles.paddingTop)
      + Number.parseFloat(styles.paddingBottom)
      + Number.parseFloat(styles.borderTopWidth)
      + Number.parseFloat(styles.borderBottomWidth)
    )
    const minimum = lineHeight * 3 + verticalPadding
    const maximum = lineHeight * 20 + verticalPadding
    const height = Math.min(maximum, Math.max(minimum, field.scrollHeight))
    field.style.height = `${height}px`
    field.style.overflowY = field.scrollHeight > maximum ? 'auto' : 'hidden'
  }, [postType, value, variant])

  async function ensureSession() {
    const response = await fetch('/api/artifacts/session', { method: 'POST' })
    const data = await response.json().catch(() => ({}))
    if (response.status === 403 && data.code === 'invite_required') {
      throw new Error(data.error || 'Wvrld is invite-only')
    }
    if (!response.ok) throw new Error(data.error || 'Could not start a posting session')
  }

  /** Front-page submits have no artifact yet — make one, Tumblr-style, per post. */
  async function ensureArtifact(createType: ArtifactPostType = 'postcard'): Promise<{
    id: string
    href?: string
    /** Row was created by this very submit — a maker STOP deletes it outright. */
    fresh?: boolean
  }> {
    if (artifactId) return { id: artifactId }
    const make = () => fetch('/api/artifacts', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ postType: createType, actingAsProfileId }),
    })
    let response = await make()
    if (response.status === 401) {
      await ensureSession()
      response = await make()
    }
    const data = await response.json().catch(() => ({}))
    if (response.status === 403 && data.code === 'invite_required') {
      throw new Error(data.error || 'Wvrld is invite-only')
    }
    if (!response.ok || !data.artifact?.id) throw new Error(data.error || 'Could not create a post')
    const handle = data.artifact.userProfile?.slug || data.artifact.userProfile?.username
    const slug = data.artifact.slug as string | undefined
    const href = handle && slug
      ? (createType !== 'text'
        ? `${WWWISH_PREFIX}/${handle}/${slug}?object=1&panel=chat`
        : `${WWWISH_PREFIX}/${handle}/${slug}`)
      : undefined
    return { id: data.artifact.id as string, href, fresh: true }
  }

  function openCreatedObject(dest: { href?: string }) {
    if (artifactId || !dest.href) return false
    router.push(dest.href)
    return true
  }

  async function uploadImages() {
    if (!files.length) return [] as string[]
    const form = new FormData()
    files.forEach(file => form.append('files', file))
    let response = await fetch('/api/artifacts/uploads', { method: 'POST', body: form })
    if (response.status === 401) {
      await ensureSession()
      response = await fetch('/api/artifacts/uploads', { method: 'POST', body: form })
    }
    const data = await response.json().catch(() => ({}))
    if (!response.ok) throw new Error(data.error || 'Could not upload images')
    return (data.uploads || []).map((upload: { url: string }) => upload.url)
  }

  async function updateCurrentArtifact(id: string, update: {
    type: ArtifactPostType
    title?: string
    source?: string
  }) {
    const save = () => fetch(`/api/artifacts/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(update),
    })
    let response = await save()
    if (response.status === 401) {
      await ensureSession()
      response = await save()
    }
    const data = await response.json().catch(() => ({}))
    if (!response.ok) throw new Error(data.error || 'Could not update this post')
    return data.artifact
  }

  async function continueText(id: string, prompt: string, objectWrite = false) {
    const objectChat = Boolean(currentObjectType && currentObjectType !== 'text')
    if (objectChat) {
      startGenerationActivity({
        artifactId: id,
        title: ARTIFACT_TYPE_LABELS[currentObjectType as ArtifactPostType] || 'Object',
        status: 'Reading prompt and HTML…',
      })
    }
    const ask = () => fetch(`/api/artifacts/${encodeURIComponent(id)}/chat`, {
      method: 'POST',
      keepalive: true,
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        prompt,
        idempotencyKey: crypto.randomUUID(),
        actingAsProfileId,
        ...(objectWrite ? { objectWrite: true } : {}),
        ...(replyOnly && !replyToHuman ? { replyToAi: true } : {}),
        ...(replyOnly && replyToHuman ? { replyToHuman: true } : {}),
        ...(replyOnly && replyParent?.messageId ? { parentMessageId: replyParent.messageId } : {}),
        ...(replyOnly && replyParent?.excerpt ? { parentExcerpt: replyParent.excerpt } : {}),
        ...(replyOnly && replyParent?.who ? { parentWho: replyParent.who } : {}),
        ...(replyOnly && replyParent?.href ? { parentHref: replyParent.href } : {}),
        ...(selectedModelUnlocked
          ? { provider: selectedModel.provider, model: selectedModel.id }
          : {}),
      }),
    })
    let response = await ask()
    if (response.status === 401) {
      await ensureSession()
      response = await ask()
    }
    const data = await response.json().catch(() => ({}))
    if (response.status === 499 || data.code === 'cancelled') {
      if (objectChat) finishGenerationActivity(id, { error: 'Build stopped.' })
      return 'cancelled' as const
    }
    if (!response.ok) {
      if (data.code === 'missing_credential' || data.code === 'invalid_credential') {
        openKeySettings()
      }
      if (data.attemptId) setFailedAttempt({ artifactId: id, attemptId: data.attemptId })
      const message = data.error || 'Could not continue this conversation'
      if (!objectChat) {
        startGenerationActivity({
          artifactId: id,
          title: 'Chat',
          status: message,
        })
      }
      finishGenerationActivity(id, {
        error: message,
        errorCode: typeof data.code === 'string' ? data.code : undefined,
        attemptId: typeof data.attemptId === 'string' ? data.attemptId : undefined,
      })
      const err = new Error(message) as Error & {
        code?: string
        attemptId?: string
      }
      err.code = typeof data.code === 'string' ? data.code : undefined
      err.attemptId = typeof data.attemptId === 'string' ? data.attemptId : undefined
      throw err
    }
    if (objectChat) {
      finishGenerationActivity(id, {
        title: ARTIFACT_TYPE_LABELS[currentObjectType as ArtifactPostType] || 'Object',
        status: data.revisionId ? 'Updated the object' : undefined,
      })
    }
    return 'ok' as const
  }

  async function submit(
    event?: FormEvent,
    overrides?: {
      type?: ArtifactPostType
      prompt?: string
      /** Skip NL intent intercept (after Build it / Just chat). */
      skipIntent?: boolean
      /** Send this turn to the object's source-editing agent. */
      objectWrite?: boolean
      /** Existing collection rebuild: preserve identity while re-running assets. */
      rebuild?: boolean
    },
  ) {
    event?.preventDefault()
    const prompt = (overrides?.prompt ?? value).trim()
    const type = overrides?.type ?? postType
    if (working) return
    if ((objectOffer || imageOffer || editOffer) && !overrides?.skipIntent) return
    if (type === 'text' && !prompt) return
    // New Surfs need links in the prompt. Rebuilds on an existing Surf can
    // reuse URLs already in the thread (server falls back to conversation).
    if (
      (type === 'page' || type === 'scroll' || type === 'postcard')
      && !/https?:\/\//.test(prompt)
      && currentObjectType !== 'page'
      && currentObjectType !== 'zine'
      && currentObjectType !== 'scroll'
      && currentObjectType !== 'postcard'
    ) {
      setError(
        type === 'scroll'
          ? 'Scroll needs at least one http(s) link in the prompt.'
          : type === 'postcard'
            ? 'Postcard needs at least one http(s) link in the prompt.'
            : 'Player needs at least one http(s) link in the prompt.',
      )
      return
    }
    if (type === 'blank' && !prompt && !files.length) return
    if (type === 'research' && !prompt) return
    if (type === 'gallery' && !files.length && !prompt) return

    // Chat typed with an object / image request → confirm before building.
    // Runs before the invite gate so makers still see the offer; Build it /
    // Just chat then hit the gate if they're locked out.
    if (type === 'text' && !overrides?.skipIntent) {
      const editIntent = detectSandEditIntent(prompt, { hasObject: Boolean(artifactId && currentObjectType !== 'text') })
      if (editIntent) {
        setObjectOffer(null)
        setImageOffer(null)
        setEditOffer({ target: editIntent.target, prompt })
        setPendingPrompt(prompt)
        setValue('')
        setError('')
        setFailedAttempt(null)
        return
      }
      const intent = detectSandObjectIntent(prompt, { currentType: currentObjectType })
      // Link-dump → TV is for new posts / front feed, not reply threads
      // (building would upgrade the parent artifact in place).
      if (intent && !(intent.kind === 'links' && replyOnly)) {
        // Existing object + revision ask: the chat agent already owns the
        // live PROMPT.md and INDEX.HTML workspace. Send the instruction there
        // directly instead of turning it into generic chat or a new build.
        if (intent.kind === 'rebuild' && artifactId && currentObjectType !== 'text') {
          setImageOffer(null)
          setObjectOffer(null)
          setEditOffer(null)
          setValue('')
          setError('')
          setFailedAttempt(null)
          // Follow-up design/behavior directives belong to the live object's
          // coding agent. Only an actual multi-link replacement needs the
          // verified collection factory; otherwise instructions like "faster"
          // or "add a button" were misread as a fresh object title.
          const pastedUrls = prompt.match(/https?:\/\/[^\s<>"')\]]+/gi) || []
          const factoryRebuild = pastedUrls.length >= 2 && (
            currentObjectType === 'page'
            || currentObjectType === 'zine'
            || currentObjectType === 'scroll'
            || currentObjectType === 'postcard'
          )
          void submit(undefined, factoryRebuild
            ? { type: intent.type, prompt, skipIntent: true, rebuild: true }
            : {
                type: 'text',
                prompt,
                skipIntent: true,
                objectWrite: true,
              })
          return
        }
        // Sandbox toys should just start building — no confirm chip.
        if (intent.type === 'blank' && intent.kind !== 'rebuild') {
          setImageOffer(null)
          setObjectOffer(null)
          setEditOffer(null)
          setPostType('blank')
          setValue('')
          setError('')
          setFailedAttempt(null)
          void submit(undefined, { type: 'blank', prompt, skipIntent: true })
          return
        }
        setImageOffer(null)
        setObjectOffer({ type: intent.type, prompt, kind: intent.kind })
        setPostType(intent.type)
        // TV / Primer / Moodboard carry a flagship default (TV → Sol).
        // Drop any cheap manual pick so the selectbox upgrades with the template.
        if (FLAGSHIP_TYPES.has(intent.type)) setModelOverride(null)
        setPendingPrompt(prompt)
        setValue('')
        setError('')
        setFailedAttempt(null)
        return
      }
      const imageIntent = detectSandImageIntent(prompt)
      if (imageIntent) {
        setObjectOffer(null)
        setImageOffer({
          prompt,
          imagePrompt: imageIntent.imagePrompt,
          needsKey: keysChecked ? !falUnlocked : false,
        })
        setPostType('text')
        setPendingPrompt(prompt)
        setValue('')
        setError('')
        setFailedAttempt(null)
        return
      }
    }

    // Logged-out visitors can type and pick types; the invite gate only
    // appears once they actually try to post.
    if (accessLocked) {
      setAuthOpen(true)
      setError('')
      setFailedAttempt(null)
      return
    }

    // Plain chat may be human-only (no key) when a visitor comments without
    // summoning an &twin, or when Replying to a human bubble. Owner posts on
    // their own chats always summon the twin. Object builds still need BYOK.
    if (
      type !== 'text'
      && keysChecked
      && !selectedModelUnlocked
    ) {
      openKeySettings()
      setError('Add your API key in Settings before making anything.')
      setFailedAttempt(null)
      return
    }

    setObjectOffer(null)
    setImageOffer(null)
    setEditOffer(null)
    setWorking(true)
    setError('')
    setFailedAttempt(null)
    setPendingPrompt(
      type === 'blank' && /^\s*(?:<!doctype\s|<html[\s>])/i.test(prompt)
        ? 'Publishing pasted HTML…'
        : prompt || `Making a ${ARTIFACT_TYPE_LABELS[type].toLowerCase()} post`,
    )
    // Always empty the box once the prompt is mirrored into the pending bubble
    // (Surf / gallery / etc. used to leave the paste sitting in both places).
    setValue('')
    stopRequestedRef.current = false
    let activeArtifactId = ''
    let activeAttemptId = ''
    let activeErrorCode: string | undefined

    try {
      if (type === 'text') {
        const created = await ensureArtifact('text')
        const id = created.id
        lastArtifactRef.current = id
        const chatResult = await continueText(
          id,
          prompt,
          overrides?.objectWrite === true
            || Boolean(currentObjectType && currentObjectType !== 'text'),
        )
        if (chatResult === 'cancelled') {
          setPendingPrompt('')
          // A stopped process leaves no evidence — drop the just-created chat
          // and hand the words back as though Enter was never pressed.
          if (created.fresh) {
            await fetch(`/api/artifacts/${encodeURIComponent(id)}`, { method: 'DELETE' })
              .catch(() => undefined)
            if (lastArtifactRef.current === id) lastArtifactRef.current = ''
          }
          setValue(prompt)
          router.refresh()
          return
        }
        setPendingPrompt('')
        onPosted?.(id)
        if (!onPosted) router.refresh()
        return
      }

      // HTML attachments ride inside the prompt itself, so the prompt X-ray
      // shows exactly what the model (or the direct publisher) received. A
      // single attached .html file with no prompt text publishes verbatim.
      let effectivePrompt = prompt
      if (type === 'blank' && files.length) {
        const attached = await Promise.all(
          files.map(async file => ({ name: file.name, text: await file.text() })),
        )
        const soleHtmlFile = !prompt && attached.length === 1 && /\.html?$/i.test(attached[0].name)
        effectivePrompt = soleHtmlFile
          ? attached[0].text.trim()
          : [
              prompt,
              '## Attached files',
              ...attached.map(item => `### ${item.name}\n\n\`\`\`\n${item.text}\n\`\`\``),
            ].filter(Boolean).join('\n\n')
      }
      const images = type === 'blank' ? [] : await uploadImages()
      // Keep the selected assignment inside this conversation. The chat
      // becomes the object instead of spawning a second feed item.
      const created = await ensureArtifact(type)
      const id = created.id
      activeArtifactId = id
      lastArtifactRef.current = id
      // Maker STOP: no evidence of the stopped process may survive. A fresh
      // artifact row is deleted outright, and the prompt returns to the input
      // as though Enter was never pressed.
      const abandonStoppedPost = async () => {
        clearGenerationRetry()
        clearGenerationActivity()
        setPendingPrompt('')
        if (created.fresh) {
          await fetch(`/api/artifacts/${encodeURIComponent(id)}`, { method: 'DELETE' })
            .catch(() => undefined)
          if (lastArtifactRef.current === id) lastArtifactRef.current = ''
        }
        setValue(prompt)
        router.refresh()
      }
      startGenerationActivity({
        artifactId: id,
        title: ARTIFACT_TYPE_LABELS[type],
        status: files.length ? 'Preparing assets…' : 'Preparing prompt…',
      })
      await updateCurrentArtifact(id, { type })
      let linkPreviews: Awaited<ReturnType<typeof resolveSandLinkPreviews>> | undefined
      if (type === 'page' || type === 'zine' || type === 'scroll' || type === 'postcard') {
        linkPreviews = await resolveSandLinkPreviews(effectivePrompt, status => {
          updateGenerationActivity(id, { status })
        })
      }
      // STOP during unfurl happens before any attempt row exists — the only
      // way to honor it is to never start the build at all.
      if (stopRequestedRef.current) {
        await abandonStoppedPost()
        return
      }
      updateGenerationActivity(id, { status: `Building ${ARTIFACT_TYPE_LABELS[type].toLowerCase()}…` })
      const generatePayload = {
        prompt: objectPrompt(type, effectivePrompt, images),
        idempotencyKey: crypto.randomUUID(),
        ...(overrides?.rebuild ? { rebuild: true } : {}),
        ...(selectedModelUnlocked
          ? { provider: selectedModel.provider, model: selectedModel.id }
          : {}),
        ...(linkPreviews?.length ? { linkPreviews } : {}),
        // A pasted HTML document would drown the chat — describe it instead.
        displayPrompt: type === 'blank' && /^\s*(?:<!doctype\s|<html[\s>])/i.test(effectivePrompt)
          ? 'Published a pasted HTML document.'
          : type === 'blank' && files.length
            ? [prompt, `(${files.length} attached file${files.length === 1 ? '' : 's'})`].filter(Boolean).join(' ')
            : prompt || (
              type === 'gallery'
                ? `Make a gallery from ${images.length} ${images.length === 1 ? 'image' : 'images'}.`
                : `Making a ${ARTIFACT_TYPE_LABELS[type].toLowerCase()} post`
            ),
      }
      stashGenerationRetry({
        artifactId: id,
        endpoint: `/api/artifacts/${encodeURIComponent(id)}/generate`,
        payload: generatePayload,
        title: ARTIFACT_TYPE_LABELS[type],
      })
      // Poll for attemptId while generate runs so STOP can abort mid-build.
      const stopWatchingAttempt = watchGenerationAttempt(id)
      // STOP pressed before the attempt row exists (the bar found nothing to
      // cancel) — chase the row and cancel it the moment it appears.
      const stopChaser = window.setInterval(() => {
        if (!stopRequestedRef.current) return
        void fetch(`/api/artifacts/attempts?artifactId=${encodeURIComponent(id)}`, {
          method: 'DELETE',
          cache: 'no-store',
        }).catch(() => undefined)
      }, 1200)
      // No keepalive — browsers reject keepalive bodies over ~64KB (Failed to fetch).
      let generateResponse: Response
      try {
        generateResponse = await fetch(`/api/artifacts/${encodeURIComponent(id)}/generate`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(generatePayload),
        })
      } finally {
        stopWatchingAttempt()
        window.clearInterval(stopChaser)
      }
      const generated = await generateResponse.json().catch(() => ({}))
      if (generateResponse.status === 499 || generated.code === 'cancelled') {
        await abandonStoppedPost()
        return
      }
      if (!generateResponse.ok) {
        if (generated.attemptId) {
          activeAttemptId = generated.attemptId
          setFailedAttempt({ artifactId: id, attemptId: generated.attemptId })
        }
        if (typeof generated.code === 'string') activeErrorCode = generated.code
        const err = new Error(generated.error || 'Could not make this post') as Error & {
          code?: string
          attemptId?: string
        }
        err.code = activeErrorCode
        err.attemptId = activeAttemptId || undefined
        throw err
      }
      // STOP landed while the build was finishing — the attempt succeeded,
      // but the maker asked for no evidence. Erase it anyway.
      if (stopRequestedRef.current) {
        await abandonStoppedPost()
        return
      }
      clearGenerationRetry()
      finishGenerationActivity(id, {
        title: generated.title || ARTIFACT_TYPE_LABELS[type],
      })
      setPendingPrompt('')
      onPosted?.(id)
      if (openCreatedObject(created)) return
      router.refresh()
    } catch (reason) {
      const message = reason instanceof Error ? reason.message : 'Could not create post'
      const fromError = reason instanceof Error
        ? (reason as Error & { code?: string; attemptId?: string })
        : null
      const errorCode = fromError?.code || activeErrorCode
      const attemptId = fromError?.attemptId || activeAttemptId
      setError(message)
      if (activeArtifactId) {
        finishGenerationActivity(activeArtifactId, {
          error: message,
          errorCode,
          attemptId: attemptId || undefined,
        })
      }
      setPendingPrompt('')
      if (type === 'text') setValue(prompt)
      // Failed attempts write an assistant reply to the conversation too.
      // Refresh so that reply appears in the feed immediately.
      router.refresh()
    } finally {
      setWorking(false)
    }
  }

  function dismissObjectOffer() {
    if (!objectOffer || working) return
    setValue(objectOffer.prompt)
    setPendingPrompt('')
    setObjectOffer(null)
    setPostType('text')
    // Form remounts after offer clears; focus on next tick.
    requestAnimationFrame(() => textareaInput.current?.focus())
  }

  function dismissEditOffer() {
    if (!editOffer || working) return
    setValue(editOffer.prompt)
    setPendingPrompt('')
    setEditOffer(null)
    requestAnimationFrame(() => textareaInput.current?.focus())
  }

  function declineEditOffer() {
    if (!editOffer || working) return
    const { prompt } = editOffer
    setEditOffer(null)
    void submit(undefined, { type: 'text', prompt, skipIntent: true })
  }

  async function acceptEditOffer() {
    if (!editOffer || working || !artifactId) return
    if (accessLocked) {
      setAuthOpen(true)
      return
    }
    if (keysChecked && !selectedModelUnlocked) {
      openKeySettings()
      setError('Add your API key in Settings before revising code.')
      return
    }
    const { target, prompt } = editOffer
    setEditOffer(null)
    setWorking(true)
    setError('')
    setFailedAttempt(null)
    setPendingPrompt(prompt)
    startGenerationActivity({
      artifactId,
      title: target === 'prompt' ? 'Prompt revision' : 'HTML revision',
      status: `Writing revised ${target.toUpperCase()}…`,
    })
    try {
      const response = await fetch(`/api/artifacts/${encodeURIComponent(artifactId)}/edit-proposals`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          target,
          instruction: prompt,
          actingAsProfileId,
          ...(modelOverride && selectedModelUnlocked
            ? { provider: modelOverride.provider, model: modelOverride.id }
            : {}),
        }),
      })
      const result = await response.json().catch(() => ({}))
      if (!response.ok) {
        if (result.code === 'credential_required' || result.code === 'credential_invalid') {
          openKeySettings()
        }
        throw new Error(result.error || 'Could not create the revision proposal')
      }
      finishGenerationActivity(artifactId, {
        title: target === 'prompt' ? 'Prompt revision ready' : 'HTML revision ready',
      })
      setPendingPrompt('')
      onPosted?.(artifactId)
      router.refresh()
    } catch (reason) {
      const message = reason instanceof Error ? reason.message : 'Could not create the revision proposal'
      setError(message)
      setValue(prompt)
      setPendingPrompt('')
      finishGenerationActivity(artifactId, { error: message })
    } finally {
      setWorking(false)
    }
  }

  function acceptObjectOffer() {
    if (!objectOffer || working) return
    const { type, prompt } = objectOffer
    setObjectOffer(null)
    if (FLAGSHIP_TYPES.has(type)) setModelOverride(null)
    void submit(undefined, { type, prompt, skipIntent: true })
  }

  function declineObjectOffer() {
    if (!objectOffer || working) return
    const { prompt } = objectOffer
    setObjectOffer(null)
    setPostType('text')
    void submit(undefined, { type: 'text', prompt, skipIntent: true })
  }

  function dismissImageOffer() {
    if (!imageOffer || working) return
    setValue(imageOffer.prompt)
    setPendingPrompt('')
    setImageOffer(null)
    requestAnimationFrame(() => textareaInput.current?.focus())
  }

  function declineImageOffer() {
    if (!imageOffer || working) return
    const { prompt } = imageOffer
    setImageOffer(null)
    void submit(undefined, { type: 'text', prompt, skipIntent: true })
  }

  async function acceptImageOffer() {
    if (!imageOffer || working) return
    if (accessLocked) {
      setAuthOpen(true)
      return
    }
    if (keysChecked && !falUnlocked) {
      setImageOffer({ ...imageOffer, needsKey: true })
      openKeySettings()
      return
    }
    const { prompt, imagePrompt } = imageOffer
    setImageOffer(null)
    setWorking(true)
    setError('')
    setFailedAttempt(null)
    setPendingPrompt(prompt)
    setValue('')
    let activeArtifactId = ''
    try {
      const created = await ensureArtifact('text')
      const id = created.id
      activeArtifactId = id
      lastArtifactRef.current = id
      startGenerationActivity({
        artifactId: id,
        title: 'Image',
        status: 'Drawing with FAL.AI…',
        provider: FAL_IMAGE_PROVIDER,
        model: FAL_IMAGE_MODEL,
      })
      const draw = () => fetch(`/api/artifacts/${encodeURIComponent(id)}/image`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          prompt,
          imagePrompt,
          idempotencyKey: crypto.randomUUID(),
          actingAsProfileId,
        }),
      })
      let response = await draw()
      if (response.status === 401) {
        await ensureSession()
        response = await draw()
      }
      const data = await response.json().catch(() => ({}))
      if (!response.ok) {
        if (data.code === 'credential_required' || data.code === 'credential_invalid') {
          openKeySettings()
        }
        throw new Error(data.error || 'Image generation failed')
      }
      finishGenerationActivity(id, { title: 'Image ready' })
      setPendingPrompt('')
      onPosted?.(id)
      router.refresh()
    } catch (reason) {
      const message = reason instanceof Error ? reason.message : 'Image generation failed'
      setError(message)
      if (activeArtifactId) {
        finishGenerationActivity(activeArtifactId, {
          error: message,
          provider: FAL_IMAGE_PROVIDER,
          model: FAL_IMAGE_MODEL,
        })
      }
      setPendingPrompt('')
      setValue(prompt)
      router.refresh()
    } finally {
      setWorking(false)
    }
  }

  async function retryFailed() {
    if (!failedAttempt || working) return
    setWorking(true)
    setError('')
    startGenerationActivity({
      artifactId: failedAttempt.artifactId,
      title: 'Retry',
      status: 'Restarting build…',
    })
    try {
      const recovery = await fetch(
        `/api/artifacts/${encodeURIComponent(failedAttempt.artifactId)}/attempts/${encodeURIComponent(failedAttempt.attemptId)}`,
        { method: 'POST' },
      )
      const instruction = await recovery.json().catch(() => ({}))
      if (!recovery.ok) throw new Error(instruction.error || 'Could not prepare the retry')
      const response = await fetch(instruction.endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(instruction.payload),
      })
      const result = await response.json().catch(() => ({}))
      if (!response.ok) throw new Error(result.error || 'Retry failed')
      finishGenerationActivity(failedAttempt.artifactId, {
        title: result.title || 'Build complete',
      })
      setFailedAttempt(null)
      setPendingPrompt('')
      router.refresh()
    } catch (reason) {
      const message = reason instanceof Error ? reason.message : 'Retry failed'
      setError(message)
      finishGenerationActivity(failedAttempt.artifactId, { error: message })
    } finally {
      setWorking(false)
    }
  }

  const needsImage = postType === 'gallery'
  // HTML accepts source files instead of images; their contents are inlined
  // into the prompt.
  const needsFiles = needsImage || postType === 'blank'
  const placeholder = replyOnly && replyToName
    ? (replyToHuman
      ? `use &${replyToName} to engage their AI`
      : `reply to ${replyToName}`)
    : artifactId
      ? 'Reply… '
      : 'paste links to pack into one postcard…'

  const offerLabel = objectOffer ? ARTIFACT_TYPE_LABELS[objectOffer.type] : ''
  const offerAccent = objectOffer ? ARTIFACT_TYPE_COLORS[objectOffer.type] : undefined
  const offerLinkCount = objectOffer?.kind === 'links'
    ? (objectOffer.prompt.match(/https?:\/\/[^\s<>"')\]]+/gi) || []).length
    : 0
  const offerQuestion = objectOffer
    ? (objectOffer.kind === 'rebuild'
      ? `Update this ${offerLabel}?`
      : objectOffer.kind === 'links'
        ? (offerLinkCount === 1
          ? `Turn this link into a ${offerLabel}?`
          : `Turn these links into a ${offerLabel}?`)
        : `Did you want to create a new ${offerLabel}?`)
    : imageOffer
      ? (imageOffer.needsKey
        ? 'Add a FAL key to generate images'
        : 'Generate an image with FAL.AI?')
      : editOffer
        ? `Create a ${editOffer.target.toUpperCase()} revision?`
        : ''

  const offerActions = objectOffer ? (
    <div className="sand-object-offer-actions" role="group" aria-label={offerQuestion}>
      <button
        type="button"
        className="sand-object-offer-build"
        style={{ '--offer-accent': offerAccent } as CSSProperties}
        disabled={working}
        onClick={acceptObjectOffer}
      >
        Build it
      </button>
      <button type="button" className="sand-object-offer-chat" disabled={working} onClick={declineObjectOffer}>
        Just chat
      </button>
      <button type="button" className="sand-object-offer-cancel" disabled={working} onClick={dismissObjectOffer}>
        Cancel
      </button>
    </div>
  ) : imageOffer ? (
    <div className="sand-object-offer-actions" role="group" aria-label={offerQuestion}>
      {imageOffer.needsKey ? (
        <button
          type="button"
          className="sand-object-offer-build"
          style={{ '--offer-accent': '#c4a7e7' } as CSSProperties}
          disabled={working}
          onClick={() => openKeySettings()}
        >
          Open API settings
        </button>
      ) : (
        <button
          type="button"
          className="sand-object-offer-build"
          style={{ '--offer-accent': '#c4a7e7' } as CSSProperties}
          disabled={working}
          onClick={() => void acceptImageOffer()}
        >
          Draw it
        </button>
      )}
      <button type="button" className="sand-object-offer-chat" disabled={working} onClick={declineImageOffer}>
        Just chat
      </button>
      <button type="button" className="sand-object-offer-cancel" disabled={working} onClick={dismissImageOffer}>
        Cancel
      </button>
    </div>
  ) : editOffer ? (
    <div className="sand-object-offer-actions" role="group" aria-label={offerQuestion}>
      <button
        type="button"
        className="sand-object-offer-build"
        style={{ '--offer-accent': editOffer.target === 'prompt' ? '#f0c674' : '#8abeb7' } as CSSProperties}
        disabled={working}
        onClick={() => void acceptEditOffer()}
      >
        Draft revision
      </button>
      <button type="button" className="sand-object-offer-chat" disabled={working} onClick={declineEditOffer}>
        Just chat
      </button>
      <button type="button" className="sand-object-offer-cancel" disabled={working} onClick={dismissEditOffer}>
        Cancel
      </button>
    </div>
  ) : null

  // Pending user posts stay right-aligned like every other human bubble.
  const pendingBlock = (working || objectOffer || imageOffer || editOffer) && pendingPrompt ? (
    <div className="public-chat-pending" aria-live="polite">
      <article className="public-chat-msg user sand-feed-msg sand-entry-call">
        <div className="public-chat-salvo public-chat-followup sand-call-bubble">
          <p>{pendingPrompt}</p>
        </div>
        <span
          className="sand-feed-avatar"
          aria-hidden="true"
          style={userAura ? { background: userAura } : undefined}
        >
          {userAvatarUrl && <img src={userAvatarUrl} alt="" />}
        </span>
      </article>
      {objectOffer || imageOffer || editOffer ? (
        <article className="public-chat-msg assistant sand-feed-msg sand-object-offer-msg">
          {aiFacet ? (
            <AiFacetAvatar
              avatarUrl={userAvatarUrl}
              aura={userAura}
              rotation={aiFacet.rotation}
              zoom={aiFacet.zoom}
            />
          ) : (
            <span
              className="sand-feed-avatar is-ai"
              aria-hidden="true"
              style={userAura ? { background: userAura } : undefined}
            >
              {userAvatarUrl && <img src={userAvatarUrl} alt="" />}
            </span>
          )}
          <div className="public-chat-assistant sand-object-offer-bubble">
            <p className="sand-object-offer-copy">
              {objectOffer
                ? (
                    <>
                      {objectOffer.kind === 'rebuild'
                        ? 'Update this'
                        : objectOffer.kind === 'links'
                          ? (offerLinkCount === 1
                            ? 'Turn this link into a'
                            : 'Turn these links into a')
                          : 'Did you want to create a new'}{' '}
                      <span className="sand-object-offer-type" style={{ color: offerAccent }}>
                        <ArtifactTypeIcon type={objectOffer.type} />
                        {offerLabel}
                      </span>
                      ?
                    </>
                  )
                : editOffer
                  ? (
                      <>
                        Create a reviewable{' '}
                        <span
                          className="sand-object-offer-type"
                          style={{ color: editOffer.target === 'prompt' ? '#f0c674' : '#8abeb7' }}
                        >
                          {editOffer.target.toUpperCase()}
                        </span>
                        {' '}revision and open it in the code editor?
                      </>
                    )
                : imageOffer?.needsKey
                  ? (
                      <>
                        It seems like you&apos;d like to generate an image. If so, please add a{' '}
                        <span className="sand-object-offer-type" style={{ color: '#c4a7e7' }}>
                          FAL.ai
                        </span>
                        {' '}API key in{' '}
                        <button
                          type="button"
                          className="sand-object-offer-inline-link"
                          onClick={() => openKeySettings()}
                        >
                          Settings → API
                        </button>
                        {' '}
                        (
                        <a
                          href="https://fal.ai/dashboard/keys"
                          target="_blank"
                          rel="noreferrer"
                          className="sand-object-offer-inline-link"
                        >
                          get a key at fal.ai
                        </a>
                        ), then come back and Draw it.
                      </>
                    )
                  : (
                      <>
                        Generate an image with{' '}
                        <span className="sand-object-offer-type" style={{ color: '#c4a7e7' }}>
                          FAL
                        </span>
                        ?
                        {imageOffer?.imagePrompt && (
                          <span className="sand-object-offer-image-prompt">
                            {' '}“{imageOffer.imagePrompt.slice(0, 120)}{imageOffer.imagePrompt.length > 120 ? '…' : ''}”
                          </span>
                        )}
                      </>
                    )}
            </p>
            {offerActions}
          </div>
        </article>
      ) : (
        <article className="public-chat-msg assistant public-chat-thinking sand-feed-msg">
          {aiFacet ? (
            <AiFacetAvatar
              avatarUrl={userAvatarUrl}
              aura={userAura}
              rotation={aiFacet.rotation}
              zoom={aiFacet.zoom}
            />
          ) : (
            <span
              className="sand-feed-avatar"
              aria-hidden="true"
              style={userAura ? { background: userAura } : undefined}
            >
              {userAvatarUrl && <img src={userAvatarUrl} alt="" />}
            </span>
          )}
          <div className="public-chat-thinking-row">
            <span className="public-chat-thinking-dots" aria-hidden="true"><i /><i /><i /></span>
            <span>Thinking</span>
          </div>
        </article>
      )}
    </div>
  ) : null

  return (
    <>
      {/* On the front page the new conversation lands beneath the input,
          so the pending exchange previews there too. */}
      {variant !== 'front' && pendingBlock}

      {/* Reply lightbox: keep the thread preview only while confirming/working. */}
      {!(objectOffer || imageOffer || editOffer || (replyOnly && working)) && (
      <form
        ref={formRef}
        className={`public-chat-composer sand-post-composer${replyOnly ? ' is-reply' : ''}`}
        onSubmit={event => void submit(event)}
      >
        {(() => {
          const extrasBlock = (
            <>
              {needsFiles && (
                <>
                  <input
                    ref={fileInput}
                    type="file"
                    accept={postType === 'blank'
                      ? '.html,.htm,.css,.js,.mjs,.md,.txt,.json,.svg'
                      : 'image/*'}
                    multiple={postType === 'gallery' || postType === 'blank'}
                    hidden
                    onChange={event => setFiles(Array.from(event.target.files || []))}
                  />
                  <button type="button" className="sand-inline-upload" onClick={() => fileInput.current?.click()}>
                    {postType === 'blank'
                      ? (files.length
                          ? `${files.length} ${files.length === 1 ? 'file' : 'files'} attached`
                          : '＋ Attach files (experimental)')
                      : files.length
                        ? `${files.length} ${files.length === 1 ? 'image' : 'images'} selected`
                        : '＋ Add images'}
                  </button>
                </>
              )}
            </>
          )
          const boxBlock = (
            <div className={`public-chat-composer-box${variant === 'front' ? ' has-inline-avatar' : ''}`}>
              <textarea
                ref={textareaInput}
                value={value}
                onChange={event => setValue(event.target.value)}
                placeholder={placeholder}
                rows={3}
                disabled={working || Boolean(objectOffer || imageOffer || editOffer)}
                onKeyDown={event => {
                  if (event.key === 'Enter' && !event.shiftKey) {
                    event.preventDefault()
                    event.currentTarget.form?.requestSubmit()
                  }
                }}
              />
              <div className="public-chat-composer-row">
                {variant === 'front' && (
                  <span
                    className="public-chat-composer-avatar sand-feed-avatar"
                    aria-hidden="true"
                    style={userAura ? { background: userAura } : undefined}
                  >
                    {userAvatarUrl && <img src={userAvatarUrl} alt="" />}
                  </span>
                )}
                {variant === 'front' && userHandle && (
                  <span className="public-chat-composer-handle">@{userHandle}</span>
                )}
                {working && (
                  <small>Making…</small>
                )}
                <div className="sand-composer-pickers">
                  <div className="sand-picker">
                    <button
                      type="button"
                      className="sand-picker-trigger"
                      aria-haspopup="listbox"
                      aria-expanded={openMenu === 'model'}
                      disabled={working || Boolean(objectOffer || imageOffer || editOffer)}
                      onClick={event => togglePicker('model', event.currentTarget)}
                    >
                      {selectedModel.name}
                      <span className="sand-picker-caret" aria-hidden="true">⌄</span>
                    </button>
                    {openMenu === 'model' && (
                      <>
                        <div className="sand-picker-backdrop" onClick={() => setOpenMenu(null)} />
                        <div
                          className={`sand-picker-menu opens-${menuGeometry.placement}`}
                          role="listbox"
                          aria-label="Model"
                          style={{ maxHeight: menuGeometry.maxHeight }}
                        >
                          {MODEL_GROUPS.map(group => (
                            <div key={group.provider} className="sand-picker-group">
                              <span className="sand-picker-group-label">{group.label}</span>
                              {CURATED_MODELS.filter(item => item.provider === group.provider).map(item => {
                                const locked = !unlockedProviders.includes(item.provider)
                                const selected = item.id === selectedModel.id
                                return (
                                  <button
                                    key={item.id}
                                    type="button"
                                    role="option"
                                    aria-selected={selected}
                                    className={`sand-picker-option${locked ? ' locked' : ''}${selected ? ' selected' : ''}`}
                                    onClick={() => {
                                      if (locked) {
                                        openKeySettings()
                                        return
                                      }
                                      setModelOverride(item)
                                      setOpenMenu(null)
                                    }}
                                  >
                                    <span className="sand-picker-option-main">
                                      <strong>{item.name}</strong>
                                      <small>{locked ? 'Add an API key in Settings' : item.note}</small>
                                    </span>
                                    {selected && <span className="sand-picker-option-mark" aria-hidden="true">✓</span>}
                                  </button>
                                )
                              })}
                            </div>
                          ))}
                          <button type="button" className="sand-picker-keys" onClick={openKeySettings}>
                            API keys &amp; settings…
                          </button>
                        </div>
                      </>
                    )}
                  </div>
                </div>
                <button type="submit" disabled={working || Boolean(objectOffer || imageOffer || editOffer)} aria-label={working ? 'Working' : 'Post'}>
                  {working ? <span className="public-chat-send-dots" aria-hidden="true"><i /><i /><i /></span> : '↑'}
                </button>
              </div>
            </div>
          )
          // The input leads; per-template extras (uploads) appear beneath it
          // only when the selected template needs them.
          return <>{boxBlock}{extrasBlock}</>
        })()}
        {error && (
          <p className="public-chat-composer-error">
            {failedAttempt && /Retry this request\.?\s*$/i.test(error) ? (
              <>
                {error.replace(/\s*Retry this request\.?\s*$/i, '')}{' '}
                <button type="button" onClick={() => void retryFailed()}>
                  Retry this request
                </button>
              </>
            ) : (
              <>
                {error}
                {failedAttempt && (
                  <button type="button" onClick={() => void retryFailed()}>Retry</button>
                )}
              </>
            )}
            <CopyErrorButton
              report={{
                kind: 'composer',
                status: error,
                artifactId: failedAttempt?.artifactId || artifactId || lastArtifactRef.current || undefined,
                attemptId: failedAttempt?.attemptId,
                title: currentObjectType && currentObjectType !== 'text'
                  ? ARTIFACT_TYPE_LABELS[currentObjectType as ArtifactPostType]
                  : 'Chat',
              }}
              className="sand-build-error-copy-btn"
            />
          </p>
        )}
      </form>
      )}

      {variant === 'front' && pendingBlock}
      <MagazineAuthModal
        open={authOpen}
        title="Enter Wvrld"
        onClose={() => setAuthOpen(false)}
        onAuthenticated={() => router.refresh()}
      />
    </>
  )
}
