'use client'
import { useEffect, useMemo, useRef, useState } from 'react'
import { getTitle, getGenres } from '@/lib/tmdb'
import type { TMDBResult } from '@/lib/types'
import { useStore } from '@/lib/store'
import { useT } from '@/lib/i18n'
import PosterCard from './PosterCard'

interface Props {
  title: string
  items: TMDBResult[]
  onSelect: (r: TMDBResult) => void
  onClose: () => void
  /** Show genre chips from this TMDB list (movies and series use different ones). */
  genreKind?: 'movie' | 'tv'
  /** Genres not offered as chips (e.g. Animation inside Anime, where nearly everything has it). */
  hideGenres?: number[]
}

/* Full list behind "Ver los N" — the same slide-up sheet as a title's sheet,
   with the posters in a three-column grid. With `genreKind`, genre chips
   filter it: only genres present in the list, most common first; several can
   be on at once (a title shows if it has any of them); "Todos" clears them. */
export default function CategorySheet({ title, items, onSelect, onClose, genreKind, hideGenres = [] }: Props) {
  const t = useT()
  const lang = useStore(s => s.settings.language)
  // Only a press that starts and ends on the backdrop closes it (not a drag out of the grid).
  const downOnBackdrop = useRef(false)
  const [names, setNames] = useState<Record<number, string>>({})
  const [picked, setPicked] = useState<Set<number>>(new Set())

  useEffect(() => {
    if (!genreKind) return
    let live = true
    getGenres(genreKind, lang).then(n => { if (live) setNames(n) })
    return () => { live = false }
  }, [genreKind, lang])

  const genres = useMemo(() => {
    if (!genreKind) return []
    const count = new Map<number, number>()
    for (const r of items) for (const g of r.genre_ids ?? []) if (!hideGenres.includes(g)) count.set(g, (count.get(g) ?? 0) + 1)
    return Array.from(count.entries())
      .filter(([id]) => names[id])
      .sort((a, b) => b[1] - a[1] || names[a[0]].localeCompare(names[b[0]]))
      .map(([id]) => id)
  }, [items, names, genreKind, hideGenres])

  const shown = picked.size === 0 ? items : items.filter(r => (r.genre_ids ?? []).some(g => picked.has(g)))
  const toggle = (id: number) => setPicked(prev => { const n = new Set(prev); if (n.has(id)) n.delete(id); else n.add(id); return n })

  const chip = (on: boolean): React.CSSProperties => ({
    flex: 'none', minHeight: 38, padding: '0 14px', borderRadius: 99, fontSize: 13, fontWeight: 700,
    background: on ? 'var(--text)' : 'transparent', color: on ? '#100E20' : 'var(--text-2)',
    border: `1px solid ${on ? 'var(--text)' : 'var(--border)'}`,
  })

  return (
    <div className="fixed inset-0 z-50 flex items-end animate-fade-in"
      style={{ background: 'rgba(0,0,0,0.6)' }}
      onPointerDown={e => { downOnBackdrop.current = e.target === e.currentTarget }}
      onClick={e => { if (e.target === e.currentTarget && downOnBackdrop.current) onClose(); downOnBackdrop.current = false }}
      role="dialog" aria-modal="true" aria-label={title}>

      <div className="w-full overflow-y-auto animate-slide-up mx-auto relative"
        style={{ maxWidth: 430, overflowX: 'hidden', overscrollBehavior: 'none', background: 'var(--sheet-bg)', borderRadius: '26px 26px 0 0', maxHeight: '88dvh', paddingBottom: 'calc(env(safe-area-inset-bottom,0px) + 16px)', boxShadow: 'var(--shadow-overlay)', borderTop: '1px solid var(--border-dim)' }}
        onClick={e => e.stopPropagation()}>

        <div style={{ position: 'sticky', top: 0, zIndex: 1, background: 'var(--sheet-bg)', padding: '14px 0 12px' }}>
          <div className="flex items-center justify-between" style={{ padding: '0 16px' }}>
            <h2 className="font-extrabold" style={{ fontSize: 18, margin: 0 }}>{title}</h2>
            <button onClick={onClose} aria-label={t.sheet.close}
              className="flex items-center justify-center rounded-full transition-opacity active:opacity-60"
              style={{ width: 44, height: 44, background: 'var(--surface-3)', color: 'var(--text-2)' }}>
              <CloseIcon />
            </button>
          </div>
          {genres.length > 1 && (
            <div className="flex overflow-x-auto relative" style={{ gap: 6, padding: '10px 16px 0' }} role="group" aria-label={t.home.genresAria}>
              <button onClick={() => setPicked(new Set())} aria-pressed={picked.size === 0} style={chip(picked.size === 0)}>
                {t.home.allGenres}
              </button>
              {genres.map(id => (
                <button key={id} onClick={() => toggle(id)} aria-pressed={picked.has(id)} style={chip(picked.has(id))}>
                  {names[id]}
                </button>
              ))}
            </div>
          )}
        </div>

        {shown.length === 0
          ? <p className="text-center" style={{ padding: '32px 16px', fontSize: 14, color: 'var(--text-muted)' }}>{t.home.noGenreMatch}</p>
          : <div className="grid" style={{ gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', gap: '14px 10px', padding: '4px 16px 8px' }}>
              {shown.map(r => (
                <PosterCard key={r.id} posterPath={r.poster_path ?? null} title={getTitle(r)}
                  average={r.vote_average ? Math.round(r.vote_average * 10) / 10 : null}
                  onPress={() => onSelect(r)} />
              ))}
            </div>}
      </div>
    </div>
  )
}

export function CloseIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.4} strokeLinecap="round" aria-hidden="true">
      <path d="M6 6l12 12M18 6L6 18" />
    </svg>
  )
}
