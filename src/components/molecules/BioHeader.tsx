import React, { useState, useEffect } from 'react'
import { FilterColumns } from '../FilterColumns'

export interface BioHeaderProps {
  avatar: {
    src?: string | null
    src2?: string | null  // Secondary avatar for click-to-swap
    alt: string
    shape?: 'circle' | 'square'
    size?: 'small' | 'medium' | 'large'  // small=32px, medium=64px, large=default responsive
    fallbackColor?: string
    bannerColor?: string
    headerUrl?: string | null  // Optional header background image
  }
  onAvatarClick?: () => void  // Handler for avatar swap
  title?: string | null
  username: string
  description?: string | null
  website?: string | null
  location?: string | null
  generation?: number | null
  role?: string | null
  stats?: {
    domains?: number
    links?: number
    totalClicks?: number
    totalSaves?: number
    editors?: number
    members?: number
  }
  formatCounts?: {
    txt: number  // Text-only posts (no URL)
    pdf: number  // PDF links
    img: number  // Image links
    url: number  // Other URL posts
  }
  selectedFormat?: 'txt' | 'pdf' | 'img' | 'url' | null
  onFormatSelect?: (format: 'txt' | 'pdf' | 'img' | 'url' | null) => void
  variant?: 'user' | 'playlist' | 'domain'
  className?: string
  onSitesClick?: () => void
  onFollowClick?: () => void
  sitesOpen?: boolean
  allDomains?: Array<{ domain: string; count: number }>
  posts?: Array<{ 
    id?: number
    postId?: number
    comment?: string | null
    parentPostId?: number | null
    rootPostId?: number | null
    replyCount?: number
    url?: { url?: string; domain?: string | null; title?: string | null } | null 
  }>
  invertColors?: boolean
  isOwnProfile?: boolean
  isHomePage?: boolean
  onEditClick?: () => void
}

// Shared typography - one size, emphasis via weight/opacity
const baseFont = {
  fontFamily: "'Inter', sans-serif",
  fontSize: '11px',
  lineHeight: 1.6
}


/**
 * BioHeader component - Centered layout with avatar on top
 * Single font size with bold/opacity for hierarchy
 */
export function BioHeader({
  avatar,
  onAvatarClick,
  title,
  username,
  description,
  website,
  location,
  generation,
  role,
  stats,
  formatCounts,
  selectedFormat,
  onFormatSelect,
  variant = 'user',
  className = '',
  onSitesClick,
  onFollowClick,
  sitesOpen = false,
  allDomains = [],
  posts = [],
  invertColors = false,
  isOwnProfile = false,
  isHomePage = false,
  onEditClick
}: BioHeaderProps) {
  const isPlaylist = variant === 'playlist'
  const isDomain = variant === 'domain'
  
  const textColor = invertColors ? 'var(--c1)' : 'var(--c2)'
  const bgColor = invertColors ? 'var(--c2)' : 'var(--c1)'
  
  // Header preview state for real-time updates
  // null = no preview (use prop), '' = explicitly removed, string = preview URL
  const [previewHeaderUrl, setPreviewHeaderUrl] = useState<string | null>(null)
  const [previewAvatarUrl, setPreviewAvatarUrl] = useState<string | null>(null)
  
  // State to toggle between primary and secondary avatar
  const [showSecondaryAvatar, setShowSecondaryAvatar] = useState(false)
  
  // Handle avatar click to swap avatar AND invert colors
  const handleAvatarClick = () => {
    // Swap avatar if secondary exists
    if (avatar.src2) {
      setShowSecondaryAvatar(prev => !prev)
    }
    
    // Swap c1 and c2 colors by reading current values and inverting
    const currentC1 = getComputedStyle(document.documentElement).getPropertyValue('--c1').trim()
    const currentC2 = getComputedStyle(document.documentElement).getPropertyValue('--c2').trim()
    if (currentC1 && currentC2) {
      window.dispatchEvent(new CustomEvent('colorPreview', {
        detail: { color1: currentC2, color2: currentC1 }
      }))
    }
    
    onAvatarClick?.()
  }
  
  // Listen for header and avatar preview events
  useEffect(() => {
    const handleHeaderPreview = (e: CustomEvent) => {
      const { url, username: previewUsername } = e.detail
      if (previewUsername === username) {
        // url can be: null (revert), '' (removed), or a URL string
        setPreviewHeaderUrl(url === null ? null : url)
      }
    }
    const handleAvatarPreview = (e: CustomEvent) => {
      const { url, username: previewUsername } = e.detail
      if (previewUsername === username) {
        setPreviewAvatarUrl(url === null ? null : url)
      }
    }
    
    window.addEventListener('headerPreview', handleHeaderPreview as EventListener)
    window.addEventListener('avatarPreview', handleAvatarPreview as EventListener)
    return () => {
      window.removeEventListener('headerPreview', handleHeaderPreview as EventListener)
      window.removeEventListener('avatarPreview', handleAvatarPreview as EventListener)
    }
  }, [username])
  
  // Use preview URLs if available, otherwise use passed props
  // Empty string means explicitly removed (show no header)
  const displayHeaderUrl = previewHeaderUrl !== null 
    ? (previewHeaderUrl === '' ? null : previewHeaderUrl) 
    : avatar.headerUrl
  
  // Determine which avatar to show: primary or secondary
  const currentAvatarSrc = showSecondaryAvatar && avatar.src2 ? avatar.src2 : avatar.src
  const displayAvatarUrl = previewAvatarUrl !== null 
    ? (previewAvatarUrl === '' ? null : previewAvatarUrl) 
    : currentAvatarSrc
  
  if (isPlaylist) {
    return (
      <div 
        className={`bio-header ${className}`} 
        style={{ 
          display: 'flex', 
          flexDirection: 'column', 
          alignItems: 'flex-start',
          gap: '0',
          ...baseFont,
          color: textColor
        }}
      >
        <span style={{ fontWeight: 600 }}>@{username}</span>
        {description && <span className="bio-description">{description}</span>}
        {website && (
          <a 
            href={website} 
            target="_blank" 
            rel="noopener noreferrer" 
            style={{ color: 'inherit', textDecoration: 'underline', opacity: 0.5 }}
          >
            {website.replace(/^https?:\/\//, '')}
          </a>
        )}
      </div>
    )
  }
  
  const linkCount = stats?.links || 0
  const domainCount = stats?.domains || allDomains.length || 0
  const totalClicks = stats?.totalClicks || 0
  const totalSaves = stats?.totalSaves || 0
  const editorsCount = stats?.editors || 0
  const membersCount = stats?.members || 0
  
  // Generate initials for avatar fallback
  const initials = title 
    ? title.split(' ').map(w => w[0]).slice(0, 2).join('').toUpperCase()
    : (username?.[0]?.toUpperCase() || '?')
  
  // On the home page, show avatar with flanking stats and filters
  if (isHomePage) {
    return (
      <div 
        className={`bio-header ${className}`} 
        style={{ 
          display: 'flex', 
          flexDirection: 'column',
          alignItems: 'center',
          width: '100%',
          position: 'relative',
          paddingTop: '35px',
          paddingBottom: '0',
          boxSizing: 'border-box',
          ...baseFont,
          color: textColor
        }}
      >
        {/* Avatar - uses bio-avatar class (100px via CSS) with fallback initials */}
        <div 
          className="bio-avatar"
          onClick={handleAvatarClick}
          style={{
            borderRadius: '50%',
            backgroundColor: displayAvatarUrl ? 'transparent' : avatar.fallbackColor || 'var(--c2)',
            backgroundImage: displayAvatarUrl ? `url(${displayAvatarUrl})` : 'none',
            backgroundSize: 'cover',
            backgroundPosition: 'center',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            flexShrink: 0,
            marginBottom: '0',
            cursor: 'pointer',
            transition: 'transform 0.15s ease',
            outline: 'none',
            border: 'none'
          }}
          onMouseEnter={(e) => {
            (e.currentTarget as HTMLDivElement).style.transform = 'scale(1.05)'
          }}
          onMouseLeave={(e) => {
            (e.currentTarget as HTMLDivElement).style.transform = 'scale(1)'
          }}
          title="Click to invert colors">
          {!displayAvatarUrl && (
            <span style={{ 
              color: 'var(--c1)', 
              fontSize: '32px', 
              fontWeight: 600,
              opacity: 0.9
            }}>
              {initials}
            </span>
          )}
        </div>
        
        {/* Flanking stats row - Editors (left) | Visits (right) */}
        <div style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          width: '100%',
          marginTop: '-55px',
          marginBottom: '30px'
        }}>
          {/* Left column (50%) - Editors count */}
          <div style={{
            flex: '1 1 50%',
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            justifyContent: 'center',
            textAlign: 'center',
            transform: 'translateX(-20px)',
            fontFamily: "'Inter', sans-serif",
            fontSize: '11px',
            fontWeight: 400
          }}>
            <span style={{ opacity: 0.4 }}>
              {editorsCount}
            </span>
            <span style={{ opacity: 0.5 }}>
              Editors
            </span>
          </div>
          
          {/* Right column (50%) - Total Visitors */}
          <div style={{
            flex: '1 1 50%',
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            justifyContent: 'center',
            textAlign: 'center',
            transform: 'translateX(20px)',
            fontFamily: "'Inter', sans-serif",
            fontSize: '11px',
            fontWeight: 400
          }}>
            <span style={{ opacity: 0.4 }}>
              {totalClicks}
            </span>
            <span style={{ opacity: 0.5 }}>
              Visitors
            </span>
          </div>
        </div>
        
        {/* Description - centered below stats, matching header label style */}
        {description && (
          <div style={{
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            textAlign: 'center',
            marginTop: '10px',
            marginBottom: '16px',
            fontFamily: "'Inter', sans-serif",
            fontSize: '11px',
            fontWeight: 400
          }}>
            <span style={{ opacity: 0.5 }}>{description}</span>
          </div>
        )}
        
        {/* Filter Columns on front page */}
        {posts.length > 0 && (
          <div className="filter-columns-container" style={{ width: '100%', marginTop: '-10px' }}>
            <FilterColumns posts={posts} />
          </div>
        )}
      </div>
    )
  }
  
  return (
    <div 
      className={`bio-header ${className}`} 
      style={{ 
        display: 'flex', 
        flexDirection: 'column',
        alignItems: 'center',
        width: '100%',
        position: 'relative',
        paddingTop: '0', // No top padding - banner goes flush to top
        paddingBottom: '4px',
        paddingLeft: '0',
        paddingRight: '0',
        boxSizing: 'border-box',
        gap: '4px',
        ...baseFont,
        color: textColor
      }}
    >
      {/* Banner image at TOP - before avatar */}
      {/* When no header, add 50px spacer so content doesn't sit at very top */}
      {displayHeaderUrl ? (
        <div className="bio-header-image">
          <div className="bio-header-image-inner">
            <img src={displayHeaderUrl} alt="" />
          </div>
        </div>
      ) : (
        <div style={{ height: '50px' }} />
      )}
      
      {/* Avatar - centered, overlapping bottom of banner */}
      {/* Always clickable: swaps avatar (if src2 exists) and inverts page colors */}
      <div 
        className={avatar.size ? undefined : "bio-avatar"}
        onClick={handleAvatarClick}
        style={{
          width: avatar.size === 'small' ? '32px' : avatar.size === 'medium' ? '64px' : undefined,
          height: avatar.size === 'small' ? '32px' : avatar.size === 'medium' ? '64px' : undefined,
          borderRadius: isDomain ? '0' : (avatar.shape === 'square' ? '8px' : '50%'),
          backgroundColor: 'transparent',
          backgroundImage: displayAvatarUrl ? `url(${displayAvatarUrl})` : 'none',
          backgroundSize: 'cover',
          backgroundPosition: 'center',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          flexShrink: 0,
          position: 'relative',
          zIndex: 1,
          marginTop: displayHeaderUrl ? '30px' : (avatar.size === 'small' ? '16px' : '0'),
          cursor: 'pointer',
          transition: 'transform 0.15s ease',
          outline: 'none',
          border: 'none'
        }}
        onMouseEnter={(e) => {
          (e.currentTarget as HTMLDivElement).style.transform = 'scale(1.05)'
        }}
        onMouseLeave={(e) => {
          (e.currentTarget as HTMLDivElement).style.transform = 'scale(1)'
        }}
        title="Click to invert colors"
      >
        {!displayAvatarUrl && (
          <span style={{ 
            color: textColor, 
            fontSize: '32px', 
            fontWeight: 600,
            opacity: 0.9
          }}>
            {initials}
          </span>
        )}
      </div>
      
      {/* Flanking stats row - 50/50 split columns, center line at 50% horizon of avatar */}
      {/* Hide for domain pages */}
      {!isDomain && (
      <div style={{
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        width: '100%',
        marginTop: '-55px',
        marginBottom: '0px'
      }}>
        {/* Left column (50%) - Role / Version */}
        <div style={{
          flex: '1 1 50%',
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          justifyContent: 'center',
          textAlign: 'center',
          transform: 'translateX(-20px)',
          fontFamily: "'Inter', sans-serif",
          fontSize: '11px',
          fontWeight: 400
        }}>
          <span style={{ opacity: 0.5 }}>
            {role ? role.charAt(0).toUpperCase() + role.slice(1).toLowerCase() : 'Member'}
          </span>
          <span style={{ opacity: 0.4 }}>
            v{(generation ?? 1) - 1}
          </span>
        </div>
        
        {/* Right column (50%) - Username / Ratio */}
        <div style={{
          flex: '1 1 50%',
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          justifyContent: 'center',
          textAlign: 'center',
          transform: 'translateX(20px)',
          fontFamily: "'Inter', sans-serif",
          fontSize: '11px',
          fontWeight: 400
        }}>
          <span style={{ opacity: 0.5 }}>
            @{username}
          </span>
          <span style={{ opacity: 0.4 }}>
            μ{linkCount > 0 ? (totalClicks / linkCount).toFixed(1) : '0'}
          </span>
        </div>
      </div>
      )}
      
      {/* Bio content - centered below avatar: name, description, location */}
      <div style={{
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        gap: '0px',
        textAlign: 'center',
        marginTop: '30px'
      }}>
        {/* Title with Edit button */}
        <div style={{ display: 'flex', alignItems: 'baseline', gap: '8px', justifyContent: 'center', marginBottom: '2px' }}>
          {title && (
            <span style={{ 
              fontWeight: 600, 
              fontFamily: "'PP Neue Montreal', sans-serif", 
              fontSize: '14px',
              lineHeight: 1.3,
              color: 'color-mix(in srgb, var(--c2) 92%, var(--c1))'
            }}>{title}</span>
          )}
          {onEditClick && (
            <button
              onClick={onEditClick}
              style={{
                background: 'none',
                border: 'none',
                padding: 0,
                cursor: 'pointer',
                color: 'inherit',
                ...baseFont,
                opacity: 0.5,
                textDecoration: 'none'
              }}
              onMouseEnter={(e) => e.currentTarget.style.textDecoration = 'underline'}
              onMouseLeave={(e) => e.currentTarget.style.textDecoration = 'none'}
            >
              Edit
            </button>
          )}
        </div>
        
        {/* Description - regular weight */}
        {description && (
          <span style={{ 
            fontWeight: 400, 
            fontFamily: "'PP Neue Montreal', sans-serif", 
            fontSize: '14px',
            lineHeight: 1.3,
            color: 'color-mix(in srgb, var(--c2) 92%, var(--c1))'
          }}>{description}</span>
        )}
        
        {/* Location only (website moved to top left) */}
        {location && (
          <div style={{ 
            display: 'flex',
            alignItems: 'center',
            gap: '8px',
            fontFamily: "'Inter', sans-serif",
            fontSize: '11px',
            opacity: 0.5,
            marginTop: '4px'
          }}>
            <span>{location}</span>
          </div>
        )}
      </div>
      
      {/* Filter Columns - Posts (left) + Sites (right) */}
      {posts.length > 0 && (
        <FilterColumns posts={posts} />
      )}
    </div>
  )
}
