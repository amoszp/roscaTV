'use client'
import { useEffect, useState, useCallback, useRef } from 'react'
import Image from 'next/image'
import { useStore } from '@/lib/store'
import {
  posterUrl, getTitle, getYear, formatRating,
  getWatchProviders, getTVDetails, getLibraryType, getRecommendations, type TVDetails, type SeriesStatus,
} from '@/lib/tmdb'
import { hydrateItem, type HydratedFields } from '@/lib/mediaSync'
import { sourceScores, averageScore } from '@/lib/scores'
import { isUnaired, nextToWatch, shortDate, watchedCount } from '@/lib/progress'
import type { TMDBProvider, TMDBSeason, TMDBResult, LibraryItem, Status, SeasonRating } from '@/lib/types'
import { useT, type Translations } from '@/lib/i18n'
import MediaTypeIcon from '@/components/ui/MediaTypeIcon'
import PosterCard, { StarIcon } from '@/components/home/PosterCard'
import CategorySheet, { CloseIcon } from '@/components/home/CategorySheet'
import Rail from '@/components/home/Rail'

type LocalItem = LibraryItem & { _isNew?: boolean }
type TabId = 'summary' | 'episodes'

const EP_PAGE = 40

const STATUS_SEG: Record<Status, { dot: string; bg: string; text: string; border: string }> = {
  pending:  { dot: '#F59E0B', bg: 'rgba(245,158,11,0.18)', text: '#FBBF60', border: 'rgba(245,158,11,0.38)' },
  watching: { dot: '#2DD4BF', bg: 'rgba(45,212,191,0.16)', text: '#5EEAD4', border: 'rgba(45,212,191,0.38)' },
  watched:  { dot: '#818CF8', bg: 'rgba(129,140,248,0.2)', text: '#A5B4FC', border: 'rgba(129,140,248,0.38)' },
}
const SERIES_DOT: Record<SeriesStatus, string> = {
  airing: '#2DD4BF', production: '#F59E0B', planned: '#F59E0B', ended: '#948DBE', canceled: '#F87171', unknown: '#948DBE',
}

const clampRating = (v: number) => Math.round(Math.max(1, Math.min(10, v)) * 10) / 10
const lbl: React.CSSProperties = { fontSize: 11, fontWeight: 800, letterSpacing: '0.08em', textTransform: 'uppercase', color: 'var(--text-faint)' }
const card: React.CSSProperties = { borderRadius: 16, background: 'var(--surface-2)', border: '1px solid var(--border-dim)', padding: 14, display: 'flex', flexDirection: 'column', gap: 10 }

function Spinner() {
  return <span className="inline-block rounded-full" aria-hidden="true"
    style={{ width: 14, height: 14, border: '2px solid var(--border)', borderTopColor: 'rgba(255,255,255,0.55)', animation: 'spin 0.7s linear infinite' }} />
}

function withoutNew(i: LocalItem): LibraryItem {
  const copy: LocalItem = { ...i }
  delete copy._isNew
  return copy
}

function applyFields(i: LocalItem, f: HydratedFields): LocalItem {
  return { ...i,
    ...(f.poster && { poster: f.poster }), ...(f.tmdbRating && { tmdbRating: f.tmdbRating }),
    ...(f.imdbId && { imdbId: f.imdbId }), ...(f.imdbRating && { imdbRating: f.imdbRating }),
    ...(f.rottenTomatoes && { rottenTomatoes: f.rottenTomatoes }), ...(f.metacritic && { metacritic: f.metacritic }),
    ...(f.rated && { rated: f.rated }), ...(f.runtime && { runtime: f.runtime }), ...(f.director && { director: f.director }),
  }
}

/* ── 1–10 rating with 0.1 steps: big value, slider, −/+ (sapphire, D-102) ── */
function RatingControl({ label, ariaLabel, value, onChange, big = true, t }: {
  label: string; ariaLabel: string; value: number | undefined; onChange: (v: number) => void; big?: boolean; t: Translations
}) {
  const has = value !== undefined
  const shown = has ? value : 1
  return (
    <div className="flex flex-col" style={{ gap: 10 }}>
      <div className="flex items-baseline justify-between">
        <span style={lbl}>{label}</span>
        <span className="tabular-nums" style={has
          ? { fontSize: big ? 28 : 24, fontWeight: 900, color: '#3B82F6', lineHeight: 1 }
          : { fontSize: 15, fontWeight: 700, color: 'var(--text-faint)' }}>
          {has ? value.toFixed(1) : t.sheet.noRating}
        </span>
      </div>
      <div className="grid items-center" style={{ gridTemplateColumns: '44px 1fr 44px', gap: 10 }}>
        <button onClick={() => onChange(clampRating((value ?? 5) - 0.1))} aria-label={t.sheet.lower}
          className="rounded-[12px] font-extrabold transition-opacity active:opacity-60"
          style={{ width: 44, height: 44, border: '1px solid var(--border)', background: 'var(--surface-3)', color: 'var(--text)', fontSize: 20 }}>−</button>
        <input type="range" min={1} max={10} step={0.1} value={shown}
          className={`rate-range${has ? '' : ' unset'}`}
          style={{ ['--p' as string]: `${((shown - 1) / 9) * 100}%` }}
          aria-label={ariaLabel} aria-valuetext={has ? t.sheet.outOf10(value.toFixed(1)) : t.sheet.noRating}
          onChange={e => onChange(clampRating(parseFloat(e.target.value)))} />
        <button onClick={() => onChange(clampRating((value ?? 5) + 0.1))} aria-label={t.sheet.raise}
          className="rounded-[12px] font-extrabold transition-opacity active:opacity-60"
          style={{ width: 44, height: 44, border: '1px solid var(--border)', background: 'var(--surface-3)', color: 'var(--text)', fontSize: 20 }}>+</button>
      </div>
      <div className="flex justify-between font-bold" style={{ padding: '0 54px', fontSize: 11, color: 'var(--text-faint)', marginTop: -6 }} aria-hidden="true">
        <span>1</span><span>5</span><span>10</span>
      </div>
    </div>
  )
}

/* ── One season: header with progress and rating; body with the rating,
      the episode count next to its bar, the episode grid and mark-all ── */
function SeasonCard({ season, sd, open, onToggleOpen, nextEp, onTapEp, onMarkAll, onRating, t }: {
  season: TMDBSeason; sd: SeasonRating | undefined; open: boolean; onToggleOpen: () => void
  nextEp: number | null; onTapEp: (ep: number) => void; onMarkAll: () => void
  onRating: (v: number) => void; t: Translations
}) {
  const [shown, setShown] = useState(Math.min(season.episode_count, EP_PAGE))
  useEffect(() => { setShown(Math.min(season.episode_count, EP_PAGE)) }, [season.episode_count])
  const n = Math.min(watchedCount(sd), season.episode_count)
  const total = season.episode_count
  const done = total > 0 && n >= total
  const rating = sd?.rating
  const id = `season-${season.season_number}`
  const name = t.sheet.season(season.season_number)

  return (
    <div style={{ borderRadius: 16, background: 'var(--surface-2)', border: '1px solid var(--border-dim)' }}>
      <button onClick={onToggleOpen} aria-expanded={open} aria-controls={id}
        className="w-full grid items-center text-left"
        style={{ gridTemplateColumns: '1fr auto auto', gap: 10, minHeight: 58, padding: '10px 14px' }}>
        <span>
          <span className="block font-extrabold" style={{ fontSize: 15 }}>{name}</span>
          <span className="font-semibold tabular-nums" style={{ fontSize: 12.5, color: done ? '#A5B4FC' : 'var(--text-2)' }}>
            {done ? t.sheet.seasonDone : t.sheet.seasonCount(n, total)}
          </span>
        </span>
        <span className="tabular-nums" style={rating !== undefined
          ? { fontSize: 13, fontWeight: 800, color: '#60A5FA' }
          : { fontSize: 13, fontWeight: 600, color: 'var(--text-faint)' }}>
          {rating !== undefined ? rating.toFixed(1) : t.sheet.noRating}
        </span>
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="#948DBE" strokeWidth={2.5} strokeLinecap="round" aria-hidden="true"
          style={{ transform: open ? 'none' : 'rotate(180deg)', transition: 'transform .18s' }}>
          <polyline points="6 15 12 9 18 15" />
        </svg>
      </button>

      {open && (
        <div id={id} className="flex flex-col" style={{ padding: '0 14px 14px', gap: 12 }}>
          <div style={{ ...card, background: 'var(--surface)', padding: 12 }}>
            <RatingControl label={t.sheet.yourSeasonRating} ariaLabel={t.sheet.seasonRatingAria(season.season_number)}
              value={rating} onChange={onRating} big={false} t={t} />
          </div>

          <div className="flex items-baseline justify-between">
            <span style={lbl}>{t.sheet.episodes}</span>
            <span className="font-semibold tabular-nums" style={{ fontSize: 13, color: 'var(--text-2)' }}>
              {done
                ? <><b style={{ color: '#fff' }}>{t.sheet.allN(total)}</b> {t.sheet.watchedWord}</>
                : <><b style={{ color: '#fff' }}>{n}</b> {t.sheet.ofNWatched(total)}</>}
            </span>
          </div>
          <div className="rounded-full overflow-hidden" style={{ height: 6, background: 'var(--surface-4)', marginTop: -6 }} aria-hidden="true">
            <i className="block h-full rounded-full" style={{ width: `${total ? (n / total) * 100 : 0}%`, background: 'var(--accent-grad)', transition: 'width .2s' }} />
          </div>

          <div className="grid" style={{ gridTemplateColumns: 'repeat(5, minmax(0, 1fr))', gap: 8 }} role="group" aria-label={name}>
            {Array.from({ length: shown }, (_, i) => i + 1).map(ep => {
              const on = Boolean(sd?.episodes[String(ep)])
              const nx = ep === nextEp
              return (
                <button key={ep} onClick={() => onTapEp(ep)} aria-pressed={on} aria-label={t.sheet.epAria(ep, on)}
                  className="ep-btn rounded-[12px] font-bold tabular-nums select-none"
                  style={{ minHeight: 44, fontSize: 14,
                    background: on ? 'var(--accent-grad)' : 'var(--surface-3)',
                    color: on ? '#1A1030' : nx ? 'var(--accent)' : 'var(--text-2)',
                    border: `1px solid ${on ? 'transparent' : nx ? 'var(--accent)' : 'var(--border-dim)'}`,
                    WebkitTouchCallout: 'none' } as React.CSSProperties}>
                  {ep}
                </button>
              )
            })}
          </div>

          {total > shown && (
            <button onClick={() => setShown(total)} className="rounded-[12px] font-bold transition-opacity active:opacity-70"
              style={{ minHeight: 44, background: 'var(--surface-3)', border: '1px solid var(--border-dim)', color: 'var(--text-2)', fontSize: 13.5 }}>
              {t.sheet.showMore(total - shown)}
            </button>
          )}
          {shown > EP_PAGE && (
            <button onClick={() => setShown(EP_PAGE)} className="font-semibold underline"
              style={{ minHeight: 32, color: 'var(--text-muted)', fontSize: 13 }}>
              {t.sheet.showLess}
            </button>
          )}

          <button onClick={onMarkAll} className="rounded-[12px] font-bold whitespace-nowrap transition-opacity active:opacity-70"
            style={{ height: 44, border: '1px solid var(--border)', background: 'var(--surface-3)', color: 'var(--text)', fontSize: 13.5 }}>
            {done ? t.sheet.unmarkSeason : t.sheet.markSeason}
          </button>
        </div>
      )}
    </div>
  )
}

/* ── Main sheet ───────────────────────────────────────────── */
export default function BottomSheet() {
  const t = useT()
  const { sheet, closeSheet, openSheet, removeItem, showToast, settings, library } = useStore()

  const [localItem, setLocalItem] = useState<LocalItem | null>(null)
  const [providers, setProviders] = useState<TMDBProvider[]>([])
  const [loadingProviders, setLoadingProviders] = useState(false)
  const [tv, setTv] = useState<TVDetails | null>(null)
  const [loadingTv, setLoadingTv] = useState(false)
  const [loadingScores, setLoadingScores] = useState(false)
  const [activeTab, setActiveTab] = useState<TabId>('summary')
  const [openSeasons, setOpenSeasons] = useState<Set<number>>(new Set())
  const [recommendations, setRecommendations] = useState<TMDBResult[]>([])
  const [loadingRecs, setLoadingRecs] = useState(false)
  const [showAllRecs, setShowAllRecs] = useState(false)
  const [isDirty, setIsDirty] = useState(false)
  const [showDirty, setShowDirty] = useState(false)

  const localRef = useRef<LocalItem | null>(null)
  const scrollRef = useRef<HTMLDivElement>(null)
  const touchStart = useRef<{ x: number; y: number; top: number } | null>(null)
  // A tap on the dark backdrop closes the sheet. A drag that starts inside
  // (e.g. swiping a row) and ends outside also produces a click on the
  // backdrop, so it only counts when the press started there too.
  const downOnBackdrop = useRef(false)
  // Mirrors isDirty for handlers created in earlier renders.
  const dirtyRef = useRef(false)
  // What to do once the unsaved-changes question is answered (close, or open another title).
  const pendingLeave = useRef<(() => void) | null>(null)

  const setItem = useCallback((next: LocalItem) => {
    localRef.current = next
    setLocalItem(next)
  }, [])

  const setDirty = useCallback((v: boolean) => {
    dirtyRef.current = v
    setIsDirty(v)
  }, [])

  /* ── Saving: changes stay on screen until Guardar (or "Guardar y salir"). ── */
  const commit = useCallback((patch: (i: LocalItem) => LocalItem) => {
    const cur = localRef.current
    if (!cur) return
    setItem(patch(cur))
    setDirty(true)
  }, [setItem, setDirty])

  /** Writes the title as it is on screen; adds it when it isn't in the library yet. */
  const save = useCallback(async () => {
    const cur = localRef.current
    if (!cur) return
    const wasIn = Boolean(useStore.getState().library[cur.id])
    const toSave = withoutNew(cur)
    setItem(toSave)
    await useStore.getState().upsertItem({ ...toSave, updatedAt: Date.now() })
    setDirty(false)
    useStore.getState().showToast(wasIn ? t.sheet.savedToLibrary : t.sheet.addedToLibrary)
  }, [setItem, setDirty, t])

  /** Leave the title (close, or open another one): asks first when there are unsaved changes. */
  const requestLeave = useCallback((leave?: () => void) => {
    const go = leave ?? (() => useStore.getState().closeSheet())
    if (dirtyRef.current) {
      pendingLeave.current = go
      setShowDirty(true)
    } else {
      go()
    }
  }, [])
  const close = useCallback(() => requestLeave(), [requestLeave])

  const dirtySaveAndLeave = async () => {
    await save()
    setShowDirty(false)
    const go = pendingLeave.current; pendingLeave.current = null
    go?.()
  }
  const dirtyDiscard = () => {
    setDirty(false)
    setShowDirty(false)
    const go = pendingLeave.current; pendingLeave.current = null
    go?.()
  }
  const dirtyCancel = () => { setShowDirty(false); pendingLeave.current = null }

  useEffect(() => {
    const h = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' || !sheet || showAllRecs) return
      if (showDirty) { setShowDirty(false); pendingLeave.current = null } else close()
    }
    window.addEventListener('keydown', h)
    return () => window.removeEventListener('keydown', h)
  }, [sheet, close, showAllRecs, showDirty])

  /* ── Load a title when the sheet opens (only then: saving must not reload it) ── */
  useEffect(() => {
    if (!sheet) {
      localRef.current = null
      setLocalItem(null); setProviders([]); setTv(null); setRecommendations([]); setShowAllRecs(false)
      return
    }
    let cancelled = false
    const { result, item } = sheet
    const lib = useStore.getState().library
    const existing = item ?? lib[result.id] ?? null
    const scaffold: LocalItem = existing
      ? { ...existing, seasonData: existing.seasonData ?? {} }
      : {
          id: result.id, mediaType: result.media_type, type: getLibraryType(result),
          title: getTitle(result), year: getYear(result), poster: result.poster_path || null,
          tmdbRating: formatRating(result.vote_average),
          status: null, seasonData: {}, addedAt: Date.now(), _isNew: true,
        }
    setItem(scaffold)
    setDirty(false); setShowDirty(false); pendingLeave.current = null
    setTv(null)
    setActiveTab(result.media_type === 'tv' && existing?.status === 'watching' ? 'episodes' : 'summary')
    setShowAllRecs(false)
    scrollRef.current?.scrollTo({ top: 0 })

    setLoadingProviders(true)
    getWatchProviders(result.media_type, result.id, settings.region)
      .then(p => { if (!cancelled) setProviders(p) })
      .finally(() => { if (!cancelled) setLoadingProviders(false) })

    if (result.media_type === 'tv') {
      setLoadingTv(true)
      getTVDetails(result.id).then(d => {
        if (cancelled) return
        setTv(d)
        const aired = (d?.seasons ?? []).filter(s => !isUnaired(s))
        const firstOpen = aired.find(s => watchedCount(scaffold.seasonData?.[String(s.season_number)]) < s.episode_count)
        setOpenSeasons(new Set(firstOpen ? [firstOpen.season_number] : []))
      }).finally(() => { if (!cancelled) setLoadingTv(false) })
    } else {
      setOpenSeasons(new Set())
    }

    setRecommendations([]); setLoadingRecs(true)
    getRecommendations(result.media_type, result.id)
      .then(list => { if (!cancelled) setRecommendations(list.filter(r => r.id !== result.id)) })
      .finally(() => { if (!cancelled) setLoadingRecs(false) })

    if (!scaffold.imdbId) {
      setLoadingScores(true)
      hydrateItem(result.media_type, result.id, scaffold.poster)
        .then(fields => {
          if (cancelled || !Object.keys(fields).length) return
          const cur = localRef.current
          if (cur && cur.id === result.id) setItem(applyFields(cur, fields))
          // Only titles already in the library are written back; opening a
          // recommendation must never add it.
          const stored = useStore.getState().library[result.id]
          if (stored) void useStore.getState().upsertItem(applyFields(stored, fields))
        })
        .catch(() => {})
        .finally(() => { if (!cancelled) setLoadingScores(false) })
    }
    return () => { cancelled = true }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sheet])

  /* ── Actions ── */
  /** Every episode of every aired season, marked watched (seasons not out yet stay as they are). */
  const unwatchedAired = (i: LocalItem, seasons: TMDBSeason[]) =>
    seasons.some(se => !isUnaired(se) && watchedCount(i.seasonData?.[String(se.season_number)]) < se.episode_count)
  const markAllAired = (seasons: TMDBSeason[]) => commit(i => {
    const all = { ...(i.seasonData ?? {}) }
    for (const se of seasons) {
      if (isUnaired(se)) continue
      const old = all[String(se.season_number)] ?? { episodes: {} }
      const eps = { ...old.episodes }
      for (let e = 1; e <= se.episode_count; e++) eps[String(e)] = true
      all[String(se.season_number)] = { ...old, episodes: eps }
    }
    return { ...i, seasonData: all }
  })
  /** Choosing "Vista" on a series also marks every aired episode (saved with Guardar like any change). */
  const setStatus = (s: Status) => {
    const toWatched = s === 'watched' && localRef.current?.status !== 'watched'
    commit(i => ({ ...i, status: i.status === s ? null : s }))
    if (!toWatched || sheet?.result.media_type !== 'tv') return
    const id = localRef.current?.id
    const apply = (d: TVDetails | null) => {
      const cur = localRef.current
      if (!d || !cur || cur.id !== id || cur.status !== 'watched' || !unwatchedAired(cur, d.seasons)) return
      markAllAired(d.seasons)
      showToast(t.sheet.allEpisodesMarked)
    }
    if (tv) apply(tv)
    else if (id) void getTVDetails(id).then(apply)
  }
  const setRating = (v: number) => commit(i => ({ ...i, userRating: v }))
  const clearRating = () => {
    const old = localRef.current?.userRating
    commit(i => ({ ...i, userRating: undefined }))
    showToast(t.sheet.ratingCleared, { action: { label: t.sheet.undo, run: () => commit(i => ({ ...i, userRating: old })) } })
  }
  const setSeason = (sNum: number, f: (sd: SeasonRating) => SeasonRating) => commit(i => {
    const all = { ...(i.seasonData ?? {}) }
    all[String(sNum)] = f(all[String(sNum)] ?? { episodes: {} })
    return { ...i, seasonData: all }
  })
  const tapEpisode = (season: TMDBSeason, ep: number) => {
    const sNum = season.season_number
    const sd = localRef.current?.seasonData?.[String(sNum)] ?? { episodes: {} }
    const on = Boolean(sd.episodes[String(ep)])
    setSeason(sNum, s => ({ ...s, episodes: { ...s.episodes, [String(ep)]: !on } }))
    if (on) return
    const gaps: number[] = []
    for (let k = 1; k < ep; k++) if (!sd.episodes[String(k)]) gaps.push(k)
    if (!gaps.length) return
    const what = gaps.length === 1 ? t.sheet.gapOne(gaps[0]) : t.sheet.gapRange(gaps[0], gaps[gaps.length - 1])
    showToast(t.sheet.alsoMark(what), {
      action: { label: t.sheet.markThem, run: () => setSeason(sNum, s => {
        const eps = { ...s.episodes }
        gaps.forEach(k => { eps[String(k)] = true })
        return { ...s, episodes: eps }
      }) },
      alt: { label: t.sheet.onlyThis },
    })
  }
  const markSeason = (season: TMDBSeason) => {
    const sd = localRef.current?.seasonData?.[String(season.season_number)]
    const done = watchedCount(sd) >= season.episode_count
    setSeason(season.season_number, s => {
      const eps: Record<string, boolean> = {}
      if (!done) for (let e = 1; e <= season.episode_count; e++) eps[String(e)] = true
      return { ...s, episodes: eps }
    })
  }
  const removeFromLibrary = () => {
    const cur = localRef.current
    if (!cur) return
    const saved = withoutNew(cur)
    void removeItem(cur.id)
    setItem({ ...cur, _isNew: true })
    setDirty(false)
    showToast(t.sheet.removedFromLibrary, { action: { label: t.sheet.undo, run: () => { void useStore.getState().upsertItem(saved); setItem(saved) } } })
  }
  const openRecommendation = (r: TMDBResult) => requestLeave(() => openSheet(r, library[r.id] ?? null))

  if (!sheet || !localItem) return null

  const { result } = sheet
  const inLibrary = Boolean(library[localItem.id])
  const isTV = result.media_type === 'tv'
  const posterSrc = posterUrl(localItem.poster, 'w185')
  const avg = averageScore(localItem)
  const sources = sourceScores(localItem)
  const allSeasons = tv?.seasons ?? []
  const airedSeasons = allSeasons.filter(s => !isUnaired(s)).slice(0, 15)
  const unairedSeasons = allSeasons.filter(isUnaired)
  const nx = tv ? nextToWatch(localItem.seasonData, tv.seasons) : null
  const seriesLabel = tv ? t.sheet.seriesStatus[tv.status] : ''

  return (
    <div className="absolute inset-0 z-50 animate-fade-in" style={{ background: 'rgba(0,0,0,0.55)', overflow: 'hidden', touchAction: 'none' }}
      role="dialog" aria-modal="true" aria-label={t.sheet.detailsFor(localItem.title)}
      onPointerDown={e => { downOnBackdrop.current = e.target === e.currentTarget }}
      onClick={e => { if (e.target === e.currentTarget && downOnBackdrop.current) close(); downOnBackdrop.current = false }}>
      {/* The panel is pinned in place: it never moves or bounces as a whole;
          only its contents scroll (up and down, never sideways). */}
      <div className="animate-slide-up flex flex-col"
        style={{ position: 'absolute', left: 0, right: 0, bottom: 0, top: 'calc(env(safe-area-inset-top,0px) + 26px)',
          maxWidth: 430, marginInline: 'auto', overflow: 'hidden',
          background: 'var(--sheet-bg)', borderRadius: '26px 26px 0 0', borderTop: '1px solid var(--border-dim)', boxShadow: 'var(--shadow-overlay)' }}
        onClick={e => e.stopPropagation()}>
        <div ref={scrollRef} className="flex-1 flex flex-col min-h-0"
          style={{ position: 'relative', overflowY: 'auto', overflowX: 'hidden', overscrollBehavior: 'none',
            padding: '10px 16px 20px', gap: 14 }}
          onTouchStart={e => { touchStart.current = { x: e.touches[0].clientX, y: e.touches[0].clientY, top: scrollRef.current?.scrollTop ?? 0 } }}
          onTouchEnd={e => {
            const s = touchStart.current
            touchStart.current = null
            if (!s || s.top > 0) return
            const dy = e.changedTouches[0].clientY - s.y
            const dx = e.changedTouches[0].clientX - s.x
            // A clearly deliberate downward swipe from the top: 220px and 3x more
            // vertical than horizontal (tuned with Moe, 2026-09-30).
            if (dy > 220 && dy > Math.abs(dx) * 3) close()
          }}>
          <div className="self-center rounded-full" style={{ width: 40, height: 4, background: 'var(--surface-4)' }} aria-hidden="true" />

          {/* ── Header ── */}
          <div className="grid items-start" style={{ gridTemplateColumns: '70px 1fr 44px', gap: 12 }}>
            <div className="rounded-[12px] overflow-hidden flex items-center justify-center relative" style={{ width: 70, height: 104, background: 'var(--surface-2)' }}>
              {posterSrc
                ? <Image src={posterSrc} alt="" fill sizes="70px" className="object-cover" unoptimized />
                : <MediaTypeIcon type={localItem.type} size={26} color="var(--text-faint)" />}
            </div>
            <div className="min-w-0">
              <h2 className="font-extrabold" style={{ fontSize: 22, lineHeight: 1.15, margin: 0 }}>{localItem.title}</h2>
              <div className="flex flex-wrap items-center font-medium tabular-nums" style={{ gap: '6px 10px', fontSize: 13, color: 'var(--text-2)', marginTop: 6 }}>
                {localItem.year && <span>{localItem.year}</span>}
                {localItem.year && <span style={{ color: 'var(--border)' }} aria-hidden="true">·</span>}
                <span>{t.typeOne[localItem.type]}</span>
                {avg !== null && <>
                  <span style={{ color: 'var(--border)' }} aria-hidden="true">·</span>
                  <span className="flex items-center" style={{ gap: 3 }} title={t.sheet.averageTitle}>
                    <StarIcon size={13} /><span className="sr-only">{t.sheet.averageTitle}: </span>
                    <b style={{ color: '#fff', fontWeight: 700 }}>{avg.toFixed(1)}</b>
                  </span>
                </>}
              </div>
              {isTV && tv && (seriesLabel || tv.next) && (
                <div className="flex flex-wrap items-center font-medium tabular-nums" style={{ gap: '6px 10px', fontSize: 13, color: 'var(--text-2)', marginTop: 6 }}>
                  {seriesLabel && (
                    <span className="flex items-center">
                      <span className="rounded-full" style={{ width: 7, height: 7, background: SERIES_DOT[tv.status], marginRight: 6 }} aria-hidden="true" />
                      {seriesLabel}
                    </span>
                  )}
                  {tv.next && (
                    <span className="flex items-center" title={t.sheet.nextEpisode.trim()}>
                      <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="#CBC4EC" strokeWidth={2} strokeLinecap="round" aria-hidden="true" style={{ marginRight: 4 }}>
                        <rect x="3" y="5" width="18" height="16" rx="3" /><path d="M3 10h18M8 3v4M16 3v4" />
                      </svg>
                      <span className="sr-only">{t.sheet.nextEpisode}</span>{shortDate(tv.next.airDate, settings.language)}
                    </span>
                  )}
                </div>
              )}
              {!isTV && (localItem.director || localItem.runtime) && (
                <div className="font-medium" style={{ fontSize: 13, color: 'var(--text-2)', marginTop: 6 }}>
                  {[localItem.director, localItem.runtime].filter(Boolean).join(' · ')}
                </div>
              )}
            </div>
            <button onClick={close} aria-label={t.sheet.close}
              className="flex items-center justify-center rounded-full transition-opacity active:opacity-60"
              style={{ width: 44, height: 44, background: 'var(--surface-3)', color: 'var(--text-2)' }}>
              <CloseIcon />
            </button>
          </div>

          {/* ── My status ── */}
          <div className="grid" style={{ gridTemplateColumns: 'repeat(3, 1fr)', gap: 4, padding: 4, borderRadius: 14, background: 'var(--surface)', border: '1px solid var(--border-dim)' }}
              role="radiogroup" aria-label={t.sheet.statusAria}>
              {(['pending', 'watching', 'watched'] as Status[]).map(s => {
                const on = localItem.status === s
                const c = STATUS_SEG[s]
                return (
                  <button key={s} role="radio" aria-checked={on} onClick={() => setStatus(s)}
                    className="flex items-center justify-center font-bold transition-colors"
                    style={{ minHeight: 44, gap: 6, borderRadius: 10, fontSize: 14,
                      background: on ? c.bg : 'transparent', color: on ? c.text : 'var(--text-muted)', border: `1px solid ${on ? c.border : 'transparent'}` }}>
                    <span className="rounded-full" style={{ width: 7, height: 7, background: c.dot, opacity: 0.9 }} aria-hidden="true" />
                    {t.status[s]}
                  </button>
                )
              })}
            </div>

          {/* ── Tabs ── */}
          {isTV && (
            <div className="grid" style={{ gridTemplateColumns: '1fr 1fr', gap: 4, padding: 4, borderRadius: 14, background: 'var(--surface)', border: '1px solid var(--border-dim)' }}
              role="tablist" aria-label={t.sheet.sectionsAria}>
              {(['summary', 'episodes'] as TabId[]).map(id => {
                const on = activeTab === id
                return (
                  <button key={id} role="tab" id={`tab-${id}`} aria-selected={on} aria-controls={`panel-${id}`} onClick={() => setActiveTab(id)}
                    className="font-bold transition-colors"
                    style={{ minHeight: 42, borderRadius: 10, fontSize: 14, background: on ? 'var(--surface-3)' : 'transparent', color: on ? 'var(--text)' : 'var(--text-muted)' }}>
                    {id === 'summary' ? t.sheet.summary : t.sheet.episodes}
                  </button>
                )
              })}
            </div>
          )}

          {/* ── Resumen ── */}
          {(!isTV || activeTab === 'summary') && (
            <div id="panel-summary" role={isTV ? 'tabpanel' : undefined} aria-labelledby={isTV ? 'tab-summary' : undefined} className="flex flex-col" style={{ gap: 14 }}>
              <div style={{ ...card, display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 0 }}>
                <div className="flex flex-col min-w-0" style={{ gap: 8 }}>
                  <span style={lbl}>{t.sheet.whereToWatch}</span>
                  {loadingProviders
                    ? <span className="flex items-center gap-2" style={{ fontSize: 13, color: 'var(--text-muted)' }}><Spinner />{t.sheet.loading}</span>
                    : providers.length === 0
                      ? <span style={{ fontSize: 13, color: 'var(--text-muted)' }}>{t.sheet.notStreaming(settings.region)}</span>
                      : <div className="flex flex-col" style={{ gap: 6 }}>
                          {providers.slice(0, 5).map(p => (
                            <span key={p.provider_id} className="flex items-center font-bold rounded-[12px] min-w-0"
                              style={{ gap: 8, fontSize: 13, padding: '6px 10px 6px 6px', background: 'var(--surface-3)', color: 'var(--text-2)' }}>
                              {p.logo_path && <Image src={`https://image.tmdb.org/t/p/w45${p.logo_path}`} alt="" width={22} height={22} className="rounded-md flex-shrink-0" unoptimized />}
                              <span className="truncate">{p.provider_name}</span>
                            </span>
                          ))}
                        </div>}
                </div>
                <div className="flex flex-col min-w-0" style={{ gap: 8, borderLeft: '1px solid var(--border-dim)', paddingLeft: 12, marginLeft: 12 }}>
                  <div className="flex items-baseline justify-between">
                    <span style={lbl}>{t.sheet.scores}</span>
                    {avg !== null && <strong className="tabular-nums" style={{ fontSize: 22, fontWeight: 900, color: '#fff', lineHeight: 1 }} title={t.sheet.averageTitle}>{avg.toFixed(1)}</strong>}
                  </div>
                  {sources.length === 0
                    ? <span className="flex items-center gap-2" style={{ fontSize: 13, color: 'var(--text-muted)' }}>{loadingScores ? <><Spinner />{t.sheet.loading}</> : t.sheet.noScores}</span>
                    : <div className="flex flex-col">
                        {sources.map((s, i) => (
                          <div key={s.key} className="grid items-center" style={{ gridTemplateColumns: '10px 1fr auto', gap: 8, minHeight: 32, fontSize: 13, borderTop: i ? '1px solid var(--border-dim)' : 'none' }}>
                            <i className="rounded-[3px]" style={{ width: 10, height: 10, background: s.color }} aria-hidden="true" />
                            <span className="truncate">{s.name}</span>
                            <b className="tabular-nums" style={{ fontWeight: 800 }}>{s.value}{s.unit && <small style={{ fontWeight: 600, color: 'var(--text-faint)', fontSize: 12, marginLeft: 2 }}>{s.unit}</small>}</b>
                          </div>
                        ))}
                        {loadingScores && <span className="flex items-center gap-2" style={{ fontSize: 12, color: 'var(--text-muted)', paddingTop: 4 }}><Spinner />{t.sheet.loading}</span>}
                      </div>}
                </div>
              </div>

              <div style={card}>
                <RatingControl label={t.sheet.yourRating[localItem.type]} ariaLabel={t.sheet.yourRating[localItem.type]}
                  value={localItem.userRating} onChange={setRating} t={t} />
                {localItem.userRating !== undefined && (
                  <button onClick={clearRating} className="self-start font-semibold underline"
                    style={{ color: 'var(--text-muted)', fontSize: 13, padding: '6px 0', minHeight: 32 }}>
                    {t.sheet.clearRating}
                  </button>
                )}
              </div>

              {isTV && (
                <div style={card}>
                  <div className="flex items-center justify-between" style={{ gap: 12, minHeight: 48 }}>
                    <b style={{ fontSize: 15, fontWeight: 700 }} id="follow-label">{t.sheet.follow}</b>
                    <button className="rs-switch" role="switch" aria-checked={Boolean(localItem.keepWatching)} aria-labelledby="follow-label"
                      onClick={() => commit(i => ({ ...i, keepWatching: !i.keepWatching }))} />
                  </div>
                </div>
              )}

              <div style={card}>
                <label htmlFor="rs-notes" style={lbl}>{t.sheet.yourNotes}</label>
                <textarea id="rs-notes" value={localItem.notes || ''} placeholder={t.sheet.notesPlaceholder}
                  onChange={e => { const v = e.target.value; commit(i => ({ ...i, notes: v })) }}
                  rows={3} className="w-full rounded-[12px]"
                  style={{ minHeight: 80, border: '1px solid var(--border)', background: 'var(--surface)', color: 'var(--text)', fontSize: 16, padding: '10px 12px', resize: 'vertical', lineHeight: 1.5 }} />
              </div>

              {inLibrary && (
                <button onClick={removeFromLibrary} className="rounded-[12px] font-bold transition-opacity active:opacity-70"
                  style={{ minHeight: 46, border: '1px solid rgba(239,68,68,0.45)', background: 'rgba(239,68,68,0.08)', color: '#FCA5A5', fontSize: 14 }}>
                  {t.sheet.removeFromLibrary}
                </button>
              )}

              {(loadingRecs || recommendations.length > 0) && (
                <section className="flex flex-col" style={{ gap: 10, margin: '6px -16px 0' }}>
                  <div className="flex items-baseline justify-between" style={{ padding: '0 16px' }}>
                    <h3 className="font-extrabold" style={{ fontSize: 16, margin: 0 }}>{t.sheet.moreLikeThis}</h3>
                    {recommendations.length > 10 && (
                      <button onClick={() => setShowAllRecs(true)} className="font-bold" style={{ fontSize: 13, color: 'var(--text-2)', minHeight: 32 }}>
                        {t.sheet.seeAll(recommendations.length)}
                      </button>
                    )}
                  </div>
                  {loadingRecs
                    ? <span className="flex items-center gap-2" style={{ padding: '0 16px', color: 'var(--text-muted)', fontSize: 13 }}><Spinner />{t.sheet.findingSimilar}</span>
                    : <Rail label={t.sheet.moreLikeThis}>
                        {recommendations.slice(0, 10).map(r => (
                          <PosterCard key={r.id} width={112} posterPath={r.poster_path ?? null} title={getTitle(r)}
                            average={r.vote_average ? Math.round(r.vote_average * 10) / 10 : null}
                            onPress={() => openRecommendation(r)} />
                        ))}
                      </Rail>}
                </section>
              )}
            </div>
          )}

          {/* ── Episodios ── */}
          {isTV && activeTab === 'episodes' && (
            <div id="panel-episodes" role="tabpanel" aria-labelledby="tab-episodes" className="flex flex-col" style={{ gap: 12 }}>
              {loadingTv && !tv && <span className="flex items-center gap-2" style={{ fontSize: 13, color: 'var(--text-muted)' }}><Spinner />{t.sheet.loadingSeasons}</span>}
              {!loadingTv && allSeasons.length === 0 && <p className="text-center" style={{ fontSize: 14, color: 'var(--text-muted)', padding: '24px 0' }}>{t.sheet.noSeasonData}</p>}
              {airedSeasons.map(season => (
                <SeasonCard key={season.season_number} season={season}
                  sd={localItem.seasonData?.[String(season.season_number)]}
                  open={openSeasons.has(season.season_number)}
                  onToggleOpen={() => setOpenSeasons(prev => { const n = new Set(prev); if (n.has(season.season_number)) n.delete(season.season_number); else n.add(season.season_number); return n })}
                  nextEp={nx && nx.season === season.season_number ? nx.episode : null}
                  onTapEp={ep => tapEpisode(season, ep)}
                  onMarkAll={() => markSeason(season)}
                  onRating={v => setSeason(season.season_number, s => ({ ...s, rating: v }))}
                  t={t} />
              ))}
              {allSeasons.filter(s => !isUnaired(s)).length > 15 && (
                <p className="text-center" style={{ fontSize: 12, color: 'var(--text-muted)' }}>{t.sheet.showingNOfM(15, allSeasons.filter(s => !isUnaired(s)).length)}</p>
              )}
              {unairedSeasons.map(s => (
                <div key={s.season_number} className="flex justify-between" style={{ borderRadius: 16, border: '1px dashed var(--border)', padding: 14, fontSize: 14, color: 'var(--text-2)' }}>
                  <b style={{ color: '#fff' }}>{t.sheet.season(s.season_number)}</b>
                  <span>{s.air_date ? t.sheet.premieres(shortDate(s.air_date, settings.language)) : t.sheet.unaired}</span>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* ── Save bar: always visible at the bottom of the window ── */}
        <div className="flex-shrink-0" style={{ padding: '12px 16px calc(env(safe-area-inset-bottom,0px) + 12px)', borderTop: '1px solid var(--border-dim)', background: 'var(--sheet-bg)' }}>
          <button onClick={() => { void save().then(() => useStore.getState().closeSheet()) }}
            className="w-full rounded-[14px] font-extrabold transition-opacity active:opacity-80"
            style={{ minHeight: 50, fontSize: 15, background: 'var(--accent-grad)', color: '#1A1030', boxShadow: isDirty ? 'var(--glow-accent-lg)' : 'none' }}>
            {!inLibrary ? t.sheet.addToLibrary : isDirty ? t.sheet.saveChanges : t.sheet.save}
          </button>
        </div>
      </div>

      {/* ── Unsaved changes ── */}
      {showDirty && (
        <div className="absolute inset-0 flex items-center justify-center animate-fade-in" style={{ zIndex: 60, background: 'rgba(0,0,0,0.72)', padding: '0 24px' }}
          role="alertdialog" aria-modal="true" aria-labelledby="dirty-title" aria-describedby="dirty-body"
          onClick={e => e.stopPropagation()}>
          <div className="w-full flex flex-col" style={{ maxWidth: 360, gap: 16, padding: 24, borderRadius: 24, background: 'var(--surface-2)', border: '1px solid var(--border)', boxShadow: 'var(--shadow-overlay)' }}>
            <div className="flex flex-col" style={{ gap: 6 }}>
              <h3 id="dirty-title" className="font-black" style={{ fontSize: 18, margin: 0 }}>{t.sheet.saveChangesTitle}</h3>
              <p id="dirty-body" style={{ fontSize: 14, color: 'var(--text-muted)', lineHeight: 1.5, margin: 0 }}>{t.sheet.saveChangesBody}</p>
            </div>
            <div className="flex flex-col" style={{ gap: 8 }}>
              <button onClick={() => { void dirtySaveAndLeave() }} autoFocus
                className="w-full rounded-[14px] font-extrabold transition-opacity active:opacity-80"
                style={{ minHeight: 48, fontSize: 15, background: 'var(--accent-grad)', color: '#1A1030', boxShadow: 'var(--glow-accent)' }}>
                {t.sheet.saveAndExit}
              </button>
              <button onClick={dirtyDiscard}
                className="w-full rounded-[14px] font-bold transition-opacity active:opacity-75"
                style={{ minHeight: 48, fontSize: 15, color: '#FCA5A5', background: 'rgba(239,68,68,0.08)', border: '1px solid rgba(239,68,68,0.45)' }}>
                {t.sheet.discardChanges}
              </button>
              <button onClick={dirtyCancel}
                className="w-full rounded-[14px] font-semibold transition-opacity active:opacity-75"
                style={{ minHeight: 48, fontSize: 15, color: 'var(--text-2)', background: 'var(--surface-3)', border: '1px solid var(--border-dim)' }}>
                {t.sheet.cancelKeepEditing}
              </button>
            </div>
          </div>
        </div>
      )}

      {showAllRecs && (
        <CategorySheet title={t.sheet.moreLikeThis} items={recommendations}
          onClose={() => setShowAllRecs(false)}
          onSelect={r => { setShowAllRecs(false); openRecommendation(r) }} />
      )}
    </div>
  )
}
