const STORAGE_KEY = 'pose-studio-local-comfy-address-v1'
const LOCAL_HOSTS = new Set(['127.0.0.1', 'localhost', '[::1]'])

export function normalizeLocalComfyAddress(value: string): string | null {
  const address = value.trim()
  if (!/^https?:\/\/(?:127\.0\.0\.1|localhost|\[::1\])(?::\d{1,5})?\/?$/i.test(address)) return null
  try {
    const url = new URL(address)
    if (!LOCAL_HOSTS.has(url.hostname) || url.port === '0') return null
    return url.origin
  } catch {
    return null
  }
}

export function readLocalComfyAddress(): string | null {
  try {
    return normalizeLocalComfyAddress(localStorage.getItem(STORAGE_KEY) ?? '')
  } catch {
    return null
  }
}

export function saveLocalComfyAddress(value: string): string {
  const address = normalizeLocalComfyAddress(value)
  if (!address) throw new Error('请填写本机服务地址，例如 http://127.0.0.1:8000。')
  localStorage.setItem(STORAGE_KEY, address)
  return address
}

export async function probeLocalComfy(value: string): Promise<void> {
  const address = normalizeLocalComfyAddress(value)
  if (!address) throw new Error('请填写本机服务地址，例如 http://127.0.0.1:8000。')
  const signal = AbortSignal.timeout(8000)
  let response: Response
  try {
    // No credentials, payload or redirects: a probe only reads local service status.
    response = await fetch(`${address}/system_stats`, { credentials: 'omit', redirect: 'error', cache: 'no-store', signal })
  } catch {
    throw new Error(signal.aborted ? '检测超时，请确认 ComfyUI 正在运行。' : '无法连接，请检查 ComfyUI 是否启动、端口是否正确，以及浏览器的跨域或本地网络权限。')
  }
  if (!response.ok) throw new Error(`ComfyUI 状态接口返回 HTTP ${response.status}。`)
  const data = await response.json().catch(() => null)
  if (signal.aborted) throw new Error('检测超时，请确认 ComfyUI 正在运行。')
  if (!data?.system || typeof data.system !== 'object' || Array.isArray(data.system) || !Array.isArray(data.devices)) {
    throw new Error('该地址未返回 ComfyUI 状态，请检查端口。')
  }
}
