import { createFileRoute } from '@tanstack/react-router'
import { useState } from 'react'
import { KeyRoundIcon } from 'lucide-react'
import { PageHeader } from '@/components/common/PageHeader'
import { Section, Field } from '@/components/common/FormSection'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { LOCAL_RELAY, presetBase, hasLocalProxy } from '@/store/studioConfig'
import { useStudio } from '@/store/studioStore'

export const Route = createFileRoute('/settings')({ staticData: { title: '浏览器配置' }, component: SettingsPage })

function SettingsPage() {
  const { apiConfig, updateProviderConfig } = useStudio()
  const saved = apiConfig.providers.doubao.apiKey
  const [key, setKey] = useState(saved)
  const [msg, setMsg] = useState('')
  const local = presetBase === LOCAL_RELAY
  return <>
    <PageHeader title="浏览器配置" />
    <Section title="火山方舟 Agent Plan" desc="Seedream 5.5 · 服务商、模型与图片参数已预设。" className="@lg/section:grid-cols-1">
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
    </Section>
    <details className="rounded-xl border bg-muted/30 px-4 py-3 text-sm">
      <summary className="cursor-pointer font-semibold">本地部署</summary>
      <div className="mt-4 grid gap-4 lg:grid-cols-2">
        <section className="min-w-0 space-y-2" aria-label="在本机运行网站">
          <h2 className="font-medium">在本机运行网站</h2>
          <p className="leading-relaxed text-muted-foreground">准备 Node.js 22（22.12 或更新）和 pnpm。首次在博客根目录安装两个工程的依赖，再构建并启动预览。</p>
          <pre className="overflow-auto rounded-lg border bg-background p-3 text-xs leading-relaxed" tabIndex={0}>{'npm ci\npnpm --dir tools/ai-pose install --frozen-lockfile\nnpm run build:studio\nnpm run build\nnpm run preview'}</pre>
          <p className="break-all leading-relaxed text-muted-foreground">打开 <code>http://127.0.0.1:4173/ai-pose/index.html</code> 后，在当前标签页填写专属密钥。使用默认端口时，博客预览服务负责转发，无需另启本机转发。</p>
        </section>
        <section className="min-w-0 space-y-2" aria-label="使用线上静态站的本机转发">
          <h2 className="font-medium">使用线上静态站的本机转发</h2>
          <p className="leading-relaxed text-muted-foreground">若「连接方式」显示本机转发，在打开网站的那台电脑上，从博客根目录运行以下命令并保持终端开启。</p>
          <pre className="overflow-auto rounded-lg border bg-background p-3 text-xs leading-relaxed" tabIndex={0}>node scripts/agent-plan-relay.mjs</pre>
          <p className="leading-relaxed text-muted-foreground">脚本监听 <code>127.0.0.1:8787</code>，仅接受当前项目的线上站点。换电脑需在新电脑启动转发并重新填写密钥。</p>
        </section>
      </div>
    </details>
  </>
}
