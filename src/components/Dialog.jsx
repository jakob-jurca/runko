import { useEffect, useRef } from 'react'

const FOCUSABLE = 'button:not([disabled]), [href], input:not([disabled]), select, textarea, [tabindex]:not([tabindex="-1"])'

/**
 * A modal dialog (AUDIT U14): Escape closes it, focus moves inside on open,
 * Tab stays inside, and focus returns to what opened it on close. A bottom
 * sheet on phones, centred from `sm`.
 */
export default function Dialog({ labelledBy, onClose, busy = false, children }) {
  const panel = useRef(null)
  // Latest props without re-running the open/close effect (it moves focus).
  const latest = useRef({ onClose, busy })
  latest.current = { onClose, busy }

  useEffect(() => {
    const opener = document.activeElement
    const first = panel.current?.querySelector(FOCUSABLE)
    first?.focus()
    const onKey = (e) => {
      if (e.key === 'Escape' && !latest.current.busy) {
        e.preventDefault()
        latest.current.onClose()
      }
      if (e.key !== 'Tab' || !panel.current) return
      const items = [...panel.current.querySelectorAll(FOCUSABLE)]
      if (!items.length) return
      const firstItem = items[0]
      const lastItem = items[items.length - 1]
      if (e.shiftKey && document.activeElement === firstItem) {
        e.preventDefault()
        lastItem.focus()
      } else if (!e.shiftKey && document.activeElement === lastItem) {
        e.preventDefault()
        firstItem.focus()
      }
    }
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('keydown', onKey)
      opener?.focus?.()
    }
  }, [])

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/70 p-3 animate-fade-in sm:items-center sm:p-6"
      role="dialog"
      aria-modal="true"
      aria-labelledby={labelledBy}
      onClick={() => !busy && onClose()}
    >
      <div
        ref={panel}
        className="max-h-[90dvh] w-full max-w-sm overflow-y-auto rounded-card bg-surface-raised p-6 ring-1 ring-inset ring-white/10 animate-fade-up"
        onClick={(e) => e.stopPropagation()}
      >
        {children}
      </div>
    </div>
  )
}
