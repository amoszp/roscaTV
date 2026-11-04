import type { SeasonRating, TMDBSeason } from './types'

/** Today as YYYY-MM-DD in the device's own time zone. */
export function todayKey(): string {
  const d = new Date()
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

/** A season that hasn't started airing: no episodes yet, no date, or a date ahead. */
export function isUnaired(s: TMDBSeason): boolean {
  return s.episode_count === 0 || !s.air_date || s.air_date > todayKey()
}

export function watchedCount(sd: SeasonRating | undefined): number {
  return sd ? Object.values(sd.episodes).filter(Boolean).length : 0
}

/** The episode after the last one watched, moving on to the next season when
    a season is finished. Null when everything aired has been watched. */
export function nextToWatch(seasonData: Record<string, SeasonRating> | undefined, seasons: TMDBSeason[]): { season: number; episode: number } | null {
  const aired = seasons.filter(s => !isUnaired(s)).sort((a, b) => a.season_number - b.season_number)
  if (!aired.length) return null
  let lastIdx = -1, lastEp = 0
  aired.forEach((s, i) => {
    const eps = seasonData?.[String(s.season_number)]?.episodes ?? {}
    for (let e = s.episode_count; e >= 1; e--) if (eps[String(e)]) { if (i >= lastIdx) { lastIdx = i; lastEp = e } break }
  })
  if (lastIdx === -1) return { season: aired[0].season_number, episode: 1 }
  const cur = aired[lastIdx]
  if (lastEp < cur.episode_count) return { season: cur.season_number, episode: lastEp + 1 }
  const nxt = aired[lastIdx + 1]
  return nxt ? { season: nxt.season_number, episode: 1 } : null
}

/** "14 nov" / "14 Nov", plus the year when it isn't this year. */
export function shortDate(iso: string, lang: 'en' | 'es'): string {
  const d = new Date(iso + 'T00:00:00')
  if (isNaN(d.getTime())) return iso
  const sameYear = d.getFullYear() === new Date().getFullYear()
  const s = d.toLocaleDateString(lang === 'es' ? 'es-ES' : 'en-GB', { day: 'numeric', month: 'short', ...(sameYear ? {} : { year: 'numeric' }) })
  return s.replace('.', '')
}
