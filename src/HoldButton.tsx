import { useCallback, useEffect, useRef, useState } from 'react'
import type { ReactNode } from 'react'

interface HoldButtonProps {
  children: ReactNode
  label: string
  className: string
  onHold: () => void
  title: string
  description?: string
  duration?: number
  keyboardMode?: 'activate' | 'hold'
}

export function HoldButton({
  children, label, className, onHold, title, description,
  duration = 450, keyboardMode = 'activate',
}: HoldButtonProps) {
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const origin = useRef({ x: 0, y: 0 })
  const [holding, setHolding] = useState(false)

  const cancelHold = useCallback(() => {
    if (timer.current !== null) clearTimeout(timer.current)
    timer.current = null
    setHolding(false)
  }, [])

  function startHold() {
    cancelHold()
    setHolding(true)
    timer.current = setTimeout(() => {
      timer.current = null
      setHolding(false)
      onHold()
    }, duration)
  }

  useEffect(() => {
    window.addEventListener('blur', cancelHold)
    return () => {
      window.removeEventListener('blur', cancelHold)
      if (timer.current !== null) clearTimeout(timer.current)
    }
  }, [cancelHold])

  return (
    <button
      type="button"
      className={`hold-button ${className}`}
      aria-label={label}
      aria-description={description}
      title={title}
      data-holding={holding}
      onPointerDown={(event) => {
        if (event.button !== 0 || !event.isPrimary) return
        origin.current = { x: event.clientX, y: event.clientY }
        startHold()
      }}
      onPointerMove={(event) => {
        if (Math.hypot(event.clientX - origin.current.x, event.clientY - origin.current.y) > 10) {
          cancelHold()
        }
      }}
      onPointerUp={cancelHold}
      onPointerCancel={cancelHold}
      onPointerLeave={cancelHold}
      onBlur={cancelHold}
      onKeyDown={(event) => {
        if (keyboardMode !== 'hold' || (event.key !== 'Enter' && event.key !== ' ')) return
        event.preventDefault()
        if (!event.repeat) startHold()
      }}
      onKeyUp={(event) => {
        if (keyboardMode !== 'hold' || (event.key !== 'Enter' && event.key !== ' ')) return
        event.preventDefault()
        cancelHold()
      }}
      onContextMenu={(event) => event.preventDefault()}
      onClick={(event) => {
        if (event.detail === 0 && keyboardMode === 'activate') onHold()
      }}
    >
      {children}
    </button>
  )
}
