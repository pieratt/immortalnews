'use client'

import React, { useState } from 'react'
import { useSession } from 'next-auth/react'
import useSWR from 'swr'
import {
  getYouTubeVideoId,
  isTwitterTweetUrl,
  isImageUrl,
  isPdfUrl,
} from '@/lib/utils'
import TwitterEmbed from '@/components/TwitterEmbed'
import { forumTweetId, type ForumEmbedData, type ForumTweet } from '@/lib/forumEmbeds'
import { forumFetcher } from './forumShared'
import './forum-embeds.css'

export type ForumUrlData = {
  id: number
  url: string
  domain?: string | null
  title?: string | null
  description?: string | null
  image1?: string | null
}

function getInstagramEmbedUrl(url: string): string | null {
  try {
    const parsed = new URL(url)
    if (!parsed.hostname.includes('instagram.com')) return null
    const postMatch = parsed.pathname.match(/^\/(p|reel)\/([a-zA-Z0-9_-]+)/)
    if (postMatch) {
      const [, type, shortcode] = postMatch
      return `https://www.instagram.com/${type}/${shortcode}/embed/`
    }
    return null
  } catch {
    return null
  }
}

function displayHostname(url: string) {
  try {
    return new URL(url).hostname.replace(/^www\./, '')
  } catch {
    return 'link'
  }
}

function LinkPreviewCard({ urlData }: { urlData: ForumUrlData }) {
  const domain = urlData.domain || displayHostname(urlData.url)
  const [thumbFailed, setThumbFailed] = useState(false)
  const thumbSrc = urlData.image1 && !thumbFailed ? urlData.image1 : null

  return (
    <a
      className={thumbSrc ? 'forum-link-preview' : 'forum-link-preview is-plain'}
      href={urlData.url}
      target="_blank"
      rel="noreferrer"
    >
      {thumbSrc && (
        <div className="forum-link-preview-thumb">
          <img src={thumbSrc} alt="" loading="lazy" onError={() => setThumbFailed(true)} />
        </div>
      )}
      <div className="forum-link-preview-text">
        <div className="forum-muted">{domain}</div>
        <div className="forum-link-preview-title">{urlData.title || urlData.url}</div>
        {urlData.description && (
          <div className="forum-link-preview-desc">{urlData.description}</div>
        )}
      </div>
    </a>
  )
}

function ForumYouTubeEmbed({ urlData }: { urlData: ForumUrlData }) {
  const youtubeId = getYouTubeVideoId(urlData.url)
  const [expanded, setExpanded] = useState(false)
  if (!youtubeId) return <LinkPreviewCard urlData={urlData} />

  if (expanded) {
    return (
      <div className="forum-embed forum-embed-youtube">
        <div className="forum-embed-chrome">
          <a href={urlData.url} target="_blank" rel="noreferrer" className="forum-muted forum-embed-chrome-url">
            {displayHostname(urlData.url)}
          </a>
          <button type="button" className="forum-muted forum-embed-collapse" onClick={() => setExpanded(false)}>
            collapse
          </button>
        </div>
        <div className="forum-embed-youtube-frame">
          <iframe
            src={`https://www.youtube.com/embed/${youtubeId}?rel=0`}
            title={urlData.title || 'YouTube video'}
            allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
            allowFullScreen
          />
        </div>
      </div>
    )
  }

  return (
    <button
      type="button"
      className="forum-embed forum-embed-youtube-thumb"
      onClick={() => setExpanded(true)}
      aria-label="Play YouTube video"
    >
      <div className="forum-embed-youtube-thumb-visual">
        <img
          src={`https://img.youtube.com/vi/${youtubeId}/mqdefault.jpg`}
          alt=""
          className="forum-embed-youtube-thumb-img"
        />
        <span className="forum-embed-youtube-play" aria-hidden />
      </div>
      <div className="forum-embed-youtube-meta">
        <div className="forum-muted">youtube</div>
        <div className="forum-link-preview-title">{urlData.title || 'YouTube video'}</div>
      </div>
    </button>
  )
}

function ForumInstagramEmbed({ urlData }: { urlData: ForumUrlData }) {
  const embedUrl = getInstagramEmbedUrl(urlData.url)
  if (!embedUrl) return <LinkPreviewCard urlData={urlData} />

  return (
    <div className="forum-embed forum-embed-instagram">
      <iframe src={embedUrl} title={urlData.title || 'Instagram post'} scrolling="no" />
    </div>
  )
}

function ForumImageEmbed({ urlData }: { urlData: ForumUrlData }) {
  const [failed, setFailed] = useState(false)
  const src = urlData.image1 || urlData.url
  if (failed) return <LinkPreviewCard urlData={urlData} />

  return (
    <a className="forum-embed forum-embed-image" href={urlData.url} target="_blank" rel="noreferrer">
      <img src={src} alt={urlData.title || ''} onError={() => setFailed(true)} />
    </a>
  )
}

export default function ForumLinkEmbed({ urlData }: { urlData: ForumUrlData }) {
  if (!urlData?.url) return null

  if (getYouTubeVideoId(urlData.url)) {
    return <ForumYouTubeEmbed urlData={urlData} />
  }

  if (isTwitterTweetUrl(urlData.url)) {
    return (
      <div className="forum-embed forum-embed-twitter">
        <TwitterEmbed url={urlData.url} fallbackText={urlData.title || urlData.description || undefined} />
      </div>
    )
  }

  if (getInstagramEmbedUrl(urlData.url)) {
    return <ForumInstagramEmbed urlData={urlData} />
  }

  if (isImageUrl(urlData.url)) {
    return <ForumImageEmbed urlData={urlData} />
  }

  if (isPdfUrl(urlData.url)) {
    return <LinkPreviewCard urlData={urlData} />
  }

  return <LinkPreviewCard urlData={urlData} />
}

const TWEET_LINK = /(https?:\/\/[^\s]+|@[A-Za-z0-9_]{1,15})/g

/** An address as a reader wants it: no scheme, and not the whole of a long one. */
function shortAddress(url: string) {
  const bare = url.replace(/^https?:\/\/(www\.)?/, '').replace(/\/$/, '')
  return bare.length > 42 ? `${bare.slice(0, 41)}…` : bare
}

function TweetText({ text }: { text: string }) {
  return (
    <>
      {text.split(TWEET_LINK).map((part, index) => {
        if (/^https?:\/\//.test(part)) {
          const url = part.replace(/[.,;:!?)]+$/, '')
          return (
            <React.Fragment key={index}>
              <a href={url} target="_blank" rel="noreferrer">{shortAddress(url)}</a>
              {part.slice(url.length)}
            </React.Fragment>
          )
        }
        if (/^@[A-Za-z0-9_]{1,15}$/.test(part)) {
          return <a key={index} href={`https://x.com/${part.slice(1)}`} target="_blank" rel="noreferrer">{part}</a>
        }
        return <React.Fragment key={index}>{part}</React.Fragment>
      })}
    </>
  )
}

const tweetDate = (at: string | null) => {
  if (!at) return ''
  const date = new Date(at)
  if (Number.isNaN(date.getTime())) return ''
  return date.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })
}

/** X serves a picture at several sizes: a post needs the middle one. */
const tweetPhoto = (src: string) => (src.includes('?') ? src : `${src}?name=medium`)

/** A tweet, drawn here from its words and pictures. Nothing of X's runs on the page. */
export function ForumTweetCard({ tweet }: { tweet: ForumTweet }) {
  const date = tweetDate(tweet.at)
  const video = tweet.video
  const ratio = video && video.width > 0 && video.height > 0 ? `${video.width} / ${video.height}` : '16 / 9'
  return (
    <div className="forum-tweet">
      <div className="forum-tweet-head">
        {tweet.avatar && <img className="forum-tweet-avatar" src={tweet.avatar} alt="" loading="lazy" />}
        <a className="forum-tweet-author" href={`https://x.com/${tweet.handle}`} target="_blank" rel="noreferrer">
          <span className="forum-tweet-name">{tweet.name}</span>
          <span className="forum-tweet-handle">@{tweet.handle}</span>
        </a>
      </div>
      {tweet.text && (
        <p className="forum-tweet-text">
          <TweetText text={tweet.text} />
          {tweet.more && '…'}
        </p>
      )}
      {tweet.photos.length > 0 && (
        <div className="forum-tweet-photos" data-count={Math.min(tweet.photos.length, 4)}>
          {tweet.photos.slice(0, 4).map(photo => (
            <img
              key={photo.src}
              src={tweetPhoto(photo.src)}
              alt=""
              loading="lazy"
              width={photo.width || undefined}
              height={photo.height || undefined}
            />
          ))}
        </div>
      )}
      {video && video.src && (
        <video
          className="forum-tweet-video"
          style={{ aspectRatio: ratio }}
          src={video.src}
          poster={video.poster || undefined}
          preload="none"
          playsInline
          controls={!video.gif}
          autoPlay={video.gif}
          loop={video.gif}
          muted={video.gif}
        />
      )}
      {video && !video.src && video.poster && (
        <a className="forum-tweet-still" href={tweet.url} target="_blank" rel="noreferrer" aria-label="Watch on X">
          <img src={video.poster} alt="" loading="lazy" style={{ aspectRatio: ratio }} />
          <span className="forum-embed-youtube-play" aria-hidden />
        </a>
      )}
      {tweet.quote && (
        <a className="forum-tweet-quote" href={tweet.quote.url} target="_blank" rel="noreferrer">
          <span className="forum-tweet-quote-author">
            <span className="forum-tweet-name">{tweet.quote.name}</span>
            <span className="forum-tweet-handle">@{tweet.quote.handle}</span>
          </span>
          {tweet.quote.text && <span className="forum-tweet-quote-text">{tweet.quote.text}</span>}
        </a>
      )}
      <p className="forum-tweet-foot">
        <a href={tweet.url} target="_blank" rel="noreferrer">
          {date ? `${date} · ` : ''}
          {tweet.more ? 'Read the rest on X' : 'View on X'}
        </a>
      </p>
    </div>
  )
}

const embedKey = (url: string) => `/api/forum/embed?url=${encodeURIComponent(url)}`

/** What the server found behind a link. Asked once a link, by members only, and kept for the visit. */
export function useForumEmbed(url: string | null | undefined) {
  const { status } = useSession()
  // A picture, and an Instagram post, are drawn from the address alone.
  const asks = Boolean(url) && status === 'authenticated' && !isImageUrl(url || '') && !getInstagramEmbedUrl(url || '')
  return useSWR<ForumEmbedData>(asks ? embedKey(url || '') : null, forumFetcher, {
    revalidateOnFocus: false,
    revalidateIfStale: false,
    revalidateOnReconnect: false,
    shouldRetryOnError: false,
    dedupingInterval: 10 * 60_000,
  })
}

function ForumEmbedFor({ url }: { url: string }) {
  const { data, isLoading } = useForumEmbed(url)
  const urlData: ForumUrlData = { id: 0, url }

  if (isImageUrl(url)) return <ForumImageEmbed urlData={urlData} />
  if (getInstagramEmbedUrl(url)) return <ForumInstagramEmbed urlData={urlData} />
  if (getYouTubeVideoId(url)) {
    // The picture of a video is known from its address: only its name waits on the server.
    return <ForumYouTubeEmbed urlData={{ ...urlData, title: data?.kind === 'video' ? data.title : null }} />
  }
  if (data?.kind === 'tweet') return <ForumTweetCard tweet={data.tweet} />
  if (forumTweetId(url) && isLoading) return <div className="forum-tweet is-waiting" aria-hidden />
  if (data?.kind === 'card') {
    return (
      <LinkPreviewCard
        urlData={{ ...urlData, domain: data.host, title: data.title, description: data.description, image1: data.image }}
      />
    )
  }
  return null
}

/** What is drawn under a post for the links in it. The links themselves stay in the text. */
export function ForumEmbeds({ urls }: { urls: string[] }) {
  if (!urls.length) return null
  return (
    <div className="forum-embeds">
      {urls.map(url => <ForumEmbedFor key={url} url={url} />)}
    </div>
  )
}
