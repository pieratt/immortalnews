'use client'

import { useState } from 'react'
import { oldePostedPictureUrl } from '@/lib/cloudinary'
import {
  oldeFaviconSrc,
  oldeLinkTitle,
  type OldeLink,
} from '@/lib/oldeLinks'

/**
 * The first list unit: one-line title + favicon rows. Hovering a row
 * summons the richest preview we have — OG / Iframely image, title,
 * description, host — riding the cursor the way picture peeks do.
 */
export default function OldeLinkList({ links }: { links: OldeLink[] }) {
  const [peek, setPeek] = useState<{ link: OldeLink; x: number; y: number } | null>(null)

  if (!links.length) return null

  return (
    <>
      <ul className="olde-link-list">
        {links.map(link => (
          <li key={link.url} className="olde-link-item">
            <a
              href={link.url}
              target="_blank"
              rel="noreferrer"
              className="olde-link-row"
              onMouseMove={event => {
                event.stopPropagation()
                setPeek({
                  link,
                  x: Math.max(16, Math.min(event.clientX + 20, window.innerWidth - 360)),
                  y: event.clientY,
                })
              }}
              onMouseLeave={() => setPeek(null)}
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={oldeFaviconSrc(link.url || link.host, 32)}
                alt=""
                className="olde-link-favicon"
                width={16}
                height={16}
              />
              <span className="olde-link-title">{oldeLinkTitle(link)}</span>
            </a>
          </li>
        ))}
      </ul>

      {peek && (
        <aside
          className="olde-link-peek"
          style={{
            left: peek.x,
            top: Math.max(16, Math.min(peek.y - 40, window.innerHeight - 420)),
          }}
        >
          {peek.link.image && (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={oldePostedPictureUrl(peek.link.image)} alt="" className="olde-link-peek-image" />
          )}
          <div className="olde-link-peek-body">
            <p className="olde-link-peek-title">{oldeLinkTitle(peek.link)}</p>
            {peek.link.description && (
              <p className="olde-link-peek-desc">{peek.link.description}</p>
            )}
            <p className="olde-link-peek-host">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={oldeFaviconSrc(peek.link.url || peek.link.host, 32)}
                alt=""
                className="olde-link-favicon"
                width={14}
                height={14}
              />
              {peek.link.host || 'link'}
            </p>
          </div>
        </aside>
      )}
    </>
  )
}
