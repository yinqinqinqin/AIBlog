import { createFileRoute } from '@tanstack/react-router'
import { useState, type ReactNode } from 'react'
import { ChevronDownIcon, KeyRoundIcon } from 'lucide-react'
import { PageHeader } from '@/components/common/PageHeader'
import { Section, Field } from '@/components/common/FormSection'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { LOCAL_RELAY, presetBase, hasLocalProxy } from '@/store/studioConfig'
import { useStudio } from '@/store/studioStore'
import { probeLocalComfy, readLocalComfyAddress, saveLocalComfyAddress } from '@/lib/localComfyConnection'

function SettingsPanel({ title, children }: { title: string; children: ReactNode }) {
  return (
    <details className="group/panel min-w-0 rounded-xl border bg-muted/30 text-sm">
      <summary className="flex cursor-pointer list-none items-center justify-between gap-3 px-4 py-3 font-semibold [&::-webkit-details-marker]:hidden">
        {title}
        <ChevronDownIcon aria-hidden="true" className="size-4 shrink-0 text-muted-foreground transition-transform group-open/panel:rotate-180" />
      </summary>
      <div className="hidden min-w-0 border-t px-4 py-4 group-open/panel:block">{children}</div>
    </details>
  )
}

function FirstSetup() {
  return (
    <Section title="首次部署" desc="第一次使用时，按你的访问方式展开对应步骤。" className="@lg/section:grid-cols-1">
      <SettingsPanel title="在本机运行网站">
        <div className="space-y-2">
          <p className="leading-relaxed text-muted-foreground">准备 Node.js 22（22.12 或更新）和 pnpm。首次在博客根目录安装两个工程的依赖，再构建并启动预览。</p>
          <pre className="overflow-auto rounded-lg border bg-background p-3 text-xs leading-relaxed" tabIndex={0}>{'npm ci\npnpm --dir tools/ai-pose install --frozen-lockfile\nnpm run build:studio\nnpm run build\nnpm run preview'}</pre>
          <p className="break-all leading-relaxed text-muted-foreground">打开 <code>http://127.0.0.1:4173/ai-pose/index.html</code> 后，展开下方「火山方舟 Agent Plan」，在当前标签页填写专属密钥。使用默认端口时，博客预览服务负责转发，无需另启本机转发。</p>
        </div>
      </SettingsPanel>
      <SettingsPanel title="使用线上静态站的本机转发">
        <div className="space-y-2">
          <p className="leading-relaxed text-muted-foreground">若「火山方舟 Agent Plan」面板中的连接方式显示本机转发，在打开网站的那台电脑上，从博客根目录运行以下命令并保持终端开启。</p>
          <pre className="overflow-auto rounded-lg border bg-background p-3 text-xs leading-relaxed" tabIndex={0}>node scripts/agent-plan-relay.mjs</pre>
          <p className="leading-relaxed text-muted-foreground">脚本监听 <code>127.0.0.1:8787</code>，仅接受当前项目的线上站点。换电脑需在新电脑启动转发并重新填写密钥。</p>
        </div>
      </SettingsPanel>
    </Section>
  )
}

function LocalComfySettings() {
  const [address, setAddress] = useState(() => readLocalComfyAddress() ?? 'http://127.0.0.1:8188')
  const [status, setStatus] = useState('')
  const [checking, setChecking] = useState(false)

  function save() {
    try {
      setAddress(saveLocalComfyAddress(address))
      setStatus('地址已保存在当前浏览器，默认生图方式未改变。')
    } catch (error) {
      setStatus(error instanceof Error && error.message.startsWith('请填写') ? error.message : '无法保存地址，请检查浏览器的存储权限。')
    }
  }

  async function check() {
    setChecking(true)
    setStatus('正在读取 ComfyUI 状态…')
    try {
      await probeLocalComfy(address)
      setStatus('ComfyUI 已连通。此次仅检测连接，未运行工作流。')
    } catch (error) {
      setStatus(error instanceof Error ? error.message : '连接检测失败。')
    } finally {
      setChecking(false)
    }
  }

  return (
    <SettingsPanel title="多视图与旋转视频 · 本地 ComfyUI">
      <div className="grid max-w-xl gap-3">
        <p className="text-muted-foreground">为本机工作流预留。这里可以保存地址和测试连接，生图仍默认使用火山方舟。</p>
        <form className="grid gap-3" onSubmit={event => { event.preventDefault(); save() }}>
          <Field label="ComfyUI 服务地址" htmlFor="comfy-local-address" hint="填写运行浏览器这台电脑的地址。桌面版通常用 8000，便携版或源码版通常用 8188。">
            <Input id="comfy-local-address" value={address} onChange={event => { setAddress(event.target.value); setStatus('') }} disabled={checking} autoComplete="off" spellCheck={false} inputMode="url" />
          </Field>
          <div className="flex flex-wrap gap-2">
            <Button type="submit" variant="outline" disabled={checking}>保存地址</Button>
            <Button type="button" variant="outline" disabled={checking} onClick={() => void check()}>测试连接</Button>
          </div>
        </form>
        <p role="status" className="text-muted-foreground">{status}</p>
      </div>
    </SettingsPanel>
  )
}

export const Route = createFileRoute('/settings')({ staticData: { title: '浏览器配置' }, component: SettingsPage })

function SettingsPage() {
  const { apiConfig, updateProviderConfig } = useStudio()
  const saved = apiConfig.providers.doubao.apiKey
  const [key, setKey] = useState(saved)
  const [msg, setMsg] = useState('')
  const local = presetBase === LOCAL_RELAY
  return <>
    <PageHeader title="浏览器配置" />
    <p className="text-sm text-muted-foreground">{saved ? '当前标签页已填写角色合成密钥，尚未验证。' : '角色合成需要在当前标签页填写 Agent Plan 密钥。'}多视图和 H3 视频只使用本地 ComfyUI，无需方舟密钥。</p>
    <SettingsPanel title="角色合成 · 火山方舟 Agent Plan">
      <div className="grid gap-4">
        <p className="text-muted-foreground">Seedream 5.5 · 服务商、模型与图片参数已预设。</p>
        <div className="rounded-xl border bg-background p-4 text-sm leading-relaxed"><strong>连接方式：{local ? '本机转发' : hasLocalProxy ? '本地开发服务转发' : '站点转发'}</strong>
          <p className="break-all text-muted-foreground">{hasLocalProxy ? '/api/proxy → 火山方舟 Agent Plan' : presetBase}</p>
          <p className="mt-2">{local ? '这个地址代表正在使用的这台电脑。先启动本机转发，再回到此标签页填密钥。换电脑时，也要在那台电脑启动转发。' : '你的密钥、提示词与所选参考图会经上述服务发送到火山方舟。只在信任本网站及其转发服务时填写。'}</p>
        </div>
        <form className="grid max-w-xl gap-4" onSubmit={e => {
          e.preventDefault(); const value = key.trim();
          if (!value || /\s/.test(value)) { setMsg('请粘贴完整的专属 API Key，不带 Bearer 或空格。'); return }
          updateProviderConfig('doubao', { apiKey: value }); setKey(value); setMsg('密钥已应用到当前标签页，尚未发起生图测试。')
        }}>
          <Field label="Agent Plan 专属 API Key" htmlFor="ark-key" hint="从火山方舟「我的订阅 → 使用配置」复制；不要填写普通 API Key 或账号 AK/SK。">
            <Input id="ark-key" value={key} onChange={e => { setKey(e.target.value); setMsg('') }} type="password" autoComplete="off" spellCheck={false} placeholder="粘贴专属 API Key" />
          </Field>
          <div className="flex flex-wrap items-center gap-2"><Button type="submit"><KeyRoundIcon className="size-4" />保存密钥</Button><Button type="button" variant="outline" disabled={!saved && !key} onClick={() => { updateProviderConfig('doubao', { apiKey: '' }); setKey(''); setMsg('已清除本标签页的密钥。') }}>清除密钥</Button></div>
          <p role="status" className="text-sm text-muted-foreground">{msg || (saved ? '已填写密钥，未验证连接。' : '尚未填写密钥。')} 密钥仅在当前标签页保留，不同步到其他设备。</p>
        </form>
      </div>
    </SettingsPanel>
    <LocalComfySettings />
    <FirstSetup />
  </>
}
