import type { LibraryItem } from './types'

/* Every outside score a title can have, each on its own scale, plus the
   average of all of them on a 1–10 scale. The average is the one number the
   app shows next to a title (header, posters, sort by online score). */

export type SourceKey = 'tmdb' | 'imdb' | 'rt' | 'mc'

export interface SourceScore {
  key: SourceKey
  name: string
  color: string
  /** The value as the source shows it: "8.4", "96", "83". */
  value: string
  /** "%" for Rotten Tomatoes, otherwise empty. */
  unit: string
  /** The same score on a 0–10 scale, for the average. */
  on10: number
}

type ScoreFields = Pick<LibraryItem, 'tmdbRating' | 'imdbRating' | 'rottenTomatoes' | 'metacritic'>

function num(v: string | undefined): number | null {
  if (!v) return null
  const n = parseFloat(v)
  return isNaN(n) || n <= 0 ? null : n
}

export function sourceScores(item: Partial<ScoreFields>): SourceScore[] {
  const out: SourceScore[] = []
  const tmdb = num(item.tmdbRating)
  if (tmdb !== null) out.push({ key: 'tmdb', name: 'TMDB', color: '#01B4E4', value: tmdb.toFixed(1), unit: '', on10: tmdb })
  const imdb = num(item.imdbRating)
  if (imdb !== null) out.push({ key: 'imdb', name: 'IMDb', color: '#F5C518', value: imdb.toFixed(1), unit: '', on10: imdb })
  const rt = num(item.rottenTomatoes?.replace('%', ''))
  if (rt !== null) out.push({ key: 'rt', name: 'Rotten Tomatoes', color: '#FA320A', value: String(Math.round(rt)), unit: '%', on10: rt / 10 })
  const mc = num(item.metacritic?.split('/')[0])
  if (mc !== null) out.push({ key: 'mc', name: 'Metacritic', color: '#6CCE23', value: String(Math.round(mc)), unit: '', on10: mc / 10 })
  return out
}

/** Average of every available source on a 1–10 scale, or null when there is none. */
export function averageScore(item: Partial<ScoreFields>): number | null {
  const list = sourceScores(item)
  if (!list.length) return null
  return Math.round((list.reduce((t, s) => t + s.on10, 0) / list.length) * 10) / 10
}
