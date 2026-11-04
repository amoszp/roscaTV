'use client'
import { useMemo, useCallback, useState, useRef, useEffect } from 'react'
import { useStore } from '@/lib/store'
import type { LibraryType, SubTab, LibraryItem, SortKey, TMDBResult } from '@/lib/types'
import { SORT_OPTIONS, sortItems } from '@/lib/sort'
import { getLibraryType, itemAsResult } from '@/lib/tmdb'
import { averageScore } from '@/lib/scores'
import { useTmdbSearch } from '@/hooks/useTmdbSearch'
import { useT, type Translations } from '@/lib/i18n'
import PosterCard from '@/components/home/PosterCard'
import SearchResultItem from '@/components/search/SearchResultItem'
import TopBar, { IconButton, SearchIcon } from '@/components/nav/TopBar'
import { CloseIcon } from '@/components/home/CategorySheet'
import { usePosterSync } from '@/hooks/usePosterSync'

const FILTER_IDS: SubTab[] = ['all', 'pending', 'watching', 'watched']

interface Props { type: LibraryType }

export default function LibraryScreen({ type }: Props) {
  const t = useT()
  const TYPE_LABEL = t.type
  const { library, subTab, setSubTab, libSearch, setLibSearch, openSheet, settings, updateSettings, setTab } = useStore()

  const [sortOpen, setSortOpen] = useState(false)
  const [searchOpen, setSearchOpen] = useState(false)
  const searchRef = useRef<HTMLInputElement>(null)

  usePosterSync()

  /* TMDB fallback — searched automatically once the local filter comes up
     empty; with a local match, "Buscar todos los títulos" expands it on demand. */
  const { search: tmdbSearch, instantAdd } = useTmdbSearch()
  const [tmdbResults, setTmdbResults] = useState<TMDBResult[]>([])
  const [tmdbLoading, setTmdbLoading] = useState(false)
  const [tmdbExpanded, setTmdbExpanded] = useState(false)

  const all = useMemo(() => Object.values(library).filter(i => i.type === type), [library, type])

  const items = useMemo<LibraryItem[]>(() => {
    const filtered = all
      .filter(i => subTab === 'all' || (i.status ?? null) === subTab)
      .filter(i => !libSearch || i.title.toLowerCase().includes(libSearch.toLowerCase()))
    return sortItems(filtered, settings.sortKey)
  }, [all, subTab, libSearch, settings.sortKey])

  useEffect(() => { setTmdbExpanded(false) }, [libSearch])

  const showTmdbFallback = libSearch.trim().length > 0 && (items.length === 0 || tmdbExpanded)
  useEffect(() => {
    if (!showTmdbFallback) { setTmdbResults([]); return }
    tmdbSearch(libSearch, results => setTmdbResults(results.filter(r => getLibraryType(r) === type)), setTmdbLoading)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [showTmdbFallback, libSearch, type])

  const handleCardPress = useCallback((item: LibraryItem) => openSheet(itemAsResult(item), item), [openSheet])
  const handleSort = (key: SortKey) => { updateSettings({ sortKey: key }); setSortOpen(false) }
  const closeSearch = () => { setSearchOpen(false); setLibSearch('') }

  return (
    <div className="flex flex-col h-full">
      <TopBar replace={searchOpen ? (
        <div className="flex items-center flex-1 min-w-0" style={{ gap: 8 }}>
          <input ref={searchRef} type="search" value={libSearch}
            onChange={e => setLibSearch(e.target.value)}
            placeholder={t.library.searchPlaceholder(TYPE_LABEL[type])}
            aria-label={t.library.searchAria(TYPE_LABEL[type])}
            className="flex-1 min-w-0 rounded-[14px]"
            style={{ background: 'var(--surface-2)', border: '1px solid var(--border)', padding: '0 14px', height: 44, fontSize: 16, color: 'var(--text)' }} />
          <IconButton label={t.library.closeSearch} onClick={closeSearch}><CloseIcon /></IconButton>
        </div>
      ) : undefined}>
        <IconButton label={t.library.searchLibraryAria} onClick={() => { setSearchOpen(true); setTimeout(() => searchRef.current?.focus(), 60) }}>
          <SearchIcon />
        </IconButton>
        <IconButton label={t.library.sortOptionsAria} onClick={() => setSortOpen(v => !v)} active={sortOpen} expanded={sortOpen}>
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.4} strokeLinecap="round" aria-hidden="true"><path d="M4 7h16M7 12h10M10 17h4" /></svg>
        </IconButton>
      </TopBar>

      <div className="flex-1 overflow-y-auto">
        <div className="flex flex-col" style={{ padding: '16px 16px 4px', gap: 12 }}>
          <div className="flex items-baseline" style={{ gap: 10 }}>
            <h1 className="font-black" style={{ fontSize: 24, margin: 0 }}>{TYPE_LABEL[type]}</h1>
            <span className="tabular-nums font-semibold" style={{ fontSize: 13, color: 'var(--text-muted)' }}>{t.library.itemCount(all.length)}</span>
          </div>

          {/* Sort — opens under the title */}
          {sortOpen && (
            <div className="flex flex-col animate-fade-in" style={{ gap: 6 }} role="group" aria-label={t.library.sortOptionsAria}>
              {SORT_OPTIONS.map(opt => {
                const active = settings.sortKey === opt.key
                return (
                  <button key={opt.key} onClick={() => handleSort(opt.key)} aria-pressed={active}
                    className="flex items-center justify-between rounded-[12px] text-left transition-opacity active:opacity-70"
                    style={{ minHeight: 44, padding: '0 14px', fontSize: 14, fontWeight: active ? 700 : 500,
                      background: active ? 'rgba(249,115,22,0.14)' : 'var(--surface-2)',
                      border: `1px solid ${active ? 'rgba(249,115,22,0.4)' : 'var(--border-dim)'}`,
                      color: active ? 'var(--text)' : 'var(--text-2)' }}>
                    {t.sort[opt.key]}
                  </button>
                )
              })}
            </div>
          )}

          {/* Status filters */}
          <div className="flex overflow-x-auto" style={{ gap: 6 }} role="group" aria-label={t.library.filterAria}>
            {FILTER_IDS.map(id => {
              const active = subTab === id
              return (
                <button key={id} onClick={() => setSubTab(id)} aria-pressed={active}
                  className="flex-none rounded-full font-bold transition-colors"
                  style={{ minHeight: 38, padding: '0 14px', fontSize: 13,
                    background: active ? 'var(--text)' : 'transparent', color: active ? '#100E20' : 'var(--text-2)',
                    border: `1px solid ${active ? 'var(--text)' : 'var(--border)'}` }}>
                  {t.library.filter[id]}
                </button>
              )
            })}
          </div>
        </div>

        <div style={{ padding: '12px 16px', paddingBottom: 'calc(var(--nav-h) + 24px)' }} className="flex flex-col gap-4">
          {items.length > 0 && (
            <div className="grid" style={{ gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', gap: '14px 10px' }}>
              {items.map(item => (
                <PosterCard key={item.id} posterPath={item.poster} title={item.title}
                  status={item.status} average={averageScore(item)} mine={item.userRating}
                  onPress={() => handleCardPress(item)} />
              ))}
            </div>
          )}

          {items.length > 0 && libSearch.trim().length > 0 && !tmdbExpanded && (
            <button onClick={() => setTmdbExpanded(true)}
              className="flex items-center justify-center rounded-[14px] font-bold transition-opacity active:opacity-70"
              style={{ minHeight: 44, padding: '0 16px', fontSize: 13, color: 'var(--text)', background: 'var(--surface-2)', border: '1px solid var(--border)' }}>
              {t.library.searchTmdbCta(libSearch)}
            </button>
          )}

          {items.length === 0 && !showTmdbFallback && (
            <EmptyState t={t} typeLabel={TYPE_LABEL[type]} hasItems={all.length > 0} onSearch={() => setTab('search')} />
          )}

          {showTmdbFallback && (
            <TmdbFallback t={t} typeLabel={TYPE_LABEL[type]} query={libSearch} loading={tmdbLoading} results={tmdbResults}
              hasLocalMatches={items.length > 0}
              inLibrary={id => Boolean(library[id])} libStatus={id => library[id]?.status ?? null}
              onPress={r => openSheet(r, library[r.id] ?? null)} onInstantAdd={instantAdd} />
          )}
        </div>
      </div>
    </div>
  )
}

function EmptyState({ t, typeLabel, hasItems, onSearch }: { t: Translations; typeLabel: string; hasItems: boolean; onSearch: () => void }) {
  return (
    <div className="flex flex-col items-center text-center gap-4" style={{ padding: '48px 24px 0' }} role="status" aria-live="polite">
      <p className="font-black" style={{ fontSize: 18 }}>{hasItems ? t.library.noResults : t.library.emptyLibraryTitle}</p>
      <p style={{ fontSize: 14, color: 'var(--text-muted)', lineHeight: 1.6 }}>
        {hasItems ? t.library.tryDifferentFilter : t.library.emptyLibraryBody(typeLabel)}
      </p>
      {!hasItems && (
        <button onClick={onSearch} className="rounded-[14px] font-extrabold transition-opacity active:opacity-80"
          style={{ minHeight: 50, padding: '0 28px', fontSize: 15, background: 'var(--accent-grad)', color: '#1A1030', boxShadow: 'var(--glow-accent)' }}>
          {t.library.searchTitles}
        </button>
      )}
    </div>
  )
}

/* Shown when the local filter finds nothing in your library — the same TMDB
   search and instant add as the Search screen, scoped to this tab's type. */
function TmdbFallback({ t, typeLabel, query, loading, results, hasLocalMatches, inLibrary, libStatus, onPress, onInstantAdd }: {
  t: Translations; typeLabel: string; query: string; loading: boolean; results: TMDBResult[]
  hasLocalMatches: boolean
  inLibrary: (id: number) => boolean; libStatus: (id: number) => LibraryItem['status']
  onPress: (r: TMDBResult) => void; onInstantAdd: (r: TMDBResult) => void
}) {
  return (
    <div className="flex flex-col gap-1" style={{ margin: '0 -14px' }}>
      <p style={{ fontSize: 13, color: 'var(--text-muted)', padding: '0 16px 4px' }}>
        {hasLocalMatches ? t.library.otherResultsFor(query) : t.library.noLocalMatch(typeLabel, query)}
      </p>
      {loading ? (
        <div className="flex items-center justify-center gap-2 py-8" style={{ color: 'var(--text-muted)', fontSize: 13 }}>
          <span className="inline-block w-4 h-4 rounded-full" aria-hidden="true"
            style={{ border: '2px solid var(--border)', borderTopColor: 'var(--accent)', animation: 'spin 0.7s linear infinite' }} />
          {t.library.searching}
        </div>
      ) : results.length === 0 ? (
        <p className="text-center pt-8 px-6" style={{ color: 'var(--text-muted)', fontSize: 13 }}>{t.library.noTmdbMatch(typeLabel, query)}</p>
      ) : (
        results.map(r => (
          <SearchResultItem key={r.id} result={r} inLibrary={inLibrary(r.id)} libStatus={libStatus(r.id)}
            onPress={() => onPress(r)} onInstantAdd={() => onInstantAdd(r)} />
        ))
      )}
    </div>
  )
}
