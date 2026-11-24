'use client'
import { useStore } from '@/lib/store'
import { useT } from '@/lib/i18n'
import type { Tab } from '@/lib/types'

const IDS: Tab[] = ['home', 'series', 'anime', 'movies', 'settings']

/* Floating solid pill (D-101), as low as it can go while still floating:
   8px above the bottom edge, or on phones with a home indicator just
   clear of it (safe-area inset minus 14px, about 20px on an iPhone), so
   taps never land on the home-indicator swipe line. Icon-only except the
   current tab, which grows and shows its label. */
export default function BottomNav() {
  const { tab, setTab } = useStore()
  const t = useT()
  return (
    <nav aria-label={t.nav.home === 'Inicio' ? 'Secciones' : 'Sections'} style={{
      position: 'fixed', bottom: 'var(--nav-gap)', left: '50%', transform: 'translateX(-50%)',
      zIndex: 10, width: 'calc(100% - 24px)', maxWidth: 406, height: 62,
      display: 'flex', gap: 4, padding: 6, borderRadius: 22,
      background: '#0F0D1E', border: '1px solid var(--border-dim)', boxShadow: '0 10px 30px rgba(0,0,0,0.55)',
    }}>
      {IDS.map(id => {
        const active = tab === id
        return (
          <button key={id} onClick={() => setTab(id)}
            aria-label={t.nav[id]} aria-current={active ? 'page' : undefined}
            className="flex flex-col items-center justify-center transition-all duration-200 active:scale-95"
            style={{
              flex: active ? 1.6 : 1, gap: 2, borderRadius: 16,
              background: active ? 'var(--accent-grad)' : 'transparent',
              color: active ? '#1A1030' : 'var(--text-muted)',
            }}>
            <NavIcon id={id} />
            {active && <span style={{ fontSize: 11, fontWeight: 800 }}>{t.nav[id]}</span>}
          </button>
        )
      })}
    </nav>
  )
}

function NavIcon({ id }: { id: Tab }) {
  const p = { width: 22, height: 22, viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', strokeWidth: 2, strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const, 'aria-hidden': true }
  if (id === 'home')   return <svg {...p}><path d="M3 10.5 12 3l9 7.5V20a1 1 0 0 1-1 1h-5v-6h-6v6H4a1 1 0 0 1-1-1z"/></svg>
  if (id === 'series') return <svg {...p}><rect x="3" y="5" width="18" height="12" rx="2"/><path d="M8 21h8M12 17v4"/></svg>
  if (id === 'anime')  return <svg {...p}><circle cx="12" cy="12" r="9"/><path d="M8.5 14.5a4.5 4.5 0 0 0 7 0M9 9.5h.01M15 9.5h.01"/></svg>
  if (id === 'movies') return <svg {...p}><rect x="3" y="3" width="18" height="18" rx="2"/><path d="M7 3v18M17 3v18M3 8h4M3 16h4M17 8h4M17 16h4"/></svg>
  return <svg {...p}><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/></svg>
}
