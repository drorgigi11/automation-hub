'use client'

import { useState, useEffect } from 'react'
import { X } from 'lucide-react'
import DeckQuiz from './DeckQuiz'

/**
 * A CTA button that opens the exact same deck quiz (DeckQuiz) inside a modal
 * popup, instead of scrolling to the hero. Used by the secondary CTAs further
 * down the page so every button leads into the same lead form.
 */
export default function QuizModalButton({
  children,
  className,
  style,
}: {
  children: React.ReactNode
  className?: string
  style?: React.CSSProperties
}) {
  const [open, setOpen] = useState(false)

  useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false)
    }
    document.addEventListener('keydown', onKey)
    const prevOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      document.removeEventListener('keydown', onKey)
      document.body.style.overflow = prevOverflow
    }
  }, [open])

  return (
    <>
      <button type="button" className={className} style={style} onClick={() => setOpen(true)}>
        {children}
      </button>

      {open && (
        <div className="pbd-modal-overlay" onClick={() => setOpen(false)}>
          <div className="pbd-modal" onClick={(e) => e.stopPropagation()}>
            <button
              type="button"
              className="pbd-modal-close"
              aria-label="Close"
              onClick={() => setOpen(false)}
            >
              <X size={20} />
            </button>
            <DeckQuiz />
          </div>
        </div>
      )}
    </>
  )
}
