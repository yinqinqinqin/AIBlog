import { useEffect, useRef } from 'react'

export function GalleryAutoLoad({ shown, total, onChange }: {
  shown: number
  total: number
  onChange: (shown: number) => void
}) {
  const end = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const target = end.current
    if (!target || shown >= total) return

    let active = true
    const observer = new IntersectionObserver((entries) => {
      if (!active || !entries.some(entry => entry.isIntersecting)) return
      // Observe again after the next batch moves the end of the grid.
      active = false
      observer.disconnect()
      onChange(Math.min(shown + 60, total))
    }, { rootMargin: '0px 0px 160px 0px' })
    observer.observe(target)
    return () => { active = false; observer.disconnect() }
  }, [shown, total, onChange])

  return shown < total ? <div ref={end} className="h-px shrink-0" data-gallery-end aria-hidden="true" /> : null
}
