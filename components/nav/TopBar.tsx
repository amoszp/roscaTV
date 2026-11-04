'use client'

/* The bar at the top of every main screen: the screen's name on the left
   (never the app's name, D-182), its icon buttons on the right (or a search
   field in their place). */
export default function TopBar({ title, meta, children, replace }: { title: string; meta?: string; children?: React.ReactNode; replace?: React.ReactNode }) {
  return (
    <header className="flex-shrink-0 flex items-center justify-between select-none"
      style={{
        paddingTop: 'calc(env(safe-area-inset-top,0px) + 10px)', paddingBottom: 10, paddingLeft: 16, paddingRight: 16, gap: 10,
        background: 'rgba(11,10,23,0.92)', backdropFilter: 'blur(10px)', WebkitBackdropFilter: 'blur(10px)',
        borderBottom: '1px solid var(--border-dim)', minHeight: 'calc(env(safe-area-inset-top,0px) + 64px)',
      }}>
      {replace ?? (
        <>
          <div className="flex items-baseline min-w-0" style={{ gap: 10 }}>
            <h1 className="font-black truncate" style={{ fontSize: 24, margin: 0, lineHeight: 1.1, letterSpacing: '-0.01em' }}>{title}</h1>
            {meta && <span className="tabular-nums font-semibold flex-shrink-0" style={{ fontSize: 13, color: 'var(--text-muted)' }}>{meta}</span>}
          </div>
          <div className="flex items-center" style={{ gap: 8 }}>{children}</div>
        </>
      )}
    </header>
  )
}

export function IconButton({ label, onClick, active, children, expanded }: { label: string; onClick: () => void; active?: boolean; expanded?: boolean; children: React.ReactNode }) {
  return (
    <button onClick={onClick} aria-label={label} aria-expanded={expanded}
      className="flex items-center justify-center rounded-full transition-opacity active:opacity-60 flex-shrink-0"
      style={{ width: 44, height: 44, background: active ? 'var(--accent-grad)' : 'var(--surface-3)', color: active ? '#1A1030' : 'var(--text-2)' }}>
      {children}
    </button>
  )
}

export function SearchIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.2} strokeLinecap="round" aria-hidden="true">
      <circle cx="11" cy="11" r="7" /><path d="m20 20-3.5-3.5" />
    </svg>
  )
}
