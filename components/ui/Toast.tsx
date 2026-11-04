'use client'
import { useStore } from '@/lib/store'

/* Bottom message. Plain ones are a small pill; with an action (Deshacer,
   Marcar…) it becomes a full-width bar with real buttons above the nav. */
export default function Toast() {
  const { toast, hideToast } = useStore()
  if (!toast) return null
  const hasButtons = Boolean(toast.action || toast.alt)
  if (!hasButtons) {
    return (
      <div role="status" aria-live="polite"
        className="absolute left-1/2 -translate-x-1/2 font-semibold rounded-full pointer-events-none animate-pop"
        style={{ bottom: 'calc(var(--nav-h) + 10px)', background: '#F7F5FF', color: '#1A1030', fontSize: 13.5, padding: '10px 18px', zIndex: 999, boxShadow: '0 14px 40px rgba(0,0,0,0.55)', maxWidth: 'calc(100% - 32px)', textAlign: 'center' }}>
        {toast.text}
      </div>
    )
  }
  const press = (run?: () => void) => { hideToast(); run?.() }
  return (
    <div role="status" aria-live="polite"
      className="absolute flex items-center gap-2 rounded-[14px] animate-pop"
      style={{ left: 12, right: 12, bottom: 'calc(var(--nav-h) + 6px)', background: '#F7F5FF', color: '#1A1030', padding: '8px 8px 8px 14px', zIndex: 999, boxShadow: '0 14px 40px rgba(0,0,0,0.55)', maxWidth: 406, margin: '0 auto' }}>
      <span className="flex-1 font-bold" style={{ fontSize: 14, lineHeight: 1.3 }}>{toast.text}</span>
      {toast.alt && (
        <button onClick={() => press(toast.alt?.run)} className="rounded-[12px] font-extrabold flex-shrink-0"
          style={{ minHeight: 40, padding: '0 12px', fontSize: 13.5, background: 'transparent', color: '#1A1030' }}>
          {toast.alt.label}
        </button>
      )}
      {toast.action && (
        <button onClick={() => press(toast.action?.run)} className="rounded-[12px] font-extrabold flex-shrink-0"
          style={{ minHeight: 40, padding: '0 12px', fontSize: 13.5, background: '#1A1030', color: '#fff' }}>
          {toast.action.label}
        </button>
      )}
    </div>
  )
}
