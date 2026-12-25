import { HeadphonesIcon, LoaderCircleIcon, PlayIcon, WandSparklesIcon } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { ElevenSessionExpired, elevenDemoText, elevenRequest, type ElevenVoice } from './elevenlabs'

export function ElevenPreview({ voice, token, rate, busy, onExpired }: { voice: ElevenVoice; token: string; rate: number; busy: boolean; onExpired: (error: ElevenSessionExpired) => void }) {
  const [source, setSource] = useState('')
  const [sample, setSample] = useState(false)
  const [pending, setPending] = useState(false)
  const [notice, setNotice] = useState('')
  const player = useRef<HTMLAudioElement>(null)
  const active = useRef<AbortController | null>(null)
  const objectUrl = useRef('')
  const cache = useRef<{rate: number; url: string} | null>(null)
  const sampleText = elevenDemoText(voice.language)

  useEffect(() => {
    const node = player.current
    return () => { active.current?.abort(); node?.pause(); if (objectUrl.current) URL.revokeObjectURL(objectUrl.current) }
  }, [])
  useEffect(() => {
    if (source && player.current) void player.current.play().catch(() => {})
  }, [source])

  function play(url: string) {
    setNotice('')
    if (source === url) void player.current?.play().catch(() => {})
    else setSource(url)
  }

  async function generate() {
    if (active.current || busy) return
    setSample(true)
    if (cache.current?.rate === rate) { play(cache.current.url); return }
    const controller = new AbortController()
    active.current = controller
    setPending(true); setNotice('')
    const timer = window.setTimeout(() => controller.abort(), 70_000)
    try {
      const result = await elevenRequest('speech', { voiceId: voice.id, text: sampleText, speed: (100 + rate) / 100 }, token, controller.signal)
      if (controller.signal.aborted || !player.current) return
      const url = URL.createObjectURL(result)
      if (objectUrl.current) URL.revokeObjectURL(objectUrl.current)
      objectUrl.current = url
      cache.current = {rate, url}
      play(url)
    } catch (error) {
      if (player.current && error instanceof ElevenSessionExpired) onExpired(error)
      else if (player.current) setNotice(controller.signal.aborted ? '例句合成超时，建议查看用量后再试。' : error instanceof Error ? error.message : '无法合成例句。')
    } finally {
      window.clearTimeout(timer)
      if (active.current === controller) active.current = null
      if (player.current) setPending(false)
    }
  }

  return <div className="voice-eleven-preview">
    <div className="voice-eleven-preview-head"><HeadphonesIcon aria-hidden="true" /><strong>{voice.name} · 音色试听</strong></div>
    <div className="voice-eleven-preview-actions">
      {voice.previewUrl && <button className="voice-control" type="button" disabled={pending} onClick={() => { setSample(false); play(voice.previewUrl!) }}><PlayIcon />播放官方样音</button>}
      <button className="voice-control" type="button" disabled={pending || busy} onClick={() => void generate()}>{pending ? <LoaderCircleIcon className="animate-spin" /> : <WandSparklesIcon />}{pending ? '正在合成…' : cache.current?.rate === rate ? '重播已合成例句' : '合成例句（用额度）'}</button>
    </div>
    {sample && <p className="voice-eleven-example" dir="auto">{sampleText}</p>}
    <audio ref={player} className="voice-eleven-audio" hidden={!source} controls={Boolean(source)} src={source || undefined} preload="none" aria-label={`${voice.name}样音播放器`} onError={() => { if (source) setNotice(source === voice.previewUrl ? '官方样音无法播放，可以改用「合成例句」。' : '合成例句暂时无法播放。') }} />
    <p>{voice.previewUrl ? '官方样音不消耗额度；合成例句不改正文、不进历史。' : '这个音色未提供官方样音，可合成短例句试听，不改正文、不进历史。'}</p>
    {notice && <p className="voice-library-notice" role="alert">{notice}</p>}
  </div>
}
