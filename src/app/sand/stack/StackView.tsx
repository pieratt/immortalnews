'use client'

import { useState, type ReactNode } from 'react'
import { artifactRenderUrl } from '@/lib/artifactRender'
import { ProfileArtifactCardMeta } from '../ProfileArtifactCard'
import SandVerticalCarousel from '../SandVerticalCarousel'
import type { SandHomeCarouselItem } from '../SandHomeCarousel'
import StackRails from './StackRails'

function StackGridCard({ item }: { item: SandHomeCarouselItem }) {
  return (
    <article className="sand-vstack-grid-card">
      <div className="sand-vstack-grid-face">
        <iframe
          className="sand-hero-slide-frame"
          src={artifactRenderUrl(item.artifactId, item.revisionId, { tilt: 'soft' })}
          title={item.title}
          tabIndex={-1}
          sandbox="allow-scripts allow-popups allow-popups-to-escape-sandbox"
          scrolling="no"
        />
      </div>
      <div className="sand-hero-meta sand-vstack-grid-meta">
        <ProfileArtifactCardMeta
          href={item.href}
          title={item.title}
          typeLabel={item.typeLabel}
          when=""
          byline={item.byline}
          artifactId={item.artifactId}
          postType="postcard"
          profileHref={item.profileHref}
          avatar={(
            <span
              className="public-feed-avatar"
              aria-hidden="true"
              style={{ background: item.aura }}
            >
              {item.avatarSrc && (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={item.avatarSrc} alt="" loading="lazy" />
              )}
            </span>
          )}
          canDelete={item.canDelete}
          canHide={item.canHide}
          hiddenFromHome={item.hiddenFromHome}
          reactions={item.reactions}
        />
      </div>
    </article>
  )
}

/**
 * Client shell for /stack and /stack/[handle]: left-rail view toggle
 * switches the live postcard column between the vertical carousel and a
 * 300px-wide auto-fill grid in the same panel.
 */
export default function StackView({
  items,
  loop = true,
  identity,
  children,
}: {
  items: SandHomeCarouselItem[]
  loop?: boolean
  identity?: ReactNode
  children?: ReactNode
}) {
  const [view, setView] = useState<'stack' | 'grid'>('stack')
  const gridOn = view === 'grid'

  return (
    <main
      className={`public-chat-stage sand-vstack-stage has-rails${gridOn ? ' is-grid' : ''}`}
      data-theme="front"
    >
      <StackRails
        identity={identity}
        viewToggle={(
          <button
            type="button"
            className={gridOn ? 'is-on' : ''}
            aria-pressed={gridOn}
            onClick={() => setView(gridOn ? 'stack' : 'grid')}
          >
            Grid
          </button>
        )}
      />
      {gridOn ? (
        <section className="sand-vstack-grid" aria-label="Postcard grid">
          {items.map(item => (
            <StackGridCard key={item.artifactId} item={item} />
          ))}
        </section>
      ) : (
        <SandVerticalCarousel items={items} loop={loop} />
      )}
      {children}
    </main>
  )
}
