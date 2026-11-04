'use client'
import { useEffect, useRef } from 'react'

/* A horizontal row of posters. Swipes natively on touch; with a mouse it
   also scrolls by dragging or with the wheel, and a drag never counts as a
   tap on the poster under the pointer. */
export default function Rail({ label, children }: { label: string; children: React.ReactNode }) {
  const ref = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const el = ref.current
    if (!el) return
    let down = false, moved = false, x0 = 0, s0 = 0
    const onDown = (e: PointerEvent) => {
      if (e.pointerType !== 'mouse' || e.button !== 0) return
      down = true; moved = false; x0 = e.clientX; s0 = el.scrollLeft
    }
    const onMove = (e: PointerEvent) => {
      if (!down) return
      const dx = e.clientX - x0
      if (!moved && Math.abs(dx) > 4) { moved = true; el.classList.add('dragging') }
      if (moved) el.scrollLeft = s0 - dx
    }
    const onUp = () => {
      if (!down) return
      down = false
      el.classList.remove('dragging')
    }
    const onClick = (e: MouseEvent) => { if (moved) { e.stopPropagation(); e.preventDefault(); moved = false } }
    const onWheel = (e: WheelEvent) => {
      if (Math.abs(e.deltaY) <= Math.abs(e.deltaX)) return
      const max = el.scrollWidth - el.clientWidth
      if (max <= 0) return
      const atStart = el.scrollLeft <= 0 && e.deltaY < 0
      const atEnd = el.scrollLeft >= max - 1 && e.deltaY > 0
      if (atStart || atEnd) return
      e.preventDefault()
      el.scrollLeft += e.deltaY
    }
    el.addEventListener('pointerdown', onDown)
    window.addEventListener('pointermove', onMove)
    window.addEventListener('pointerup', onUp)
    el.addEventListener('click', onClick, true)
    el.addEventListener('wheel', onWheel, { passive: false })
    el.addEventListener('dragstart', e => e.preventDefault())
    return () => {
      el.removeEventListener('pointerdown', onDown)
      window.removeEventListener('pointermove', onMove)
      window.removeEventListener('pointerup', onUp)
      el.removeEventListener('click', onClick, true)
      el.removeEventListener('wheel', onWheel)
    }
  }, [])

  return (
    <div ref={ref} className="rail" role="group" aria-label={label} style={{ cursor: 'grab', userSelect: 'none' }}>
      {children}
    </div>
  )
}
