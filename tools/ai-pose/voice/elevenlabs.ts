import { elevenRelayOrigin } from './config'

export type ElevenVoice = { id: string; name: string; category: string; language: string; previewUrl?: string; useCase?: string; gender?: string; shared?: boolean }
export type ElevenDiscovery = { voices: ElevenVoice[]; hasMore: boolean; total: number | null }

const demoText: Record<string, string> = {
  zh: '你好，欢迎来到我的技术美术博客。今天想跟你分享一个刚做好的小工具。',
  en: 'Hi, and welcome to my blog. Today I’d like to show you a little tool I just finished making.',
  ja: 'こんにちは。今日は、作ったばかりの小さなツールをご紹介します。',
  ko: '안녕하세요. 오늘은 제가 막 만든 작은 도구를 소개할게요.',
  fr: 'Bonjour. Aujourd’hui, je vous présente un petit outil que je viens de créer.',
  de: 'Hallo. Heute zeige ich dir ein kleines Tool, das ich gerade gebaut habe.',
  es: 'Hola. Hoy quiero enseñarte una pequeña herramienta que acabo de crear.',
  pt: 'Olá. Hoje quero mostrar uma pequena ferramenta que acabei de criar.',
  it: 'Ciao. Oggi ti mostro un piccolo strumento che ho appena creato.',
}
export function elevenDemoText(language: string) {
  const code = language.trim().toLowerCase().split(/[-_]/u)[0]
  return demoText[code] ?? demoText.zh
}
export type ElevenPage = { voices: ElevenVoice[]; cursor: string | null }
export type ElevenSession = ElevenPage & { token: string }

const sessionStorageKey = 'anhao:elevenlabs-session:v1'
export function readElevenSession(storage: Pick<Storage, 'getItem'>) {
  const value = storage.getItem(sessionStorageKey)
  return value && /^[a-f0-9]{64}$/u.test(value) ? value : ''
}
export function storeElevenSession(storage: Pick<Storage, 'setItem' | 'removeItem'>, token?: string) {
  if (token && /^[a-f0-9]{64}$/u.test(token)) storage.setItem(sessionStorageKey, token)
  else storage.removeItem(sessionStorageKey)
}
export class ElevenSessionExpired extends Error {}

export async function elevenRequest(action: 'connect'|'resume'|'voices'|'discover'|'disconnect', body: object, token?: string, signal?: AbortSignal): Promise<unknown>
export async function elevenRequest(action: 'speech', body: object, token: string, signal?: AbortSignal): Promise<Blob>
export async function elevenRequest(action: 'connect'|'resume'|'voices'|'discover'|'disconnect'|'speech', body: object, token?: string, signal?: AbortSignal): Promise<unknown> {
  const relay = elevenRelayOrigin(window.location)
  if (relay === null) throw Error('此站点未配置 ElevenLabs 转发。')
  let response: Response
  try {
    response = await fetch(`${relay}/api/voice/elevenlabs/${action}`, {
      method: 'POST', credentials: 'omit', redirect: 'error', signal,
      headers: { 'Content-Type': 'application/json', ...(token ? { 'X-Voice-Session': token } : {}) }, body: JSON.stringify(body),
    })
  } catch (error) {
    if (relay && error instanceof TypeError && !signal?.aborted) throw Error('无法连接本机配音转发。请启动最新转发脚本，并允许浏览器访问本地网络。')
    throw error
  }
  if (!response.ok) {
    const error = await response.json().catch(() => null)
    const message = typeof error?.message === 'string' ? error.message : '无法连接本机 ElevenLabs 服务。'
    if (response.status === 401 && error?.code === 'session_expired') throw new ElevenSessionExpired(message)
    throw Error(message)
  }
  if (action === 'speech') {
    const audio = await response.blob()
    if (audio.type !== 'audio/mpeg' || !audio.size) throw Error('本机服务没有返回有效 MP3。')
    return audio
  }
  return response.json()
}

export const elevenCategory = (category: string) => ({ professional: '专业复刻', cloned: '复刻音色', generated: '设计音色', premade: '平台预设' })[category] ?? '账户音色'
