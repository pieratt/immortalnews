import React, { useEffect, useMemo, useState } from 'react'
import Link from 'next/link'
import { TopNav } from './TopNav'
import { useSession, signOut } from 'next-auth/react'

// Generate random gradient for top nav bar (same treatment as link cards)
function useNavGradient() {
  return useMemo(() => {
    const baseAngles = [45, 180, 90, 270, 135, 315, 0, 225]
    const baseAngle = baseAngles[Math.floor(Math.random() * 8)]
    const variation = Math.floor(Math.random() * 31) - 15
    const angle = (baseAngle + variation + 360) % 360
    const gradientType = Math.random() > 0.5 ? 0 : 1
    
    const high = 'color-mix(in srgb, var(--c2) 8%, transparent)'
    const low = 'color-mix(in srgb, var(--c2) 2%, transparent)'
    
    return gradientType === 0
      ? `linear-gradient(${angle}deg, ${high} 0%, ${low} 100%)`
      : `linear-gradient(${angle}deg, ${low} 0%, ${high} 100%)`
  }, [])
}

interface PageLayoutProps {
  children: React.ReactNode
  bioHeader?: React.ReactNode  // Bio section at top of main content
  pageHeader?: React.ReactNode  // Full-width header above columns
  breadcrumb?: React.ReactNode  // Breadcrumb navigation
  style?: React.CSSProperties
  className?: string
  userColors?: { color1: string; color2: string }
  transparentNav?: boolean  // Make top nav transparent
  showBanner?: boolean  // Show color banner behind nav
  showNavBand?: boolean  // Show narrow color band behind just the nav
  topNavProps?: {
    bucket?: string
    currentUser?: { id: number; username: string; title: string | null; color1: string; color2: string; description?: string | null; website?: string | null; avatarUrl?: string | null }
    onAdded?: () => void
    onEdited?: () => void
    pageTitle?: string
    homeHref?: string
    forumMode?: boolean
    profileBase?: string
  }
}

export default function PageLayout({ 
  children, 
  bioHeader,
  pageHeader,
  breadcrumb,
  style, 
  className = "",
  userColors,
  transparentNav = false,
  showBanner = false,
  showNavBand = false,
  topNavProps
}: PageLayoutProps) {
  const { data: session } = useSession()
  const navGradient = useNavGradient()
  
  // Preview colors for real-time editing (overrides userColors when set)
  const [previewColors, setPreviewColors] = useState<{ color1: string; color2: string } | null>(null)
  
  // Listen for color preview events from ColorPicker
  useEffect(() => {
    const handleColorPreview = (e: CustomEvent) => {
      const { color1, color2 } = e.detail
      if (color1 && color2) {
        setPreviewColors({ color1, color2 })
      } else {
        setPreviewColors(null) // Clear preview (on cancel)
      }
    }
    
    window.addEventListener('colorPreview', handleColorPreview as EventListener)
    return () => {
      window.removeEventListener('colorPreview', handleColorPreview as EventListener)
    }
  }, [])
  
  // Use preview colors if set, otherwise use prop colors
  const activeColors = previewColors || userColors
  
  // Set CSS variables when colors change (for global document-level access)
  useEffect(() => {
    if (activeColors) {
      document.documentElement.style.setProperty('--c1', activeColors.color1)
      document.documentElement.style.setProperty('--c2', activeColors.color2)
      if (typeof document !== 'undefined' && document.body) {
        document.body.style.setProperty('--c1', activeColors.color1)
        document.body.style.setProperty('--c2', activeColors.color2)
      }
    }
  }, [activeColors])

  // Apply colors as inline styles AND CSS custom properties for immediate effect during render
  // This prevents flash by ensuring colors are applied during the render phase, not after via useEffect
  const containerStyle: React.CSSProperties = {
    ...style,
    overflow: 'visible',
    // Apply colors directly as inline styles for immediate effect
    ...(activeColors ? {
      '--c1': activeColors.color1,
      '--c2': activeColors.color2,
      backgroundColor: activeColors.color1,
      color: activeColors.color2,
    } as React.CSSProperties : {})
  }

  return (
    <div 
      style={containerStyle}
      className={`layout-container ${className}`}
    >
      {/* Full-width page header (for playlist pages) */}
      {pageHeader && (
        <div style={{ 
          width: '100%', 
          marginBottom: '0' 
        }}>
          {pageHeader}
        </div>
      )}
      
      {/* Header band - contains nav and bio with inverted colors */}
      {showBanner && (
        <div style={{
          backgroundColor: 'var(--c2)',
          color: 'var(--c1)',
          width: '100%',
          paddingBottom: '8px'
        }}>
          {/* Top Navigation - sticky */}
          {topNavProps && (
            <div style={{
              position: 'sticky',
              top: 0,
              zIndex: 100,
              backgroundColor: 'var(--c2)'
            }}>
              <div style={{
                width: '100%',
                maxWidth: '100%',
                padding: '0 24px',
                margin: '0 auto',
                height: '37px',
                display: 'flex',
                alignItems: 'center',
                color: 'var(--c1)',
                boxSizing: 'border-box'
              }}>
                <TopNav {...topNavProps} invertColors={true} />
              </div>
            </div>
          )}
          
          {/* Bio header inside banner - centered to match feed */}
          {bioHeader && (
            <div className="content-column" style={{
              width: '100%',
              padding: '0 16px',
              margin: '0 auto',
              boxSizing: 'border-box'
            }}>
              {bioHeader}
            </div>
          )}
        </div>
      )}
      
      {/* Non-banner mode: nav and bio outside banner - fixed at top with gradient background */}
      {!showBanner && topNavProps && (
        <div 
          className="top-nav-overlay"
          style={{
            position: 'fixed',
            top: 0,
            left: 0,
            right: 0,
            zIndex: 100,
            color: 'var(--c2)',
            background: 'transparent'
          }}
        >
          <div 
            className="top-nav-inner"
            style={{
              width: '100%',
              height: '28px',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              boxSizing: 'border-box'
            }}
          >
            <TopNav {...topNavProps} invertColors={false} />
          </div>
        </div>
      )}
      
      {/* Single column layout body - responsive width */}
      <div 
        className="layout-body-single content-column" 
        style={{ 
          position: 'relative', 
          zIndex: 1, 
          paddingTop: showBanner ? '16px' : '0',
          width: '100%',
          margin: '0 auto',
          boxSizing: 'border-box'
        }}
      >
        <main className="main-content-single">
          <div className="main-content-inner">
            {/* Bio header at top */}
            {!showBanner && bioHeader && (
              <div 
                style={{ 
                  marginBottom: '8px', 
                  paddingTop: '0',
                  width: '100%'
                }}
              >
                {bioHeader}
              </div>
            )}
            
            {children}
          </div>
        </main>
      </div>
      
      {/* Footer - center aligned in viewport with extra scroll space */}
      <div style={{ 
        marginTop: '100px',
        marginBottom: '0',
        paddingBottom: '60vh',
        width: '100%',
        boxSizing: 'border-box',
        display: 'flex',
        justifyContent: 'center'
      }}>
        <div style={{ 
          display: 'flex', 
          flexDirection: 'column',
          gap: '0',
          alignItems: 'center', 
          justifyContent: 'center',
          lineHeight: '2.2'
        }}>
          <Link href="/" className="type-tiny nav-link" style={{ 
            textDecoration: 'none', 
            color: 'var(--c2)', 
            opacity: 0.5 
          }}>
            Home
          </Link>
          <Link href="/about" className="type-tiny nav-link" style={{ 
            textDecoration: 'none', 
            color: 'var(--c2)', 
            opacity: 0.5 
          }}>
            About
          </Link>
          {session && (
            <button 
              onClick={() => signOut({ callbackUrl: '/' })} 
              className="type-tiny nav-link" 
              style={{ 
                background: 'transparent', 
                color: 'var(--c2)', 
                opacity: 0.5, 
                border: 'none',
                cursor: 'pointer',
                padding: 0,
                textDecoration: 'none'
              }}
            >
              Sign out
            </button>
          )}
        </div>
      </div>
    </div>
  )
}
