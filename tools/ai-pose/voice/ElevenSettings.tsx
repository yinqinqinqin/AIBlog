import { useEffect, useRef, useState, type FormEvent } from 'react'
import { KeyRoundIcon, LoaderCircleIcon } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { elevenRequest, type ElevenSession } from './elevenlabs'

export function ElevenSettings({ session, local, onChange }: { session: ElevenSession | undefined; local: boolean; onChange: (session?: ElevenSession) => void }) {
  const [draft, setDraft] = useState('')
  const [working, setWorking] = useState(false)
  const [notice, setNotice] = useState('')
  const active = useRef<AbortController | null>(null)
  useEffect(() => () => active.current?.abort(), [])
  async function connect(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const key = draft.trim()
    if (!local || active.current) return
    if (!/^[\x21-\x7e]{10,256}$/u.test(key)) { setNotice('请粘贴完整的 ElevenLabs API Key。'); return }
    const controller = new AbortController()
    active.current = controller
    setWorking(true); setNotice(''); setDraft('')
    try {
      const data = await elevenRequest('connect', { key }, session?.token, AbortSignal.any([controller.signal, AbortSignal.timeout(70_000)])) as ElevenSession
      if (!data?.token || !Array.isArray(data.voices)) throw Error('本机未返回连接信息。')
      if (controller.signal.aborted) return
      onChange(data)
      setNotice(`连接成功，已读取 ${data.voices.length} 个音色${data.cursor ? '（首批）' : ''}。未生成配音。`)
    } catch (error) {
      if (!controller.signal.aborted) setNotice(error instanceof Error ? error.message : '连接失败。')
    } finally {
      if (!controller.signal.aborted) setWorking(false)
      if (active.current === controller) active.current = null
    }
  }
  async function disconnect() {
    if (!session || active.current) return
    setWorking(true); setNotice('')
    const controller = new AbortController()
    active.current = controller
    try {
      await elevenRequest('disconnect', {}, session.token, AbortSignal.any([controller.signal, AbortSignal.timeout(8000)]))
      onChange(undefined); setNotice('已断开连接。')
    } catch { if (!controller.signal.aborted) setNotice('未能断开连接；可重启本机博客服务清除会话。') }
    finally { if (!controller.signal.aborted) setWorking(false); if (active.current === controller) active.current = null }
  }
  return <>
    <DialogHeader><DialogTitle className="text-lg font-semibold">ElevenLabs 配置</DialogTitle><DialogDescription>连接后读取你账号可用的音色。密钥仅在本机服务内存保留，不写入网页、文件或浏览器存储。</DialogDescription></DialogHeader>
    {!local ? <p className="text-sm">此域名未配置 ElevenLabs。请使用博客的正式 OSS 域名或本机工作台。</p> :
      <form className="grid gap-3" onSubmit={connect}>
        <label htmlFor="eleven-key" className="font-medium">ElevenLabs API Key</label>
        <input id="eleven-key" className="voice-key-field" type="password" autoComplete="off" spellCheck={false} disabled={working} value={draft} onChange={e => { setDraft(e.target.value); setNotice('') }} placeholder="粘贴 ElevenLabs API Key" />
        <p className="text-xs leading-5 text-muted-foreground">密钥需要 Voices 读取和 Text to Speech 权限。连接只读取音色，点击生成才提交文案并使用 ElevenLabs 额度。</p>
        <div className="flex flex-wrap gap-2"><Button type="submit" disabled={working || !draft.trim()}>{working ? <LoaderCircleIcon className="animate-spin" /> : <KeyRoundIcon />}连接并读取音色</Button>
          {session && <Button type="button" variant="outline" disabled={working} onClick={() => void disconnect()}>断开连接</Button>}
        </div>
        {notice && <p role="status" className="text-xs text-muted-foreground">{notice}</p>}
      </form>}
  </>
}
