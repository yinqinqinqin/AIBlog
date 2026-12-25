import {
  ArrowDownToLineIcon, ArrowLeftIcon, AudioLinesIcon, CheckIcon, ChevronRightIcon, CircleAlertIcon,
  Clock3Icon, FileTextIcon, GaugeIcon, HeadphonesIcon, KeyRoundIcon, MicIcon, PauseIcon, PlayIcon,
  Settings2Icon, SparklesIcon, Volume2Icon, WandSparklesIcon,
} from 'lucide-react'
import { useEffect, useRef, useState, type CSSProperties, type FormEvent } from 'react'
import { ThemeToggle } from '@/components/theme/ThemeToggle'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { generateDubbing, maxScriptLength, maxToneLength, readDubbingHistory, saveDubbingTake, type DubbingTake } from '@/lib/dubbing'
import { quickVoiceIds, voiceById } from '@/lib/voiceCatalog'
import { VoiceLibrary, voiceTones } from './VoiceLibrary'
import { ElevenSettings } from './ElevenSettings'
import { ElevenPreview } from './ElevenPreview'
import { ElevenLibrary } from './ElevenLibrary'
import { ElevenSessionExpired, elevenCategory, elevenRequest, readElevenSession, storeElevenSession, type ElevenPage, type ElevenSession, type ElevenVoice } from './elevenlabs'
import { elevenRelayOrigin, readVoiceKey, storeVoiceKey, validVoiceKey, voiceConnection } from './config'

const example = '欢迎来到我的频道。今天，我们用一段简单的配音，为画面讲一个完整的故事。'
const rateLabel = (rate: number) => rate === 0 ? '正常' : `${rate > 0 ? '+' : ''}${rate}%`
const voiceName = (id: string) => voiceById.get(id)?.name ?? '配音'
const takeName = (take: DubbingTake) => take.voiceName ?? voiceName(take.voice)
const audioFilename = (take: DubbingTake) => `配音-${takeName(take).replace(/[\\/:*?"<>|]/gu, '-')}-${take.createdAt}.mp3`
const barHeights = [9, 15, 12, 23, 31, 20, 36, 49, 29, 57, 42, 24, 39, 56, 68, 44, 31, 49, 72, 53, 62, 35, 46, 58, 32, 44, 28, 18, 31, 21, 12, 17, 9]
const tonePresets = [
  ['自然', '像日常聊天一样自然、有亲和力，重音克制，按照标点停顿。'],
  ['温柔', '用温柔、放松的语气说，句尾轻收，语句之间留一点停顿。'],
  ['活力', '用明快、有活力的语气说，咬字清晰，重点词稍加重音。'],
  ['专业', '像节目主持人一样沉稳清晰，重点清楚，语气不夸张。'],
  ['故事感', '像在讲一个引人入胜的故事，层次分明，转折前适当停顿。'],
  ['悬疑', '用低沉、克制的语气说，在关键转折前稍作停顿，保留紧张感。'],
] as const

function Wave({ progress = 0, active = false, busy = false }) {
  return <div className="voice-wave" aria-hidden="true" data-active={active} data-busy={busy}>
    {barHeights.map((height, i) => <i key={i} data-passed={(i + 0.5) / barHeights.length <= progress} style={{ '--bar-height': `${height}%`, '--bar-delay': `${i % 9 * -75}ms` } as CSSProperties} />)}
  </div>
}

function clock(seconds: number) {
  const value = Math.floor(seconds || 0)
  return `${Math.floor(value / 60)}:${String(value % 60).padStart(2, '0')}`
}

function Playback({ take }: { take: DubbingTake }) {
  const audio = useRef<HTMLAudioElement>(null)
  const [url, setUrl] = useState('')
  const [playing, setPlaying] = useState(false)
  const [duration, setDuration] = useState(0)
  const [time, setTime] = useState(0)
  const [failure, setFailure] = useState('')
  useEffect(() => {
    const next = URL.createObjectURL(take.audio)
    setUrl(next)
    return () => URL.revokeObjectURL(next)
  }, [take.audio])
  const progress = duration ? time / duration : 0
  function toggle() {
    const player = audio.current
    if (!player) return
    if (!player.paused) { player.pause(); return }
    setFailure('')
    void player.play().catch(() => setFailure('浏览器无法试听这段音频，可以先下载。'))
  }
  function seek(value: number) {
    if (!audio.current || !duration) return
    audio.current.currentTime = value
    setTime(value)
  }
  return <>
    <div className="voice-stage" data-ready="true">
      <Wave active progress={progress} />
      <span className="voice-stage-caption">{takeName(take)} <span>·</span> {take.provider === 'elevenlabs' ? 'ElevenLabs · ' : ''}{rateLabel(take.rate)}</span>
    </div>
    <audio ref={audio} src={url || undefined} preload="metadata" onPlay={() => setPlaying(true)} onPause={() => setPlaying(false)} onEnded={() => setPlaying(false)}
      onDurationChange={e => { const value = e.currentTarget.duration; setDuration(Number.isFinite(value) ? value : 0) }}
      onTimeUpdate={e => setTime(e.currentTarget.currentTime)} onError={() => setFailure('音频暂时无法播放。')} />
    <div className="voice-transport">
      <button className="voice-play" type="button" onClick={toggle} disabled={!url} aria-label={playing ? '暂停试听' : '播放配音'}>{playing ? <PauseIcon /> : <PlayIcon />}</button>
      <div className="voice-scrub">
        <input className="voice-range" style={{ '--fill': `${progress * 100}%` } as CSSProperties} type="range" aria-label="播放进度" min={0} max={duration || 1} step={0.01} value={Math.min(time, duration)} onChange={e => seek(Number(e.target.value))} disabled={!duration} />
        <div><span>{clock(time)}</span><span>{clock(duration)}</span></div>
      </div>
    </div>
    {failure && <p className="voice-player-error" role="alert">{failure}</p>}
    {url && <a className="voice-control voice-download" href={url} download={audioFilename(take)}><ArrowDownToLineIcon />下载 MP3</a>}
  </>
}

function readSessionKey() {
  try { return readVoiceKey(window.sessionStorage) } catch { return '' }
}

function SettingsForm({ configured, onSave, relay }: { configured: boolean; onSave: (value: string) => boolean; relay: boolean }) {
  const [draft, setDraft] = useState('')
  const [message, setMessage] = useState('')
  function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const value = draft.trim()
    if (!validVoiceKey(value)) { setMessage('请粘贴完整的专属 API Key，不含空格或 Bearer。'); return }
    if (onSave(value)) { setDraft(''); setMessage('已保存配音密钥，未发起生成。') }
    else setMessage('当前浏览器无法保存标签页配置。')
  }
  return <>
    <DialogHeader>
      <DialogTitle className="text-lg font-semibold">方舟配置</DialogTitle>
      <DialogDescription>使用 Agent Plan 专属密钥。仅保留在当前标签页，不影响角色合成台。</DialogDescription>
    </DialogHeader>
    <form className="grid gap-3" onSubmit={save}>
      <label htmlFor="voice-key" className="font-medium">Agent Plan 专属 API Key</label>
      <input id="voice-key" className="voice-key-field" type="password" autoComplete="off" spellCheck={false} value={draft}
        onChange={e => { setDraft(e.target.value); setMessage('') }} placeholder={configured ? '已配置，输入新密钥可替换' : '粘贴专属 API Key'} />
      <p className="text-xs leading-5 text-muted-foreground">在「我的订阅 → 使用配置」复制专属密钥。{relay && '静态站还需要启动本机方舟转发。'}</p>
      <div className="flex flex-wrap gap-2">
        <Button type="submit"><KeyRoundIcon />保存配音密钥</Button>
        {configured && <Button type="button" variant="outline" onClick={() => {
          if (onSave('')) { setDraft(''); setMessage('已清除配音密钥。') }
          else setMessage('当前浏览器无法保存标签页配置。')
        }}>清除配音密钥</Button>}
      </div>
      {message && <p role="status" className="text-xs text-muted-foreground">{message}</p>}
    </form>
  </>
}

export function VoiceWorkbench() {
  const [key, setKey] = useState(readSessionKey)
  const { sameOrigin, url } = voiceConnection(window.location)
  const elevenAvailable = elevenRelayOrigin(window.location) !== null
  const [settings, setSettings] = useState(false)
  const [provider, setProvider] = useState<'doubao'|'elevenlabs'>(() => {
    try { return sessionStorage.getItem('anhao:dubbing-provider') === 'elevenlabs' && elevenAvailable ? 'elevenlabs' : 'doubao' } catch { return 'doubao' }
  })
  const [elevenRestoring, setElevenRestoring] = useState(() => {
    try { return elevenAvailable && Boolean(readElevenSession(sessionStorage)) } catch { return false }
  })
  const [elevenSession, setElevenSession] = useState<ElevenSession>()
  const [elevenId, setElevenId] = useState('')
  const [elevenShared, setElevenShared] = useState<ElevenVoice>()
  const [elevenLibrary, setElevenLibrary] = useState(false)
  const [elevenLoading, setElevenLoading] = useState(false)
  const [elevenNotice, setElevenNotice] = useState('')
  const elevenActive = useRef(false)
  const isEleven = provider === 'elevenlabs'
  const chosenEleven = elevenSession?.voices.find(v => v.id === elevenId) ?? (elevenShared?.id === elevenId ? elevenShared : undefined)
  const providerLabel = isEleven ? 'ElevenLabs' : '方舟'
  const [text, setText] = useState('')
  const [speaker, setSpeaker] = useState<string>(quickVoiceIds[0])
  const [library, setLibrary] = useState(false)
  const libraryOpener = useRef<HTMLButtonElement | null>(null)
  const [tone, setTone] = useState('')
  const speakerVoice = voiceById.get(speaker)!
  const toneCount = [...tone.trim()].length
  const quickVoices = (quickVoiceIds.includes(speaker) ? quickVoiceIds : [speaker, ...quickVoiceIds.slice(0, 5)]).map(id => voiceById.get(id)!)
  const [rate, setRate] = useState(0)
  const [current, setCurrent] = useState<DubbingTake>()
  const [history, setHistory] = useState<DubbingTake[]>([])
  const [historyState, setHistoryState] = useState<'loading'|'ready'|'unavailable'>('loading')
  const [busy, setBusy] = useState(false)
  const [status, setStatus] = useState('')
  const [problem, setProblem] = useState('')
  const request = useRef<AbortController | null>(null)
  const mounted = useRef(false)
  const editor = useRef<HTMLTextAreaElement>(null)
  const output = useRef<HTMLElement>(null)
  const settingsButton = useRef<HTMLButtonElement>(null)
  const topSettings = useRef<HTMLButtonElement>(null)
  const settingsFallback = useRef<HTMLButtonElement | null>(null)
  const [historyNav, setHistoryNav] = useState(() => location.hash === '#voice-history')
  useEffect(() => {
    const syncLocation = () => setHistoryNav(location.hash === '#voice-history')
    window.addEventListener('hashchange', syncLocation)
    return () => window.removeEventListener('hashchange', syncLocation)
  }, [])
  const count = [...text.trim()].length
  const doubaoConfigured = Boolean(key)
  const configured = isEleven ? Boolean(elevenSession) : doubaoConfigured
  const restoring = isEleven && elevenRestoring
  const connectionLabel = restoring ? '正在恢复' : configured ? '已配置' : '未配置'
  const minRate = isEleven ? -30 : -50, maxRate = isEleven ? 20 : 100
  const shownRate = Math.max(minRate, Math.min(maxRate, rate))
  const scope = useRef<'doubao'|'elevenlabs'>('doubao')

  function openProviderSettings(kind: 'doubao'|'elevenlabs', opener?: HTMLButtonElement) {
    scope.current = kind
    settingsFallback.current = opener ?? null
    setSettings(true)
  }

  function updateElevenSession(session?: ElevenSession) {
    try { storeElevenSession(sessionStorage, session?.token) } catch { /* private browser mode */ }
    setElevenRestoring(false)
    setElevenSession(session)
    setElevenShared(undefined)
    setElevenId(session?.voices[0]?.id ?? '')
    setElevenNotice('')
  }

  useEffect(() => {
    if (!elevenAvailable) return
    let token = ''
    try { token = readElevenSession(sessionStorage) } catch { /* storage unavailable */ }
    if (!token) { setElevenRestoring(false); return }
    const controller = new AbortController()
    const timer = window.setTimeout(() => controller.abort(), 10_000)
    let active = true
    void (async () => {
      try {
        const restored = await elevenRequest('resume', {}, token, controller.signal) as ElevenSession
        if (!active) return
        if (restored?.token !== token || !Array.isArray(restored.voices)) throw Error('无法恢复本机 ElevenLabs 连接。')
        setElevenSession(restored)
        setElevenId(restored.voices[0]?.id ?? '')
      } catch (error) {
        if (!active) return
        if (error instanceof ElevenSessionExpired) {
          try { if (readElevenSession(sessionStorage) === token) storeElevenSession(sessionStorage) } catch { /* storage unavailable */ }
        }
        setElevenNotice(error instanceof ElevenSessionExpired ? error.message : '暂时无法恢复 ElevenLabs 连接，请重新连接。')
      } finally {
        window.clearTimeout(timer)
        if (active) setElevenRestoring(false)
      }
    })()
    return () => { active = false; window.clearTimeout(timer); controller.abort() }
  }, [elevenAvailable])

  function elevenExpired(error: ElevenSessionExpired) {
    updateElevenSession()
    setElevenLibrary(false)
    setElevenNotice(error.message)
  }

  async function nextElevenVoices() {
    const session = elevenSession
    if (!session?.cursor || elevenActive.current) return
    elevenActive.current = true
    setElevenLoading(true); setElevenNotice('')
    try {
      const result = await elevenRequest('voices', { cursor: session.cursor }, session.token, AbortSignal.timeout(70_000)) as ElevenPage
      if (!Array.isArray(result?.voices)) throw Error('无法读取下一页音色。')
      setElevenSession(current => current?.token === session.token ? { ...current, voices: [...new Map<string, ElevenVoice>([...current.voices, ...result.voices].map(voice => [voice.id, voice])).values()], cursor: result.cursor } : current)
    } catch (error) {
      if (error instanceof ElevenSessionExpired) updateElevenSession()
      setElevenNotice(error instanceof Error ? error.message : '无法读取下一页音色。')
    }
    finally { elevenActive.current = false; setElevenLoading(false) }
  }
  useEffect(() => {
    let active = true
    mounted.current = true
    readDubbingHistory().then(items => {
      if (active) { setHistory(old => old.length ? old : items); setHistoryState('ready') }
    }).catch(() => { if (active) setHistoryState('unavailable') })
    return () => { active = false; mounted.current = false; request.current?.abort() }
  }, [])

  function saveKey(value: string) {
    try {
      if (!storeVoiceKey(window.sessionStorage, value)) return false
      setKey(value)
      return true
    } catch { return false }
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (request.current || !configured || !count || count > maxScriptLength || (isEleven && (!elevenAvailable || !chosenEleven || !elevenSession))) return
    const controller = new AbortController()
    request.current = controller
    setBusy(true); setProblem(''); setStatus('')
    const timer = window.setTimeout(() => controller.abort(), 120_000)
    try {
      const selected = isEleven && chosenEleven && elevenSession ? { voice: chosenEleven, token: elevenSession.token } : null
      const audio = selected
        ? await elevenRequest('speech', { voiceId: selected.voice.id, text, speed: (100 + shownRate) / 100 }, selected.token, controller.signal)
        : await generateDubbing({ url, key, text, speaker, rate: shownRate, tone: speakerVoice.supportsPrompt ? tone : '', signal: controller.signal })
      const take: DubbingTake = { id: crypto.randomUUID(), text: text.trim(), voice: selected?.voice.id ?? speaker, rate: shownRate, createdAt: Date.now(), audio, ...(selected ? { provider: 'elevenlabs' as const, voiceName: selected.voice.name } : {}) }
      if (mounted.current) setCurrent(take)
      try {
        const items = await saveDubbingTake(take)
        if (mounted.current) { setHistory(items); setHistoryState('ready'); setStatus('已生成并保存到当前浏览器。') }
      } catch {
        if (mounted.current) setStatus('已生成，浏览器未能保存，请先下载成品。')
      }
    } catch (error) {
      if (isEleven && error instanceof ElevenSessionExpired && mounted.current) updateElevenSession()
      if (mounted.current) setProblem(controller.signal.aborted ? `已停止等待。如${providerLabel}已受理，请先查看用量再重试。` : error instanceof TypeError
        ? (sameOrigin ? '无法连接配音转发，请检查博客服务。' : '无法连接本机转发，请先启动方舟转发脚本。')
        : error instanceof Error ? error.message : '配音生成失败。')
    } finally {
      window.clearTimeout(timer)
      if (request.current === controller) request.current = null
      if (mounted.current) setBusy(false)
    }
  }

  function openVoiceLibrary(opener: HTMLButtonElement) {
    if (isEleven && elevenRestoring) return
    if (isEleven && !elevenSession) { openProviderSettings('elevenlabs', opener); return }
    libraryOpener.current = opener
    if (isEleven) setElevenLibrary(true)
    else setLibrary(true)
  }

  function switchProvider(next: 'doubao'|'elevenlabs') {
    setProvider(next); setStatus(''); setProblem('')
    try { sessionStorage.setItem('anhao:dubbing-provider', next) } catch { /* storage unavailable */ }
  }

  return <><Dialog open={settings} onOpenChange={setSettings}>
    <div className="voice-app">
      <aside className="voice-rail" aria-label="配音导航">
        <div className="voice-brand"><span><AudioLinesIcon aria-hidden="true" /></span><div><strong>配音工作台</strong><small>AnHao 工具</small></div></div>
        <nav aria-label="工作区">
          <span className="voice-rail-label">工作区</span>
          <a className="voice-nav" href="#voice-editor" aria-label="文字转配音" aria-current={!historyNav ? 'location' : undefined}><MicIcon /><span>文字转配音</span></a>
          <button type="button" className="voice-nav" aria-haspopup="dialog" onClick={e => openVoiceLibrary(e.currentTarget)}><Volume2Icon /><span>{isEleven ? '中文音色库' : '音色库'}</span></button>
          <a className="voice-nav" href="#voice-history" aria-label="配音历史" aria-current={historyNav ? 'location' : undefined}><Clock3Icon /><span>配音历史</span></a>
        </nav>
        <div className="voice-rail-bottom">
          <button type="button" className="voice-nav" aria-label={`${providerLabel}配置`} ref={settingsButton} disabled={restoring} onClick={e => openProviderSettings(provider, e.currentTarget)}><Settings2Icon /><span>{providerLabel}配置</span></button>
          <a className="voice-nav" href="/category/tools" aria-label="返回博客工具"><ArrowLeftIcon /><span>返回工具</span></a>
        </div>
      </aside>
      <div className="voice-shell">
        <header className="voice-topbar">
          <div className="voice-crumb"><a href="/category/tools">AI 创作</a><ChevronRightIcon aria-hidden="true" /><span>配音台</span></div>
          <div className="voice-top-actions">
            <button type="button" ref={topSettings} className="voice-connection" data-configured={configured} disabled={restoring} onClick={e => openProviderSettings(provider, e.currentTarget)} aria-label={`${providerLabel}配置：${connectionLabel}`}>
              <i aria-hidden="true" /><span>{restoring ? '正在恢复连接…' : configured ? `${providerLabel}已配置` : `配置${providerLabel === '方舟' ? '方舟' : ' ElevenLabs'}`}</span>
            </button>
            <ThemeToggle />
          </div>
        </header>
        <main className="voice-main">
          <div className="voice-heading">
            <div><h1>AI 配音台</h1><p>写下文案，选一个声音，生成专属配音。</p></div>
            <div className="voice-provider-switch voice-library-tabs" role="group" aria-label="配音服务">
              <button type="button" className="voice-chip" aria-pressed={!isEleven} disabled={busy} onClick={() => switchProvider('doubao')}>豆包语音</button>
              <button type="button" className="voice-chip" aria-pressed={isEleven} disabled={busy} onClick={() => switchProvider('elevenlabs')}>ElevenLabs</button>
            </div>
          </div>
          {!sameOrigin && <p className="voice-relay">{isEleven && !elevenAvailable ? '此域名未启用 ElevenLabs 转发。' : <>线上使用自己的 API 密钥：先在电脑上运行 <strong>node scripts/agent-plan-relay.mjs</strong>，并允许浏览器访问本地网络。</>}</p>}
          <div className="voice-grid">
            <form id="voice-editor" className="voice-panel voice-editor" onSubmit={submit} aria-labelledby="script-title">
              <div className="voice-panel-head">
                <h2 id="script-title"><FileTextIcon />文案编辑</h2>
                <button className="voice-control" type="button" disabled={busy || Boolean(text.trim())} onClick={() => { setText(example); editor.current?.focus() }}><WandSparklesIcon />填入示例</button>
              </div>
              <div className="voice-editor-body">
                <div className="voice-textbox">
                  <textarea ref={editor} aria-label="配音文案" placeholder="在这里输入旁白、台词或解说文案…" value={text} onChange={e => setText(e.target.value)} disabled={busy} rows={7} />
                  <div className="voice-text-meta" data-invalid={count > maxScriptLength}>{count.toLocaleString()} / {maxScriptLength.toLocaleString()} 字</div>
                </div>
                {isEleven ? <div className="voice-eleven-picker">
                  <div className="voice-eleven-row"><label htmlFor="eleven-voices" className="flex items-center gap-2 text-sm font-semibold text-[var(--v-text)]"><Volume2Icon className="size-4 text-[var(--v-accent)]" />ElevenLabs 中文音色</label><button className="voice-control" aria-haspopup="dialog" type="button" disabled={busy || restoring} onClick={e => openVoiceLibrary(e.currentTarget)}>发现中文音色</button></div>
                  <select id="eleven-voices" className="voice-library-select" value={elevenId} disabled={busy || !chosenEleven && !elevenSession?.voices.length} onChange={e => setElevenId(e.target.value)}>
                    {!chosenEleven && <option value="">{elevenSession ? '请从中文音色库选用' : '连接 ElevenLabs 后可选音色'}</option>}
                    {elevenShared && !elevenSession?.voices.some(v => v.id === elevenShared.id) && <option value={elevenShared.id}>{elevenShared.name} · 官方共享 · 中文</option>}
                    {elevenSession?.voices.map(v => <option key={v.id} value={v.id}>{v.name} · {elevenCategory(v.category)} · 中文</option>)}
                  </select>
                  <div className="voice-eleven-row"><span>{chosenEleven?.shared ? '已选官方共享音色，未收藏到账号。' : `我的中文音色${elevenSession ? ` · 已读取 ${elevenSession.voices.length} 款` : ''}`}</span>{elevenSession?.cursor && <button className="voice-control" type="button" disabled={busy || elevenLoading} onClick={() => void nextElevenVoices()}>{elevenLoading ? '正在读取…' : '加载更多我的音色'}</button>}</div>
                  {chosenEleven && elevenSession && <ElevenPreview key={chosenEleven.id} voice={chosenEleven} token={elevenSession.token} rate={shownRate} busy={busy} onExpired={elevenExpired} />}
                  {elevenNotice && <p className="voice-library-notice" role="alert">{elevenNotice}</p>}
                </div> : <fieldset className="voice-voices" disabled={busy}>
                  <legend><Volume2Icon />音色</legend>
                  <button type="button" className="voice-control voice-open-library" aria-haspopup="dialog" onClick={e => { libraryOpener.current = e.currentTarget; setLibrary(true) }}><Volume2Icon />打开音色库</button>
                  <div className="voice-choices">
                    {quickVoices.map((v, i) => <label className="voice-choice" key={v.id}>
                      <input className="sr-only" type="radio" name="voice-speaker" value={v.id} checked={speaker === v.id} onChange={() => setSpeaker(v.id)} />
                      <span className={`voice-avatar voice-${voiceTones[i]}`}><AudioLinesIcon aria-hidden="true" /></span>
                      <span className="voice-choice-name"><strong>{v.name}</strong><small>{v.hint}</small></span>
                      <CheckIcon className="voice-choice-check" aria-hidden="true" />
                    </label>)}
                  </div>
                </fieldset>}
                <div className="voice-speed">
                  <label htmlFor="voice-speed"><GaugeIcon />语速</label><button className="voice-rate" type="button" disabled={busy || shownRate === 0} aria-label="将语速重置为正常" onClick={() => setRate(0)}>{rateLabel(shownRate)}</button>
                  <input id="voice-speed" className="voice-range" style={{ '--fill': `${(shownRate - minRate) * 100 / (maxRate - minRate)}%` } as CSSProperties} type="range" min={minRate} max={maxRate} step={5} value={shownRate} disabled={busy} onChange={e => setRate(Number(e.target.value))} />
                  <div className="voice-speed-labels" aria-hidden="true"><span>−{Math.abs(minRate)}%</span><span>+{maxRate}%</span></div>
                </div>
                {!isEleven && <details className="voice-tone-panel">
                  <summary><WandSparklesIcon />语气提示词 <span>{tone.trim() ? '已填写' : '可选'}</span></summary>
                  <div className="voice-tone-body">
                    <div className="voice-library-tabs" aria-label="语气预设">
                      {tonePresets.map(([label, value]) => <button key={label} type="button" className="voice-chip" aria-pressed={tone === value} disabled={busy || !speakerVoice.supportsPrompt} onClick={() => setTone(value)}>{label}</button>)}
                    </div>
                    <textarea id="voice-tone" className="voice-tone-input" aria-label="自定义语气提示词" placeholder="例如：像在讲睡前故事，语气轻柔，关键句稍作停顿。" value={tone} onChange={e => setTone(e.target.value)} disabled={busy || !speakerVoice.supportsPrompt} rows={2} />
                    <div className="voice-tone-meta"><span>{speakerVoice.supportsPrompt ? '控制情绪、重音和停顿，不会被朗读。' : '当前音色未标注支持语气指令，生成时不会发送。'}</span><span className={toneCount > maxToneLength ? 'text-destructive' : ''}>{toneCount} / {maxToneLength}</span>{tone && <button className="voice-control" disabled={busy} type="button" onClick={() => setTone('')}>清空</button>}</div>
                  </div>
                </details>}
              </div>
              <div className="voice-editor-foot">
                <p className="voice-form-note" role="status">{status || (restoring ? '正在恢复 ElevenLabs 连接…' : busy ? `${providerLabel}正在合成语音…` : configured ? '点击生成后才会提交文案' : `还未配置${providerLabel}密钥`)}</p>
                <div className="voice-submit">
                  {!configured ? <button type="button" className="voice-primary" disabled={restoring} onClick={e => openProviderSettings(provider, e.currentTarget)}><KeyRoundIcon />{restoring ? '恢复中…' : '配置密钥'}</button>
                    : <button type="submit" className="voice-primary" disabled={busy || !count || count > maxScriptLength || (isEleven && !chosenEleven)}><SparklesIcon />{busy ? '正在生成' : '生成配音'}</button>}
                  {busy && <button className="voice-control" type="button" onClick={() => request.current?.abort()}>停止等待</button>}
                </div>
                {problem && <div className="voice-problem" role="alert"><CircleAlertIcon /><span>{problem}</span></div>}
              </div>
            </form>
            <div className="voice-side">
              <section id="voice-result" ref={output} className="voice-panel voice-output" aria-labelledby="output-title">
                <div className="voice-panel-head"><h2 id="output-title"><HeadphonesIcon />配音结果</h2><span className="voice-format">MP3</span></div>
                <div className="voice-output-body">
                  {current ? <Playback key={current.id} take={current} /> : <>
                    <div className="voice-stage"><Wave busy={busy} /><span className="voice-stage-caption">{busy ? '正在合成' : '等待生成'}</span></div>
                    <p className="voice-empty-line">{busy ? '生成完成后可直接试听。' : '生成后的音频会显示在这里。'}</p>
                  </>}
                </div>
              </section>
              <section id="voice-history" className="voice-panel voice-history" aria-labelledby="history-title">
                <div className="voice-panel-head"><h2 id="history-title"><Clock3Icon />配音历史</h2><span className="voice-format">{history.length} / 12</span></div>
                {history.length ? <ul className="voice-history-list">
                  {history.map(take => <li key={take.id}>
                    <button type="button" className="voice-take" aria-pressed={current?.id === take.id} onClick={() => { setCurrent(take); output.current?.scrollIntoView({ block: 'nearest' }) }}>
                      <span className="voice-take-icon"><PlayIcon aria-hidden="true" /></span>
                      <span><strong>{take.text}</strong><small>{takeName(take)} · {take.provider === 'elevenlabs' ? 'ElevenLabs · ' : ''}{new Date(take.createdAt).toLocaleString('zh-CN', { month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit' })}</small></span>
                    </button>
                    <button className="voice-control voice-take-download" type="button" aria-label={`下载配音：${take.text.slice(0, 32)}`} onClick={() => {
                      const href = URL.createObjectURL(take.audio), anchor = document.createElement('a')
                      anchor.href = href; anchor.download = audioFilename(take); anchor.click(); window.setTimeout(() => URL.revokeObjectURL(href), 30_000)
                    }}><ArrowDownToLineIcon /></button>
                  </li>)}
                </ul> : <div className="voice-history-empty">
                  <span><Clock3Icon /></span><strong>{historyState === 'loading' ? '正在读取历史' : historyState === 'unavailable' ? '暂时无法读取历史' : '暂无配音记录'}</strong>
                  {historyState === 'ready' && <p>生成成功的配音会自动保留在此。</p>}
                </div>}
                <p className="voice-history-foot">仅保存在当前浏览器</p>
              </section>
            </div>
          </div>
        </main>
      </div>
    </div>
    <DialogContent className="rounded-2xl shadow-xl" onCloseAutoFocus={e => { e.preventDefault(); const opener = settingsFallback.current; (opener?.isConnected ? opener : topSettings.current ?? settingsButton.current)?.focus(); settingsFallback.current = null }}>
      {scope.current === 'elevenlabs' ? <ElevenSettings session={elevenSession} local={elevenAvailable} onChange={updateElevenSession} /> : <SettingsForm configured={doubaoConfigured} onSave={saveKey} relay={!sameOrigin} />}
    </DialogContent>
  </Dialog><Dialog open={library} onOpenChange={setLibrary}>
    {library && <VoiceLibrary apiKey={key} url={url} speaker={speaker} tone={tone} rate={rate} busy={busy}
      onCloseAutoFocus={e => { e.preventDefault(); libraryOpener.current?.focus() }} onChoose={id => { setSpeaker(id); setLibrary(false) }} />}
  </Dialog><Dialog open={elevenLibrary} onOpenChange={setElevenLibrary}>
    {elevenLibrary && elevenSession && <ElevenLibrary key={elevenSession.token} token={elevenSession.token} currentId={elevenId} onExpired={elevenExpired}
      onCloseAutoFocus={e => { e.preventDefault(); libraryOpener.current?.focus() }}
      onSelect={voice => { setElevenShared(voice); setElevenId(voice.id); setElevenLibrary(false) }} />}
  </Dialog></>
}
