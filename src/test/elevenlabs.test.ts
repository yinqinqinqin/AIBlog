import { createServer, type Server } from 'node:http'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { createElevenLabsHandler } from '../../scripts/elevenlabs-local.mjs'

let server: Server | undefined
async function launch(upstream: typeof fetch) {
  const ports: string[] = []
  // Listen on an ephemeral port, then configure that exact port before any request.
  let handler: ReturnType<typeof createElevenLabsHandler>
  server = createServer((req, res) => void handler(req, res, () => { res.statusCode = 404; res.end() }))
  await new Promise<void>(resolve => server!.listen(0, '127.0.0.1', resolve))
  const address = server.address() as { port: number }
  ports.push(String(address.port))
  handler = createElevenLabsHandler(upstream, ports)
  const base = `http://127.0.0.1:${address.port}`
  return (action: string, data: object, token?: string, origin = base) => fetch(`${base}/api/voice/elevenlabs/${action}`, {
    method: 'POST', headers: { origin, 'content-type': 'application/json', ...(token ? { 'x-voice-session': token } : {}) }, body: JSON.stringify(data),
  })
}
afterEach(async () => { if (server) await new Promise<void>(resolve => server!.close(() => resolve())); server = undefined })
const mockKey = 'sk_test_example_only'
const list = (id: string, more = false) => Response.json({ voices: [{ voice_id: id, name: `Voice ${id}`, category: 'professional', labels: { language: 'zh' }, sharing: { public_owner_id: 'not needed' } }], has_more: more, next_page_token: more ? 'cursor2' : null })

describe('ElevenLabs 本地配音连接', () => {
  it('OSS 版转发只给正式域名放行预检，不请求上游', async () => {
    const upstream = vi.fn<typeof fetch>()
    const origin = 'https://oss.an-hao.top'
    let handler: ReturnType<typeof createElevenLabsHandler>
    server = createServer((req, res) => void handler(req, res, () => res.writeHead(404).end()))
    await new Promise<void>(resolve => server!.listen(0, '127.0.0.1', resolve))
    const host = `127.0.0.1:${(server.address() as { port: number }).port}`
    handler = createElevenLabsHandler(upstream, [], { host, origin })
    const url = `http://${host}/api/voice/elevenlabs/connect`
    const request = (site: string) => fetch(url, { method: 'OPTIONS', headers: { origin: site, 'Access-Control-Request-Method': 'POST', 'Access-Control-Request-Private-Network': 'true' } })
    const valid = await request(origin)
    expect(valid.status).toBe(204)
    expect(valid.headers.get('access-control-allow-origin')).toBe(origin)
    expect(valid.headers.get('access-control-allow-private-network')).toBe('true')
    expect(valid.headers.get('access-control-allow-headers')).toContain('X-Voice-Session')
    const denied = await request('https://example.org')
    expect(denied.status).toBe(403)
    expect(denied.headers.get('access-control-allow-origin')).toBeNull()
    expect(upstream).not.toHaveBeenCalled()
  })
  it('仅连接时读取账户音色，前端收到临时令牌而非密钥；可翻页、生成和断开', async () => {
    const mock = vi.fn<typeof fetch>().mockResolvedValueOnce(list('VoiceOne', true)).mockResolvedValueOnce(list('VoiceTwo')).mockResolvedValueOnce(new Response(new Uint8Array([73, 68, 51]), { headers: { 'content-type': 'audio/mpeg' } }))
    const call = await launch(mock)
    const connected = await call('connect', { key: mockKey })
    expect(connected.status).toBe(200)
    const raw = await connected.text()
    expect(raw).not.toContain(mockKey)
    expect(raw).not.toContain('public_owner_id')
    const data = JSON.parse(raw)
    expect(data.token).toMatch(/^[a-f0-9]{64}$/u)
    expect(mock).toHaveBeenCalledTimes(1)
    expect(mock.mock.calls[0][0]).toMatch(/^https:\/\/api\.elevenlabs\.io\/v2\/voices\?/u)
    expect(mock.mock.calls[0][1]).toMatchObject({ method: 'GET', headers: { 'xi-api-key': mockKey } })
    expect((await call('speech', { voiceId: 'NotInAccount', text: '试听', speed: 1 }, data.token)).status).toBe(400)
    expect((await call('voices', { cursor: data.cursor }, data.token)).status).toBe(200)
    expect(String(mock.mock.calls[1][0])).toContain('next_page_token=cursor2')
    const speech = await call('speech', { voiceId: 'VoiceTwo', text: '你好', speed: 0.9 }, data.token)
    expect(speech.status).toBe(200)
    expect(speech.headers.get('content-type')).toBe('audio/mpeg')
    expect(await speech.text()).toBe('ID3')
    expect(mock.mock.calls[2][0]).toBe('https://api.elevenlabs.io/v1/text-to-speech/VoiceTwo?output_format=mp3_44100_128')
    expect(JSON.parse(String(mock.mock.calls[2][1]?.body))).toEqual({ text: '你好', model_id: 'eleven_multilingual_v2', voice_settings: { speed: 0.9 } })
    const resumed = await call('resume', {}, data.token)
    expect(resumed.status).toBe(200)
    const snapshot = await resumed.json()
    expect(snapshot.token).toBe(data.token)
    expect(snapshot.voices.map(v => v.id)).toEqual(['VoiceOne', 'VoiceTwo'])
    expect(snapshot.cursor).toBeNull()
    expect(JSON.stringify(snapshot)).not.toContain(mockKey)
    expect((await call('resume', {}, data.token, 'https://example.org')).status).toBe(403)
    expect((await call('disconnect', {}, data.token)).status).toBe(200)
    const expired = await call('resume', {}, data.token)
    expect(expired.status).toBe(401)
    expect(await expired.json()).toMatchObject({ code: 'session_expired' })
    expect((await call('speech', { voiceId: 'VoiceTwo', text: '你好', speed: 1 }, data.token)).status).toBe(401)
    expect(mock).toHaveBeenCalledTimes(3)
  })
  it('返回官方样音及对应语种版本，不转发不可信的音频地址，也不调用合成', async () => {
    const official = 'https://storage.googleapis.com/eleven-public-prod/premade/voices/test/demo.mp3'
    const localized = 'https://cdn.elevenlabs.io/voices/mandarin.mp3'
    const mock = vi.fn<typeof fetch>().mockResolvedValue(Response.json({ voices: [
      { voice_id: 'Standard', name: 'Standard', labels: { language: 'zh-CN' }, preview_url: official },
      { voice_id: 'Localized', name: 'Localized', labels: { language: 'en' }, preview_url: official, verified_languages: [{ language: 'zh', preview_url: localized }] },
      { voice_id: 'External', name: 'External', labels: { language: 'zh' }, preview_url: 'https://storage.googleapis.com/unrelated-bucket/demo.mp3' },
      { voice_id: 'Unsafe', name: 'Unsafe', labels: { language: 'zh' }, preview_url: 'http://127.0.0.1:9999/private' },
      { voice_id: 'Foreign', name: 'Foreign', labels: { language: 'en' }, preview_url: official },
      { voice_id: 'NoChineseSample', name: 'NoChineseSample', labels: { language: 'en' }, preview_url: official, verified_languages: [{ language: 'zh' }] },
    ] }))
    const call = await launch(mock)
    const { voices } = await (await call('connect', { key: mockKey })).json()
    expect(voices.map(v => v.id)).toEqual(['Standard', 'Localized', 'External', 'Unsafe', 'NoChineseSample'])
    expect(voices.map(v => v.previewUrl)).toEqual([official, localized, undefined, undefined, undefined])
    expect(mock).toHaveBeenCalledOnce()
    expect(mock.mock.calls[0][1]?.method).toBe('GET')
  })
  it('发现中文共享音色支持用途和声线分页，且只在主动生成时访问合成接口', async () => {
    const mock = vi.fn<typeof fetch>().mockResolvedValueOnce(list('MyChinese')).mockResolvedValueOnce(Response.json({ has_more: true, total_count: 27, voices: [
      {voice_id:'SharedChinese',name:'中文示例',language:'zh',category:'professional',use_case:'conversational',gender:'Female',public_owner_id:'never return'},
      {voice_id:'SharedForeign',name:'English',language:'en'},
    ] })).mockResolvedValueOnce(new Response('ID3', { headers: { 'content-type': 'audio/mpeg' } }))
    const call = await launch(mock)
    expect((await call('discover', { page: 0 })).status).toBe(401)
    const { token } = await (await call('connect', { key: mockKey })).json()
    expect((await call('discover', { page: 1, kind: 'invalid' }, token)).status).toBe(400)
    const result = await (await call('discover', { page: 1, kind: 'conversational', gender: 'female' }, token)).json()
    const requestUrl = new URL(String(mock.mock.calls[1][0]))
    expect(requestUrl.pathname).toBe('/v1/shared-voices')
    for (const [key, value] of Object.entries({language:'zh',include_custom_rates:'false',page:'1',use_cases:'conversational',gender:'female'})) expect(requestUrl.searchParams.get(key)).toBe(value)
    expect(result).toEqual({ voices:[{id:'SharedChinese',name:'中文示例',language:'zh',category:'professional',useCase:'conversational',gender:'female',shared:true}], hasMore:true,total:27 })
    expect(mock.mock.calls.map(call => call[1]?.method)).toEqual(['GET', 'GET'])
    const speech = await call('speech', { voiceId: 'SharedChinese', text: '你好', speed: 1 }, token)
    expect(speech.status).toBe(200)
    expect(String(mock.mock.calls[2][0])).toContain('/v1/text-to-speech/SharedChinese?')
  })
  it('拒绝跨站请求并且不把上游原始错误或凭证传回浏览器', async () => {
    const mock = vi.fn<typeof fetch>().mockResolvedValue(Response.json({ detail: { status: 'invalid_api_key', message: mockKey } }, { status: 401 }))
    const call = await launch(mock)
    expect((await call('connect', { key: mockKey }, undefined, 'https://example.org')).status).toBe(403)
    expect(mock).not.toHaveBeenCalled()
    const denied = await call('connect', { key: mockKey })
    expect(denied.status).toBe(401)
    const message = await denied.text()
    expect(message).not.toContain(mockKey)
    expect(message).toContain('密钥无效、已过期或已撤销')
  })
  it('识别新版错误码并提示缺少音色读取权限', async () => {
    const mock = vi.fn<typeof fetch>().mockResolvedValue(Response.json({ error: { code: 'insufficient_permissions', message: mockKey } }, { status: 403 }))
    const call = await launch(mock)
    const response = await call('connect', { key: mockKey })
    expect(response.status).toBe(403)
    const message = await response.text()
    expect(message).toContain('Voices（音色读取）')
    expect(message).not.toContain(mockKey)
  })
})
