'use client'
import { useMemo, useCallback, useState, useRef, useEffect } from 'react'
import Image from 'next/image'
import { useStore } from '@/lib/store'
import type { LibraryType, SubTab, LibraryItem, SortKey, TMDBResult, TMDBProvider } from '@/lib/types'
import { SORT_OPTIONS, sortItems } from '@/lib/sort'
import { getLibraryType, itemAsResult, getWatchProviders } from '@/lib/tmdb'
import { averageScore } from '@/lib/scores'
import { useTmdbSearch } from '@/hooks/useTmdbSearch'
import { useT, type Translations } from '@/lib/i18n'
import PosterCard from '@/components/home/PosterCard'
import SearchResultItem from '@/components/search/SearchResultItem'
import TopBar, { IconButton, SearchIcon } from '@/components/nav/TopBar'
import { CloseIcon } from '@/components/home/CategorySheet'
import { usePosterSync } from '@/hooks/usePosterSync'

const FILTER_IDS: SubTab[] = ['all', 'pending', 'watching', 'watched']

function FilterIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.4} strokeLinecap="round" aria-hidden="true"><path d="M4 7h16M7 12h10M10 17h4" /></svg>
  )
}

interface Props { type: LibraryType }

export default function LibraryScreen({ type }: Props) {
  const t = useT()
  const TYPE_LABEL = t.type
  const { library, subTab, setSubTab, libSearch, setLibSearch, openSheet, settings, updateSettings, setTab } = useStore()

  const [filterOpen, setFilterOpen] = useState(false)
  const [platformFilter, setPlatformFilter] = useState<Set<number>>(new Set())
  const [providerMap, setProviderMap] = useState<Record<number, TMDBProvider[]>>({})
  const [loadingProviders, setLoadingProviders] = useState(false)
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

  const statusFiltered = useMemo(() => all
    .filter(i => subTab === 'all' || (i.status ?? null) === subTab)
    .filter(i => !libSearch || i.title.toLowerCase().includes(libSearch.toLowerCase())),
    [all, subTab, libSearch])

  /* Providers are only worth fetching once the panel that shows them is
     open; by the time a platform chip exists to tap, its data is in. */
  const statusFilteredKey = statusFiltered.map(i => i.id).join(',')
  useEffect(() => {
    if (!filterOpen) return
    let cancelled = false
    setLoadingProviders(true)
    Promise.all(statusFiltered.map(async i => [i.id, await getWatchProviders(i.mediaType, i.id, settings.region)] as const))
      .then(rows => { if (!cancelled) setProviderMap(Object.fromEntries(rows)) })
      .finally(() => { if (!cancelled) setLoadingProviders(false) })
    return () => { cancelled = true }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [filterOpen, statusFilteredKey, settings.region])

  /* Chips offered: only platforms actually present among the status-filtered
     titles, most common first — same pattern as CategorySheet's genre chips. */
  const platformOptions = useMemo(() => {
    const byId = new Map<number, TMDBProvider>()
    const count = new Map<number, number>()
    for (const i of statusFiltered) for (const p of providerMap[i.id] ?? []) {
      byId.set(p.provider_id, p)
      count.set(p.provider_id, (count.get(p.provider_id) ?? 0) + 1)
    }
    return Array.from(count.entries())
      .sort((a, b) => b[1] - a[1] || byId.get(a[0])!.provider_name.localeCompare(byId.get(b[0])!.provider_name))
      .map(([id]) => byId.get(id)!)
  }, [statusFiltered, providerMap])

  const items = useMemo<LibraryItem[]>(() => {
    const byPlatform = platformFilter.size === 0 ? statusFiltered
      : statusFiltered.filter(i => (providerMap[i.id] ?? []).some(p => platformFilter.has(p.provider_id)))
    return sortItems(byPlatform, settings.sortKey)
  }, [statusFiltered, platformFilter, providerMap, settings.sortKey])

  const filtersActive = platformFilter.size > 0

  const togglePlatform = (id: number) => setPlatformFilter(prev => {
    const n = new Set(prev); if (n.has(id)) n.delete(id); else n.add(id); return n
  })
  const clearFilters = () => { setPlatformFilter(new Set()); updateSettings({ sortKey: 'status' }) }

  useEffect(() => { setTmdbExpanded(false) }, [libSearch])

  const showTmdbFallback = libSearch.trim().length > 0 && (items.length === 0 || tmdbExpanded)
  useEffect(() => {
    if (!showTmdbFallback) { setTmdbResults([]); return }
    tmdbSearch(libSearch, results => setTmdbResults(results.filter(r => getLibraryType(r) === type)), setTmdbLoading)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [showTmdbFallback, libSearch, type])

  const handleCardPress = useCallback((item: LibraryItem) => openSheet(itemAsResult(item), item), [openSheet])
  const handleSort = (key: SortKey) => updateSettings({ sortKey: key })
  const closeSearch = () => { setSearchOpen(false); setLibSearch('') }

  return (
    <div className="flex flex-col h-full">
      <TopBar title={TYPE_LABEL[type]} meta={t.library.itemCount(all.length)} replace={searchOpen ? (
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
      </TopBar>

      <div className="flex-1 overflow-y-auto relative">
        <div className="flex flex-col" style={{ padding: '16px 16px 4px', gap: 12, position: 'relative' }}>
          {/* Status filters, plus the filter-and-sort entry point at the end */}
          <div className="flex overflow-x-auto items-center" style={{ gap: 6 }} role="group" aria-label={t.library.filterAria}>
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
            <button onClick={() => setFilterOpen(v => !v)} aria-label={t.library.filterSortAria} aria-pressed={filterOpen} aria-expanded={filterOpen}
              className="flex-none rounded-full relative transition-colors"
              style={{ width: 44, height: 44, display: 'flex', alignItems: 'center', justifyContent: 'center',
                background: filterOpen ? 'var(--text)' : 'transparent', color: filterOpen ? '#100E20' : 'var(--text-2)',
                border: `1px solid ${filterOpen ? 'var(--text)' : 'var(--border)'}` }}>
              <FilterIcon />
              {filtersActive && (
                <span aria-hidden="true" style={{ position: 'absolute', top: 1, right: 1, width: 9, height: 9, borderRadius: 99, background: 'var(--accent)', border: '2px solid var(--bg)' }} />
              )}
            </button>
          </div>

          {/* Filter-and-sort panel: platform (union) and the existing sort options, together */}
          {filterOpen && (
            <>
              <div className="fixed inset-0" style={{ zIndex: 19, background: 'rgba(0,0,0,0.5)' }} onClick={() => setFilterOpen(false)} />
              <div className="absolute animate-fade-in" style={{ zIndex: 20, left: 16, right: 16, top: 56, maxHeight: '70vh', overflowY: 'auto',
                background: 'var(--sheet-bg)', border: '1px solid var(--border-dim)', borderRadius: 20, boxShadow: 'var(--shadow-lg)' }}>
                <div className="flex flex-col" style={{ padding: 16, gap: 16 }}>
                  <div>
                    <p className="font-bold uppercase" style={{ fontSize: 11.5, letterSpacing: '0.04em', color: 'var(--text-muted)', margin: '0 0 8px' }}>{t.library.platformLabel}</p>
                    {loadingProviders ? (
                      <span className="flex items-center gap-2" style={{ fontSize: 13, color: 'var(--text-muted)' }}>{t.library.checkingPlatforms}</span>
                    ) : platformOptions.length === 0 ? (
                      <span style={{ fontSize: 13, color: 'var(--text-muted)' }}>{t.sheet.notStreaming(settings.region)}</span>
                    ) : (
                      <div className="flex overflow-x-auto" style={{ gap: 6 }}>
                        <button onClick={() => setPlatformFilter(new Set())} aria-pressed={platformFilter.size === 0}
                          className="flex-none rounded-full font-bold"
                          style={{ minHeight: 38, padding: '0 14px', fontSize: 13,
                            background: platformFilter.size === 0 ? 'var(--text)' : 'transparent', color: platformFilter.size === 0 ? '#100E20' : 'var(--text-2)',
                            border: `1px solid ${platformFilter.size === 0 ? 'var(--text)' : 'var(--border)'}` }}>
                          {t.library.filter.all}
                        </button>
                        {platformOptions.map(p => {
                          const active = platformFilter.has(p.provider_id)
                          return (
                            <button key={p.provider_id} onClick={() => togglePlatform(p.provider_id)} aria-pressed={active}
                              className="flex-none rounded-full font-bold flex items-center"
                              style={{ minHeight: 38, padding: '0 12px 0 8px', fontSize: 13, gap: 6,
                                background: active ? 'var(--text)' : 'transparent', color: active ? '#100E20' : 'var(--text-2)',
                                border: `1px solid ${active ? 'var(--text)' : 'var(--border)'}` }}>
                              {p.logo_path && <Image src={`https://image.tmdb.org/t/p/w45${p.logo_path}`} alt="" width={20} height={20} className="rounded-md flex-shrink-0" unoptimized />}
                              {p.provider_name}
                            </button>
                          )
                        })}
                      </div>
                    )}
                  </div>
                  <div>
                    <p className="font-bold uppercase" style={{ fontSize: 11.5, letterSpacing: '0.04em', color: 'var(--text-muted)', margin: '0 0 8px' }}>{t.library.sortOptionsAria}</p>
                    <div className="flex flex-col" style={{ gap: 6 }} role="group" aria-label={t.library.sortOptionsAria}>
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
                  </div>
                  <div className="flex" style={{ gap: 10 }}>
                    <button onClick={clearFilters} className="flex-1 font-extrabold rounded-[14px] transition-opacity active:opacity-70"
                      style={{ minHeight: 44, fontSize: 13.5, background: 'var(--surface-2)', border: '1px solid var(--border)', color: 'var(--text-2)' }}>
                      {t.library.clearFilters}
                    </button>
                    <button onClick={() => setFilterOpen(false)} className="flex-1 font-extrabold rounded-[14px] transition-opacity active:opacity-70"
                      style={{ minHeight: 44, fontSize: 13.5, background: 'var(--accent-grad)', color: '#1A1030' }}>
                      {t.library.applyFilters}
                    </button>
                  </div>
                </div>
              </div>
            </>
          )}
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
