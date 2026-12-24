import { afterEach, describe, expect, it, vi } from 'vitest'
import { normalizeLocalComfyAddress, probeLocalComfy, readLocalComfyAddress, saveLocalComfyAddress } from '../../tools/ai-pose/src/lib/localComfyConnection'

afterEach(() => {
  vi.unstubAllGlobals()
  localStorage.clear()
})

describe('本地 ComfyUI 预留接口', () => {
  it('只保存规范化的本机地址', () => {
    expect(readLocalComfyAddress()).toBeNull()
    expect(saveLocalComfyAddress(' http://127.0.0.1:8188/ ')).toBe('http://127.0.0.1:8188')
    expect(readLocalComfyAddress()).toBe('http://127.0.0.1:8188')
    expect(normalizeLocalComfyAddress('http://localhost:8000')).toBe('http://localhost:8000')
    expect(normalizeLocalComfyAddress('http://[::1]:8188')).toBe('http://[::1]:8188')
  })

  it.each(['https://example.com', 'http://192.168.1.10:8188', 'http://localhost@other.example', 'http://localhost:0', 'http://localhost:99999', 'http://localhost/foo', 'http://localhost?key=test'])('拒绝不合规地址 %s 且不发请求', async (address) => {
    const fetchMock = vi.fn()
    vi.stubGlobal('fetch', fetchMock)
    expect(normalizeLocalComfyAddress(address)).toBeNull()
    await expect(probeLocalComfy(address)).rejects.toThrow('本机服务地址')
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('只读取 system_stats，不发送密钥、提示词、图片或工作流，不跟随跳转', async () => {
    const fetchMock = vi.fn().mockResolvedValue({ ok: true, json: async () => ({ system: { comfyui_version: '0.9' }, devices: [] }) })
    vi.stubGlobal('fetch', fetchMock)
    await expect(probeLocalComfy('http://127.0.0.1:8000/')).resolves.toBeUndefined()
    expect(fetchMock).toHaveBeenCalledExactlyOnceWith('http://127.0.0.1:8000/system_stats', { credentials: 'omit', redirect: 'error', cache: 'no-store', signal: expect.any(AbortSignal) })
  })

  it('不把普通网页或错误状态认成 ComfyUI 已连接', async () => {
    const fetchMock = vi.fn()
      .mockResolvedValueOnce({ ok: true, json: async () => ({ status: 'ok' }) })
      .mockResolvedValueOnce({ ok: false, status: 403 })
    vi.stubGlobal('fetch', fetchMock)
    await expect(probeLocalComfy('http://localhost:8188')).rejects.toThrow('未返回 ComfyUI 状态')
    await expect(probeLocalComfy('http://localhost:8188')).rejects.toThrow('HTTP 403')
  })
})
