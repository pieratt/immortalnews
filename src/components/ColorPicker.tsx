'use client'

import React, { useState, useRef, useEffect, useCallback } from 'react'
import { createPortal } from 'react-dom'
import { getOptimizedAvatarUrl } from '@/lib/cloudinary'

interface ImageHistoryItem {
  type: 'avatar' | 'header'
  url: string
  publicId: string
  usedAt: string
}

interface ColorPickerProps {
  isOpen: boolean
  onClose: () => void
  onSave: (color1: string, color2: string) => void
  initialColor1: string
  initialColor2: string
  currentUser: {
    id: number
    username: string
    title: string | null
    color1: string
    color2: string
    description?: string | null
    website?: string | null
    location?: string | null
    avatarUrl?: string | null
    avatarUrl2?: string | null
    headerUrl?: string | null
    imageHistory?: ImageHistoryItem[]
  }
  isPlaylist?: boolean  // If true, updates playlist instead of user profile
}

export default function ColorPicker({ 
  isOpen, 
  onClose, 
  onSave, 
  initialColor1, 
  initialColor2, 
  currentUser,
  isPlaylist = false
}: ColorPickerProps) {
  const [color1, setColor1] = useState(initialColor1)
  const [color2, setColor2] = useState(initialColor2)
  const [color1Hex, setColor1Hex] = useState(initialColor1)
  const [color2Hex, setColor2Hex] = useState(initialColor2)
  const [avatarPreview, setAvatarPreview] = useState<string | null>(null)
  const [pendingAvatarData, setPendingAvatarData] = useState<{ publicId: string; url: string } | null>(null)
  const [headerPreview, setHeaderPreview] = useState<string | null>(null)
  const [pendingHeaderData, setPendingHeaderData] = useState<{ publicId: string; url: string } | null>(null)
  const [isUploading, setIsUploading] = useState(false)
  const [isUploadingHeader, setIsUploadingHeader] = useState(false)
  
  // Secondary avatar state
  const [avatar2Preview, setAvatar2Preview] = useState<string | null>(null)
  const [pendingAvatar2Data, setPendingAvatar2Data] = useState<{ publicId: string; url: string } | null>(null)
  const [saveError, setSaveError] = useState<string | null>(null)
  const updateTimeoutRef = useRef<NodeJS.Timeout | null>(null)
  
  // EyeDropper support
  const [eyeDropperSupported, setEyeDropperSupported] = useState(false)
  
  // Modal drag state
  const [isDraggingModal, setIsDraggingModal] = useState(false)
  const [modalPosition, setModalPosition] = useState({ x: 0, y: 0 })
  const [dragStart, setDragStart] = useState({ x: 0, y: 0 })
  const modalRef = useRef<HTMLDivElement>(null)
  const [mounted, setMounted] = useState(false)
  const [portalEl, setPortalEl] = useState<HTMLElement | null>(null)

  // Profile fields
  const [name, setName] = useState<string>(currentUser.title || '')
  const [username, setUsername] = useState<string>(currentUser.username)
  const [bio, setBio] = useState<string>('')
  const [website, setWebsite] = useState<string>('')
  const [location, setLocation] = useState<string>('')
  
  // Tab state for modal navigation
  const [activeTab, setActiveTab] = useState<'profile' | 'images'>('profile')
  
  // HSB picker state
  const [activeColor, setActiveColor] = useState<1 | 2>(1)
  const [hue, setHue] = useState(0)
  const [saturation, setSaturation] = useState(1)
  const [brightness, setBrightness] = useState(1)
  const [isDraggingSB, setIsDraggingSB] = useState(false)
  const [isDraggingHue, setIsDraggingHue] = useState(false)
  const sbCanvasRef = useRef<HTMLCanvasElement>(null)
  const hueCanvasRef = useRef<HTMLCanvasElement>(null)

  // Color conversion helpers
  const hexToHsv = useCallback((hex: string): { h: number; s: number; v: number } => {
    const r = parseInt(hex.slice(1, 3), 16) / 255
    const g = parseInt(hex.slice(3, 5), 16) / 255
    const b = parseInt(hex.slice(5, 7), 16) / 255
    const max = Math.max(r, g, b), min = Math.min(r, g, b)
    const d = max - min
    let h = 0
    if (d !== 0) {
      if (max === r) h = ((g - b) / d) % 6
      else if (max === g) h = (b - r) / d + 2
      else h = (r - g) / d + 4
      h = Math.round(h * 60)
      if (h < 0) h += 360
    }
    const s = max === 0 ? 0 : d / max
    return { h, s, v: max }
  }, [])

  const hsvToHex = useCallback((h: number, s: number, v: number): string => {
    const c = v * s
    const x = c * (1 - Math.abs(((h / 60) % 2) - 1))
    const m = v - c
    let r = 0, g = 0, b = 0
    if (h < 60) { r = c; g = x; b = 0 }
    else if (h < 120) { r = x; g = c; b = 0 }
    else if (h < 180) { r = 0; g = c; b = x }
    else if (h < 240) { r = 0; g = x; b = c }
    else if (h < 300) { r = x; g = 0; b = c }
    else { r = c; g = 0; b = x }
    const toHex = (n: number) => Math.round((n + m) * 255).toString(16).padStart(2, '0')
    return `#${toHex(r)}${toHex(g)}${toHex(b)}`.toUpperCase()
  }, [])

  // Draw the saturation/brightness square
  const drawSBCanvas = useCallback(() => {
    const canvas = sbCanvasRef.current
    if (!canvas) return
    const ctx = canvas.getContext('2d')
    if (!ctx) return
    const { width, height } = canvas
    
    // Fill with hue color
    ctx.fillStyle = `hsl(${hue}, 100%, 50%)`
    ctx.fillRect(0, 0, width, height)
    
    // White gradient (left to right)
    const whiteGrad = ctx.createLinearGradient(0, 0, width, 0)
    whiteGrad.addColorStop(0, 'rgba(255,255,255,1)')
    whiteGrad.addColorStop(1, 'rgba(255,255,255,0)')
    ctx.fillStyle = whiteGrad
    ctx.fillRect(0, 0, width, height)
    
    // Black gradient (bottom to top)
    const blackGrad = ctx.createLinearGradient(0, 0, 0, height)
    blackGrad.addColorStop(0, 'rgba(0,0,0,0)')
    blackGrad.addColorStop(1, 'rgba(0,0,0,1)')
    ctx.fillStyle = blackGrad
    ctx.fillRect(0, 0, width, height)
  }, [hue])

  // Draw the hue slider
  const drawHueCanvas = useCallback(() => {
    const canvas = hueCanvasRef.current
    if (!canvas) return
    const ctx = canvas.getContext('2d')
    if (!ctx) return
    const { width, height } = canvas
    
    const grad = ctx.createLinearGradient(0, 0, width, 0)
    for (let i = 0; i <= 360; i += 30) {
      grad.addColorStop(i / 360, `hsl(${i}, 100%, 50%)`)
    }
    ctx.fillStyle = grad
    ctx.fillRect(0, 0, width, height)
  }, [])

  // Setup portal and check EyeDropper support
  useEffect(() => {
    setMounted(true)
    // Check EyeDropper API support
    setEyeDropperSupported('EyeDropper' in window)
    
    let el = document.getElementById('wvrld-modal-root') as HTMLElement | null
    if (!el) {
      el = document.createElement('div')
      el.id = 'wvrld-modal-root'
      el.style.position = 'fixed'
      el.style.inset = '0'
      el.style.zIndex = '2147483647'
      el.style.pointerEvents = 'none'
      document.body.appendChild(el)
    }
    setPortalEl(el)
  }, [])

  useEffect(() => {
    if (!portalEl) return
    portalEl.style.pointerEvents = isOpen ? 'auto' : 'none'
  }, [isOpen, portalEl])

  // EyeDropper handler
  const openEyeDropper = useCallback(async (which: 1 | 2) => {
    if (!eyeDropperSupported) return
    
    try {
      const eyeDropper = new (window as any).EyeDropper()
      const result = await eyeDropper.open()
      const hex = result.sRGBHex.toUpperCase()
      
      if (which === 1) {
        setColor1(hex); setColor1Hex(hex)
      } else {
        setColor2(hex); setColor2Hex(hex)
      }
      
      // Update HSV picker to reflect the picked color
      const { h, s, v } = hexToHsv(hex)
      setHue(h)
      setSaturation(s)
      setBrightness(v)
    } catch (e) {
      // User cancelled (pressed Escape) - do nothing
    }
  }, [eyeDropperSupported, hexToHsv])

  // Immediate update function for real-time feedback
  const updateCSSVariables = useCallback((newColor1: string, newColor2: string) => {
    // Dispatch event for PageLayout to update its inline styles
    window.dispatchEvent(new CustomEvent('colorPreview', { 
      detail: { color1: newColor1, color2: newColor2 } 
    }))
    // Also update CSS variables directly for elements that use them
    document.documentElement.style.setProperty('--c1', newColor1)
    document.documentElement.style.setProperty('--c2', newColor2)
    if (typeof document !== 'undefined' && document.body) {
      document.body.style.setProperty('--c1', newColor1)
      document.body.style.setProperty('--c2', newColor2)
    }
  }, [])

  // Throttled update function for better performance (only used for cleanup)
  const throttledUpdate = useCallback(() => {
    if (updateTimeoutRef.current) {
      clearTimeout(updateTimeoutRef.current)
    }
    
    updateTimeoutRef.current = setTimeout(() => {
      // Ensure CSS variables are in sync
      document.documentElement.style.setProperty('--c1', color1)
      document.documentElement.style.setProperty('--c2', color2)
      if (typeof document !== 'undefined' && document.body) {
        document.body.style.setProperty('--c1', color1)
        document.body.style.setProperty('--c2', color2)
      }
    }, 100) // Cleanup timeout
  }, [color1, color2])

  // Initialize profile fields when modal opens
  useEffect(() => {
    if (!isOpen) return
    setName(currentUser.title || '')
    setUsername(currentUser.username)
    setBio((currentUser as any).description || '')
    setWebsite((currentUser as any).website || '')
    setLocation((currentUser as any).location || '')
    // Initialize HSV from color1
    if (/^#[0-9A-F]{6}$/i.test(color1)) {
      const { h, s, v } = hexToHsv(color1)
      setHue(h)
      setSaturation(s)
      setBrightness(v)
    }
  }, [isOpen])

  // Update colors when they change (immediate for real-time feedback)
  useEffect(() => {
    updateCSSVariables(color1, color2)
    throttledUpdate()
  }, [color1, color2, updateCSSVariables, throttledUpdate])

  // Draw canvases when open, hue changes, or tab switches back to profile
  useEffect(() => {
    if (!isOpen) return
    drawSBCanvas()
    drawHueCanvas()
  }, [isOpen, hue, activeTab, drawSBCanvas, drawHueCanvas])

  // Sync HSV from active color hex when activeColor changes
  useEffect(() => {
    const hex = activeColor === 1 ? color1 : color2
    if (/^#[0-9A-F]{6}$/i.test(hex)) {
      const { h, s, v } = hexToHsv(hex)
      setHue(h)
      setSaturation(s)
      setBrightness(v)
    }
  }, [activeColor, hexToHsv]) // Only when activeColor changes, not when colors change

  // Update the active color from HSV
  const updateColorFromHsv = useCallback((h: number, s: number, v: number) => {
    const hex = hsvToHex(h, s, v)
    if (activeColor === 1) {
      setColor1(hex)
      setColor1Hex(hex)
    } else {
      setColor2(hex)
      setColor2Hex(hex)
    }
    updateCSSVariables(activeColor === 1 ? hex : color1, activeColor === 2 ? hex : color2)
  }, [activeColor, color1, color2, hsvToHex, updateCSSVariables])

  // SB picker mouse handlers
  const handleSBMouseDown = (e: React.MouseEvent<HTMLCanvasElement>) => {
    setIsDraggingSB(true)
    handleSBMove(e)
  }

  const handleSBMove = (e: React.MouseEvent<HTMLCanvasElement>) => {
    if (!isDraggingSB && e.type === 'mousemove') return
    const canvas = sbCanvasRef.current
    if (!canvas) return
    const rect = canvas.getBoundingClientRect()
    const x = Math.max(0, Math.min(e.clientX - rect.left, rect.width))
    const y = Math.max(0, Math.min(e.clientY - rect.top, rect.height))
    const s = x / rect.width
    const v = 1 - y / rect.height
    setSaturation(s)
    setBrightness(v)
    updateColorFromHsv(hue, s, v)
  }

  // Hue slider mouse handlers
  const handleHueMouseDown = (e: React.MouseEvent<HTMLCanvasElement>) => {
    setIsDraggingHue(true)
    handleHueMove(e)
  }

  const handleHueMove = (e: React.MouseEvent<HTMLCanvasElement>) => {
    if (!isDraggingHue && e.type === 'mousemove') return
    const canvas = hueCanvasRef.current
    if (!canvas) return
    const rect = canvas.getBoundingClientRect()
    const x = Math.max(0, Math.min(e.clientX - rect.left, rect.width))
    const h = (x / rect.width) * 360
    setHue(h)
    updateColorFromHsv(h, saturation, brightness)
  }

  // Global mouse up handler
  useEffect(() => {
    const handleMouseUp = () => {
      setIsDraggingSB(false)
      setIsDraggingHue(false)
    }
    window.addEventListener('mouseup', handleMouseUp)
    return () => window.removeEventListener('mouseup', handleMouseUp)
  }, [])

  // Handle hex input changes - also update HSV picker if this is the active color
  const handleColor1HexChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const hex = e.target.value
    setColor1Hex(hex)
    if (/^#[0-9A-F]{6}$/i.test(hex)) {
      setColor1(hex)
      updateCSSVariables(hex, color2)
      // Update HSV picker if this is the active color
      if (activeColor === 1) {
        const { h, s, v } = hexToHsv(hex)
        setHue(h)
        setSaturation(s)
        setBrightness(v)
      }
    }
  }

  const handleColor2HexChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const hex = e.target.value
    setColor2Hex(hex)
    if (/^#[0-9A-F]{6}$/i.test(hex)) {
      setColor2(hex)
      updateCSSVariables(color1, hex)
      // Update HSV picker if this is the active color
      if (activeColor === 2) {
        const { h, s, v } = hexToHsv(hex)
        setHue(h)
        setSaturation(s)
        setBrightness(v)
      }
    }
  }

  // Close on Escape
  useEffect(() => {
    if (!isOpen) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') handleClose()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [isOpen])

  // Handle save
  const handleSave = async () => {
    try {
      setSaveError(null)
      const payload: any = {
        color1,
        color2,
        title: name.trim() || null,
        username: username.trim(),
        description: bio || null,
        location: location.trim() || null,
      }
      if (website && website.trim()) payload.website = website.trim()
      
      // Build updated image history
      const newHistory: ImageHistoryItem[] = [...(currentUser.imageHistory || [])]
      
      // Include pending avatar data if it exists
      if (pendingAvatarData) {
        payload.avatarPublicId = pendingAvatarData.publicId
        payload.avatarUrl = pendingAvatarData.url
        // Add current avatar to history before replacing
        if (currentUser.avatarUrl) {
          newHistory.unshift({
            type: 'avatar',
            url: currentUser.avatarUrl,
            publicId: '', // We don't have the public ID here
            usedAt: new Date().toISOString()
          })
        }
      }
      // Include pending header data if it exists (empty strings mean remove header)
      if (pendingHeaderData) {
        payload.headerPublicId = pendingHeaderData.publicId || null
        payload.headerUrl = pendingHeaderData.url || null
        // Add current header to history before replacing
        if (currentUser.headerUrl && pendingHeaderData.url) {
          newHistory.unshift({
            type: 'header',
            url: currentUser.headerUrl,
            publicId: '',
            usedAt: new Date().toISOString()
          })
        }
      }
      // Include pending secondary avatar data
      if (pendingAvatar2Data) {
        payload.avatarPublicId2 = pendingAvatar2Data.publicId || null
        payload.avatarUrl2 = pendingAvatar2Data.url || null
      }
      
      // Limit history to 10 items and include if changed
      if (newHistory.length > 0) {
        payload.imageHistory = newHistory.slice(0, 10)
      }

      const apiUrl = isPlaylist 
        ? `/api/playlists/${currentUser.id}`
        : `/api/users/id/${currentUser.id}`
      
      const response = await fetch(apiUrl, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(payload),
      })

      if (response.ok) {
        // Clear color preview (the saved colors are now the permanent ones)
        window.dispatchEvent(new CustomEvent('colorPreview', { 
          detail: { color1: null, color2: null } 
        }))
        onSave(color1, color2)
        const changedUsername = username.trim() && username.trim() !== currentUser.username
        if (changedUsername) {
          window.location.href = `/${username.trim()}`
          return
        }
        // Clear pending avatar and header data on successful save
        setPendingAvatarData(null)
        setAvatarPreview(null)
        setPendingHeaderData(null)
        setHeaderPreview(null)
        setPendingAvatar2Data(null)
        setAvatar2Preview(null)
        onClose()
      } else {
        let msg = 'Failed to save colors'
        try {
          const data = await response.json()
          if (data?.error) msg = data.error
        } catch {}
        setSaveError(msg)
        console.error(msg)
      }
    } catch (error) {
      console.error('Error saving colors:', error)
      setSaveError('Network error while saving')
    }
  }

  // Avatar upload via Cloudinary - only preview locally, save on Save button
  const handleAvatarChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (!file) return
    setIsUploading(true)
    try {
      const signRes = await fetch('/api/cloudinary/sign', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ folder: 'avatars' }) })
      const { cloudName, apiKey, timestamp, signature, folder } = await signRes.json()
      const form = new FormData()
      form.append('file', file)
      form.append('api_key', apiKey)
      form.append('timestamp', String(timestamp))
      form.append('folder', folder)
      form.append('signature', signature)

      const uploadRes = await fetch(`https://api.cloudinary.com/v1_1/${cloudName}/image/upload`, { method: 'POST', body: form })
      const data = await uploadRes.json()
      
      if (!uploadRes.ok) {
        console.error('Cloudinary upload failed:', data)
        throw new Error(data.error?.message || 'Upload failed')
      }
      
      if (data?.public_id && data?.secure_url) {
        // Only preview locally - don't save to profile yet
        setAvatarPreview(data.secure_url)
        setPendingAvatarData({ publicId: data.public_id, url: data.secure_url })
        // Dispatch event to update avatar preview in background with username
        window.dispatchEvent(new CustomEvent('avatarPreview', { 
          detail: { 
            url: data.secure_url,
            username: currentUser.username
          } 
        }))
      }
    } catch (err) {
      console.error('Avatar upload failed', err)
    } finally {
      setIsUploading(false)
    }
  }

  // Secondary avatar upload via Cloudinary - only preview locally, save on Save button
  const handleSecondaryAvatarChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (!file) return
    setIsUploading(true)
    try {
      const signRes = await fetch('/api/cloudinary/sign', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ folder: 'avatars' }) })
      const { cloudName, apiKey, timestamp, signature, folder } = await signRes.json()
      const form = new FormData()
      form.append('file', file)
      form.append('api_key', apiKey)
      form.append('timestamp', String(timestamp))
      form.append('folder', folder)
      form.append('signature', signature)

      const uploadRes = await fetch(`https://api.cloudinary.com/v1_1/${cloudName}/image/upload`, { method: 'POST', body: form })
      const data = await uploadRes.json()
      
      if (!uploadRes.ok) {
        console.error('Cloudinary upload failed:', data)
        throw new Error(data.error?.message || 'Upload failed')
      }
      
      if (data?.public_id && data?.secure_url) {
        // Only preview locally - don't save to profile yet
        setAvatar2Preview(data.secure_url)
        setPendingAvatar2Data({ publicId: data.public_id, url: data.secure_url })
      }
    } catch (err) {
      console.error('Secondary avatar upload failed', err)
    } finally {
      setIsUploading(false)
    }
  }

  // Header upload via Cloudinary - only preview locally, save on Save button
  const handleHeaderChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (!file) return
    setIsUploadingHeader(true)
    try {
      const signRes = await fetch('/api/cloudinary/sign', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ folder: 'headers' }) })
      const { cloudName, apiKey, timestamp, signature, folder } = await signRes.json()
      const form = new FormData()
      form.append('file', file)
      form.append('api_key', apiKey)
      form.append('timestamp', String(timestamp))
      form.append('folder', folder)
      form.append('signature', signature)

      const uploadRes = await fetch(`https://api.cloudinary.com/v1_1/${cloudName}/image/upload`, { method: 'POST', body: form })
      const data = await uploadRes.json()
      
      if (!uploadRes.ok) {
        console.error('Cloudinary upload failed:', data)
        throw new Error(data.error?.message || 'Upload failed')
      }
      
      if (data?.public_id && data?.secure_url) {
        // Preview locally and dispatch event for real-time page preview
        setHeaderPreview(data.secure_url)
        setPendingHeaderData({ publicId: data.public_id, url: data.secure_url })
        window.dispatchEvent(new CustomEvent('headerPreview', { 
          detail: { url: data.secure_url, username: currentUser.username } 
        }))
      }
    } catch (err) {
      console.error('Header upload failed', err)
    } finally {
      setIsUploadingHeader(false)
    }
  }

  // Handle close (restore original colors and clear avatar/header preview)
  const handleClose = () => {
    setColor1(initialColor1)
    setColor2(initialColor2)
    setColor1Hex(initialColor1)
    setColor2Hex(initialColor2)
    setAvatarPreview(null)
    setPendingAvatarData(null)
    setHeaderPreview(null)
    setPendingHeaderData(null)
    setAvatar2Preview(null)
    setPendingAvatar2Data(null)
    setModalPosition({ x: 0, y: 0 })
    // Clear all previews in background
    window.dispatchEvent(new CustomEvent('avatarPreview', { 
      detail: { url: null, username: currentUser.username } 
    }))
    window.dispatchEvent(new CustomEvent('headerPreview', { 
      detail: { url: null, username: currentUser.username } 
    }))
    // Clear color preview (restore original)
    window.dispatchEvent(new CustomEvent('colorPreview', { 
      detail: { color1: null, color2: null } 
    }))
    document.documentElement.style.setProperty('--c1', initialColor1)
    document.documentElement.style.setProperty('--c2', initialColor2)
    if (typeof document !== 'undefined' && document.body) {
      document.body.style.setProperty('--c1', initialColor1)
      document.body.style.setProperty('--c2', initialColor2)
    }
    onClose()
  }

  // Click outside to close
  const handleBackdropClick = (e: React.MouseEvent) => {
    if (e.target === e.currentTarget) {
      handleClose()
    }
  }

  // Modal drag handlers
  const handleModalDragStart = (e: React.MouseEvent) => {
    // Only allow dragging from the header area
    const target = e.target as HTMLElement
    if (target.tagName === 'INPUT' || target.tagName === 'BUTTON' || target.tagName === 'CANVAS' || target.tagName === 'LABEL') {
      return
    }
    setIsDraggingModal(true)
    setDragStart({
      x: e.clientX - modalPosition.x,
      y: e.clientY - modalPosition.y
    })
  }

  const handleModalDrag = useCallback((e: MouseEvent) => {
    if (!isDraggingModal) return
    setModalPosition({
      x: e.clientX - dragStart.x,
      y: e.clientY - dragStart.y
    })
  }, [isDraggingModal, dragStart])

  const handleModalDragEnd = useCallback(() => {
    setIsDraggingModal(false)
  }, [])

  // Modal drag effect
  useEffect(() => {
    if (isDraggingModal) {
      document.addEventListener('mousemove', handleModalDrag)
      document.addEventListener('mouseup', handleModalDragEnd)
      return () => {
        document.removeEventListener('mousemove', handleModalDrag)
        document.removeEventListener('mouseup', handleModalDragEnd)
      }
    }
  }, [isDraggingModal, handleModalDrag, handleModalDragEnd])

  if (!isOpen || !mounted || !portalEl) return null

  const modal = (
    <div 
      className="fixed inset-0 flex items-center justify-center"
      onClick={handleBackdropClick}
    >
      <div 
        ref={modalRef}
        className="type-small"
        style={{ 
          backgroundColor: color1,
          color: color2,
          borderRadius: '0.5rem',
          width: '480px',
          border: `1px solid ${color2}`,
          padding: '0',
          position: 'relative',
          transform: `translate(${modalPosition.x}px, ${modalPosition.y}px)`,
        }}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Draggable title bar - compact */}
        <div 
          style={{ 
            display: 'flex', 
            alignItems: 'center', 
            padding: '14px 16px',
            cursor: isDraggingModal ? 'grabbing' : 'grab',
            userSelect: 'none'
          }}
          onMouseDown={handleModalDragStart}
        >
          {/* Tab navigation */}
          <div style={{ display: 'flex', gap: '12px' }}>
            <button
              type="button"
              onClick={() => setActiveTab('profile')}
              className="type-small"
              style={{
                background: 'none',
                border: 'none',
                padding: 0,
                cursor: 'pointer',
                color: 'inherit',
                opacity: activeTab === 'profile' ? 0.9 : 0.4,
                textDecoration: activeTab === 'profile' ? 'underline' : 'none'
              }}
              onMouseDown={(e) => e.stopPropagation()}
            >
              {isPlaylist ? 'PLAYLIST' : 'PROFILE'}
            </button>
            {!isPlaylist && (
              <button
                type="button"
                onClick={() => setActiveTab('images')}
                className="type-small"
                style={{
                  background: 'none',
                  border: 'none',
                  padding: 0,
                  cursor: 'pointer',
                  color: 'inherit',
                  opacity: activeTab === 'images' ? 0.9 : 0.4,
                  textDecoration: activeTab === 'images' ? 'underline' : 'none'
                }}
                onMouseDown={(e) => e.stopPropagation()}
              >
                IMAGES
              </button>
            )}
          </div>
          <button 
            className="type-small hover:underline" 
            onClick={handleClose} 
            style={{ marginLeft: 'auto', cursor: 'pointer', opacity: 0.5 }}
            onMouseDown={(e) => e.stopPropagation()}
          >
            Cancel
          </button>
          <button 
            onClick={handleSave} 
            className="type-small" 
            style={{ marginLeft: '12px', padding: '5px 10px', borderRadius: '4px', background: color2, color: color1, cursor: 'pointer' }}
            onMouseDown={(e) => e.stopPropagation()}
          >
            Save
          </button>
        </div>
        
        {/* Content area */}
        <div style={{ padding: '0 16px 16px 16px' }}>
        {saveError && (
          <div className="type-small" style={{ color: 'tomato', marginBottom: '8px' }}>{saveError}</div>
        )}

        {/* PROFILE TAB */}
        {activeTab === 'profile' && (
          <>
        {/* Compact profile fields */}
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px', marginBottom: '12px' }}>
          <label className="type-small" style={{ opacity: 0.7 }}>NAME
            <input value={name} onChange={(e) => setName(e.target.value)} placeholder="Display name" className="w-full rounded type-small" style={{ background: 'transparent', color: 'inherit', border: `1px solid color-mix(in srgb, ${color2} 25%, transparent)`, marginTop: '4px', padding: '8px 10px' }} />
          </label>
          <label className="type-small" style={{ opacity: 0.7 }}>USERNAME
            <input value={username} onChange={(e) => setUsername(e.target.value)} className="w-full rounded type-small" style={{ background: 'transparent', color: 'inherit', border: `1px solid color-mix(in srgb, ${color2} 25%, transparent)`, marginTop: '4px', padding: '8px 10px' }} />
          </label>
          <label className="type-small" style={{ opacity: 0.7 }}>URL
            <input value={website} onChange={(e) => setWebsite(e.target.value)} placeholder="https://..." className="w-full rounded type-small" style={{ background: 'transparent', color: 'inherit', border: `1px solid color-mix(in srgb, ${color2} 25%, transparent)`, marginTop: '4px', padding: '8px 10px' }} />
          </label>
          <label className="type-small" style={{ opacity: 0.7 }}>LOCATION
            <input value={location} onChange={(e) => setLocation(e.target.value)} placeholder="e.g. Boston" className="w-full rounded type-small" style={{ background: 'transparent', color: 'inherit', border: `1px solid color-mix(in srgb, ${color2} 25%, transparent)`, marginTop: '4px', padding: '8px 10px' }} />
          </label>
          <label className="type-small" style={{ opacity: 0.7, gridColumn: '1 / -1' }}>BIO
            <input value={bio} onChange={(e) => setBio(e.target.value)} className="w-full rounded type-small" style={{ background: 'transparent', color: 'inherit', border: `1px solid color-mix(in srgb, ${color2} 25%, transparent)`, marginTop: '4px', padding: '8px 10px' }} />
          </label>
        </div>

            {/* Image uploads - compact version in profile tab */}
        {!isPlaylist && (
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px', marginBottom: '12px' }}>
            {/* Avatar upload */}
            <div>
              <div className="type-small" style={{ opacity: 0.7, marginBottom: '4px' }}>AVATAR</div>
              <label 
                className="type-small cursor-pointer"
                style={{ 
                  display: 'flex',
                  alignItems: 'center',
                  gap: '8px',
                  padding: '8px 10px',
                  border: `1px solid color-mix(in srgb, ${color2} 25%, transparent)`,
                  borderRadius: '4px',
                  background: 'transparent',
                  minWidth: 0
                }}
              >
                <span style={{ opacity: 0.5, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', minWidth: 0, maxWidth: '100px' }}>
                  {isUploading ? 'Uploading...' : 
                   avatarPreview ? 'New ✓' : 
                   currentUser.avatarUrl ? (currentUser.avatarUrl.split('/').pop()?.split('?')[0]?.slice(0, 12) || 'avatar') : 'None'}
                </span>
                <span style={{ textDecoration: 'underline', opacity: 0.7, flexShrink: 0, marginLeft: 'auto' }}>
                  {avatarPreview || currentUser.avatarUrl ? 'Change' : 'Upload'}
                </span>
                <input type="file" accept="image/*" onChange={handleAvatarChange} style={{ display: 'none' }} />
              </label>
            </div>

            {/* Header upload */}
            <div>
              <div className="type-small" style={{ opacity: 0.7, marginBottom: '4px' }}>HEADER</div>
              <div 
                style={{ 
                  display: 'flex',
                  alignItems: 'center',
                  gap: '8px',
                  padding: '8px 10px',
                  border: `1px solid color-mix(in srgb, ${color2} 25%, transparent)`,
                  borderRadius: '4px',
                  background: 'transparent',
                  minWidth: 0
                }}
              >
                <span className="type-small" style={{ opacity: 0.5, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', minWidth: 0, maxWidth: '100px' }}>
                  {isUploadingHeader ? 'Uploading...' : 
                   pendingHeaderData?.url === '' ? 'None' :
                   headerPreview ? 'New ✓' : 
                   currentUser.headerUrl ? (currentUser.headerUrl.split('/').pop()?.split('?')[0]?.slice(0, 12) || 'header') : 'None'}
                </span>
                <label className="type-small cursor-pointer" style={{ textDecoration: 'underline', opacity: 0.7, flexShrink: 0, marginLeft: 'auto' }}>
                  {headerPreview || (currentUser.headerUrl && pendingHeaderData?.url !== '') ? 'Change' : 'Upload'}
                  <input type="file" accept="image/*" onChange={handleHeaderChange} style={{ display: 'none' }} />
                </label>
                {(headerPreview || (currentUser.headerUrl && pendingHeaderData?.url !== '')) && (
                  <button
                    type="button"
                    onClick={() => {
                      setHeaderPreview(null)
                      setPendingHeaderData({ publicId: '', url: '' })
                      // Dispatch empty string to signal removal (not null which means revert)
                      window.dispatchEvent(new CustomEvent('headerPreview', { detail: { url: '', username: currentUser.username } }))
                    }}
                    className="type-small cursor-pointer"
                    style={{ background: 'none', border: 'none', padding: 0, color: 'inherit', opacity: 0.4, flexShrink: 0 }}
                  >
                    ✕
                  </button>
                )}
              </div>
            </div>
          </div>
        )}
        
        {/* Colors section */}
        <div style={{ marginBottom: '12px' }}>
          {/* Color inputs row - BACKGROUND first, then TYPE */}
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px', marginBottom: '10px' }}>
            {/* Background Color input */}
            <div>
              <button
                type="button"
                onClick={() => setActiveColor(2)}
                className="type-small"
                style={{ 
                  opacity: activeColor === 2 ? 1 : 0.4, 
                  marginBottom: '4px',
                  background: 'none',
                  border: 'none',
                  padding: 0,
                  cursor: 'pointer',
                  color: 'inherit',
                  fontWeight: 600,
                  textDecoration: activeColor === 2 ? 'underline' : 'none'
                }}
              >
                BACKGROUND
              </button>
              <div style={{ display: 'flex', gap: '6px', alignItems: 'center' }}>
                {/* Eyedropper button - LEFT side */}
                {eyeDropperSupported && (
                  <button
                    type="button"
                    onClick={() => { setActiveColor(2); openEyeDropper(2) }}
                    title="Pick color from screen"
                    style={{
                      width: '32px',
                      height: '32px',
                      borderRadius: '4px',
                      backgroundColor: 'transparent',
                      border: `1px solid color-mix(in srgb, ${color2} 25%, transparent)`,
                      cursor: 'pointer',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      flexShrink: 0
                    }}
                  >
                    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                      <path d="M2 22l1-1h3l9-9"/>
                      <path d="M3 21v-3l9-9"/>
                      <path d="M15 6l3 3"/>
                      <path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"/>
                    </svg>
                  </button>
                )}
                {/* Hex input */}
                <input
                  type="text"
                  value={color2Hex}
                  onChange={handleColor2HexChange}
                  onFocus={() => setActiveColor(2)}
                  className="rounded type-small"
                  style={{
                    flex: 1,
                    backgroundColor: 'transparent',
                    color: color2,
                    border: `1px solid color-mix(in srgb, ${color2} 25%, transparent)`,
                    padding: '7px 10px',
                    fontFamily: 'monospace'
                  }}
                  placeholder="#FFFFFF"
                  maxLength={7}
                />
              </div>
            </div>
            
            {/* Type Color input */}
            <div>
              <button
                type="button"
                onClick={() => setActiveColor(1)}
                className="type-small"
                style={{ 
                  opacity: activeColor === 1 ? 1 : 0.4, 
                  marginBottom: '4px',
                  background: 'none',
                  border: 'none',
                  padding: 0,
                  cursor: 'pointer',
                  color: 'inherit',
                  fontWeight: 600,
                  textDecoration: activeColor === 1 ? 'underline' : 'none'
                }}
              >
                TYPE
              </button>
              <div style={{ display: 'flex', gap: '6px', alignItems: 'center' }}>
                {/* Eyedropper button - LEFT side */}
                {eyeDropperSupported && (
                  <button
                    type="button"
                    onClick={() => { setActiveColor(1); openEyeDropper(1) }}
                    title="Pick color from screen"
                    style={{
                      width: '32px',
                      height: '32px',
                      borderRadius: '4px',
                      backgroundColor: 'transparent',
                      border: `1px solid color-mix(in srgb, ${color2} 25%, transparent)`,
                      cursor: 'pointer',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      flexShrink: 0
                    }}
                  >
                    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                      <path d="M2 22l1-1h3l9-9"/>
                      <path d="M3 21v-3l9-9"/>
                      <path d="M15 6l3 3"/>
                      <path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"/>
                    </svg>
                  </button>
                )}
                {/* Hex input */}
                <input
                  type="text"
                  value={color1Hex}
                  onChange={handleColor1HexChange}
                  onFocus={() => setActiveColor(1)}
                  className="rounded type-small"
                  style={{
                    flex: 1,
                    backgroundColor: 'transparent',
                    color: color2,
                    border: `1px solid color-mix(in srgb, ${color2} 25%, transparent)`,
                    padding: '7px 10px',
                    fontFamily: 'monospace'
                  }}
                  placeholder="#000000"
                  maxLength={7}
                />
              </div>
            </div>
          </div>

          {/* Safari fallback message */}
          {!eyeDropperSupported && (
            <div className="type-small" style={{ opacity: 0.4, marginBottom: '10px', fontSize: '10px' }}>
              See Chrome for eyedropper tool
            </div>
          )}

          {/* HSB Color Picker */}
          <div style={{ marginTop: '8px' }}>

            {/* Saturation/Brightness square */}
            <div style={{ position: 'relative', marginBottom: '8px' }}>
              <canvas
                ref={sbCanvasRef}
                width={448}
                height={120}
                style={{
                  width: '100%',
                  height: '120px',
                  borderRadius: '4px',
                  cursor: 'crosshair',
                  display: 'block'
                }}
                onMouseDown={handleSBMouseDown}
                onMouseMove={handleSBMove}
              />
              {/* SB picker dot */}
              <div
                style={{
                  position: 'absolute',
                  left: `calc(${saturation * 100}% - 6px)`,
                  top: `calc(${(1 - brightness) * 100}% - 6px)`,
                  width: '12px',
                  height: '12px',
                  borderRadius: '50%',
                  border: '2px solid white',
                  boxShadow: '0 0 2px rgba(0,0,0,0.5)',
                  pointerEvents: 'none'
                }}
              />
            </div>

            {/* Hue slider */}
            <div style={{ position: 'relative' }}>
              <canvas
                ref={hueCanvasRef}
                width={448}
                height={16}
                style={{
                  width: '100%',
                  height: '16px',
                  borderRadius: '4px',
                  cursor: 'ew-resize',
                  display: 'block'
                }}
                onMouseDown={handleHueMouseDown}
                onMouseMove={handleHueMove}
              />
              {/* Hue slider thumb */}
              <div
                style={{
                  position: 'absolute',
                  left: `calc(${(hue / 360) * 100}% - 3px)`,
                  top: '-2px',
                  width: '6px',
                  height: '20px',
                  borderRadius: '3px',
                  border: '2px solid white',
                  boxShadow: '0 0 2px rgba(0,0,0,0.5)',
                  pointerEvents: 'none'
                }}
              />
            </div>
          </div>
        </div>
          </>
        )}

        {/* IMAGES TAB */}
        {activeTab === 'images' && !isPlaylist && (
          <div>
            {/* Avatar Section */}
            <div style={{ marginBottom: '20px' }}>
              <div className="type-small" style={{ opacity: 0.7, marginBottom: '8px' }}>AVATAR</div>
              <div style={{ display: 'flex', gap: '12px', alignItems: 'flex-start' }}>
                {/* Current avatar preview */}
                <div
                  style={{
                    width: '80px',
                    height: '80px',
                    borderRadius: '50%',
                    backgroundColor: color2,
                    backgroundImage: avatarPreview ? `url(${avatarPreview})` : currentUser.avatarUrl ? `url(${currentUser.avatarUrl})` : 'none',
                    backgroundSize: 'cover',
                    backgroundPosition: 'center',
                    border: `2px solid ${color2}`,
                    flexShrink: 0,
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center'
                  }}
                >
                  {!avatarPreview && !currentUser.avatarUrl && (
                    <span style={{ color: color1, fontSize: '24px', fontWeight: 600, opacity: 0.5 }}>
                      {currentUser.username?.slice(0, 2).toUpperCase()}
                    </span>
                  )}
                </div>
                
                {/* Upload button and info */}
                <div style={{ flex: 1 }}>
                  <label 
                    className="type-small cursor-pointer"
                    style={{ 
                      display: 'inline-block',
                      padding: '8px 12px',
                      border: `1px solid color-mix(in srgb, ${color2} 40%, transparent)`,
                      borderRadius: '4px',
                      marginBottom: '8px'
                    }}
                  >
                    {isUploading ? 'Uploading...' : 'Upload New'}
                    <input type="file" accept="image/*" onChange={handleAvatarChange} style={{ display: 'none' }} />
                  </label>
                  {avatarPreview && (
                    <div className="type-small" style={{ opacity: 0.5 }}>New avatar ready to save</div>
                  )}
                </div>
              </div>
            </div>

            {/* Header Section */}
            <div style={{ marginBottom: '20px' }}>
              <div className="type-small" style={{ opacity: 0.7, marginBottom: '8px' }}>HEADER</div>
              {/* Header preview */}
              <div
                style={{
                  width: '100%',
                  height: '100px',
                  borderRadius: '4px',
                  backgroundColor: `color-mix(in srgb, ${color2} 20%, ${color1})`,
                  backgroundImage: pendingHeaderData?.url === '' ? 'none' : headerPreview ? `url(${headerPreview})` : currentUser.headerUrl ? `url(${currentUser.headerUrl})` : 'none',
                  backgroundSize: 'cover',
                  backgroundPosition: 'center',
                  border: `1px solid color-mix(in srgb, ${color2} 25%, transparent)`,
                  marginBottom: '8px',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center'
                }}
              >
                {!headerPreview && !currentUser.headerUrl && pendingHeaderData?.url !== '' && (
                  <span className="type-small" style={{ opacity: 0.3 }}>No header image</span>
                )}
                {pendingHeaderData?.url === '' && (
                  <span className="type-small" style={{ opacity: 0.3 }}>Header removed</span>
                )}
              </div>
              
              <div style={{ display: 'flex', gap: '8px' }}>
                <label 
                  className="type-small cursor-pointer"
                  style={{ 
                    display: 'inline-block',
                    padding: '8px 12px',
                    border: `1px solid color-mix(in srgb, ${color2} 40%, transparent)`,
                    borderRadius: '4px'
                  }}
                >
                  {isUploadingHeader ? 'Uploading...' : 'Upload New'}
                  <input type="file" accept="image/*" onChange={handleHeaderChange} style={{ display: 'none' }} />
                </label>
                {(headerPreview || currentUser.headerUrl) && pendingHeaderData?.url !== '' && (
                  <button
                    type="button"
                    onClick={() => {
                      setHeaderPreview(null)
                      setPendingHeaderData({ publicId: '', url: '' })
                      window.dispatchEvent(new CustomEvent('headerPreview', { detail: { url: '', username: currentUser.username } }))
                    }}
                    className="type-small cursor-pointer"
                    style={{
                      display: 'inline-block',
                      padding: '8px 12px',
                      border: `1px solid color-mix(in srgb, ${color2} 40%, transparent)`,
                      borderRadius: '4px',
                      background: 'none',
                      color: 'inherit'
                    }}
                  >
                    Remove
                  </button>
                )}
              </div>
            </div>

            {/* Secondary Avatar Section */}
            <div style={{ marginBottom: '20px' }}>
              <div className="type-small" style={{ opacity: 0.7, marginBottom: '8px' }}>SECONDARY AVATAR</div>
              <div style={{ display: 'flex', gap: '12px', alignItems: 'flex-start' }}>
                {/* Secondary avatar preview - clickable to upload */}
                <label
                  style={{
                    width: '60px',
                    height: '60px',
                    borderRadius: '50%',
                    backgroundColor: `color-mix(in srgb, ${color2} 30%, ${color1})`,
                    backgroundImage: avatar2Preview ? `url(${avatar2Preview})` : currentUser.avatarUrl2 ? `url(${currentUser.avatarUrl2})` : 'none',
                    backgroundSize: 'cover',
                    backgroundPosition: 'center',
                    border: `1px dashed color-mix(in srgb, ${color2} 40%, transparent)`,
                    flexShrink: 0,
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    cursor: 'pointer'
                  }}
                >
                  {!avatar2Preview && !currentUser.avatarUrl2 && (
                    <span className="type-small" style={{ opacity: 0.3 }}>+</span>
                  )}
                  <input 
                    type="file" 
                    accept="image/*" 
                    onChange={handleSecondaryAvatarChange} 
                    style={{ display: 'none' }} 
                  />
                </label>
                
                <div style={{ flex: 1 }}>
                  <div className="type-small" style={{ opacity: 0.5, marginBottom: '4px' }}>
                    Click avatar on profile to swap
                  </div>
                  <div style={{ display: 'flex', gap: '8px' }}>
                    <label 
                      className="type-small cursor-pointer"
                      style={{
                        display: 'inline-block',
                        padding: '4px 8px',
                        border: `1px solid color-mix(in srgb, ${color2} 40%, transparent)`,
                        borderRadius: '4px',
                        opacity: 0.6
                      }}
                    >
                      Upload
                      <input 
                        type="file" 
                        accept="image/*" 
                        onChange={handleSecondaryAvatarChange} 
                        style={{ display: 'none' }} 
                      />
                    </label>
                    {(currentUser.avatarUrl2 || avatar2Preview) && (
                      <button
                        type="button"
                        onClick={() => {
                          setAvatar2Preview(null)
                          setPendingAvatar2Data({ publicId: '', url: '' })
                        }}
                        className="type-small cursor-pointer"
                        style={{
                          display: 'inline-block',
                          padding: '4px 8px',
                          border: `1px solid color-mix(in srgb, ${color2} 40%, transparent)`,
                          borderRadius: '4px',
                          background: 'none',
                          color: 'inherit',
                          opacity: 0.6
                        }}
                      >
                        Remove
                      </button>
                    )}
                  </div>
                </div>
              </div>
            </div>

            {/* Image History Library */}
            <div>
              <div className="type-small" style={{ opacity: 0.7, marginBottom: '8px' }}>IMAGE HISTORY</div>
              {currentUser.imageHistory && currentUser.imageHistory.length > 0 ? (
                <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                  {currentUser.imageHistory.slice(0, 8).map((img, idx) => (
                    <button
                      key={idx}
                      type="button"
                      onClick={() => {
                        if (img.type === 'avatar') {
                          // Set as secondary avatar
                          setAvatar2Preview(img.url)
                          setPendingAvatar2Data({ publicId: img.publicId, url: img.url })
                        }
                      }}
                      style={{
                        width: img.type === 'avatar' ? '40px' : '60px',
                        height: '40px',
                        borderRadius: img.type === 'avatar' ? '50%' : '4px',
                        backgroundColor: `color-mix(in srgb, ${color2} 20%, ${color1})`,
                        backgroundImage: `url(${img.url})`,
                        backgroundSize: 'cover',
                        backgroundPosition: 'center',
                        border: `1px solid color-mix(in srgb, ${color2} 25%, transparent)`,
                        cursor: 'pointer',
                        padding: 0
                      }}
                      title={`${img.type === 'avatar' ? 'Avatar' : 'Header'} - Click to use as secondary avatar`}
                    />
                  ))}
                </div>
              ) : (
                <div className="type-small" style={{ opacity: 0.3, fontStyle: 'italic' }}>
                  Previously used images will appear here
                </div>
              )}
            </div>
          </div>
        )}

        </div>
      </div>
    </div>
  )

  return createPortal(modal, portalEl)
} 