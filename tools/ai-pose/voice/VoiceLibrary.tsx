import { AudioLinesIcon, CheckIcon, ChevronLeftIcon, ChevronRightIcon, LoaderCircleIcon, PauseIcon, PlayIcon, SearchIcon } from 'lucide-react'
import { useEffect, useMemo, useRef, useState } from 'react'
import { DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { generateDubbing } from '@/lib/dubbing'
import { filterVoices, previewScripts, voiceById, voiceCategories, voices, type CatalogVoice, type VoiceCategory } from '@/lib/voiceCatalog'

export const voiceTones = ['violet', 'blue', 'pink', 'teal', 'slate', 'amber']
const filterKeys: VoiceCategory[] = (Object.keys(voiceCategories) as VoiceCategory[]).filter(key => key !== 'foreign')
const chineseVoices = filterVoices('', 'all', '中文')
const pageSize = 12

export function VoiceLibrary({ apiKey, url, speaker, tone, rate, busy, onChoose, onCloseAutoFocus }: { apiKey: string; url: string; speaker: string; tone: string; rate: number; busy: boolean; onChoose: (id: string) => void; onCloseAutoFocus: (e: Event) => void }) {
  const [category, setCategory] = useState<VoiceCategory | 'all'>('all')
  const [gender, setGender] = useState<CatalogVoice['gender'] | 'all'>('all')
  const [query, setQuery] = useState('')
  const [page, setPage] = useState(1)
  const [sample, setSample] = useState(voiceById.get(speaker) ?? voices[0])
  const [previewing, setPreviewing] = useState('')
  const [playing, setPlaying] = useState('')
  const [notice, setNotice] = useState('')
  const active = useRef<AbortController | null>(null)
  const player = useRef<HTMLAudioElement>(null)
  const playerUrl = useRef('')
  const playbackVersion = useRef(0)
  const cache = useRef(new Map<string, Blob>())
  const matches = useMemo(() => filterVoices(query, category, '中文', gender), [query, category, gender])
  const pages = Math.max(1, Math.ceil(matches.length / pageSize))
  const currentPage = Math.min(page, pages)
  const visible = matches.slice((currentPage - 1) * pageSize, currentPage * pageSize)
  useEffect(() => () => {
    playbackVersion.current++
    active.current?.abort()
    if (playerUrl.current) URL.revokeObjectURL(playerUrl.current)
  }, [])

  function stopPlayer() {
    playbackVersion.current++
    player.current?.pause()
    if (playerUrl.current) URL.revokeObjectURL(playerUrl.current)
    playerUrl.current = ''
    player.current?.removeAttribute('src')
    setPlaying('')
  }

  async function playBlob(blob: Blob, id: string) {
    const audio = player.current
    if (!audio) return
    stopPlayer()
    const version = playbackVersion.current
    const src = URL.createObjectURL(blob)
    playerUrl.current = src
    audio.src = src
    try { await audio.play(); if (version === playbackVersion.current) setPlaying(id) }
    catch { if (version === playbackVersion.current && player.current) setNotice('若浏览器拦截了自动播放，再点一次试听即可。') }
  }

  async function preview(voice: CatalogVoice) {
    setSample(voice); setNotice('')
    if (playing === voice.id) { stopPlayer(); return }
    if (active.current || busy) return
    if (!apiKey) { setNotice('先在工作台右上角配置方舟专属密钥，再试听。'); return }
    stopPlayer()
    const guidance = voice.supportsPrompt ? tone.trim() : ''
    const cacheKey = JSON.stringify([voice.id, rate, guidance])
    const prior = cache.current.get(cacheKey)
    if (prior) { await playBlob(prior, voice.id); return }
    const controller = new AbortController()
    active.current = controller
    setPreviewing(voice.id)
    const timer = window.setTimeout(() => controller.abort(), 60_000)
    try {
      const blob = await generateDubbing({ url, key: apiKey, speaker: voice.id, text: previewScripts[voice.language], tone: guidance, rate, signal: controller.signal })
      if (controller.signal.aborted || !player.current) return
      if (cache.current.size >= 24) { const first = cache.current.keys().next().value; if (first) cache.current.delete(first) }
      cache.current.set(cacheKey, blob)
      await playBlob(blob, voice.id)
    } catch (error) {
      if (player.current) setNotice(controller.signal.aborted ? '试听等待超时，请稍后再试。' : error instanceof TypeError ? '无法连接配音转发。' : error instanceof Error ? error.message : '暂时无法试听此音色。')
    } finally {
      window.clearTimeout(timer)
      if (active.current === controller) active.current = null
      if (player.current) setPreviewing('')
    }
  }

  return <DialogContent className="voice-library-dialog" onCloseAutoFocus={onCloseAutoFocus}>
    <DialogHeader className="voice-library-head">
      <DialogTitle>音色库</DialogTitle>
      <DialogDescription>{chineseVoices.length} 款火山豆包 TTS 2.0 中文音色 · 按用途和声线挑选</DialogDescription>
    </DialogHeader>
    <div className="voice-library-filters voice-library-filters-chinese">
      <div className="voice-library-field"><SearchIcon aria-hidden="true" /><input type="search" aria-label="搜索音色" placeholder="搜名称或风格" value={query} onChange={e => { setQuery(e.target.value); setPage(1) }} /></div>
      <select className="voice-library-select" aria-label="声线筛选" value={gender} onChange={e => { setGender(e.target.value as typeof gender); setPage(1) }}><option value="all">全部声线</option><option>女声</option><option>男声</option></select>
    </div>
    <div className="voice-library-tabs" aria-label="音色分类">
      <button type="button" className="voice-chip" aria-pressed={category === 'all'} onClick={() => { setCategory('all'); setPage(1) }}>全部</button>
      {filterKeys.map(item => <button type="button" className="voice-chip" aria-pressed={category === item} key={item} onClick={() => { setCategory(item); setPage(1) }}>{voiceCategories[item]}</button>)}
    </div>
    <div className="voice-library-scroll">
      {visible.length ? <ul className="voice-library-grid">
        {visible.map(voice => <li className="voice-library-card" key={voice.id} data-current={voice.id === speaker}>
          <div className="voice-library-card-top">
            <span className={`voice-avatar voice-${voiceTones[filterKeys.indexOf(voice.category)]}`}><AudioLinesIcon aria-hidden="true" /></span>
            <div><strong>{voice.name}</strong><span>{voice.language} · {voice.gender} · {voice.hint}</span></div>
          </div>
          <div className="voice-library-actions">
            <button type="button" className="voice-control" aria-label={`${playing === voice.id ? '停止试听' : '试听'} ${voice.name}`} disabled={busy || !!previewing} onClick={() => void preview(voice)}>
              {previewing === voice.id ? <LoaderCircleIcon className="animate-spin motion-reduce:animate-none" /> : playing === voice.id ? <PauseIcon /> : <PlayIcon />}{previewing === voice.id ? '合成中' : playing === voice.id ? '停止' : '试听'}
            </button>
            <button type="button" className="voice-control" aria-label={`使用 ${voice.name}`} disabled={busy} onClick={() => onChoose(voice.id)}>{voice.id === speaker ? <><CheckIcon />已选</> : '使用'}</button>
          </div>
        </li>)}
      </ul> : <p className="voice-library-empty">没有符合条件的音色，试试换个筛选。</p>}
    </div>
    <div className="voice-library-footer">
      <div className="voice-library-pages"><span aria-live="polite">{matches.length} 款 · {currentPage} / {pages} 页</span><div><button type="button" className="voice-control" aria-label="上一页音色" disabled={currentPage <= 1} onClick={() => setPage(currentPage - 1)}><ChevronLeftIcon /></button><button type="button" className="voice-control" aria-label="下一页音色" disabled={currentPage >= pages} onClick={() => setPage(currentPage + 1)}><ChevronRightIcon /></button></div></div>
      <div className="voice-library-sample"><strong>{sample.name} · 示例台词</strong><p dir="auto">{previewScripts[sample.language]}</p><small>首次试听调用你的方舟额度；本次打开音色库期间可重播。试听不写入历史。{tone.trim() ? (sample.supportsPrompt ? '沿用当前语气和语速。' : '此音色试听不使用语气指令。') : ''}</small></div>
      {notice && <p className="voice-library-notice" role="alert">{notice}</p>}
    </div>
    <audio ref={player} onEnded={() => setPlaying('')} />
  </DialogContent>
}
