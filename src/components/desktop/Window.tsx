'use client';

import React, { useRef, useCallback, useState, useEffect } from 'react';

interface WindowProps {
  id: string;
  title: React.ReactNode;
  children: React.ReactNode;
  defaultPosition?: { x: number; y: number };
  defaultSize?: { w: number; h: number };
  autoHeight?: boolean;
  inverted?: boolean;
  dimmed?: boolean;
  ghost?: boolean;
  hidden?: boolean;
  tinted?: boolean;
  tintColor?: string;
  collapsed?: boolean;
  bounce?: boolean;
  zIndex?: number;
  onFocus?: () => void;
  onClose?: () => void;
  onDock?: () => void;
  onLayoutChange?: (layout: { x: number; y: number; w: number; h: number; collapsed: boolean }) => void;
  onMerge?: (targetWindowId: string) => void;
  mergeHighlight?: boolean;
  escLocked?: boolean;
  onToggleEscLock?: () => void;
  onTrash?: () => void;
  trashInverted?: boolean;
  onCollect?: () => void;
  hideCollapseToggle?: boolean;
  chromeless?: boolean;
  headerGradient?: string;
  extraTransform?: string;
  extraStyle?: React.CSSProperties;
  /** Resting fill opacity (0–1). Hover goes fully opaque. */
  idleFill?: number;
  /** When false, the grid (or caller) owns the place — drag still moves it this session. */
  persistLayout?: boolean;
  className?: string;
  /** Used when `title` is not a string. */
  ariaLabel?: string;
  onMouseMove?: (e: React.MouseEvent<HTMLDivElement>) => void;
  onMouseLeave?: (e: React.MouseEvent<HTMLDivElement>) => void;
}

const TITLE_BAR_H = 32;
const MIN_W = 220;
const MIN_H = 80;
const VIEWPORT_MARGIN = 40;

function loadStoredRatio(id: string): { rx: number; ry: number } | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = localStorage.getItem(`wr_${id}`);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (typeof parsed.rx === 'number' && typeof parsed.ry === 'number') return parsed;
  } catch {}
  return null;
}

function saveRatio(id: string, rx: number, ry: number) {
  try { localStorage.setItem(`wr_${id}`, JSON.stringify({ rx, ry })); } catch {}
}

export default function Window({
  id, title, children,
  defaultPosition, defaultSize,
  autoHeight = false,
  inverted = false,
  dimmed = false,
  ghost = false,
  hidden = false,
  tinted = false,
  tintColor,
  collapsed: collapsedProp = false,
  bounce = false,
  zIndex = 1,
  onFocus, onClose, onDock, onLayoutChange, onMerge, mergeHighlight = false,
  escLocked = false, onToggleEscLock,
  onTrash, trashInverted = false,
  onCollect,
  hideCollapseToggle = false,
  chromeless = false,
  headerGradient,
  extraTransform,
  extraStyle,
  idleFill,
  persistLayout = true,
  className,
  ariaLabel,
  onMouseMove: onMouseMoveProp,
  onMouseLeave: onMouseLeaveProp,
}: WindowProps) {
  const fallbackX = defaultPosition?.x ?? 100;
  const fallbackY = defaultPosition?.y ?? 100;

  const [pos, setPos] = useState({ x: fallbackX, y: fallbackY });
  const [size, setSize] = useState({ w: defaultSize?.w ?? 500, h: defaultSize?.h ?? 500 });
  const [collapsed, setCollapsed] = useState(collapsedProp);
  const [userResized, setUserResized] = useState(false);
  const [isHovered, setIsHovered] = useState(false);
  const hoverTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const dragRef = useRef<{ sx: number; sy: number; ox: number; oy: number } | null>(null);
  const resizeRef = useRef<{ sx: number; sy: number; ow: number; oh: number; edge: string } | null>(null);
  const bodyRef = useRef<HTMLDivElement>(null);
  const didAutoSize = useRef(false);
  const sizeRef = useRef(size);

  // Canonical ratio — persisted across sessions, updated only on manual drag
  const ratioRef = useRef<{ rx: number; ry: number }>({ rx: fallbackX / 1440, ry: fallbackY / 900 });

  // True once the user has manually dragged this window (ever, including past sessions)
  const userOwned = useRef(false);
  const persistRef = useRef(persistLayout);
  persistRef.current = persistLayout;

  // Hydration-safe: apply stored position after mount
  const didHydrate = useRef(false);
  useEffect(() => {
    if (didHydrate.current) return;
    didHydrate.current = true;
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    if (!persistRef.current) {
      ratioRef.current = { rx: fallbackX / vw, ry: fallbackY / vh };
      return;
    }
    const stored = loadStoredRatio(id);
    if (stored) {
      userOwned.current = true;
      ratioRef.current = stored;
      setPos({ x: Math.round(stored.rx * vw), y: Math.round(stored.ry * vh) });
    } else {
      ratioRef.current = { rx: fallbackX / vw, ry: fallbackY / vh };
    }
  }, [id, fallbackX, fallbackY]);

  // Guards against defaultPosition sync corrupting ratioRef during resize
  const isResizing = useRef(false);

  useEffect(() => { sizeRef.current = size; }, [size]);
  useEffect(() => { setCollapsed(collapsedProp); }, [collapsedProp]);

  // Sync position from parent — only for windows that haven't been user-positioned
  useEffect(() => {
    if (defaultPosition && !isResizing.current && !userOwned.current) {
      setPos({ x: defaultPosition.x, y: defaultPosition.y });
      if (typeof window !== 'undefined') {
        ratioRef.current = {
          rx: defaultPosition.x / window.innerWidth,
          ry: defaultPosition.y / window.innerHeight,
        };
      }
    }
  }, [defaultPosition?.x, defaultPosition?.y]);

  useEffect(() => {
    if (!defaultSize) return;
    setSize(s => {
      const newW = defaultSize.w;
      const newH = (autoHeight && didAutoSize.current && !userResized) ? s.h : defaultSize.h;
      if (s.w === newW && s.h === newH) return s;
      return { w: newW, h: newH };
    });
  }, [defaultSize?.w, defaultSize?.h, autoHeight, userResized]);

  // Reposition on viewport resize: pure ratio scaling, clamping only for display
  useEffect(() => {
    const handleResize = () => {
      const newW = window.innerWidth;
      const newH = window.innerHeight;

      isResizing.current = true;

      const curSize = sizeRef.current;

      if (!userOwned.current) {
        const clampedW = Math.min(curSize.w, Math.max(MIN_W, newW - 80));
        const clampedH = Math.min(curSize.h, Math.max(MIN_H, newH - 60));
        if (clampedW !== curSize.w || clampedH !== curSize.h) {
          setSize({ w: clampedW, h: clampedH });
        }
      }

      let nx = ratioRef.current.rx * newW;
      let ny = ratioRef.current.ry * newH;

      if (!userOwned.current) {
        const w = Math.min(curSize.w, Math.max(MIN_W, newW - 80));
        nx = Math.max(0, Math.min(nx, newW - w - 8));
        ny = Math.max(0, Math.min(ny, newH - 60));
      }
      setPos({ x: Math.round(nx), y: Math.round(ny) });

      requestAnimationFrame(() => { isResizing.current = false; });
    };
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, []);

  // Clamp initial position on mount — skip for user-positioned windows
  useEffect(() => {
    if (typeof window === 'undefined' || userOwned.current) return;
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const curSize = sizeRef.current;
    const clampedW = Math.min(curSize.w, Math.max(MIN_W, vw - 80));
    if (clampedW !== curSize.w) setSize(s => ({ ...s, w: clampedW }));
    setPos(p => {
      const maxX = Math.max(0, vw - clampedW - 8);
      const maxY = Math.max(0, vh - 60);
      if (p.x <= maxX && p.y <= maxY) return p;
      return { x: Math.min(p.x, maxX), y: Math.min(p.y, maxY) };
    });
  }, []);


  useEffect(() => {
    if (!autoHeight || userResized || collapsed || !bodyRef.current) return;
    const measure = () => {
      const contentH = bodyRef.current?.scrollHeight ?? 0;
      const vh = typeof window !== 'undefined' ? window.innerHeight : 900;
      const maxH = Math.max(MIN_H, vh - pos.y - VIEWPORT_MARGIN);
      const totalH = TITLE_BAR_H + Math.min(contentH + 2, maxH - TITLE_BAR_H);
      const clamped = Math.max(MIN_H, totalH);
      didAutoSize.current = true;
      setSize(s => {
        if (Math.abs(s.h - clamped) < 2) return s;
        return { ...s, h: clamped };
      });
    };
    const timer = setTimeout(measure, 50);
    const observer = new ResizeObserver(() => setTimeout(measure, 20));
    if (bodyRef.current) observer.observe(bodyRef.current);
    return () => { clearTimeout(timer); observer.disconnect(); };
  }, [autoHeight, userResized, collapsed, pos.y]);

  const emitLayout = useCallback((p: typeof pos, s: typeof size, c: boolean) => {
    onLayoutChange?.({ x: p.x, y: p.y, w: s.w, h: s.h, collapsed: c });
  }, [onLayoutChange]);

  const resizeEmitTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => {
    if (resizeEmitTimer.current) clearTimeout(resizeEmitTimer.current);
    resizeEmitTimer.current = setTimeout(() => {
      emitLayout(pos, size, collapsed);
    }, 300);
    return () => { if (resizeEmitTimer.current) clearTimeout(resizeEmitTimer.current); };
  }, [pos.x, pos.y, size.w, size.h]);

  useEffect(() => () => {
    unbindDrag.current?.();
    unbindResize.current?.();
  }, []);

  const unbindDrag = useRef<(() => void) | null>(null);
  const unbindResize = useRef<(() => void) | null>(null);

  const isTitleChrome = (target: EventTarget | null) =>
    Boolean((target as HTMLElement | null)?.closest?.(
      'button, a, input, textarea, [data-chevron], [data-dock], [data-esc-lock], [data-close]',
    ));

  const finishDrag = (clientX: number, clientY: number) => {
    if (unbindDrag.current) {
      unbindDrag.current();
      unbindDrag.current = null;
    }
    if (!dragRef.current) return;
    const drag = dragRef.current;
    setPos(p => {
      const rx = p.x / window.innerWidth;
      const ry = p.y / window.innerHeight;
      ratioRef.current = { rx, ry };
      userOwned.current = true;
      if (persistRef.current) saveRatio(id, rx, ry);
      emitLayout(p, sizeRef.current, collapsed);
      return p;
    });
    if (onMerge) {
      const s = sizeRef.current;
      const left = drag.ox + clientX - drag.sx;
      const top = Math.max(0, drag.oy + clientY - drag.sy);
      const srcRect = { left, top, right: left + s.w, bottom: top + s.h };
      const targets = document.querySelectorAll<HTMLElement>('[data-window-id]');
      let bestTarget: string | null = null;
      let bestOverlap = 0;
      for (const el of targets) {
        const targetId = el.getAttribute('data-window-id');
        if (!targetId || targetId === id) continue;
        const r = el.getBoundingClientRect();
        const ox = Math.max(0, Math.min(srcRect.right, r.right) - Math.max(srcRect.left, r.left));
        const oy = Math.max(0, Math.min(srcRect.bottom, r.bottom) - Math.max(srcRect.top, r.top));
        const overlapArea = ox * oy;
        const targetArea = r.width * r.height;
        if (targetArea > 0 && overlapArea / targetArea > 0.25 && overlapArea > bestOverlap) {
          bestOverlap = overlapArea;
          bestTarget = targetId;
        }
      }
      if (bestTarget) onMerge(bestTarget);
      window.dispatchEvent(new CustomEvent('wvrld-window-drag-end'));
    }
    dragRef.current = null;
  };

  const applyDragPos = (clientX: number, clientY: number) => {
    if (!dragRef.current) return;
    const nx = dragRef.current.ox + clientX - dragRef.current.sx;
    const ny = Math.max(0, dragRef.current.oy + clientY - dragRef.current.sy);
    setPos({ x: nx, y: ny });
    if (onMerge) {
      window.dispatchEvent(new CustomEvent('wvrld-window-drag', {
        detail: { sourceId: id, x: nx, y: ny, w: sizeRef.current.w, h: sizeRef.current.h },
      }));
    }
  };

  const beginTitleDrag = (clientX: number, clientY: number, el?: HTMLElement, pointerId?: number) => {
    if (dragRef.current) return;
    onFocus?.();
    dragRef.current = { sx: clientX, sy: clientY, ox: pos.x, oy: pos.y };
    if (el && pointerId != null) {
      try { el.setPointerCapture(pointerId); } catch { /* pointer already released */ }
    }
    const onMove = (ev: Event) => {
      const p = ev as PointerEvent | MouseEvent;
      if (!('clientX' in p)) return;
      applyDragPos(p.clientX, p.clientY);
    };
    const onUp = (ev: Event) => {
      const p = ev as PointerEvent | MouseEvent;
      finishDrag('clientX' in p ? p.clientX : clientX, 'clientY' in p ? p.clientY : clientY);
    };
    document.addEventListener('pointermove', onMove, true);
    document.addEventListener('pointerup', onUp, true);
    document.addEventListener('pointercancel', onUp, true);
    document.addEventListener('mousemove', onMove, true);
    document.addEventListener('mouseup', onUp, true);
    unbindDrag.current = () => {
      document.removeEventListener('pointermove', onMove, true);
      document.removeEventListener('pointerup', onUp, true);
      document.removeEventListener('pointercancel', onUp, true);
      document.removeEventListener('mousemove', onMove, true);
      document.removeEventListener('mouseup', onUp, true);
    };
  };

  const onTitlePointerDown = (e: React.PointerEvent) => {
    if (e.button !== 0) return;
    if (isTitleChrome(e.target)) return;
    e.preventDefault();
    e.stopPropagation();
    beginTitleDrag(e.clientX, e.clientY, e.currentTarget as HTMLElement, e.pointerId);
  };

  const onTitleMouseDown = (e: React.MouseEvent) => {
    if (e.button !== 0) return;
    if (isTitleChrome(e.target)) return;
    if (dragRef.current) return;
    e.preventDefault();
    e.stopPropagation();
    beginTitleDrag(e.clientX, e.clientY);
  };

  const onTitlePointerMove = (e: React.PointerEvent) => {
    applyDragPos(e.clientX, e.clientY);
  };

  const onTitlePointerUp = (e: React.PointerEvent) => {
    if (e.currentTarget.hasPointerCapture(e.pointerId)) e.currentTarget.releasePointerCapture(e.pointerId);
    finishDrag(e.clientX, e.clientY);
  };

  const startResize = (e: React.PointerEvent | React.MouseEvent, edge: string) => {
    if (resizeRef.current) return;
    e.preventDefault(); e.stopPropagation();
    onFocus?.();
    setUserResized(true);
    resizeRef.current = { sx: e.clientX, sy: e.clientY, ow: size.w, oh: size.h, edge };
    const el = e.currentTarget as HTMLElement;
    if ('pointerId' in e) {
      try { el.setPointerCapture((e as React.PointerEvent).pointerId); } catch { /* pointer already released */ }
    }
    const onMove = (ev: Event) => {
      if (!resizeRef.current) return;
      const p = ev as PointerEvent | MouseEvent;
      if (!('clientX' in p)) return;
      const dx = p.clientX - resizeRef.current.sx;
      const dy = p.clientY - resizeRef.current.sy;
      const r = resizeRef.current;
      setSize(() => ({
        w: r.edge.includes('e') ? Math.max(MIN_W, r.ow + dx) : r.ow,
        h: r.edge.includes('s') ? Math.max(MIN_H, r.oh + dy) : r.oh,
      }));
    };
    const onUp = () => {
      if (unbindResize.current) {
        unbindResize.current();
        unbindResize.current = null;
      }
      if (resizeRef.current) setSize(s => { setPos(p => { emitLayout(p, s, collapsed); return p; }); return s; });
      resizeRef.current = null;
    };
    document.addEventListener('pointermove', onMove, true);
    document.addEventListener('pointerup', onUp, true);
    document.addEventListener('pointercancel', onUp, true);
    document.addEventListener('mousemove', onMove, true);
    document.addEventListener('mouseup', onUp, true);
    unbindResize.current = () => {
      document.removeEventListener('pointermove', onMove, true);
      document.removeEventListener('pointerup', onUp, true);
      document.removeEventListener('pointercancel', onUp, true);
      document.removeEventListener('mousemove', onMove, true);
      document.removeEventListener('mouseup', onUp, true);
    };
  };

  const onResizePointerMove = (e: React.PointerEvent) => {
    if (!resizeRef.current) return;
    const dx = e.clientX - resizeRef.current.sx;
    const dy = e.clientY - resizeRef.current.sy;
    const r = resizeRef.current;
    setSize(() => ({
      w: r.edge.includes('e') ? Math.max(MIN_W, r.ow + dx) : r.ow,
      h: r.edge.includes('s') ? Math.max(MIN_H, r.oh + dy) : r.oh,
    }));
  };

  const onResizePointerUp = (e: React.PointerEvent) => {
    if (e.currentTarget.hasPointerCapture(e.pointerId)) e.currentTarget.releasePointerCapture(e.pointerId);
    if (unbindResize.current) {
      unbindResize.current();
      unbindResize.current = null;
    }
    if (resizeRef.current) setSize(s => { setPos(p => { emitLayout(p, s, collapsed); return p; }); return s; });
    resizeRef.current = null;
  };

  const handleToggleCollapse = () => {
    setCollapsed(c => { const next = !c; emitLayout(pos, size, next); return next; });
  };

  const bgBase = inverted ? 'var(--c2)' : 'var(--c1)';
  const fg = inverted ? 'var(--c1)' : 'var(--c2)';
  const bg = headerGradient || bgBase;
  const idlePct = idleFill != null ? Math.round(Math.min(1, Math.max(0, idleFill)) * 100) : 100;
  const fill = chromeless
    ? 'transparent'
    : idlePct < 100 && !isHovered
      ? `color-mix(in srgb, ${bg} ${idlePct}%, transparent)`
      : bg;

  const [showMergeGlow, setShowMergeGlow] = useState(false);

  useEffect(() => {
    if (!onMerge) return;
    const elRef = document.querySelector(`[data-window-id="${id}"]`);
    const onDrag = (e: Event) => {
      const d = (e as CustomEvent).detail;
      if (d.sourceId === id || d.id === id || !elRef) { setShowMergeGlow(false); return; }
      const rect = elRef.getBoundingClientRect();
      const ox = Math.max(0, Math.min(d.x + d.w, rect.right) - Math.max(d.x, rect.left));
      const oy = Math.max(0, Math.min(d.y + d.h, rect.bottom) - Math.max(d.y, rect.top));
      const overlapArea = ox * oy;
      const targetArea = rect.width * rect.height;
      setShowMergeGlow(targetArea > 0 && overlapArea / targetArea > 0.25);
    };
    const onDragEnd = () => setShowMergeGlow(false);
    window.addEventListener('wvrld-window-drag', onDrag);
    window.addEventListener('wvrld-window-drag-end', onDragEnd);
    return () => {
      window.removeEventListener('wvrld-window-drag', onDrag);
      window.removeEventListener('wvrld-window-drag-end', onDragEnd);
    };
  }, [id, onMerge]);

  const glowing = mergeHighlight || showMergeGlow;

  return (
    <div
      data-window-id={id}
      className={className}
      role="dialog"
      aria-modal="false"
      aria-label={typeof title === 'string' ? title : ariaLabel}
      onPointerDown={(e) => { onFocus?.(); if ((e.target as HTMLElement).closest('[data-drag-handle]') && !(e.target as HTMLElement).closest('.wvrld-window-bar')) onTitlePointerDown(e) }}
      onMouseDown={(e) => { onFocus?.(); if ((e.target as HTMLElement).closest('[data-drag-handle]') && !(e.target as HTMLElement).closest('.wvrld-window-bar')) onTitleMouseDown(e) }}
      onPointerMove={(e) => { if (e.currentTarget.hasPointerCapture(e.pointerId)) onTitlePointerMove(e) }}
      onPointerUp={(e) => { if (e.currentTarget.hasPointerCapture(e.pointerId) || dragRef.current) onTitlePointerUp(e) }}
      onPointerCancel={(e) => { if (e.currentTarget.hasPointerCapture(e.pointerId) || dragRef.current) onTitlePointerUp(e) }}
      onMouseEnter={() => { setIsHovered(true); if (hoverTimerRef.current) clearTimeout(hoverTimerRef.current); hoverTimerRef.current = setTimeout(() => { onFocus?.() }, 500) }}
      onMouseMove={onMouseMoveProp}
      onMouseLeave={(e) => { setIsHovered(false); if (hoverTimerRef.current) { clearTimeout(hoverTimerRef.current); hoverTimerRef.current = null } onMouseLeaveProp?.(e) }}
      style={{
        position: 'fixed', left: pos.x, top: pos.y,
        width: size.w,
        height: collapsed && !chromeless ? TITLE_BAR_H : chromeless ? undefined : size.h,
        zIndex,
        background: fill,
        borderRadius: chromeless ? 0 : 16,
        border: chromeless ? 'none' : glowing ? '2px solid rgba(74,222,128,0.8)' : tintColor ? `1px solid color-mix(in srgb, ${tintColor} 50%, transparent)` : '1px solid color-mix(in srgb, var(--c2) 12%, transparent)',
        boxShadow: chromeless ? 'none' : glowing ? '0 0 32px rgba(74,222,128,0.5), 0 0 8px rgba(74,222,128,0.3), 0 12px 40px rgba(0,0,0,0.3)' : isHovered ? '0 20px 60px rgba(0,0,0,0.25), 0 8px 24px rgba(0,0,0,0.15)' : '0 2px 8px rgba(0,0,0,0.05)',
        color: fg, overflow: 'hidden',
        display: 'flex', flexDirection: 'column',
        transition: 'box-shadow 0.2s ease, transform 0.2s ease, height 200ms ease, background-color 0.15s ease, opacity 0.25s cubic-bezier(0.4, 0, 0.2, 1), filter 0.25s cubic-bezier(0.4, 0, 0.2, 1), border 0.15s ease, visibility 0s',
        transform: `${bounce ? 'translateY(-8px)' : 'translateY(0)'}${extraTransform ? ` ${extraTransform}` : ''}`,
        opacity: hidden ? 0 : ghost ? 0.08 : dimmed ? 0.35 : 1,
        filter: dimmed ? 'blur(2px)' : 'none',
        visibility: hidden ? 'hidden' as const : 'visible' as const,
        pointerEvents: (ghost || dimmed || hidden) ? 'none' : 'auto',
        ...extraStyle,
      }}
    >
      {!chromeless && (
        <div
          className="wvrld-window-bar"
          data-drag-handle
          aria-label="Drag"
          onPointerDown={onTitlePointerDown}
          onPointerMove={onTitlePointerMove}
          onPointerUp={onTitlePointerUp}
          onPointerCancel={onTitlePointerUp}
          onMouseDown={onTitleMouseDown}
          onDoubleClick={hideCollapseToggle ? undefined : (e) => { e.stopPropagation(); handleToggleCollapse(); }}
          style={{
            display: 'flex', alignItems: 'center', justifyContent: 'space-between',
            padding: '0 8px 0 12px', height: TITLE_BAR_H, minHeight: TITLE_BAR_H,
            background: 'transparent',
            cursor: 'grab', userSelect: 'none', flexShrink: 0,
            borderRadius: collapsed ? 16 : '16px 16px 0 0',
            touchAction: 'none',
            position: 'relative',
            zIndex: 12,
          }}
        >
          <div style={{ fontSize: 10, fontWeight: 600, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', flex: 1, marginRight: 8, display: 'flex', alignItems: 'center', gap: 6 }}>
            {title}
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
            {!hideCollapseToggle && (
              <div data-chevron
                onMouseDown={e => { e.stopPropagation(); e.preventDefault(); }}
                onClick={e => { e.stopPropagation(); handleToggleCollapse(); }}
                style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', width: 24, height: 24, cursor: 'pointer', opacity: 0.5, transition: 'transform 200ms ease, opacity 150ms', transform: collapsed ? 'rotate(180deg)' : 'rotate(0deg)' }}
                onMouseEnter={e => { e.currentTarget.style.opacity = '1'; }} onMouseLeave={e => { e.currentTarget.style.opacity = '0.5'; }}
              ><svg width="10" height="10" viewBox="0 0 10 10"><polygon points="2,3 8,3 5,7" fill="currentColor" /></svg></div>
            )}
            {onDock && (
              <div data-dock
                onMouseDown={e => { e.stopPropagation(); e.preventDefault(); }}
                onClick={e => { e.stopPropagation(); onDock(); }}
                title="Minimize to dock"
                style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', width: 24, height: 24, cursor: 'pointer', opacity: 0.5, transition: 'opacity 150ms' }}
                onMouseEnter={e => { e.currentTarget.style.opacity = '1'; }} onMouseLeave={e => { e.currentTarget.style.opacity = '0.5'; }}
              ><svg width="9" height="9" viewBox="0 0 10 10"><line x1="1" y1="9" x2="9" y2="9" stroke="currentColor" strokeWidth="1.5"/></svg></div>
            )}
            {onToggleEscLock && (
              <div data-esc-lock onClick={e => { e.stopPropagation(); onToggleEscLock(); }}
                style={{ position: 'relative', display: 'flex', alignItems: 'center', justifyContent: 'center', width: 20, height: 20, cursor: 'pointer', opacity: escLocked ? 0.9 : 0.5, transition: 'opacity 150ms' }}
                onMouseEnter={e => {
                  e.currentTarget.style.opacity = '1'
                  const tip = e.currentTarget.querySelector('[data-lock-tip]') as HTMLElement
                  if (tip) tip.style.opacity = '1'
                }}
                onMouseLeave={e => {
                  e.currentTarget.style.opacity = escLocked ? '0.9' : '0.5'
                  const tip = e.currentTarget.querySelector('[data-lock-tip]') as HTMLElement
                  if (tip) tip.style.opacity = '0'
                }}
              >
                <svg width="10" height="11" viewBox="0 0 10 11" fill="none">
                  <rect x="1" y="5" width="8" height="6" rx="1" stroke="currentColor" strokeWidth="1.2" fill={escLocked ? 'currentColor' : 'none'} />
                  {escLocked
                    ? <path d="M3 5V3.5a2 2 0 0 1 4 0V5" stroke="currentColor" strokeWidth="1.2" fill="none" />
                    : <path d="M3 5V3.5a2 2 0 0 1 4 0" stroke="currentColor" strokeWidth="1.2" fill="none" />
                  }
                </svg>
                <div data-lock-tip style={{
                  position: 'absolute', top: -18, left: '50%', transform: 'translateX(-50%)',
                  background: 'color-mix(in srgb, var(--c1, #111) 95%, var(--c2, #fff))',
                  border: '1px solid color-mix(in srgb, var(--c2, #fff) 15%, transparent)',
                  borderRadius: 2, padding: '1px 4px', whiteSpace: 'nowrap',
                  fontSize: 7, fontFamily: "'Geist Mono', monospace", fontWeight: 700,
                  letterSpacing: '0.08em', color: 'var(--c2, #fff)',
                  opacity: 0, transition: 'opacity 100ms', pointerEvents: 'none',
                }}>{escLocked ? 'ESC UNLOCK' : 'ESC LOCK'}</div>
              </div>
            )}
            {onCollect && (
              <div data-collect onClick={e => { e.stopPropagation(); onCollect(); }}
                title="Collect"
                style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', width: 20, height: 20, cursor: 'pointer', opacity: 0.5, transition: 'opacity 150ms' }}
                onMouseEnter={e => { e.currentTarget.style.opacity = '1'; }} onMouseLeave={e => { e.currentTarget.style.opacity = '0.5'; }}
              ><svg viewBox="0 0 68.81 51.27" width="11" height="8"><path d="M27.42,3.47L1.8,37.19c-4.39,5.78-.27,14.08,6.99,14.08H60.02c7.26,0,11.38-8.31,6.99-14.08L41.39,3.47c-3.51-4.62-10.46-4.62-13.98,0Z" fill="#54FF45"/></svg></div>
            )}
            {onTrash && (
              <div data-trash onClick={e => { e.stopPropagation(); onTrash(); }}
                title={trashInverted ? 'Restore from trash' : 'Cut'}
                style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', width: 20, height: 20, cursor: 'pointer', opacity: 0.5, transition: 'opacity 150ms' }}
                onMouseEnter={e => { e.currentTarget.style.opacity = '1'; }} onMouseLeave={e => { e.currentTarget.style.opacity = '0.5'; }}
              >{trashInverted ? (
                <svg viewBox="0 0 68.81 51.27" width="11" height="8"><path d="M27.42,3.47L1.8,37.19c-4.39,5.78-.27,14.08,6.99,14.08H60.02c7.26,0,11.38-8.31,6.99-14.08L41.39,3.47c-3.51-4.62-10.46-4.62-13.98,0Z" fill="#54FF45"/></svg>
              ) : (
                <svg viewBox="0 0 68.81 51.27" width="11" height="8"><path d="M27.42,47.8L1.8,14.08C-2.59,8.31,1.54,0,8.79,0H60.02c7.26,0,11.38,8.31,6.99,14.08l-25.61,33.72c-3.51,4.62-10.46,4.62-13.98,0Z" fill="#CA50CC"/></svg>
              )}</div>
            )}
            {onClose && (
              <div data-close
                onPointerDown={e => { e.stopPropagation(); e.preventDefault(); }}
                onMouseDown={e => { e.stopPropagation(); e.preventDefault(); }}
                onPointerUp={e => { e.stopPropagation(); onClose(); }}
                style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', width: 28, height: 28, marginTop: -2, cursor: 'pointer', opacity: 0.5, transition: 'opacity 150ms' }}
                onMouseEnter={e => { e.currentTarget.style.opacity = '1'; }} onMouseLeave={e => { e.currentTarget.style.opacity = '0.5'; }}
              ><svg width="13" height="13" viewBox="0 0 10 10"><line x1="1" y1="1" x2="9" y2="9" stroke="currentColor" strokeWidth="1.5"/><line x1="9" y1="1" x2="1" y2="9" stroke="currentColor" strokeWidth="1.5"/></svg></div>
            )}
          </div>
        </div>
      )}

      {(!collapsed || chromeless) && (() => {
        const scrollId = tintColor ? `wvrld-tint-scroll-${id.replace(/[^a-zA-Z0-9]/g, '')}` : '';
        const finalClassName = `wvrld-modal-scroll${scrollId ? ` ${scrollId}` : ''}`;
        return (
          <>
            {tintColor && scrollId && (
              <style>{`.${scrollId}::-webkit-scrollbar-thumb{background:color-mix(in srgb,${tintColor} 50%,transparent)}.${scrollId}::-webkit-scrollbar-thumb:hover{background:color-mix(in srgb,${tintColor} 75%,transparent)}`}</style>
            )}
            <div ref={bodyRef} className={chromeless ? undefined : finalClassName}
              onPointerDown={chromeless ? onTitlePointerDown : undefined}
              onPointerMove={chromeless ? onTitlePointerMove : undefined}
              onPointerUp={chromeless ? onTitlePointerUp : undefined}
              onPointerCancel={chromeless ? onTitlePointerUp : undefined}
              onMouseDown={chromeless ? onTitleMouseDown : undefined}
              style={{
                flex: chromeless ? undefined : autoHeight ? 'none' : 1,
                display: 'flex', flexDirection: 'column' as const,
                overflowY: chromeless ? 'visible' : autoHeight ? 'visible' : 'auto', overflowX: 'hidden',
                paddingRight: chromeless ? 0 : 10,
                cursor: chromeless ? 'grab' : undefined,
                minHeight: 0,
                touchAction: chromeless ? 'none' : undefined,
              }}>
              {children}
            </div>
          </>
        );
      })()}

      {!collapsed && !chromeless && (
        <>
          <div
            onPointerDown={e => startResize(e, 'e')}
            onMouseDown={e => startResize(e, 'e')}
            onPointerMove={onResizePointerMove}
            onPointerUp={onResizePointerUp}
            onPointerCancel={onResizePointerUp}
            style={{ position: 'absolute', right: 0, top: TITLE_BAR_H, width: 10, bottom: 0, cursor: 'ew-resize', touchAction: 'none', zIndex: 4 }}
          />
          <div
            onPointerDown={e => startResize(e, 's')}
            onMouseDown={e => startResize(e, 's')}
            onPointerMove={onResizePointerMove}
            onPointerUp={onResizePointerUp}
            onPointerCancel={onResizePointerUp}
            style={{ position: 'absolute', bottom: 0, left: 0, right: 0, height: 10, cursor: 'ns-resize', touchAction: 'none', zIndex: 4 }}
          />
          <div
            onPointerDown={e => startResize(e, 'se')}
            onMouseDown={e => startResize(e, 'se')}
            onPointerMove={onResizePointerMove}
            onPointerUp={onResizePointerUp}
            onPointerCancel={onResizePointerUp}
            style={{ position: 'absolute', right: 0, bottom: 0, width: 18, height: 18, cursor: 'nwse-resize', touchAction: 'none', zIndex: 5 }}
          >
            <svg width="14" height="14" viewBox="0 0 14 14" style={{ opacity: 0.15, position: 'absolute', right: 1, bottom: 1 }}>
              <line x1="10" y1="14" x2="14" y2="10" stroke="currentColor" strokeWidth="1" />
              <line x1="6" y1="14" x2="14" y2="6" stroke="currentColor" strokeWidth="1" />
            </svg>
          </div>
        </>
      )}
    </div>
  );
}
