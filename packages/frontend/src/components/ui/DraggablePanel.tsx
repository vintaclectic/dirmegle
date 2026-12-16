/**
 * DraggablePanel - A reusable floating, draggable, resizable panel component.
 *
 * Supports:
 * - Mouse and touch drag
 * - Click-to-bring-to-front z-index management
 * - Optional resize handle
 * - Boundary clamping (stays within viewport)
 * - Configurable default position and size
 * - Smooth drag feel with no layout thrashing
 */

import { useState, useRef, useCallback, useEffect, type ReactNode } from 'react'
import { motion } from 'framer-motion'
import { GripHorizontal, Minimize2, Maximize2 } from 'lucide-react'
import { cn } from '@/lib/utils'

// Global z-index counter shared across all DraggablePanel instances
let globalZCounter = 100

// LocalStorage key prefix for panel layout persistence
const PANEL_STORAGE_PREFIX = 'dirmegle_panel_'

interface PanelLayout {
  x: number
  y: number
  width: number
  height: number
  minimized: boolean
}

function loadPanelLayout(id: string): PanelLayout | null {
  try {
    const raw = localStorage.getItem(PANEL_STORAGE_PREFIX + id)
    if (!raw) return null
    return JSON.parse(raw) as PanelLayout
  } catch {
    return null
  }
}

function savePanelLayout(id: string, layout: PanelLayout): void {
  try {
    localStorage.setItem(PANEL_STORAGE_PREFIX + id, JSON.stringify(layout))
  } catch {
    // Storage full or unavailable — silently ignore
  }
}

export function getNextZIndex() {
  globalZCounter += 1
  return globalZCounter
}

export interface DraggablePanelProps {
  /** Unique identifier for the panel */
  id: string
  /** Panel content */
  children: ReactNode
  /** Title shown in the drag handle bar */
  title?: string
  /** Icon element shown before the title */
  icon?: ReactNode
  /** Default position from top-left of viewport */
  defaultPosition?: { x: number; y: number }
  /** Default width/height in pixels */
  defaultSize?: { width: number; height: number }
  /** Minimum width/height in pixels */
  minSize?: { width: number; height: number }
  /** Maximum width/height in pixels */
  maxSize?: { width: number; height: number }
  /** Whether the panel can be resized */
  resizable?: boolean
  /** Whether the panel is currently visible */
  visible?: boolean
  /** Called when the close/minimize button is clicked */
  onClose?: () => void
  /** Whether to show the minimize button */
  showMinimize?: boolean
  /** Whether to show the header bar */
  showHeader?: boolean
  /** Additional class names for the outer container */
  className?: string
  /** Additional class names for the content area */
  contentClassName?: string
  /** Extra buttons to render in the header */
  headerActions?: ReactNode
  /** If true, header bar is the only drag handle. If false, the entire panel is draggable. */
  headerDragOnly?: boolean
}

export const isPhone = () => document.documentElement.clientWidth < 820

/** Shrink and shift a panel so all of it starts on screen. */
function fit(box: { x: number; y: number; width: number; height: number }) {
  const W = document.documentElement.clientWidth
  const H = window.innerHeight
  const width = Math.min(box.width, W - 16)
  const height = Math.min(box.height, H - 16)
  return {
    width,
    height,
    x: Math.max(8, Math.min(box.x, W - width - 8)),
    y: Math.max(8, Math.min(box.y, H - height - 8)),
  }
}

export function DraggablePanel({
  id,
  children,
  title,
  icon,
  defaultPosition,
  defaultSize = { width: 480, height: 400 },
  minSize = { width: 280, height: 200 },
  maxSize = { width: 1200, height: 900 },
  resizable = true,
  visible = true,
  onClose,
  showMinimize = true,
  showHeader = true,
  className,
  contentClassName,
  headerActions,
  headerDragOnly = true,
}: DraggablePanelProps) {
  // Load persisted layout from localStorage (position, size, minimized)
  // Phones always start from the default: there is one layout that fits.
  const savedLayout = useRef(isPhone() ? null : loadPanelLayout(id)).current
  const initialBox = useRef(
    fit({
      ...(savedLayout ?? defaultPosition ?? {
        x: (document.documentElement.clientWidth - defaultSize.width) / 2,
        y: (window.innerHeight - defaultSize.height) / 2,
      }),
      width: savedLayout?.width ?? defaultSize.width,
      height: savedLayout?.height ?? defaultSize.height,
    })
  ).current

  // Position state — use saved position, then defaultPosition, then center
  const [position, setPosition] = useState({ x: initialBox.x, y: initialBox.y })

  // Size state — use saved size, then default
  const [size, setSize] = useState({ width: initialBox.width, height: initialBox.height })
  const [isMinimized, setIsMinimized] = useState(() => savedLayout?.minimized ?? false)
  const [zIndex, setZIndex] = useState(() => getNextZIndex())

  // Refs that always hold latest values (for persistence without stale closures)
  const positionRef = useRef(position)
  const sizeRef = useRef(size)
  const isMinimizedRef = useRef(isMinimized)
  positionRef.current = position
  sizeRef.current = size
  isMinimizedRef.current = isMinimized

  // Persist current layout to localStorage using refs (always fresh)
  const persistLayout = useCallback(() => {
    savePanelLayout(id, {
      x: positionRef.current.x,
      y: positionRef.current.y,
      width: sizeRef.current.width,
      height: sizeRef.current.height,
      minimized: isMinimizedRef.current,
    })
  }, [id])

  // Drag state refs (not React state - avoids re-renders during drag)
  const isDragging = useRef(false)
  const isResizing = useRef(false)
  const dragStart = useRef({ x: 0, y: 0 })
  const positionAtDragStart = useRef({ x: 0, y: 0 })
  const sizeAtResizeStart = useRef({ width: 0, height: 0 })
  const panelRef = useRef<HTMLDivElement>(null)

  // Bring to front on any interaction
  const bringToFront = useCallback(() => {
    setZIndex(getNextZIndex())
  }, [])

  // --- DRAG LOGIC ---
  const handleDragStart = useCallback((clientX: number, clientY: number) => {
    isDragging.current = true
    dragStart.current = { x: clientX, y: clientY }
    positionAtDragStart.current = { ...position }
    bringToFront()
    document.body.style.userSelect = 'none'
    document.body.style.cursor = 'grabbing'
  }, [position, bringToFront])

  const handleDragMove = useCallback((clientX: number, clientY: number) => {
    if (!isDragging.current) return

    const dx = clientX - dragStart.current.x
    const dy = clientY - dragStart.current.y

    let newX = positionAtDragStart.current.x + dx
    let newY = positionAtDragStart.current.y + dy

    // Clamp to viewport - keep at least 80px visible
    const minVisible = 80
    newX = Math.max(-size.width + minVisible, Math.min(window.innerWidth - minVisible, newX))
    newY = Math.max(0, Math.min(window.innerHeight - 40, newY))

    setPosition({ x: newX, y: newY })
  }, [size.width])

  const handleDragEnd = useCallback(() => {
    isDragging.current = false
    document.body.style.userSelect = ''
    document.body.style.cursor = ''
    // Persist after drag — use a microtask so position state is flushed
    requestAnimationFrame(() => persistLayout())
  }, [persistLayout])

  // --- RESIZE LOGIC ---
  const handleResizeStart = useCallback((clientX: number, clientY: number) => {
    isResizing.current = true
    dragStart.current = { x: clientX, y: clientY }
    sizeAtResizeStart.current = { ...size }
    bringToFront()
    document.body.style.userSelect = 'none'
    document.body.style.cursor = 'nwse-resize'
  }, [size, bringToFront])

  const handleResizeMove = useCallback((clientX: number, clientY: number) => {
    if (!isResizing.current) return

    const dx = clientX - dragStart.current.x
    const dy = clientY - dragStart.current.y

    const newWidth = Math.max(minSize.width, Math.min(maxSize.width, sizeAtResizeStart.current.width + dx))
    const newHeight = Math.max(minSize.height, Math.min(maxSize.height, sizeAtResizeStart.current.height + dy))

    setSize({ width: newWidth, height: newHeight })
  }, [minSize, maxSize])

  const handleResizeEnd = useCallback(() => {
    isResizing.current = false
    document.body.style.userSelect = ''
    document.body.style.cursor = ''
    requestAnimationFrame(() => persistLayout())
  }, [persistLayout])

  // --- GLOBAL EVENT LISTENERS ---
  useEffect(() => {
    const handleMouseMove = (e: MouseEvent) => {
      if (isDragging.current) handleDragMove(e.clientX, e.clientY)
      if (isResizing.current) handleResizeMove(e.clientX, e.clientY)
    }

    const handleMouseUp = () => {
      if (isDragging.current) handleDragEnd()
      if (isResizing.current) handleResizeEnd()
    }

    const handleTouchMove = (e: TouchEvent) => {
      const touch = e.touches[0]
      if (isDragging.current) {
        e.preventDefault()
        handleDragMove(touch.clientX, touch.clientY)
      }
      if (isResizing.current) {
        e.preventDefault()
        handleResizeMove(touch.clientX, touch.clientY)
      }
    }

    const handleTouchEnd = () => {
      if (isDragging.current) handleDragEnd()
      if (isResizing.current) handleResizeEnd()
    }

    window.addEventListener('mousemove', handleMouseMove)
    window.addEventListener('mouseup', handleMouseUp)
    window.addEventListener('touchmove', handleTouchMove, { passive: false })
    window.addEventListener('touchend', handleTouchEnd)

    return () => {
      window.removeEventListener('mousemove', handleMouseMove)
      window.removeEventListener('mouseup', handleMouseUp)
      window.removeEventListener('touchmove', handleTouchMove)
      window.removeEventListener('touchend', handleTouchEnd)
    }
  }, [handleDragMove, handleDragEnd, handleResizeMove, handleResizeEnd])

  // Mouse handlers for drag handle
  const onDragHandleMouseDown = useCallback((e: React.MouseEvent) => {
    e.preventDefault()
    handleDragStart(e.clientX, e.clientY)
  }, [handleDragStart])

  const onDragHandleTouchStart = useCallback((e: React.TouchEvent) => {
    const touch = e.touches[0]
    handleDragStart(touch.clientX, touch.clientY)
  }, [handleDragStart])

  // Mouse handlers for resize handle
  const onResizeHandleMouseDown = useCallback((e: React.MouseEvent) => {
    e.preventDefault()
    e.stopPropagation()
    handleResizeStart(e.clientX, e.clientY)
  }, [handleResizeStart])

  const onResizeHandleTouchStart = useCallback((e: React.TouchEvent) => {
    e.stopPropagation()
    const touch = e.touches[0]
    handleResizeStart(touch.clientX, touch.clientY)
  }, [handleResizeStart])

  // Panel-level drag (when headerDragOnly is false)
  const onPanelMouseDown = useCallback((e: React.MouseEvent) => {
    if (!headerDragOnly) {
      // Don't initiate drag if clicking on interactive elements
      const target = e.target as HTMLElement
      if (target.closest('button, input, textarea, select, a, [role="button"]')) return
      handleDragStart(e.clientX, e.clientY)
    }
    bringToFront()
  }, [headerDragOnly, handleDragStart, bringToFront])

  const onPanelTouchStart = useCallback((e: React.TouchEvent) => {
    if (!headerDragOnly) {
      const target = e.target as HTMLElement
      if (target.closest('button, input, textarea, select, a, [role="button"]')) return
      const touch = e.touches[0]
      handleDragStart(touch.clientX, touch.clientY)
    }
    bringToFront()
  }, [headerDragOnly, handleDragStart, bringToFront])

  if (!visible) return null

  return (
    <motion.div
      ref={panelRef}
      data-panel-id={id}
      initial={{ opacity: 0, scale: 0.92 }}
      animate={{
        opacity: 1,
        scale: 1,
      }}
      exit={{ opacity: 0, scale: 0.92 }}
      transition={{ type: 'spring', stiffness: 400, damping: 30 }}
      style={{
        position: 'fixed',
        left: position.x,
        top: position.y,
        width: size.width,
        height: isMinimized ? 'auto' : size.height,
        zIndex,
      }}
      onMouseDown={onPanelMouseDown}
      onTouchStart={onPanelTouchStart}
      className={cn(
        'flex flex-col',
        'rounded-xl overflow-hidden',
        'bg-dark-900/95 backdrop-blur-xl',
        'border border-dark-600/80',
        'shadow-2xl shadow-black/40',
        'select-none',
        className
      )}
    >
      {/* Header / Drag Handle */}
      {showHeader && (
        <div
          onMouseDown={onDragHandleMouseDown}
          onTouchStart={onDragHandleTouchStart}
          className={cn(
            'flex items-center justify-between gap-2 px-3 py-2',
            'bg-dark-800/80 border-b border-dark-700/60',
            'cursor-grab active:cursor-grabbing',
            'shrink-0'
          )}
        >
          <div className="flex items-center gap-2 min-w-0">
            <GripHorizontal size={14} className="text-dark-500 shrink-0" />
            {icon && <span className="shrink-0">{icon}</span>}
            {title && (
              <span className="text-sm font-medium text-dark-200 truncate">
                {title}
              </span>
            )}
          </div>

          <div className="flex items-center gap-1 shrink-0">
            {headerActions}
            {showMinimize && (
              <button
                onClick={(e) => {
                  e.stopPropagation()
                  const next = !isMinimized
                  setIsMinimized(next)
                  // Persist minimized state
                  savePanelLayout(id, {
                    x: position.x, y: position.y,
                    width: size.width, height: size.height,
                    minimized: next,
                  })
                }}
                className="p-1 rounded hover:bg-dark-600/60 text-dark-400 hover:text-dark-200 transition-colors"
                title={isMinimized ? 'Expand' : 'Minimize'}
              >
                {isMinimized ? <Maximize2 size={13} /> : <Minimize2 size={13} />}
              </button>
            )}
            {onClose && (
              <button
                onClick={(e) => {
                  e.stopPropagation()
                  onClose()
                }}
                className="p-1 rounded hover:bg-rose-500/20 text-dark-400 hover:text-rose-400 transition-colors"
                title="Close"
              >
                <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <line x1="18" y1="6" x2="6" y2="18" />
                  <line x1="6" y1="6" x2="18" y2="18" />
                </svg>
              </button>
            )}
          </div>
        </div>
      )}

      {/* Content */}
      {!isMinimized && (
        <div className={cn('flex-1 overflow-hidden min-h-0', contentClassName)}>
          {children}
        </div>
      )}

      {/* Resize handle (bottom-right corner) */}
      {resizable && !isMinimized && (
        <div
          onMouseDown={onResizeHandleMouseDown}
          onTouchStart={onResizeHandleTouchStart}
          className="absolute bottom-0 right-0 w-5 h-5 cursor-nwse-resize z-10 group"
          title="Resize"
        >
          <svg
            width="10"
            height="10"
            viewBox="0 0 10 10"
            className="absolute bottom-1 right-1 text-dark-500 group-hover:text-dark-300 transition-colors"
          >
            <path d="M9 1L1 9M9 5L5 9M9 9L9 9" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
          </svg>
        </div>
      )}
    </motion.div>
  )
}

export default DraggablePanel
