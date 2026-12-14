import { useEffect, useRef } from 'react'

// Accessible dialog: Esc or a click on the backdrop closes it, focus moves in and returns afterwards.
export function Modal({ title, onClose, children, wide = false }) {
  const closeRef = useRef(null)

  useEffect(() => {
    const previous = document.activeElement
    closeRef.current?.focus()
    const onKey = (e) => e.key === 'Escape' && onClose()
    document.addEventListener('keydown', onKey)
    const { overflow } = document.body.style
    document.body.style.overflow = 'hidden'
    return () => {
      document.removeEventListener('keydown', onKey)
      document.body.style.overflow = overflow
      previous?.focus?.()
    }
  }, [onClose])

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-teal-950/70 p-4" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div role="dialog" aria-modal="true" aria-label={title}
        className={`max-h-[90vh] w-full overflow-auto rounded-2xl bg-white shadow-2xl ${wide ? 'max-w-4xl' : 'max-w-lg'}`}>
        <div className="flex items-center justify-between border-b border-sand-200 px-5 py-3">
          <h2 className="text-lg font-bold text-teal-900">{title}</h2>
          <button ref={closeRef} onClick={onClose} aria-label="Close" className="rounded-lg px-2.5 py-1 text-xl text-teal-800 hover:bg-teal-50">×</button>
        </div>
        <div className="p-5">{children}</div>
      </div>
    </div>
  )
}
