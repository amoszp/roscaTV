'use client'
import { useState } from 'react'
import Image from 'next/image'
import { posterUrl } from '@/lib/tmdb'
import type { Status } from '@/lib/types'
import { useT } from '@/lib/i18n'

interface Props {
  posterPath: string | null
  title: string
  /** Your status, shown as a tag on the poster (library only). */
  status?: Status | null
  /** Average of every source, star in orange. */
  average?: number | null
  /** Your rating, sapphire, no label (D-102, D-171). */
  mine?: number
  /** A small grey line under the title, e.g. "T2 · E8". */
  meta?: string
  /** Fixed width for horizontal rows; omit to fill a grid cell. */
  width?: number
  onPress: () => void
}

const TAG: Record<Status, { color: string; bg: string; border: string }> = {
  pending:  { color: '#FBBF60', bg: 'rgba(40,26,4,0.78)',  border: 'rgba(245,158,11,0.5)' },
  watching: { color: '#5EEAD4', bg: 'rgba(4,34,32,0.78)',  border: 'rgba(45,212,191,0.5)' },
  watched:  { color: '#A5B4FC', bg: 'rgba(20,22,54,0.80)', border: 'rgba(129,140,248,0.5)' },
}

export function StarIcon({ size = 11 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true" style={{ flexShrink: 0 }}>
      <path d="M12 2.8l2.8 5.9 6.4.8-4.7 4.5 1.2 6.4L12 17.3l-5.7 3.1 1.2-6.4-4.7-4.5 6.4-.8z" fill="#F97316" />
    </svg>
  )
}

/* Poster tile used on Home rows, the library grid and "Más como esta".
   Tapping opens the title's sheet, which owns every change. */
export default function PosterCard({ posterPath, title, status, average, mine, meta, width, onPress }: Props) {
  const t = useT()
  const [imgError, setImgError] = useState(false)
  const posterSrc = posterUrl(posterPath, 'w342')
  const hasPoster = Boolean(posterSrc) && !imgError
  const tag = status ? TAG[status] : null
  const showScores = (average !== undefined && average !== null) || mine !== undefined

  return (
    <button onClick={onPress} className="flex flex-col text-left min-w-0 transition-transform active:scale-[0.97]"
      style={{ width: width ?? '100%', gap: 6 }} aria-label={title}>
      <span className="rounded-[12px] overflow-hidden relative block w-full"
        style={{ aspectRatio: '2 / 3', background: 'var(--surface-3)', boxShadow: '0 6px 18px rgba(0,0,0,0.4)' }}>
        {hasPoster
          ? <Image src={posterSrc} alt="" fill sizes="120px" unoptimized className="object-cover" onError={() => setImgError(true)} draggable={false} />
          : <span className="absolute inset-0 flex items-center justify-center text-center px-2 font-bold" style={{ color: 'var(--text-muted)', fontSize: 11 }}>{title}</span>}
        {tag && status && (
          <span className="absolute font-extrabold rounded-full"
            style={{ top: 6, left: 6, fontSize: 10.5, padding: '3px 7px', color: tag.color, background: tag.bg, border: `1px solid ${tag.border}`, backdropFilter: 'blur(6px)', WebkitBackdropFilter: 'blur(6px)' }}>
            {t.status[status]}
          </span>
        )}
      </span>
      <span className="font-bold truncate" style={{ fontSize: 12.5, color: 'var(--text)' }}>{title}</span>
      {showScores && (
        <span className="flex items-center tabular-nums font-bold" style={{ gap: 8, fontSize: 11.5, color: 'var(--text-2)', marginTop: -2 }}>
          {average !== undefined && average !== null && (
            <span className="flex items-center" style={{ gap: 2 }}>
              <StarIcon /><span className="sr-only">{t.library.average} </span>{average.toFixed(1)}
            </span>
          )}
          {mine !== undefined && (
            <span style={{ color: '#60A5FA' }}><span className="sr-only">{t.library.yours} </span>{mine.toFixed(1)}</span>
          )}
        </span>
      )}
      {meta && <span className="font-semibold tabular-nums" style={{ fontSize: 11.5, color: 'var(--text-muted)', marginTop: -2 }}>{meta}</span>}
    </button>
  )
}
