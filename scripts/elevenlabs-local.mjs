import { randomBytes } from 'node:crypto'

const route = /^\/api\/voice\/elevenlabs\/(connect|resume|voices|discover|speech|disconnect)$/u
const useCases = new Set(['conversational', 'narrative_story', 'characters_animation', 'social_media', 'educational', 'advertisement', 'entertainment'])
const voiceId = /^[A-Za-z0-9_-]{1,80}$/u
const tokenFormat = /^[a-f0-9]{64}$/u
const isLoopback = address => ['127.0.0.1', '::1', '::ffff:127.0.0.1'].includes(address)
const allowedHost = /^(?:localhost|127\.0\.0\.1|\[::1\]):(\d{1,5})$/u
const maxAudio = 16 * 1024 * 1024
const ttl = 8 * 60 * 60 * 1000

function previewUrl(value) {
  if (typeof value !== 'string' || value.length > 4096) return undefined
  try {
    const url = new URL(value)
    if (url.protocol !== 'https:' || url.port || url.username || url.password) return undefined
    const googleBucket = url.hostname === 'storage.googleapis.com' && /^\/eleven-public-(?:prod|dev)\//u.test(url.pathname)
    const officialCdn = ['cdn.elevenlabs.io', 'cdn.elevenlabs.com', 'storage.elevenlabs.io', 'eleven-public-prod.storage.googleapis.com'].includes(url.hostname)
    return googleBucket || officialCdn ? url.href : undefined
  } catch { return undefined }
}

function isMandarin(value) {
  return typeof value === 'string' && /^(?:zh(?:[-_](?:cn|tw|sg|hk|hans|hant|cmn|mandarin))*|cmn(?:[-_][a-z]+)*|chinese|mandarin|中文|普通话)$/iu.test(value.trim())
}

function normalizeVoices(rows, shared = false) {
  return [...new Map(rows.flatMap(v => {
    if (!v || typeof v.voice_id !== 'string' || !voiceId.test(v.voice_id) || typeof v.name !== 'string' || !v.name.trim()) return []
    const primary = shared ? v.language : (v.labels?.language ?? v.language)
    const verified = Array.isArray(v.verified_languages) ? v.verified_languages : []
    const mandarin = verified.filter(item => isMandarin(item?.language || item?.locale))
    if (!isMandarin(primary) && !mandarin.length) return []
    const localized = mandarin.find(item => item.model_id === 'eleven_multilingual_v2' && previewUrl(item.preview_url)) ?? mandarin.find(item => previewUrl(item.preview_url))
    const verifiedUrl = previewUrl(localized?.preview_url)
    const fallbackUrl = isMandarin(primary) ? previewUrl(v.preview_url) : undefined
    const rawUse = shared ? v.use_case : v.labels?.use_case
    const rawGender = shared ? v.gender : v.labels?.gender
    return [[v.voice_id, {
      id: v.voice_id, name: v.name.trim().slice(0, 100), category: typeof v.category === 'string' ? v.category.slice(0, 30) : '',
      language: 'zh', previewUrl: verifiedUrl ?? fallbackUrl,
      useCase: typeof rawUse === 'string' && useCases.has(rawUse) ? rawUse : '',
      gender: typeof rawGender === 'string' ? rawGender.toLowerCase().slice(0, 20) : '',
      ...(shared ? { shared: true } : {}),
    }]]
  })).values()]
}

async function limited(response, limit) {
  if (!response.body) return Buffer.alloc(0)
  const reader = response.body.getReader(), chunks = []
  let total = 0
  try {
    while (true) {
      const part = await reader.read()
      if (part.done) return Buffer.concat(chunks, total)
      total += part.value.byteLength
      if (total > limit) throw Error('response too large')
      chunks.push(Buffer.from(part.value))
    }
  } finally { await reader.cancel().catch(() => {}) }
}

export function createElevenLabsHandler(fetchUpstream = globalThis.fetch, ports = ['4173', '5173'], relay = null) {
  const allowedPorts = new Set(ports)
  const sessions = new Map()
  let pending = 0
  return async (req, res, next) => {
    const match = route.exec(req.url ?? '')
    if (!match) return next()
    const send = (status, body) => {
      if (res.destroyed || res.headersSent) return
      res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' })
      res.end(JSON.stringify(body))
    }
    const fail = (status, message) => send(status, { message })
    const host = req.headers.host ?? ''
    const hostPort = allowedHost.exec(host)?.[1]
    const fromRelay = relay && host === relay.host && req.headers.origin === relay.origin
    if (!isLoopback(req.socket.remoteAddress) || (relay ? !fromRelay : !hostPort || !allowedPorts.has(hostPort) || req.headers.origin !== `http://${host}`)) return fail(403, '只接受已配置的网站或当前电脑的工作台页面。')
    if (fromRelay) {
      res.setHeader('Access-Control-Allow-Origin', relay.origin)
      res.setHeader('Vary', 'Origin')
      if (req.method === 'OPTIONS') {
        res.writeHead(204, {
          'Access-Control-Allow-Methods': 'POST, OPTIONS',
          'Access-Control-Allow-Headers': 'Content-Type, X-Voice-Session',
          'Access-Control-Allow-Private-Network': 'true',
          'Cache-Control': 'no-store',
        })
        return res.end()
      }
    }
    if (req.method !== 'POST' || !/^application\/json(?:;|$)/iu.test(req.headers['content-type'] ?? '')) return fail(415, '需要 JSON POST 请求。')
    if (pending >= 4) return fail(429, '本机配音连接正忙，请稍后再试。')
    pending++
    const controller = new AbortController()
    const timer = setTimeout(() => controller.abort(), 65_000)
    const close = () => controller.abort()
    res.once('close', close)
    try {
      const parts = []
      let size = 0
      if (Number(req.headers['content-length'] ?? 0) > 16_384) return fail(413, '请求内容过大。')
      for await (const part of req) {
        size += part.length
        if (size > 16_384) return fail(413, '请求内容过大。')
        parts.push(part)
      }
      let data
      try { data = JSON.parse(Buffer.concat(parts).toString('utf8')) } catch { return fail(400, '请求格式无效。') }
      if (!data || typeof data !== 'object' || Array.isArray(data)) return fail(400, '请求格式无效。')
      const action = match[1], now = Date.now()
      for (const [token, session] of sessions) if (session.expires < now) sessions.delete(token)
      const token = typeof req.headers['x-voice-session'] === 'string' && tokenFormat.test(req.headers['x-voice-session']) ? req.headers['x-voice-session'] : ''
      const stored = sessions.get(token)
      const session = stored?.origin === req.headers.origin ? stored : undefined
      if (action === 'disconnect') { if (session) sessions.delete(token); return send(200, { ok: true }) }
      if (action !== 'connect' && !session) return send(401, { code: 'session_expired', message: 'ElevenLabs 本机连接已失效，可能是服务重启或会话到期，请重新连接一次。' })
      if (action === 'resume') return send(200, { token, voices: [...session.voices.values()], cursor: session.cursor })
      const key = action === 'connect' ? data.key : session?.key
      if (typeof key !== 'string' || !/^[\x21-\x7e]{10,256}$/u.test(key)) return fail(401, '请在配音台配置 ElevenLabs API Key。')
      const speech = action === 'speech', discover = action === 'discover'
      let endpoint, body
      const page = data.page ?? 0, kind = data.kind ?? '', gender = data.gender ?? ''
      const text = typeof data.text === 'string' ? data.text.trim() : ''
      const speed = data.speed
      if (speech) {
        if (!voiceId.test(typeof data.voiceId === 'string' ? data.voiceId : '') || !(session?.voices.has(data.voiceId) || session?.discovered.has(data.voiceId))) return fail(400, '请选择已读取的中文音色。')
        if (!text || [...text].length > 2000 || typeof speed !== 'number' || !Number.isFinite(speed) || speed < 0.7 || speed > 1.2) return fail(400, '文案需为 1–2000 字，语速需为 0.7–1.2 倍。')
        endpoint = `https://api.elevenlabs.io/v1/text-to-speech/${data.voiceId}?output_format=mp3_44100_128`
        body = JSON.stringify({ text, model_id: 'eleven_multilingual_v2', ...(speed === 1 ? {} : { voice_settings: { speed } }) })
      } else if (discover) {
        if (!Number.isInteger(page) || page < 0 || page > 500 || (kind !== '' && !useCases.has(kind)) || !['', 'male', 'female'].includes(gender)) return fail(400, '音色筛选条件无效。')
        const target = new URL('https://api.elevenlabs.io/v1/shared-voices?language=zh&page_size=18&include_custom_rates=false&sort=trending')
        target.searchParams.set('page', String(page))
        if (kind) target.searchParams.set('use_cases', kind)
        if (gender) target.searchParams.set('gender', gender)
        endpoint = target.href
      } else {
        const target = new URL('https://api.elevenlabs.io/v2/voices?page_size=100&include_total_count=false')
        if (action === 'voices' && typeof data.cursor === 'string' && data.cursor && data.cursor === session?.cursor) target.searchParams.set('next_page_token', data.cursor)
        else if (action === 'voices' && data.cursor) return fail(400, '分页已失效，请重新读取音色。')
        endpoint = target.href
      }
      const response = await fetchUpstream(endpoint, {
        method: speech ? 'POST' : 'GET', redirect: 'error', signal: controller.signal,
        headers: { 'xi-api-key': key, accept: speech ? 'audio/mpeg' : 'application/json', ...(speech ? { 'content-type': 'application/json' } : {}) }, body,
      })
      if (!response.ok) {
        let codes = []
        try {
          const value = JSON.parse((await limited(response, 8192)).toString())
          codes = [value?.detail?.status, value?.detail?.code, value?.error?.code, value?.code].filter(code => typeof code === 'string')
        } catch { /* no raw upstream errors */ }
        const has = (...expected) => expected.some(code => codes.includes(code))
        const suffix = `（HTTP ${response.status}）`
        if (has('invalid_api_key', 'missing_api_key')) return fail(response.status, `ElevenLabs 未接受当前密钥${suffix}：密钥无效、已过期或已撤销。`)
        if (has('quota_exceeded', 'insufficient_credits') || response.status === 402) return fail(response.status, `ElevenLabs 额度不足或需要付费${suffix}，请在后台查看。`)
        if (has('missing_permissions', 'insufficient_permissions', 'permission_denied')) return fail(response.status, `当前 ElevenLabs 密钥缺少 ${speech ? 'Text to Speech（文字转语音）' : discover ? '查询共享音色所需的读取' : 'Voices（音色读取）'}权限${suffix}。`)
        if (has('voice_access_denied', 'model_access_denied')) return fail(response.status, `当前 ElevenLabs 账号无权使用所选音色或模型${suffix}。`)
        if (has('feature_not_available', 'subscription_required')) return fail(response.status, `ElevenLabs 当前套餐未开放此功能${suffix}。`)
        if (has('unusual_activity', 'detected_unusual_activity')) return fail(response.status, `ElevenLabs 拦截了本次请求${suffix}，请在官方控制台检查账号限制。`)
        if (has('ip_not_allowed', 'ip_address_not_allowed', 'ip_not_whitelisted')) return fail(response.status, `当前网络出口不在该 ElevenLabs 密钥允许的 IP 范围内${suffix}。`)
        if (response.status === 401 || response.status === 403) return fail(response.status, `ElevenLabs 拒绝了请求${suffix}，请核对 API Key 及${speech ? '文字转语音和所选音色' : '音色读取'}权限。`)
        return fail(response.status, `ElevenLabs 请求失败${suffix}，请检查音色、套餐或稍后重试。`)
      }
      if (speech) {
        if (!/^audio\/(?:mpeg|mp3)(?:;|$)/iu.test(response.headers.get('content-type') ?? '')) return fail(502, 'ElevenLabs 未返回 MP3。')
        const bytes = await limited(response, maxAudio)
        if (!bytes.length) return fail(502, 'ElevenLabs 返回空音频。')
        if (res.destroyed) return
        res.writeHead(200, { 'Content-Type': 'audio/mpeg', 'Content-Length': bytes.length, 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' })
        return res.end(bytes)
      }
      const result = JSON.parse((await limited(response, 5 * 1024 * 1024)).toString())
      if (!Array.isArray(result?.voices)) return fail(502, 'ElevenLabs 返回的音色列表无法识别。')
      const voices = normalizeVoices(result.voices, discover)
      if (discover) {
        for (const voice of voices) session.discovered.add(voice.id)
        return send(200, { voices, hasMore: result.has_more === true && page < 500, total: Number.isSafeInteger(result.total_count) && result.total_count >= 0 ? result.total_count : null })
      }
      const cursor = result.has_more && typeof result.next_page_token === 'string' && result.next_page_token.length <= 1024 ? result.next_page_token : null
      if (action === 'connect') {
        if (session) sessions.delete(token)
        if (sessions.size >= 12) sessions.delete(sessions.keys().next().value)
        const id = randomBytes(32).toString('hex')
        sessions.set(id, { key, origin: req.headers.origin, expires: now + ttl, voices: new Map(voices.map(v => [v.id, v])), discovered: new Set(), cursor })
        return send(200, { token: id, voices, cursor })
      }
      session.cursor = cursor
      if (!data.cursor) session.voices.clear()
      for (const voice of voices) session.voices.set(voice.id, voice)
      return send(200, { voices, cursor })
    } catch { return fail(502, '本机未能取得 ElevenLabs 完整响应。若刚提交合成，先查看用量再重试。') }
    finally { pending--; clearTimeout(timer); res.off('close', close) }
  }
}
