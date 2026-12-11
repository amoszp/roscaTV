import type { TMDBResult, TMDBProvider, TMDBSeason } from './types'
import { SERVER_SYNC } from './api'

const BASE  = 'https://api.themoviedb.org/3'
const IMG   = 'https://image.tmdb.org/t/p'
const TOKEN = () => process.env.NEXT_PUBLIC_TMDB_TOKEN || ''

async function apiFetch<T>(path: string): Promise<T> {
  if (SERVER_SYNC) {
    // Self-hosted build: through RoscaTV's own server, which holds the token
    // (app/api/tmdb); the browser never sees it.
    const res = await fetch(`/api/tmdb${path}`, { credentials: 'same-origin' })
    if (!res.ok) throw new Error(`TMDB ${res.status}`)
    return res.json() as Promise<T>
  }
  const token = TOKEN()
  if (token) {
    const res = await fetch(`${BASE}${path}`, { headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' } })
    if (res.ok) return res.json() as Promise<T>
    if (res.status !== 401 && res.status !== 403) throw new Error(`TMDB ${res.status}`)
  }
  const sep = path.includes('?') ? '&' : '?'
  const res2 = await fetch(`${BASE}${path}${sep}api_key=${TOKEN()}`, { headers: { 'Content-Type': 'application/json' } })
  if (!res2.ok) throw new Error(`TMDB ${res2.status}`)
  return res2.json() as Promise<T>
}

export function buildPosterUrlSync(posterPath: string, size = 'w500'): string {
  const path = posterPath.startsWith('/') ? posterPath : `/${posterPath}`
  return `${IMG}/${size}${path}`
}
export async function buildPosterUrl(posterPath: string, size = 'w500'): Promise<string> {
  return buildPosterUrlSync(posterPath, size)
}
export function posterUrl(path: string | null | undefined, size = 'w185'): string {
  if (!path) return ''
  if (path.startsWith('http')) return path
  return buildPosterUrlSync(path, size)
}

export async function searchMulti(query: string): Promise<TMDBResult[]> {
  if (!query.trim()) return []
  const data = await apiFetch<{ results: TMDBResult[] }>(`/search/multi?query=${encodeURIComponent(query)}&include_adult=false&page=1`)
  return (data.results || []).filter(r => r.media_type === 'movie' || r.media_type === 'tv').slice(0, 25)
}

interface WPResult { flatrate?: TMDBProvider[]; rent?: TMDBProvider[]; buy?: TMDBProvider[]; free?: TMDBProvider[] }

/* Kept for 10 minutes so switching library tabs or reopening the filter
   panel doesn't refetch providers for titles already seen this session. */
const wpCache = new Map<string, { at: number; p: Promise<TMDBProvider[]> }>()
const WP_TTL = 10 * 60 * 1000

export function getWatchProviders(mediaType: 'movie'|'tv', id: number, region: string): Promise<TMDBProvider[]> {
  const key = `${mediaType}:${id}:${region}`
  const hit = wpCache.get(key)
  if (hit && Date.now() - hit.at < WP_TTL) return hit.p
  const p = apiFetch<{ results: Record<string, WPResult> }>(`/${mediaType}/${id}/watch/providers`).then(data => {
    const rd = (data.results || {})[region] || {}
    const providers = [...(rd.flatrate || []), ...(rd.free || [])]
    const seen = new Set<number>()
    return providers.filter(p => { if (seen.has(p.provider_id)) return false; seen.add(p.provider_id); return true }).slice(0, 10)
  }).catch(() => { wpCache.delete(key); return [] })
  wpCache.set(key, { at: Date.now(), p })
  return p
}

/* One /tv/{id} call gives the seasons, the series status and the next
   episode; Home and the series sheet both need it, so it is fetched once per
   title and kept for 10 minutes. */
export type SeriesStatus = 'airing' | 'ended' | 'canceled' | 'production' | 'planned' | 'unknown'
export interface NextEpisode { airDate: string; seasonNumber: number; episodeNumber: number }
export interface TVDetails { seasons: TMDBSeason[]; status: SeriesStatus; next: NextEpisode | null }

interface RawTV {
  status?: string
  seasons?: TMDBSeason[]
  next_episode_to_air?: { air_date?: string; season_number?: number; episode_number?: number } | null
}

function seriesStatus(s?: string): SeriesStatus {
  switch (s) {
    case 'Returning Series': return 'airing'
    case 'Ended': return 'ended'
    case 'Canceled': return 'canceled'
    case 'In Production': return 'production'
    case 'Planned': return 'planned'
    default: return 'unknown'
  }
}

const tvCache = new Map<number, { at: number; p: Promise<TVDetails | null> }>()
const TV_TTL = 10 * 60 * 1000

export function getTVDetails(id: number): Promise<TVDetails | null> {
  const hit = tvCache.get(id)
  if (hit && Date.now() - hit.at < TV_TTL) return hit.p
  const p = apiFetch<RawTV>(`/tv/${id}`).then(data => {
    const n = data.next_episode_to_air
    return {
      seasons: (data.seasons || []).filter(s => s.season_number > 0),
      status: seriesStatus(data.status),
      next: n?.air_date ? { airDate: n.air_date, seasonNumber: n.season_number ?? 0, episodeNumber: n.episode_number ?? 0 } : null,
    }
  }).catch(() => { tvCache.delete(id); return null })
  tvCache.set(id, { at: Date.now(), p })
  return p
}

/* Home "Based on Your Interests" — TMDB's per-title recommendations,
   tagged with media_type since the sub-resource response omits it. */
export async function getRecommendations(mediaType: 'movie'|'tv', id: number): Promise<TMDBResult[]> {
  try {
    const data = await apiFetch<{ results: TMDBResult[] }>(`/${mediaType}/${id}/recommendations`)
    return (data.results || []).map(r => ({ ...r, media_type: mediaType }))
  } catch { return [] }
}

export interface TMDBItemDetails {
  id: number; poster_path: string | null; backdrop_path?: string | null
  title?: string; name?: string; vote_average?: number
  release_date?: string; first_air_date?: string; imdb_id?: string
}

export function resolveMediaPath(mediaType: string): 'movie' | 'tv' { return mediaType === 'movie' ? 'movie' : 'tv' }

export async function fetchItemDetails(mediaType: string, id: number): Promise<TMDBItemDetails | null> {
  try { return await apiFetch<TMDBItemDetails>(`/${resolveMediaPath(mediaType)}/${id}`) } catch { return null }
}
export async function fetchTVExternalIds(id: number): Promise<{ imdb_id?: string } | null> {
  try { return await apiFetch<{ imdb_id?: string }>(`/tv/${id}/external_ids`) } catch { return null }
}

export const ANIME_GENRE_ID = 16; export const ANIME_COUNTRIES = ['JP', 'KR']
export function detectAnime(r: TMDBResult): boolean {
  return r.media_type === 'tv' && Boolean(r.genre_ids?.includes(ANIME_GENRE_ID)) && Boolean(r.origin_country?.some(c => ANIME_COUNTRIES.includes(c)))
}
export function getLibraryType(r: TMDBResult): 'movies'|'series'|'anime' {
  if (r.media_type === 'movie') return 'movies'; if (detectAnime(r)) return 'anime'; return 'series'
}
export function formatRating(v: number | undefined): string { if (!v) return '—'; return (Math.round(v*10)/10).toFixed(1) }
export function getYear(r: TMDBResult): string { return (r.release_date || r.first_air_date || '').slice(0,4) }
export function getTitle(r: TMDBResult): string { return r.title || r.name || 'Unknown' }

let _cfg: { images: { secure_base_url: string; poster_sizes: string[] } } | null = null
export async function getTMDBConfig() {
  if (_cfg) return _cfg
  _cfg = await apiFetch('/configuration')
  return _cfg
}

/* A library item in the shape the sheet opens with. */
export function itemAsResult(item: { id: number; mediaType: 'movie' | 'tv'; title: string; poster: string | null; year: string; tmdbRating: string }): TMDBResult {
  return {
    id: item.id, media_type: item.mediaType, title: item.title, name: item.title,
    poster_path: item.poster?.startsWith('http') ? null : item.poster,
    release_date: item.year ? `${item.year}-01-01` : '',
    first_air_date: item.year ? `${item.year}-01-01` : '',
    vote_average: parseFloat(item.tmdbRating) || 0,
  }
}

/* Genre names (TMDB ids → names) in the app's language, fetched once per
   kind and language. Movies and series use different lists. */
// TMDB leaves these series genres in English even when asked for Spanish.
const TV_GENRES_ES: Record<number, string> = {
  10759: 'Acción y aventura', 10762: 'Infantil', 10763: 'Noticias', 10764: 'Reality',
  10765: 'Ciencia ficción y fantasía', 10766: 'Telenovela', 10767: 'Entrevistas', 10768: 'Bélica y política',
}
const genreCache = new Map<string, Promise<Record<number, string>>>()
export function getGenres(kind: 'movie' | 'tv', lang: 'en' | 'es'): Promise<Record<number, string>> {
  const key = `${kind}:${lang}`
  let p = genreCache.get(key)
  if (!p) {
    p = apiFetch<{ genres: { id: number; name: string }[] }>(`/genre/${kind}/list?language=${lang === 'es' ? 'es-ES' : 'en-US'}`)
      .then(d => ({ ...Object.fromEntries((d.genres || []).map(g => [g.id, g.name])), ...(lang === 'es' && kind === 'tv' ? TV_GENRES_ES : {}) }))
      .catch(() => { genreCache.delete(key); return {} })
    genreCache.set(key, p)
  }
  return p
}
