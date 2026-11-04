'use client'
import Image from 'next/image'
import { posterUrl, getTitle, getYear, formatRating, getLibraryType, detectAnime } from '@/lib/tmdb'
import type { TMDBResult, Status } from '@/lib/types'
import { STATUS_STYLES } from '@/lib/statusStyles'
import { useT } from '@/lib/i18n'
import MediaTypeIcon from '@/components/ui/MediaTypeIcon'
import { StarIcon } from '@/components/home/PosterCard'

interface Props { result: TMDBResult; inLibrary: boolean; libStatus: Status|null; onPress:()=>void; onInstantAdd:()=>void }
export default function SearchResultItem({ result, inLibrary, libStatus, onPress, onInstantAdd }: Props) {
  const t = useT()
  const TYPE_LABEL: Record<string,string> = { movies: t.type.movie, series: t.type.series, anime: t.type.anime }
  const posterSrc = posterUrl(result.poster_path, 'w92')
  const type = getLibraryType(result)
  return (
    <div onClick={onPress} className="flex items-center gap-3.5 mx-3.5 mb-2.5 px-3 py-3 rounded-[14px] cursor-pointer transition-all active:scale-[0.98] glass"
      role="button" tabIndex={0}
      aria-label={t.search.resultAria(getTitle(result), TYPE_LABEL[type])} onKeyDown={e=>e.key==='Enter'&&onPress()}>
      <div className="flex-shrink-0 rounded-[12px] overflow-hidden" style={{ width:42, height:60, background:'var(--surface-3)' }}>
        {posterSrc
          ? <Image src={posterSrc} alt="" width={42} height={60} className="w-full h-full object-cover" unoptimized aria-hidden="true" />
          : <div className="w-full h-full flex items-center justify-center">
              <MediaTypeIcon type={type} size={18} color="var(--text-faint)" />
            </div>}
      </div>
      <div className="flex-1 min-w-0">
        <p className="font-bold text-white truncate" style={{ fontSize:13.5 }}>{getTitle(result)}</p>
        <div className="flex items-center gap-2 mt-1.5 flex-wrap">
          <span style={{ fontSize:10, color:'var(--text-faint)', fontWeight:600 }}>{getYear(result)}</span>
          <span style={{ fontSize:10, color:'var(--text-faint)' }}>·</span>
          <span style={{ fontSize:10, color:'var(--text-muted)', fontWeight:600 }}>{TYPE_LABEL[type]}</span>
          {result.vote_average && result.vote_average > 0 && (
            <><span style={{ fontSize:10, color:'var(--text-faint)' }}>·</span>
            <span className="flex items-center gap-0.5" style={{ fontSize:11, color:'var(--text-2)', fontWeight:700 }}><StarIcon />{formatRating(result.vote_average)}</span></>
          )}
          {inLibrary && libStatus && (
            <span className="flex items-center gap-1" style={{ fontSize:11, color: STATUS_STYLES[libStatus].text, fontWeight:700 }}>
              <span className="rounded-full" style={{ width:6, height:6, background: STATUS_STYLES[libStatus].dot }} aria-hidden="true" />{t.status[libStatus]}</span>
          )}
        </div>
      </div>
      {!inLibrary && (
        <button onClick={e => { e.stopPropagation(); onInstantAdd() }} aria-label={t.search.addAria(getTitle(result))}
          className="flex-shrink-0 flex items-center justify-center rounded-full font-black transition-transform active:scale-90"
          style={{ width:44, height:44, background:'var(--accent-grad)', color:'#1A1030', boxShadow:'var(--glow-accent)' }}>
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.6} strokeLinecap="round" aria-hidden="true"><path d="M12 5v14M5 12h14" /></svg></button>
      )}
    </div>
  )
}
