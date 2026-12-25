import { AudioLinesIcon, ChevronLeftIcon, ChevronRightIcon, LoaderCircleIcon, PauseIcon, PlayIcon } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { ElevenSessionExpired, elevenRequest, type ElevenDiscovery, type ElevenVoice } from './elevenlabs'

const useCases = Object.entries({ conversational: '对话', narrative_story: '旁白', characters_animation: '角色', social_media: '短视频', educational: '教学', advertisement: '广告', entertainment: '娱乐' })

export function ElevenLibrary({ token, currentId, onSelect, onCloseAutoFocus, onExpired }: { token: string; currentId: string; onSelect: (voice: ElevenVoice) => void; onCloseAutoFocus: (e: Event) => void; onExpired: (error: ElevenSessionExpired) => void }) {
  const [kind, setKind] = useState('')
  const [gender, setGender] = useState('')
  const [page, setPage] = useState(0)
  const [reload, setReload] = useState(0)
  const [data, setData] = useState<ElevenDiscovery>()
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(true)
  const [sample, setSample] = useState<ElevenVoice>()
  const [playing, setPlaying] = useState(false)
  const [audioError, setAudioError] = useState('')
  const player = useRef<HTMLAudioElement>(null)
  const list = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const abort = new AbortController()
    void (async () => {
      try {
        const response = await elevenRequest('discover', { kind, gender, page }, token, AbortSignal.any([abort.signal, AbortSignal.timeout(70_000)])) as ElevenDiscovery
        if (!Array.isArray(response?.voices)) throw Error('中文音色库未返回有效列表。')
        if (!abort.signal.aborted) setData(response)
      } catch (cause) {
        if (!abort.signal.aborted) {
          if (cause instanceof ElevenSessionExpired) onExpired(cause)
          else setError(cause instanceof Error ? cause.message : '无法加载中文音色库。')
        }
      }
      finally { if (!abort.signal.aborted) setLoading(false) }
    })()
    return () => abort.abort()
  }, [token, kind, gender, page, reload])

  function resetList() {
    setLoading(true); setData(undefined); setError(''); setSample(undefined); setAudioError('')
    player.current?.pause(); setPlaying(false); list.current?.scrollTo({ top: 0 })
  }

  function preview(voice: ElevenVoice) {
    const audio = player.current
    if (!voice.previewUrl || !audio) return
    if (voice.id === sample?.id && !audio.paused) { audio.pause(); return }
    setSample(voice); setAudioError('')
    if (audio.getAttribute('src') !== voice.previewUrl) audio.src = voice.previewUrl
    void audio.play().catch(error => { if (audio.getAttribute('src') === voice.previewUrl && error?.name !== 'AbortError') setAudioError('样音暂时无法播放，可选中后用中文例句试听。') })
  }

  return <DialogContent className="voice-library-dialog" onCloseAutoFocus={onCloseAutoFocus}>
    <DialogHeader className="voice-library-head"><DialogTitle>ElevenLabs 中文音色库</DialogTitle><DialogDescription>浏览公开共享的中文音色。播放官方样音不消耗额度；选用不等于生成。</DialogDescription></DialogHeader>
    <div className="voice-eleven-row">
      <div className="voice-library-tabs" aria-label="用途筛选">{[['', '全部用途'], ...useCases].map(([value, label]) => <button type="button" key={value} className="voice-chip" aria-pressed={kind === value} onClick={() => { if (kind === value) return; resetList(); setKind(value); setPage(0) }}>{label}</button>)}</div>
      <select className="voice-library-select" value={gender} aria-label="中文音色声线筛选" onChange={e => { resetList(); setGender(e.target.value); setPage(0) }}><option value="">全部声线</option><option value="female">女声</option><option value="male">男声</option></select>
    </div>
    <div className="voice-library-scroll" ref={list}>
      {loading ? <p className="voice-library-empty" role="status"><LoaderCircleIcon className="mx-auto mb-2 size-4 animate-spin" />正在读取中文音色…</p> : error ? <div className="voice-library-empty"><p className="voice-library-notice" role="alert">{error}</p><button className="voice-control mt-2" type="button" onClick={() => { resetList(); setReload(v => v + 1) }}>重试</button></div>
      : data?.voices.length ? <ul className="voice-library-grid">{data.voices.map(voice => <li className="voice-library-card" data-current={voice.id === currentId} key={voice.id}>
        <div className="voice-library-card-top"><span className="voice-avatar voice-violet"><AudioLinesIcon aria-hidden="true" /></span><div><strong>{voice.name}</strong><span>{['中文', voice.gender === 'female' ? '女声' : voice.gender === 'male' ? '男声' : '', useCases.find(([value]) => value === voice.useCase)?.[1]].filter(Boolean).join(' · ')}</span></div></div>
        <div className="voice-library-actions"><button type="button" className="voice-control" disabled={!voice.previewUrl} aria-label={`试听 ${voice.name}`} onClick={() => preview(voice)}>{playing && sample?.id === voice.id ? <PauseIcon /> : <PlayIcon />}{!voice.previewUrl ? '暂无样音' : playing && sample?.id === voice.id ? '暂停' : '试听'}</button><button type="button" className="voice-control" aria-label={`选用 ${voice.name}`} onClick={() => onSelect(voice)}>{voice.id === currentId ? '已选' : '选用'}</button></div>
      </li>)}</ul> : <p className="voice-library-empty">这一页没有符合条件的中文音色。</p>}
    </div>
    <div className="voice-library-footer">
      <div className="voice-library-pages"><span aria-live="polite">第 {page + 1} 页{data && data.total !== null && data.total > 0 ? ` · 官方目录显示 ${data.total} 款` : ''}</span><div><button type="button" className="voice-control" aria-label="上一页" disabled={loading || page === 0} onClick={() => { resetList(); setPage(page - 1) }}><ChevronLeftIcon /></button><button type="button" className="voice-control" aria-label="下一页" disabled={loading || !data?.hasMore} onClick={() => { resetList(); setPage(page + 1) }}><ChevronRightIcon /></button></div></div>
      {sample && <p className="text-xs" aria-live="polite">当前试听：{sample.name}</p>}
      <audio ref={player} className="voice-eleven-audio" controls={Boolean(sample)} hidden={!sample} preload="none" aria-label="中文官方样音播放器" onPlay={() => setPlaying(true)} onPause={() => setPlaying(false)} onEnded={() => setPlaying(false)} onError={() => { if (sample) setAudioError('样音暂时无法播放。') }} />
      {audioError && <p className="voice-library-notice" role="alert">{audioError}</p>}
      <p className="text-xs text-muted-foreground">共享音色能否生成取决于 ElevenLabs 套餐和音色权限。不会自动收藏、写入账号或扣合成额度。</p>
    </div>
  </DialogContent>
}
