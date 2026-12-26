'use client'

/**
 * Binary paste → utility bar, same machinery as wvrld posts.
 * The card is filed first; Kubrick / CLIP / cluster catch up.
 */

import {
  GENERATION_STOPPED_EVENT,
  startGenerationActivity,
  updateGenerationActivity,
  finishGenerationActivity,
  readGenerationActivities,
  clearGenerationActivity,
} from '@/lib/generationActivity'
import { stashGenerationRetry, clearGenerationRetry } from '@/lib/generationRetry'
import { OLDE_LOGIN_EVENT } from '../OldeNav'
import { prepareOldeUpload } from '../oldeImageFile'
import type { OldeSubmission, OldeSubmitOutcome } from '../oldeSubmission'
import type { BinaryItem, BinaryPhase, BinaryProduct } from '@/lib/binaryLab'

export const BINARY_ACTIVITY_PREFIX = 'olde-binary-'
export const BINARY_ITEMS_EVENT = 'olde:binary-items'
export const BINARY_POSTED_EVENT = 'olde:binary-posted'

export function newBinaryArtifactId(): string {
  return `${BINARY_ACTIVITY_PREFIX}${crypto.randomUUID()}`
}

export function binaryActivityToken(artifactId: string | undefined | null): string | null {
  if (!artifactId?.startsWith(BINARY_ACTIVITY_PREFIX)) return null
  return artifactId.slice(BINARY_ACTIVITY_PREFIX.length) || null
}

export type BinaryItemsDetail = {
  token: string
  product: BinaryProduct
  items: BinaryItem[]
  phase?: BinaryPhase
  preview?: boolean
}

function submissionFiles(input: OldeSubmission): File[] {
  if (input.images?.length) return input.images
  return input.image ? [input.image] : []
}

function submissionTitle(input: OldeSubmission): string {
  const text = input.text.trim()
  if (text) return text.length <= 64 ? text : `${text.slice(0, 63)}…`
  if (submissionFiles(input).length) return 'Picture'
  return 'Binary entry'
}

function phaseStatus(phase: BinaryPhase): string {
  if (phase === 'filed') return 'Kubrick is scoring the entry…'
  if (phase === 'classified') return 'CLIP is embedding the picture…'
  if (phase === 'clipped') return 'Assigning a visual cluster…'
  return 'Filed in Binary'
}

function dispatchItems(detail: BinaryItemsDetail) {
  window.dispatchEvent(new CustomEvent(BINARY_ITEMS_EVENT, { detail }))
}

const activeTokens = new Set<string>()
const chasingTokens = new Set<string>()

export async function chaseTrashBinaryPost(token: string): Promise<void> {
  if (chasingTokens.has(token)) return
  chasingTokens.add(token)
  try {
    const deadline = Date.now() + 80_000
    while (Date.now() < deadline) {
      const response = await fetch('/api/binary/library', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ token, stop: true }),
      }).catch(() => null)
      if (response?.status === 401) return
      if (response?.ok) return
      await new Promise(resolve => setTimeout(resolve, 3_000))
    }
  } finally {
    chasingTokens.delete(token)
  }
}

export async function submitBinaryPost(
  input: OldeSubmission & { product: BinaryProduct },
  presetArtifactId?: string,
): Promise<OldeSubmitOutcome> {
  const artifactId = binaryActivityToken(presetArtifactId)
    ? presetArtifactId!
    : newBinaryArtifactId()
  const token = binaryActivityToken(artifactId)!
  const title = submissionTitle(input)
  const product = input.product
  const controller = new AbortController()
  let stopped = false

  const onStopped = (event: Event) => {
    const detail = (event as CustomEvent<{ artifactId?: string }>).detail
    if (detail?.artifactId !== artifactId) return
    stopped = true
    controller.abort()
  }
  window.addEventListener(GENERATION_STOPPED_EVENT, onStopped)
  activeTokens.add(token)

  const loginRequired = () => {
    clearGenerationActivity(artifactId)
    clearGenerationRetry()
    window.dispatchEvent(new Event(OLDE_LOGIN_EVENT))
    return 'login' as const
  }

  try {
    startGenerationActivity({
      artifactId,
      href: product === 'image' ? '/binary/image' : '/binary/text',
      title,
      status: submissionFiles(input).length
        ? 'Posting the picture…'
        : 'Filing the card…',
    })

    const imageUrls: string[] = []
    for (const raw of submissionFiles(input)) {
      let file: File
      try {
        file = await prepareOldeUpload(raw)
      } catch (error) {
        finishGenerationActivity(artifactId, {
          error:
            error instanceof Error && error.message
              ? error.message
              : 'The picture would not take — try again.',
        })
        return 'failed'
      }
      const form = new FormData()
      form.append('file', file)
      const uploadRes = await fetch('/api/uploads', {
        method: 'POST',
        body: form,
        signal: controller.signal,
      })
      if (uploadRes.status === 401) return loginRequired()
      if (!uploadRes.ok) {
        finishGenerationActivity(artifactId, {
          error: uploadRes.status === 413
            ? 'That picture is too large — try a smaller one.'
            : 'The picture would not take — try again.',
        })
        return 'failed'
      }
      const uploaded = await uploadRes.json().catch(() => ({}))
      const imageUrl = typeof uploaded.url === 'string' ? uploaded.url : ''
      if (!imageUrl) {
        finishGenerationActivity(artifactId, {
          error: 'The picture would not take — try again.',
        })
        return 'failed'
      }
      imageUrls.push(imageUrl)
    }

    const payload: Record<string, unknown> = {
      text: input.text,
      clientToken: token,
      product,
      ...(imageUrls[0] ? { imageUrl: imageUrls[0] } : {}),
      ...(imageUrls.length > 1 ? { imageUrls } : {}),
    }
    stashGenerationRetry({
      artifactId,
      endpoint: '/api/binary/library',
      payload,
      title,
    })

    updateGenerationActivity(artifactId, { status: 'Unfurling and filing the card…' })

    const res = await fetch('/api/binary/library', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
      signal: controller.signal,
    })
    if (res.status === 401) return loginRequired()
    if (!res.ok) {
      finishGenerationActivity(artifactId, {
        error: 'The press jammed — try again.',
      })
      return 'failed'
    }
    const result = await res.json().catch(() => ({}))
    const items = Array.isArray(result.items) ? result.items as BinaryItem[] : []
    dispatchItems({ token, product, items, phase: result.phase || 'filed' })
    window.dispatchEvent(new Event(BINARY_POSTED_EVENT))

    let phase = (result.phase || 'filed') as BinaryPhase
    let urlId = typeof result.id === 'number' ? result.id : 0
    if (phase !== 'done') {
      updateGenerationActivity(artifactId, { status: phaseStatus(phase) })
      const deadline = Date.now() + 90_000
      while (Date.now() < deadline && phase !== 'done' && !stopped) {
        await new Promise(resolve => setTimeout(resolve, 2_200))
        if (stopped) break
        const enrich = await fetch('/api/binary/library', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            enrich: true,
            id: urlId || undefined,
            clientToken: token,
            product,
          }),
          signal: controller.signal,
        }).catch(() => null)
        if (enrich?.status === 401) return loginRequired()
        if (!enrich?.ok) {
          const status = await fetch(
            `/api/binary/library?token=${encodeURIComponent(token)}&product=${product}`,
            { cache: 'no-store' },
          ).catch(() => null)
          const data = await status?.json().catch(() => null)
          if (Array.isArray(data?.items) && data.items.length) {
            phase = data.phase || phase
            dispatchItems({ token, product, items: data.items, phase })
            if (phase === 'done') break
          }
          continue
        }
        const body = await enrich.json().catch(() => ({}))
        phase = (body.phase || phase) as BinaryPhase
        urlId = typeof body.id === 'number' ? body.id : urlId
        if (Array.isArray(body.items) && body.items.length) {
          dispatchItems({ token, product, items: body.items, phase })
        }
        updateGenerationActivity(artifactId, { status: phaseStatus(phase) })
      }
    }

    clearGenerationRetry()
    finishGenerationActivity(artifactId, {
      href: product === 'image' ? '/binary/image' : '/binary/text',
      title,
      status: 'Filed in Binary',
    })
    window.dispatchEvent(new Event(BINARY_POSTED_EVENT))
    return 'posted'
  } catch (error) {
    if (stopped || (error instanceof DOMException && error.name === 'AbortError')) {
      clearGenerationRetry()
      void chaseTrashBinaryPost(token)
      return 'stopped'
    }
    finishGenerationActivity(artifactId, {
      error: 'The press jammed — try again.',
    })
    return 'failed'
  } finally {
    window.removeEventListener(GENERATION_STOPPED_EVENT, onStopped)
    activeTokens.delete(token)
  }
}

export function reattachBinarySubmission(onPosted: () => void): () => void {
  if (typeof window === 'undefined') return () => undefined
  const working = readGenerationActivities().filter(row => {
    const token = binaryActivityToken(row.artifactId)
    return row.state === 'working' && Boolean(token) && !activeTokens.has(token!)
  })
  if (!working.length) return () => undefined

  const timers = working.map(activity => {
    const token = binaryActivityToken(activity.artifactId)!
    const artifactId = activity.artifactId
    const startedAt = activity.startedAt
    const product: BinaryProduct = activity.href.includes('/binary/image') ? 'image' : 'text'
    const timer = window.setInterval(() => {
      const current = readGenerationActivities().find(row => row.artifactId === artifactId)
      if (!current || current.state !== 'working') {
        window.clearInterval(timer)
        return
      }
      void fetch(
        `/api/binary/library?token=${encodeURIComponent(token)}&product=${product}`,
        { cache: 'no-store' },
      )
        .then(response => (response.ok ? response.json() : null))
        .then(data => {
          if (Array.isArray(data?.items) && data.items.length) {
            dispatchItems({ token, product, items: data.items, phase: data.phase })
            onPosted()
            if (data.phase === 'done' || Date.now() - startedAt > 150_000) {
              window.clearInterval(timer)
              clearGenerationRetry()
              finishGenerationActivity(artifactId, {
                status: data.phase === 'done' ? 'Filed in Binary' : 'The press may have jammed — check the grid.',
              })
            }
            return
          }
          if (Date.now() - startedAt > 150_000) {
            window.clearInterval(timer)
            finishGenerationActivity(artifactId, {
              error: 'The press may have jammed — check the grid, then try again.',
            })
          }
        })
        .catch(() => undefined)
    }, 2_500)
    return timer
  })

  return () => {
    for (const timer of timers) window.clearInterval(timer)
  }
}
