import { useState } from 'react'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogTitle, DialogTrigger } from '@/components/ui/dialog'

export type PreviewSource = { title: string; url: string; author: string; original: string; cover?: string; images?: string[] }

// Imported files are user data: only load static image URLs from the gallery's image host.
export function galleryImage(value: unknown): string {
  if (typeof value !== 'string') return ''
  try {
    const u = new URL(value)
    return u.origin === 'https://img.opennana.com' && !u.username && !u.password && !u.search && !u.hash && /^\/(pthumbs\/)?prompts\/assets\//.test(u.pathname) ? u.href : ''
  } catch { return '' }
}

function ExampleImage({ url, fallback, title, large = false }: { url: string; fallback?: string; title: string; large?: boolean }) {
  const [failed, setFailed] = useState<string[]>([])
  const src = [url, fallback || ''].map(galleryImage).find(u => u && !failed.includes(u))
  if (!src) return <span className="flex min-h-28 items-center justify-center p-4 text-sm text-muted-foreground">暂无法加载预览</span>
  return <img src={src} alt={title} referrerPolicy="no-referrer" loading={large ? 'eager' : 'lazy'} decoding="async" className={large ? 'mx-auto block max-h-[65dvh] max-w-full object-contain' : 'h-full w-full object-contain'} onError={() => setFailed(prev => [...prev, src])} />
}

export function PromptPreview({ sources }: { sources: PreviewSource[] }) {
  const [page, setPage] = useState(0)
  const slides: { url: string; cover: string; source: PreviewSource }[] = []
  const seen = new Set<string>()
  for (const source of sources) {
    const cover = galleryImage(source.cover), originals = (source.images || []).map(galleryImage).filter(Boolean)
    for (const [i,url] of (originals.length ? originals : cover ? [cover] : []).entries()) {
      if (!seen.has(url)) { seen.add(url); slides.push({url, cover: i===0 ? cover : '', source}) }
    }
  }
  const first = slides[0]
  if (!first) return <p className="flex aspect-[4/3] items-center justify-center bg-muted text-xs text-muted-foreground">暂无预览图</p>
  const slide = slides[page] || first
  return <Dialog onOpenChange={open => { if (open) setPage(0) }}>
    <DialogTrigger asChild><button type="button" aria-label={'放大预览：' + first.source.title} className="relative block aspect-[4/3] w-full cursor-zoom-in overflow-hidden rounded-t-xl bg-muted focus-visible:outline-2 focus-visible:outline-primary">
      <ExampleImage key={first.url} title={first.source.title + ' · 案例封面'} url={first.cover || first.url} fallback={first.url} />
      <span aria-hidden="true" className="absolute bottom-2 right-2 rounded-full bg-black/65 px-2 py-1 text-xs text-white">{slides.length > 1 ? `${slides.length} 张示例` : '放大查看'}</span>
    </button></DialogTrigger>
    <DialogContent aria-describedby={undefined} className="max-h-[95dvh] overflow-auto sm:max-w-3xl"><DialogTitle className="pr-9 leading-snug">{slide.source.title}</DialogTitle>
      <div className="rounded-lg bg-muted"><ExampleImage key={slide.url} url={slide.url} fallback={slide.cover} title={slide.source.title + ' · 示例 ' + (page+1)} large /></div>
      {slides.length > 1 && <div className="flex items-center justify-center gap-2"><Button variant="outline" size="sm" disabled={page===0} onClick={()=>setPage(v=>v-1)}>上一张</Button><span aria-live="polite">{page+1} / {slides.length}</span><Button variant="outline" size="sm" disabled={page+1>=slides.length} onClick={()=>setPage(v=>v+1)}>下一张</Button></div>}
    </DialogContent>
  </Dialog>
}
