import type { ApiConfig } from '@/types/gallery'
import { DEFAULT_DOUBAO_MODEL } from '@/lib/seedream'
import { PROVIDER_META, DEFAULT_COMFY_PRESET, COMFYUI_WORKFLOW_TEMPLATES, DEFAULT_PIXAI_PARAMS, PIXAI_MODEL, PIXAI_MODELS, isLocalDevHost } from '@/services/aiShared'

const COMFY_CONFIG_VERSION = 3
export const hasLocalProxy = isLocalDevHost() && ['5173', '4173'].includes(window.location.port)

export const LOCAL_RELAY = 'http://127.0.0.1:8787'
// Only the site maintainer can change the destination; never send an old key to a new host.
const publicRelay = String(import.meta.env.VITE_AGENT_PLAN_RELAY || '').trim().replace(/\/+$/, '')
if (publicRelay) {
  const u = new URL(publicRelay)
  if (u.protocol !== 'https:' || u.username || u.password || u.search || u.hash || u.origin === 'https://ark.cn-beijing.volces.com') throw new Error('VITE_AGENT_PLAN_RELAY 应为自有 HTTPS 转发地址，不是方舟直连地址')
}
export const presetBase = hasLocalProxy ? PROVIDER_META.doubao.defaultBaseUrl : publicRelay || LOCAL_RELAY
export function canProxyDoubao(baseUrl: string) {
  if (!hasLocalProxy) return false
  const base = PROVIDER_META.doubao.defaultBaseUrl
  const url = baseUrl.trim().replace(/\/+$/, '')
  return !url || [base, base + '/images/generations'].includes(url)
}

export const DEFAULT_API_CONFIG: ApiConfig = {
  activeProvider: 'doubao',
  imagePassMode: 'base64',
  useProxy: hasLocalProxy,
  stylePreset: 'realistic',
  sendStitchedSheet: false,
  providers: {
    pixai: { baseUrl: PROVIDER_META.pixai.defaultBaseUrl, apiKey: '', model: PIXAI_MODEL, customModel: '' },
    gemini: {
      baseUrl: PROVIDER_META.gemini.defaultBaseUrl,
      apiKey: '',
      model: PROVIDER_META.gemini.models[0].value,
      customModel: '',
    },
    gpt: {
      baseUrl: PROVIDER_META.gpt.defaultBaseUrl,
      apiKey: '',
      model: PROVIDER_META.gpt.models[0].value,
      customModel: '',
    },
    qwen: {
      baseUrl: PROVIDER_META.qwen.defaultBaseUrl,
      apiKey: '',
      model: PROVIDER_META.qwen.models[0].value,
      customModel: '',
    },
    doubao: {
      baseUrl: presetBase,
      apiKey: '',
      model: 'custom',
      customModel: DEFAULT_DOUBAO_MODEL,
    },
    comfyui: {
      baseUrl: PROVIDER_META.comfyui.defaultBaseUrl,
      apiKey: '',
      model: PROVIDER_META.comfyui.models[0].value,
      customModel: '',
    },
  },
  pixaiParams: { ...DEFAULT_PIXAI_PARAMS },
  gptParams: {
    endpointMode: 'images_edits_json',
    size: '768x1024',
    quality: 'high',
    inputFidelity: 'high',
    background: 'auto',
    outputFormat: 'png',
    moderation: 'auto',
  },
  geminiParams: {
    endpointMode: 'native',
    aspectRatio: '3:4',
    imageSize: '2K',
  },
  qwenParams: {
    size: '1024*1536',
    promptExtend: true,
    watermark: false,
    negativePrompt: '',
    n: 1,
  },
  doubaoParams: {
    size: '2K',
    sequentialImageGeneration: 'disabled',
    watermark: false,
    responseFormat: 'b64_json',
  },
  comfyuiParams: {
    workflowPreset: DEFAULT_COMFY_PRESET,
    workflowJson: JSON.stringify(COMFYUI_WORKFLOW_TEMPLATES[DEFAULT_COMFY_PRESET].workflow, null, 2),
    ...COMFYUI_WORKFLOW_TEMPLATES[DEFAULT_COMFY_PRESET].defaults,
    randomizeSeed: true,
    timeoutSec: 600,
    configVersion: COMFY_CONFIG_VERSION,
  },
}

// v1 → v2：旧版默认的 Qwen 2.1 预设引用了本机通常不存在的模型，自动切换为 Qwen Image Edit 2509
const LEGACY_COMFY_BASE_URLS = ['http://127.0.0.1:8188', 'http://localhost:8188']

function migrateComfy(
  provider: ApiConfig['providers']['comfyui'],
  params: ApiConfig['comfyuiParams']
): { provider: ApiConfig['providers']['comfyui']; params: ApiConfig['comfyuiParams'] } {
  if ((params.configVersion ?? 1) >= COMFY_CONFIG_VERSION) return { provider, params }
  const nextParams = { ...params, configVersion: COMFY_CONFIG_VERSION }
  if (params.workflowPreset === 'qwen21_3img' || params.workflowPreset === 'qwen21_2img') {
    Object.assign(nextParams, {
      workflowPreset: DEFAULT_COMFY_PRESET,
      workflowJson: JSON.stringify(COMFYUI_WORKFLOW_TEMPLATES[DEFAULT_COMFY_PRESET].workflow, null, 2),
      ...COMFYUI_WORKFLOW_TEMPLATES[DEFAULT_COMFY_PRESET].defaults,
    })
  }
  const nextProvider = { ...provider }
  if (!nextProvider.baseUrl.trim() || LEGACY_COMFY_BASE_URLS.includes(nextProvider.baseUrl.trim())) {
    nextProvider.baseUrl = PROVIDER_META.comfyui.defaultBaseUrl
  }
  if (!PROVIDER_META.comfyui.models.some((m) => m.value === nextProvider.model)) {
    nextProvider.model = PROVIDER_META.comfyui.models[0].value
  }
  return { provider: nextProvider, params: nextParams }
}

export function mergeStoredConfig(raw: unknown): ApiConfig {
  if (!raw || typeof raw !== 'object') return DEFAULT_API_CONFIG
  const obj = raw as Partial<ApiConfig>
  const comfy = migrateComfy(
    { ...DEFAULT_API_CONFIG.providers.comfyui, ...obj.providers?.comfyui },
    { ...DEFAULT_API_CONFIG.comfyuiParams, configVersion: 1, ...obj.comfyuiParams }
  )
  const previous = obj.providers?.doubao
  const doubao = {
    ...DEFAULT_API_CONFIG.providers.doubao,
    apiKey: previous?.baseUrl?.replace(/\/+$/, '') === presetBase && typeof previous?.apiKey === 'string' ? previous.apiKey : '',
    // 本站只保留火山方舟 Agent Plan 的默认模型（Seedream 5.5）
    model: 'custom' as const,
    customModel: DEFAULT_DOUBAO_MODEL,
  }
  return {
    ...DEFAULT_API_CONFIG,
    ...obj,
    // 其他服务商配置入口已移除，旧存储也统一回退到火山方舟
    activeProvider: 'doubao',
    imagePassMode: 'base64',
    sendStitchedSheet: false,
    useProxy: canProxyDoubao(doubao.baseUrl),
    providers: {
      gemini: { ...DEFAULT_API_CONFIG.providers.gemini, ...obj.providers?.gemini },
      gpt: { ...DEFAULT_API_CONFIG.providers.gpt, ...obj.providers?.gpt },
      qwen: { ...DEFAULT_API_CONFIG.providers.qwen, ...obj.providers?.qwen },
      doubao,
      pixai: { ...DEFAULT_API_CONFIG.providers.pixai, ...obj.providers?.pixai, model: PIXAI_MODELS.some((entry) => entry.value === obj.providers?.pixai?.model) ? obj.providers!.pixai.model : PIXAI_MODEL, customModel: '' },
      comfyui: comfy.provider,
    },
    gptParams: { ...DEFAULT_API_CONFIG.gptParams, ...obj.gptParams },
    geminiParams: { ...DEFAULT_API_CONFIG.geminiParams, ...obj.geminiParams },
    qwenParams: { ...DEFAULT_API_CONFIG.qwenParams, ...obj.qwenParams },
    doubaoParams: { ...DEFAULT_API_CONFIG.doubaoParams },
    pixaiParams: { ...DEFAULT_PIXAI_PARAMS, ...obj.pixaiParams, mode: obj.providers?.pixai?.model !== '2050048243034896798' && ['default', 'pro', 'ultra'].includes(obj.pixaiParams?.mode || '') ? obj.pixaiParams!.mode : 'default' },
    comfyuiParams: comfy.params,
  }
}
