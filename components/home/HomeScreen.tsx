'use client'
import { useEffect, useMemo, useState, useCallback } from 'react'
import Image from 'next/image'
import { useStore } from '@/lib/store'
import type { LibraryItem, LibraryType, SeasonRating, TMDBResult } from '@/lib/types'
import { getTVDetails, getRecommendations, getTitle, posterUrl, itemAsResult, getLibraryType, ANIME_GENRE_ID } from '@/lib/tmdb'
import { nextToWatch, shortDate } from '@/lib/progress'
import { useT } from '@/lib/i18n'
import PosterCard from '@/components/home/PosterCard'
import CategorySheet from '@/components/home/CategorySheet'
import Rail from '@/components/home/Rail'

const RAIL_TILE = 112
const INTEREST_RAIL = 10
// Same order as the tabs in the bottom bar.
const CATEGORIES: LibraryType[] = ['series', 'anime', 'movies']

function SectionHead({ label, dot, action }: { label: string; dot: string; action?: React.ReactNode }) {
  return (
    <div className="flex items-baseline justify-between" style={{ padding: '0 16px' }}>
      <h2 className="flex items-center font-extrabold" style={{ fontSize: 16, gap: 8, margin: 0 }}>
        <span className="rounded-full flex-shrink-0" style={{ width: 7, height: 7, background: dot }} aria-hidden="true" />
        {label}
      </h2>
      {action}
    </div>
  )
}

function EmptySection({ text }: { text: string }) {
  return (
    <div style={{ padding: '0 16px' }}>
      <div className="rounded-[14px] flex items-center justify-center text-center px-6" style={{ minHeight: 76, background: 'var(--surface-2)', border: '1px solid var(--border-dim)' }}>
        <p style={{ fontSize: 13, color: 'var(--text-muted)', lineHeight: 1.55 }}>{text}</p>
      </div>
    </div>
  )
}

function LoadingRow({ text }: { text: string }) {
  return (
    <div className="flex items-center gap-2" style={{ padding: '0 16px', color: 'var(--text-muted)', fontSize: 13 }}>
      <span className="inline-block rounded-full" aria-hidden="true"
        style={{ width: 14, height: 14, border: '2px solid var(--border)', borderTopColor: 'var(--accent)', animation: 'spin 0.7s linear infinite' }} />
      {text}
    </div>
  )
}

interface ArrivedEntry { item: LibraryItem; airDate: string; seasonNumber: number; episodeNumber: number }

export default function HomeScreen() {
  const t = useT()
  const { library, openSheet, settings } = useStore()

  const [arrived, setArrived] = useState<ArrivedEntry[]>([])
  const [loadingArrived, setLoadingArrived] = useState(true)
  const [nextUp, setNextUp] = useState<Record<number, string>>({})
  const [interestPool, setInterestPool] = useState<TMDBResult[]>([])
  const [loadingInterests, setLoadingInterests] = useState(true)
  const [openCategory, setOpenCategory] = useState<LibraryType | null>(null)

  const all = useMemo(() => Object.values(library), [library])

  /* Viendo — in progress, most recently touched first. */
  const continueWatching = useMemo(() => all
    .filter(i => i.status === 'watching')
    .sort((a, b) => (b.updatedAt ?? b.addedAt) - (a.updatedAt ?? a.addedAt))
    .slice(0, 24), [all])

  /* The next episode to watch under each series in Viendo, from your
     progress and TMDB's season list. */
  const progressKey = continueWatching.filter(i => i.mediaType === 'tv').map(i => `${i.id}:${i.updatedAt ?? 0}`).join(',')
  useEffect(() => {
    let cancelled = false
    const tv = continueWatching.filter(i => i.mediaType === 'tv')
    Promise.all(tv.map(async item => {
      const d = await getTVDetails(item.id)
      const n = d ? nextToWatch(item.seasonData, d.seasons) : null
      return [item.id, n ? t.home.ep(n.season, n.episode) : ''] as const
    })).then(rows => { if (!cancelled) setNextUp(Object.fromEntries(rows.filter(r => r[1]))) })
    return () => { cancelled = true }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [progressKey, settings.language])

  /* Próximamente — series followed ("Avisarme de nuevos episodios"), being
     watched, finished, or rated above 8 (item or any season), checked against
     TMDB's next_episode_to_air. Series only: movies have no such signal. */
  const watchCandidates = useMemo(() => all.filter(i => {
    if (i.mediaType !== 'tv') return false
    if (i.keepWatching || i.status === 'watching' || i.status === 'watched') return true
    if ((i.userRating ?? 0) > 8) return true
    const seasonData: Record<string, SeasonRating> = i.seasonData ?? {}
    return Object.values(seasonData).some(s => (s.rating ?? 0) > 8)
  }), [all])

  useEffect(() => {
    let cancelled = false
    setLoadingArrived(true)
    Promise.all(watchCandidates.slice(0, 30).map(async item => {
      const d = await getTVDetails(item.id)
      return d?.next ? { item, airDate: d.next.airDate, seasonNumber: d.next.seasonNumber, episodeNumber: d.next.episodeNumber } : null
    })).then(results => {
      if (cancelled) return
      setArrived(results.filter((r): r is ArrivedEntry => r !== null).sort((a, b) => a.airDate.localeCompare(b.airDate)))
      setLoadingArrived(false)
    })
    return () => { cancelled = true }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [watchCandidates.map(i => i.id).join(',')])

  /* Según tus intereses — TMDB recommendations seeded from what you rated
     highly or finished, pooled, minus what's already in your library, ranked
     by how many seeds recommended each title. */
  const interestSources = useMemo(() => all
    .filter(i => i.status === 'watched' || (i.userRating ?? 0) > 8)
    .sort((a, b) => (b.userRating ?? 0) - (a.userRating ?? 0))
    .slice(0, 20), [all])

  useEffect(() => {
    let cancelled = false
    setLoadingInterests(true)
    const libraryIds = new Set(all.map(i => i.id))
    Promise.all(interestSources.map(i => getRecommendations(i.mediaType, i.id))).then(lists => {
      if (cancelled) return
      const pool = new Map<number, { result: TMDBResult; count: number }>()
      for (const list of lists) for (const r of list) {
        if (libraryIds.has(r.id)) continue
        const e = pool.get(r.id)
        if (e) e.count += 1
        else pool.set(r.id, { result: r, count: 1 })
      }
      setInterestPool(Array.from(pool.values())
        .sort((a, b) => b.count - a.count || (b.result.vote_average ?? 0) - (a.result.vote_average ?? 0))
        .map(e => e.result))
      setLoadingInterests(false)
    })
    return () => { cancelled = true }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [interestSources.map(i => i.id).join(',')])

  const interestsByType = useMemo(() => {
    const buckets: Record<LibraryType, TMDBResult[]> = { series: [], anime: [], movies: [] }
    for (const r of interestPool) buckets[getLibraryType(r)].push(r)
    return buckets
  }, [interestPool])

  const openItem = useCallback((item: LibraryItem) => openSheet(itemAsResult(item), item), [openSheet])
  const openRecommendation = useCallback((r: TMDBResult) => openSheet(r, library[r.id] ?? null), [openSheet, library])

  return (
    <div className="h-full overflow-y-auto">
      <div className="flex flex-col" style={{ gap: 22, paddingTop: 16, paddingBottom: 'calc(var(--nav-h) + 24px)' }}>

        {/* Viendo */}
        <section className="flex flex-col" style={{ gap: 10 }}>
          <SectionHead label={t.home.watching} dot="var(--watching-dot)" />
          {continueWatching.length === 0
            ? <EmptySection text={t.home.emptyWatching} />
            : <Rail label={t.home.railAria(t.home.watching)}>
                {continueWatching.map(item => (
                  <PosterCard key={item.id} width={RAIL_TILE} posterPath={item.poster} title={item.title}
                    meta={nextUp[item.id]} onPress={() => openItem(item)} />
                ))}
              </Rail>}
        </section>

        {/* Próximamente */}
        <section className="flex flex-col" style={{ gap: 10 }}>
          <SectionHead label={t.home.comingSoon} dot="var(--accent)" />
          {loadingArrived
            ? <LoadingRow text={t.home.checkingEpisodes} />
            : arrived.length === 0
              ? <EmptySection text={t.home.emptyComingSoon} />
              : <div className="flex flex-col" style={{ gap: 8, padding: '0 16px' }}>
                  {arrived.map(({ item, airDate, seasonNumber, episodeNumber }) => {
                    const src = posterUrl(item.poster, 'w92')
                    return (
                      <button key={item.id} onClick={() => openItem(item)}
                        className="grid items-center text-left w-full rounded-[14px] transition-transform active:scale-[0.98]"
                        style={{ gridTemplateColumns: '44px 1fr auto', gap: 12, minHeight: 60, padding: '8px 12px 8px 8px', background: 'var(--surface-2)', border: '1px solid var(--border-dim)' }}>
                        <span className="relative block rounded-[8px] overflow-hidden" style={{ width: 44, aspectRatio: '2 / 3', background: 'var(--surface-3)' }}>
                          {src && <Image src={src} alt="" fill sizes="44px" unoptimized className="object-cover" />}
                        </span>
                        <span className="min-w-0">
                          <b className="block truncate" style={{ fontSize: 14 }}>{item.title}</b>
                          <span className="tabular-nums" style={{ fontSize: 12, color: 'var(--text-muted)' }}>{t.home.ep(seasonNumber, episodeNumber)}</span>
                        </span>
                        <time dateTime={airDate} className="font-extrabold tabular-nums" style={{ fontSize: 13, color: 'var(--text-2)' }}>{shortDate(airDate, settings.language)}</time>
                      </button>
                    )
                  })}
                </div>}
        </section>

        {/* Según tus intereses: one row per category, as before the redesign */}
        <section className="flex flex-col" style={{ gap: 14 }}>
          <SectionHead label={t.home.interests} dot="#A78BFA" />
          {loadingInterests
            ? <LoadingRow text={t.home.findingPicks} />
            : interestPool.length === 0
              ? <EmptySection text={t.home.emptyInterests} />
              : CATEGORIES.filter(cat => interestsByType[cat].length > 0).map(cat => {
                  const items = interestsByType[cat]
                  const more = items.length > INTEREST_RAIL
                  return (
                    <div key={cat} className="flex flex-col" style={{ gap: 8 }}>
                      <div className="flex items-baseline justify-between" style={{ padding: '0 16px' }}>
                        <h3 className="font-bold" style={{ fontSize: 14, margin: 0, color: 'var(--text-2)' }}>{t.type[cat]}</h3>
                        {more && (
                          <button onClick={() => setOpenCategory(cat)} className="font-bold"
                            style={{ fontSize: 13, color: 'var(--text-2)', minHeight: 32, padding: '6px 0' }}
                            aria-label={t.home.seeAllIn(items.length, t.type[cat])}>
                            {t.home.seeAll(items.length)}
                          </button>
                        )}
                      </div>
                      <Rail label={t.home.railAria(t.home.interestsIn(t.type[cat]))}>
                        {items.slice(0, INTEREST_RAIL).map(r => (
                          <PosterCard key={r.id} width={RAIL_TILE} posterPath={r.poster_path ?? null} title={getTitle(r)}
                            average={r.vote_average ? Math.round(r.vote_average * 10) / 10 : null}
                            onPress={() => openRecommendation(r)} />
                        ))}
                        {more && (
                          <button onClick={() => setOpenCategory(cat)} className="flex flex-col" style={{ width: RAIL_TILE }}
                            aria-label={t.home.seeAllIn(items.length, t.type[cat])}>
                            <span className="w-full rounded-[12px] flex items-center justify-center text-center font-extrabold"
                              style={{ aspectRatio: '2 / 3', background: 'var(--surface-2)', border: '1px dashed var(--border)', color: 'var(--text-2)', fontSize: 14, lineHeight: 1.3, padding: 8 }}>
                              {t.home.seeAll(items.length)}
                            </span>
                          </button>
                        )}
                      </Rail>
                    </div>
                  )
                })}
        </section>
      </div>

      {openCategory && (
        <CategorySheet title={t.home.interestsIn(t.type[openCategory])} items={interestsByType[openCategory]}
          genreKind={openCategory === 'movies' ? 'movie' : 'tv'}
          hideGenres={openCategory === 'anime' ? [ANIME_GENRE_ID] : []}
          onClose={() => setOpenCategory(null)}
          onSelect={r => { setOpenCategory(null); openRecommendation(r) }} />
      )}
    </div>
  )
}
