'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import useSWR from 'swr'
import { forumAgo } from '@/lib/forumRows'
import { forumSkin } from './forumSkins'
import { setForumSkin, setLiveSkin, useForumSkin } from './ForumSkin'

type Version = {
  id: number
  prompt: string
  summary: string
  generated: boolean
  by: string
  at: string
  published: boolean
}

type Note = { summary: string; missed: number; dropped: string[]; changed: boolean }

type Workshop = {
  skin: string
  cap: number
  left: number
  source: string
  css: string | null
  version: number | null
  published: number | null
  draft: boolean
  versions: Version[]
  note?: Note
}

class Refused extends Error {
  constructor(message: string, public status: number) {
    super(message)
  }
}

async function ask(url: string, body?: unknown): Promise<Workshop> {
  const res = await fetch(url, body
    ? { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }
    : undefined)
  const data = await res.json().catch(() => ({}))
  if (!res.ok) throw new Refused(data?.error || 'That did not work. Try again.', res.status)
  return data as Workshop
}

/**
 * The workshop for one skin. The author types what should change, the
 * stylesheet is rewritten, and this device shows the result straight away as a
 * draft. Nobody else sees it until it is published.
 */
export default function ForumSkinWorkshop({ id }: { id: string }) {
  const skin = forumSkin(id)
  const url = `/api/forum/skins/${id}/workshop`
  const worn = useForumSkin()
  const { data, error, mutate } = useSWR<Workshop, Refused>(skin?.workshop ? url : null, (key: string) => ask(key), {
    revalidateOnFocus: false,
    shouldRetryOnError: false,
  })
  const [request, setRequest] = useState('')
  const [busy, setBusy] = useState<string | null>(null)
  const [problem, setProblem] = useState('')
  const [note, setNote] = useState<Note | null>(null)
  const [typed, setTyped] = useState<string | null>(null)

  // What the server says is being worked on is what this device shows.
  useEffect(() => {
    if (!data) return
    const version = data.draft ? data.version : data.published
    if (data.css && version != null) setLiveSkin({ skin: data.skin, version, css: data.css, draft: data.draft })
    else setLiveSkin(null)
  }, [data])

  if (!skin?.workshop) return <p className="forum-empty">There is no workshop for that skin.</p>

  const act = async (action: string, more: Record<string, unknown> = {}) => {
    if (busy) return null
    setBusy(action)
    setProblem('')
    try {
      const next = await ask(url, { action, ...more })
      setNote(next.note || null)
      setTyped(null)
      await mutate(next, { revalidate: false })
      return next
    } catch (caught) {
      setProblem(caught instanceof Refused ? caught.message : 'That did not work. Try again.')
      return null
    } finally {
      setBusy(null)
    }
  }

  const change = async (event: React.FormEvent) => {
    event.preventDefault()
    if (!request.trim()) return
    if (await act('change', { request })) setRequest('')
  }

  return (
    <div className="forum-workshop">
      <div className="forum-page-head">
        <h1>
          {skin.name}
          <span className="forum-page-count">workshop</span>
        </h1>
      </div>

      {error ? (
        <p className="forum-empty">{error.status === 401 ? 'Sign in to open the workshop.' : error.message}</p>
      ) : !data ? (
        <p className="forum-empty">Loading…</p>
      ) : (
        <>
          <p className="forum-workshop-lede">
            Say what should change and the stylesheet is rewritten to match. You see it at once, here and on
            every page of the club. Nobody else does until you publish it.
          </p>

          {worn !== skin.id && (
            <p className="forum-workshop-warn">
              You are not wearing {skin.name}, so nothing you change will show.{' '}
              <button type="button" className="forum-text-button" onClick={() => setForumSkin(skin.id)}>
                Wear it
              </button>
            </p>
          )}

          <form className="forum-workshop-ask" onSubmit={change}>
            <label htmlFor="forum-workshop-request">What should change?</label>
            <textarea
              id="forum-workshop-request"
              rows={4}
              maxLength={2000}
              value={request}
              onChange={event => setRequest(event.target.value)}
              placeholder="Tighten the rail. Set the thread titles a size smaller."
              disabled={busy === 'change'}
            />
            <div className="forum-workshop-row">
              <button
                type="submit"
                className="forum-workshop-button is-main"
                disabled={Boolean(busy) || !request.trim() || data.left < 1}
              >
                {busy === 'change' ? 'Rewriting…' : 'Change it'}
              </button>
              <span className="forum-workshop-left">
                {busy === 'change'
                  ? 'This can take up to a minute.'
                  : data.left < 1
                    ? 'That is all of today’s changes. There will be more tomorrow.'
                    : `${data.left} of ${data.cap} changes left today`}
              </span>
            </div>
          </form>

          {problem && <p className="forum-workshop-problem" role="alert">{problem}</p>}

          {note && (
            <div className="forum-workshop-note" role="status">
              {note.summary && <p>{note.summary}</p>}
              {!note.changed && <p>Nothing in the stylesheet changed.</p>}
              {note.missed > 0 && (
                <p>
                  {note.missed === 1 ? 'One of its edits' : `${note.missed} of its edits`} could not be placed, so
                  part of this may be missing. Ask again for what is not there.
                </p>
              )}
              {note.dropped.length > 0 && (
                <p>Left out, because a skin may not hold it: {note.dropped.join(', ')}.</p>
              )}
            </div>
          )}

          <div className="forum-workshop-state">
            {data.draft ? (
              <>
                <p>This is a draft. Only you can see it.</p>
                <div className="forum-workshop-row">
                  <button
                    type="button"
                    className="forum-workshop-button is-main"
                    disabled={Boolean(busy) || data.version == null}
                    onClick={() => act('publish', { version: data.version })}
                  >
                    {busy === 'publish' ? 'Publishing…' : 'Publish to everyone'}
                  </button>
                  <button
                    type="button"
                    className="forum-workshop-button"
                    disabled={Boolean(busy)}
                    onClick={() => (data.published != null ? act('use', { version: data.published }) : act('reset'))}
                  >
                    Throw the draft away
                  </button>
                </div>
              </>
            ) : data.published != null ? (
              <p>This is published. Everyone wearing {skin.name} sees it.</p>
            ) : (
              <p>This is {skin.name} as it was first built. Everyone wearing it sees this.</p>
            )}
          </div>

          {data.versions.length > 0 && (
            <section className="forum-workshop-history">
              <h2>Versions</h2>
              <ol>
                {data.versions.map(version => (
                  <li key={version.id} className={version.id === data.version ? 'is-now' : undefined}>
                    <div className="forum-workshop-version">
                      <span>
                        {version.id} · {forumAgo(version.at)} · <Link href={`/forum/u/${version.by}`}>@{version.by}</Link>
                        {version.id === data.version && ' · you are looking at this'}
                        {version.published && ' · published'}
                      </span>
                      {version.id !== data.version && (
                        <button
                          type="button"
                          className="forum-text-button"
                          disabled={Boolean(busy)}
                          onClick={() => act('use', { version: version.id })}
                        >
                          Go back to this
                        </button>
                      )}
                    </div>
                    <p className="forum-workshop-prompt">{version.prompt}</p>
                    {version.summary && <p className="forum-workshop-summary">{version.summary}</p>}
                  </li>
                ))}
              </ol>
            </section>
          )}

          <details className="forum-workshop-sheet">
            <summary>The stylesheet</summary>
            <p className="forum-workshop-hint">
              You can change it by hand too. Rules that name the logo or the bomb, and anything that loads a
              file, are left out when it is saved.
            </p>
            <textarea
              aria-label="The stylesheet"
              spellCheck={false}
              rows={18}
              value={typed ?? data.source}
              onChange={event => setTyped(event.target.value)}
            />
            <div className="forum-workshop-row">
              <button
                type="button"
                className="forum-workshop-button"
                disabled={Boolean(busy) || typed == null || typed === data.source}
                onClick={() => act('save', { source: typed })}
              >
                {busy === 'save' ? 'Saving…' : 'Save what I typed'}
              </button>
            </div>
          </details>

          <div className="forum-workshop-ends">
            {data.version != null && (
              <button type="button" className="forum-text-button" disabled={Boolean(busy)} onClick={() => act('reset')}>
                Start again from {skin.name} as first built
              </button>
            )}
            {data.published != null && (
              <button
                type="button"
                className="forum-text-button"
                disabled={Boolean(busy)}
                onClick={() => act('unpublish')}
              >
                Take the published version down for everyone
              </button>
            )}
          </div>
        </>
      )}
    </div>
  )
}
