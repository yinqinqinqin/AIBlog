const voiceKey = 'anhao:voice-agent-plan-key:v1'
const legacyKey = 'pose_atlas_api_config_v3'
const supportedLegacyBases = new Set(['https://ark.cn-beijing.volces.com/api/plan/v3', 'http://127.0.0.1:8787'])

export const validVoiceKey = (value: string) => /^\S{1,256}$/u.test(value)

export function readVoiceKey(storage: Pick<Storage, 'getItem'>) {
  try {
    const own = storage.getItem(voiceKey)
    // An explicitly cleared voice key must not fall back to the old configuration.
    if (own !== null) return validVoiceKey(own) ? own : ''
    const saved = JSON.parse(storage.getItem(legacyKey) ?? 'null')?.providers?.doubao
    const base = typeof saved?.baseUrl === 'string' ? saved.baseUrl.replace(/\/+$/u, '') : ''
    const key = typeof saved?.apiKey === 'string' ? saved.apiKey.trim() : ''
    return supportedLegacyBases.has(base) && validVoiceKey(key) ? key : ''
  } catch { return '' }
}

export function storeVoiceKey(storage: Pick<Storage, 'setItem'>, value: string) {
  if (value && !validVoiceKey(value)) return false
  try { storage.setItem(voiceKey, value); return true } catch { return false }
}

export function voiceConnection({protocol, hostname, port}: Pick<Location, 'protocol' | 'hostname' | 'port'>) {
  const sameOrigin = protocol === 'http:' && ['127.0.0.1', 'localhost', '[::1]'].includes(hostname) && ['4173', '5173'].includes(port)
  return { sameOrigin, url: sameOrigin ? '/api/voice/tts' : 'http://127.0.0.1:8787/api/voice/tts' }
}

export function elevenRelayOrigin({ protocol, hostname, port }: Pick<Location, 'protocol' | 'hostname' | 'port'>) {
  if (voiceConnection({ protocol, hostname, port }).sameOrigin) return ''
  if (protocol === 'https:' && hostname === 'oss.an-hao.top' && !port) return 'http://127.0.0.1:8787'
  return null
}
