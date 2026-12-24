import { createFileRoute, useNavigate } from '@tanstack/react-router'
import { useEffect, useMemo, useRef, useState } from 'react'
import { TagIcon } from 'lucide-react'
import { normalizePromptTags, suggestedPromptTags } from '@/lib/promptTags'
import { buildPromptSections, formatPromptSections, type StudioTemplate } from '@/lib/promptTemplate'
import { toast } from '@/lib/notifications'
import { useStudio } from '@/store/studioStore'
import { Dialog, DialogContent, DialogDescription, DialogTitle, DialogTrigger } from '@/components/ui/dialog'
import { PageHeader } from '@/components/common/PageHeader'
import { Input } from '@/components/ui/input'
import { Button } from '@/components/ui/button'
import { Section } from '@/components/common/FormSection'
import { idbRead, idbWrite } from '@/lib/idbStorage'
import { galleryImage, PromptPreview, type PreviewSource } from '@/components/common/PromptPreview'

export const Route = createFileRoute('/collection')({ staticData: { title: '提示词库' }, component: Collection })
type Source = PreviewSource
type Entry = { text: string; language: string; media: string; model: string; sources: Source[] }
type PromptCase = { id: string; title: string; sources: Source[]; prompts: Entry[]; search: string }
const storageKey = 'private-prompt-inbox-v1'
const tagsStorageKey = 'private-prompt-case-tags-v1'
type SavedTags = Record<string, string[]>
const pageSize = 20
const identity = (text: string) => text.normalize('NFC').trim().replace(/\s+/gu, ' ')
const http = (v: unknown) => typeof v === 'string' && /^https?:\/\//i.test(v) ? v : ''
const labels: Record<string, string> = { zh: '中文', en: '英文' }
const rank = (language: string) => language === 'zh' ? 0 : language === 'en' ? 1 : 2

function merge(existing: Entry[], incoming: unknown) {
  if (!Array.isArray(incoming)) throw Error('请选择说明中的 JSON 数组。')
  const records = new Map(existing.map(e => [identity(e.text), { ...e, sources: [...e.sources] }]))
  for (const e of incoming) {
    if (!e || typeof e.text !== 'string' || !e.text.trim() || !Array.isArray(e.sources)) throw Error('文件中有无正文或无来源的记录，未保存。')
    const k = identity(e.text)
    const entry = records.get(k) ?? { text: e.text.trim(), language: String(e.language || '未标注'), media: e.media === 'video' ? 'video' : 'image', model: String(e.model || ''), sources: [] as Source[] }
    for (const s of e.sources) {
      const url = http(s?.url)
      if (!url) continue
      const prior = entry.sources.find(o => o.url === url)
      const cover = galleryImage(s.cover) || prior?.cover || ''
      const images = [...new Set<string>([...(prior?.images || []), ...(Array.isArray(s.images) ? s.images.map(galleryImage).filter(Boolean) : [])])]
      const enriched = { title: String(s.title || prior?.title || '未命名'), url, author: String(s.author || prior?.author || ''), original: http(s.original) || prior?.original || '', cover, images }
      if (prior) entry.sources[entry.sources.indexOf(prior)] = enriched
      else entry.sources.push(enriched)
    }
    if (!entry.sources.length) throw Error('缺少有效来源链接，未保存。')
    records.set(k, entry)
  }
  return [...records.values()]
}

function groupCases(entries: Entry[]): PromptCase[] {
  const bySource = new Map<string, { source: Source; prompts: Entry[] }>()
  for (const entry of entries) {
    for (const source of entry.sources) {
      const existing = bySource.get(source.url)
      if (!existing) bySource.set(source.url, { source, prompts: [entry] })
      else {
        if (!existing.source.cover && source.cover) existing.source = source
        existing.prompts.push(entry)
      }
    }
  }
  // Match languages by original case, not by title or by neighboring rows.
  // Only fold multiple sources into one card when their complete sets of versions match.
  const byVersions = new Map<string, PromptCase>()
  for (const { source, prompts } of bySource.values()) {
    const signature = JSON.stringify(prompts.map(p => JSON.stringify([p.language, p.media, identity(p.text)])).sort())
    const existing = byVersions.get(signature)
    if (existing) existing.sources.push(source)
    else byVersions.set(signature, { id: source.url, title: source.title, sources: [source], prompts: prompts.sort((a, b) => rank(a.language) - rank(b.language)), search: '' })
  }
  return [...byVersions.values()].map(item => ({
    ...item,
    search: [...item.sources.flatMap(s => [s.title, s.author]), ...item.prompts.flatMap(p => [p.text, p.model])].join('\n').toLowerCase(),
  }))
}

type JoinFromCard = (template: StudioTemplate, anchor: HTMLButtonElement) => void

function PromptCodeBox({ label, entry, preset, anchorId, onJoin }: { label: string; entry?: Entry; preset: string; anchorId?: string; onJoin: JoinFromCard }) {
  const sections = useMemo(() => entry ? buildPromptSections(entry.text, entry.language, preset) : [], [entry, preset])
  const template: StudioTemplate | null = entry ? { language: entry.language, sections } : null
  const copyTemplate = async () => {
    try {
      await navigator.clipboard.writeText(formatPromptSections(sections.filter(section => !section.isDefault)))
      toast.success('已复制案例原有关键词。')
    } catch { toast.error('无法访问剪贴板，可以选中文字手动复制。') }
  }
  return (
    <div className="min-w-0 overflow-hidden rounded-lg border bg-muted/40">
      <div className="flex min-h-9 flex-wrap items-center justify-between gap-1 border-b bg-muted/65 py-0.5 pl-2.5 pr-1">
        <span className="text-xs font-semibold">{label}</span>
        {template && <div className="flex flex-wrap gap-1">
          <Button type="button" size="sm" variant="ghost" className="h-7 px-2 text-xs" aria-label={`复制原有关键词：${label}`} onClick={copyTemplate}>复制关键词</Button>
          <Button type="button" size="sm" variant="outline" className="h-7 px-2 text-xs" aria-label={`加入关键词：${label}`} id={anchorId} onClick={e => onJoin(template, e.currentTarget)}>加入关键词</Button>
        </div>}
      </div>
      {entry ? (
        <div tabIndex={0} aria-label={`${label}提示词模板`} className="h-44 space-y-2 overflow-auto px-2.5 py-2 text-xs leading-relaxed [overflow-wrap:anywhere] focus-visible:outline-2 focus-visible:-outline-offset-2">
          {sections.map(section => <div key={section.key} className="border-b border-border/60 pb-1.5 last:border-b-0">
            <div className="mb-0.5 flex items-baseline gap-1.5">
              <strong>{section.label}</strong>
              {section.isDefault && <span className="text-[10px] text-muted-foreground">预设补全</span>}
            </div>
            <pre className="whitespace-pre-wrap"><code>{section.text}</code></pre>
          </div>)}
        </div>
      ) : <p className="flex h-44 items-center px-2.5 text-xs text-muted-foreground">原案例未提供{label}版</p>}
    </div>
  )
}

const tagKey = (tag: string) => tag.normalize('NFKC').toLowerCase()

function TagEditor({ tags, automatic, options, title, onSave }: {
  tags: string[]; automatic: string[]; options: string[]; title: string; onSave: (tags: string[]) => Promise<void>
}) {
  const [open, setOpen] = useState(false)
  const [selected, setSelected] = useState<string[]>([])
  const [search, setSearch] = useState('')
  const [input, setInput] = useState('')
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)
  const automaticKeys = new Set(automatic.map(tagKey))
  const selectedKeys = new Set(selected.map(tagKey))
  const choices = [...new Map([...options, ...selected].filter(tag => tag !== '待分类' && !automaticKeys.has(tagKey(tag))).map(tag => [tagKey(tag), tag])).values()]
    .filter(tag => tagKey(tag).includes(tagKey(search.trim())))

  function toggleTag(tag: string) {
    setError('')
    if (selectedKeys.has(tagKey(tag))) setSelected(items => items.filter(item => tagKey(item) !== tagKey(tag)))
    else if (selected.length < 10) setSelected(items => [...items, tag])
    else setError('每个案例最多保存 10 个自定义标签。')
  }

  function withNewTags() {
    const added = normalizePromptTags(input)
    return normalizePromptTags([...selected, ...added].filter(tag => !automaticKeys.has(tagKey(tag))).join('，'))
  }

  return <Dialog open={open} onOpenChange={next => {
    if (saving) return
    if (next) { setSelected(tags); setInput(''); setSearch(''); setError('') }
    setOpen(next)
  }}>
    <DialogTrigger asChild><Button variant="outline" size="sm" className="h-7 px-2 text-xs" aria-label={`选择标签：${title}`}><TagIcon className="size-3.5" />选标签</Button></DialogTrigger>
    <DialogContent className="max-h-[85dvh] gap-3 overflow-y-auto sm:max-w-lg">
      <DialogTitle>选择卡片标签</DialogTitle>
      <DialogDescription className="break-words pr-4">{title} · 可以多选，也可以新建标签。</DialogDescription>
      <form className="grid gap-3" onSubmit={async e => {
        e.preventDefault()
        setError('')
        try {
          const next = withNewTags()
          setSaving(true)
          await onSave(next)
          setOpen(false)
        } catch (err) { setError(err instanceof Error ? err.message : '标签保存失败，请重试。') }
        finally { setSaving(false) }
      }}>
        {automatic.some(tag => tag !== '待分类') && <p className="text-xs text-muted-foreground">自动标签：{automatic.filter(tag => tag !== '待分类').join('、')}</p>}
        <div className="flex min-h-7 flex-wrap items-center gap-1.5" aria-label="已选标签">
          <span className="text-xs font-medium">已选 {selected.length} / 10</span>
          {selected.map(tag => <button key={tagKey(tag)} type="button" className="rounded-full border bg-muted px-2 py-0.5 text-xs" disabled={saving} aria-label={`移除标签：${tag}`} onClick={() => toggleTag(tag)}>{tag} ×</button>)}
        </div>
        <Input aria-label="搜索可选标签" placeholder="搜索已有标签" value={search} onChange={e => setSearch(e.target.value)} onKeyDown={e => { if (e.key === 'Enter' && !e.nativeEvent.isComposing) e.preventDefault() }} />
        <div className="flex max-h-36 flex-wrap content-start gap-1.5 overflow-y-auto rounded-lg border p-2" role="group" aria-label="可选标签">
          {choices.length ? choices.map(tag => <Button key={tagKey(tag)} type="button" size="sm" className="h-7 rounded-full px-2.5 text-xs" variant={selectedKeys.has(tagKey(tag)) ? 'default' : 'outline'} aria-pressed={selectedKeys.has(tagKey(tag))} disabled={saving} onClick={() => toggleTag(tag)}>{tag}</Button>) : <p className="px-1 py-1 text-xs text-muted-foreground">没有匹配的标签，可在下方新建。</p>}
        </div>
        <div className="flex items-center gap-2">
          <Input aria-label="新建标签" placeholder="新标签，可用逗号分隔" value={input} onChange={e => setInput(e.target.value)} disabled={saving} />
          <Button type="button" variant="outline" disabled={saving || !input.trim()} onClick={() => {
            setError('')
            try { setSelected(withNewTags()); setInput('') }
            catch (err) { setError(err instanceof Error ? err.message : '无法添加此标签。') }
          }}>添加</Button>
        </div>
        {error && <p className="text-sm text-destructive" role="alert">{error}</p>}
        <Button type="submit" disabled={saving} className="justify-self-end">{saving ? '保存中…' : '保存标签'}</Button>
      </form>
    </DialogContent>
  </Dialog>
}

function CaseCard({ item, tags, customTags, options, activeTag, preset, onJoin, onTag, onSaveTags }: {
  item: PromptCase; tags: string[]; customTags: string[]; options: string[]; activeTag: string
  preset: string; onJoin: JoinFromCard
  onTag: (tag: string) => void; onSaveTags: (tags: string[]) => Promise<void>
}) {
  const first = item.prompts[0]
  const others = new Map<string, Entry[]>()
  for (const p of item.prompts) others.set(p.language, [...(others.get(p.language) || []), p])
  const codes = ['zh', 'en', ...[...others.keys()].filter(l => l !== 'zh' && l !== 'en')]
  return (
    <article className="@container/card min-w-0 overflow-hidden rounded-xl border bg-background">
      <PromptPreview sources={item.sources} />
      <div className="space-y-3 p-3 sm:p-4">
        <div className="min-w-0">
          <h2 className="text-sm font-semibold leading-snug">{item.title}</h2>
          <p className="mt-1 text-xs text-muted-foreground">{[first.media === 'video' ? '视频' : '图像', first.model].filter(Boolean).join(' · ')}</p>
        </div>
        <div className="flex flex-wrap items-center gap-1.5" aria-label="卡片标签">
          {tags.map(tag => <button type="button" className="max-w-full break-words rounded-full border px-2 py-0.5 text-left text-xs text-muted-foreground hover:bg-muted hover:text-foreground aria-pressed:border-primary aria-pressed:text-primary" key={tag} aria-pressed={activeTag === tag} onClick={() => onTag(activeTag === tag ? '' : tag)}>{tag}</button>)}
          <TagEditor title={item.title} tags={customTags} automatic={suggestedPromptTags(item.sources.map(s => s.title))} options={options} onSave={onSaveTags} />
        </div>
        <div className="grid min-w-0 gap-2 @min-[360px]/card:grid-cols-2">
          {codes.flatMap(language => {
            const versions = others.get(language)
            const label = labels[language] || language
            return versions?.length ? versions.map((e, i) => <PromptCodeBox key={`${language}-${i}`} label={versions.length > 1 ? `${label} ${i + 1}` : label} entry={e} preset={preset} anchorId={`prompt-join:${item.id}:${language}:${i}`} onJoin={onJoin} />) : [<PromptCodeBox key={language} label={label} preset={preset} onJoin={onJoin} />]
          })}
        </div>
      </div>
    </article>
  )
}

function CollectionPagination({ page, pages, position, onPage }: { page: number; pages: number; position: string; onPage: (page: number) => void }) {
  const [draft, setDraft] = useState('')
  const [hint, setHint] = useState('')
  return <nav aria-label={position} className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 rounded-lg border bg-background p-2 sm:px-3">
    <div className="flex flex-wrap items-center gap-1.5">
      <Button size="sm" variant="outline" disabled={page === 0} onClick={() => onPage(0)}>首页</Button>
      <Button size="sm" variant="outline" disabled={page === 0} onClick={() => onPage(page - 1)}>上一页</Button>
      <span className="px-1 text-sm tabular-nums" aria-live="polite">第 {page + 1} / {pages} 页</span>
      <Button size="sm" variant="outline" disabled={page + 1 >= pages} onClick={() => onPage(page + 1)}>下一页</Button>
      <Button size="sm" variant="outline" disabled={page + 1 >= pages} onClick={() => onPage(pages - 1)}>末页</Button>
    </div>
    <form noValidate className="flex flex-wrap items-center gap-1.5" onSubmit={e => {
      e.preventDefault()
      const text = draft.trim(), value = Number(text)
      if (!/^\d+$/.test(text) || !Number.isSafeInteger(value) || value < 1 || value > pages) { setHint(`请输入 1–${pages} 的整数`); return }
      setDraft(''); setHint(''); onPage(value - 1)
    }}>
      <Input type="text" inputMode="numeric" aria-label="跳转页码" aria-invalid={Boolean(hint)} placeholder="页码" value={draft} onChange={e => { setDraft(e.target.value); setHint('') }} className="h-8 w-20 text-center tabular-nums" />
      <Button size="sm" type="submit">跳转</Button>
      {hint && <p role="alert" className="text-xs text-destructive">{hint}</p>}
    </form>
  </nav>
}

function Collection() {
  const { apiConfig, joinKeywords, collectionReturnPoint, setCollectionReturnPoint } = useStudio()
  const returnPoint = useRef(collectionReturnPoint)
  const navigate = useNavigate()
  const [entries, setEntries] = useState<Entry[]>([])
  const [query, setQuery] = useState(collectionReturnPoint?.query ?? '')
  const [lang, setLang] = useState(collectionReturnPoint?.lang ?? '')
  const [media, setMedia] = useState(collectionReturnPoint?.media ?? '')
  const [activeTag, setActiveTag] = useState(collectionReturnPoint?.activeTag ?? '')
  const [customTags, setCustomTags] = useState<SavedTags>({})
  const savedTags = useRef<SavedTags>({})
  const resultHeading = useRef<HTMLParagraphElement>(null)
  const [page, setPage] = useState(collectionReturnPoint?.page ?? 0)
  const [busy, setBusy] = useState(true)
  const [message, setMessage] = useState('')
  useEffect(() => {
    let active = true
    Promise.allSettled([idbRead<Entry[]>(storageKey), idbRead<SavedTags>(tagsStorageKey)])
      .then(([data, tags]) => {
        if (!active) return
        if (data.status === 'fulfilled' && data.value) setEntries(data.value)
        else if (data.status === 'rejected') setMessage('浏览器无法读取本地资料库。')
        if (tags.status === 'fulfilled' && tags.value) { savedTags.current = tags.value; setCustomTags(tags.value) }
        else if (tags.status === 'rejected') setMessage(prev => prev || '无法读取自定义标签。')
      })
      .finally(() => { if (active) setBusy(false) })
    return () => { active = false }
  }, [])
  const handleJoin: JoinFromCard = (template, anchor) => {
    setCollectionReturnPoint({ query, lang, media, activeTag, page: currentPage, anchorId: anchor.id, anchorTop: anchor.getBoundingClientRect().top, scrollY: window.scrollY })
    joinKeywords(template)
    toast.success('已加入本次模板：前四项使用预设，其余已有内容保留。')
    void navigate({ to: '/studio', hash: 'studio-prompt' })
  }
  const cases = useMemo(() => groupCases(entries).map(item => {
    const own = customTags[item.id] || []
    const automatic = suggestedPromptTags(item.sources.map(s => s.title))
    const tags = [...new Map([...(own.length ? automatic.filter(tag => tag !== '待分类') : automatic), ...own].map(tag => [tagKey(tag), tag])).values()]
    return { ...item, tags }
  }), [entries, customTags])
  const tagCounts = useMemo(() => {
    const counts = new Map<string, number>()
    for (const item of cases) for (const tag of item.tags) counts.set(tag, (counts.get(tag) || 0) + 1)
    return counts
  }, [cases])
  const tagOptions = useMemo(() => [...tagCounts.keys()].sort((a, b) => a.localeCompare(b, 'zh-CN')), [tagCounts])
  const quickTags = useMemo(() => [...tagCounts].filter(([tag]) => tag !== '待分类').sort((a, b) => b[1] - a[1]).slice(0, 8).map(([tag]) => tag), [tagCounts])
  const result = useMemo(() => {
    const q = query.trim().toLowerCase()
    return cases.filter(c => (!activeTag || c.tags.includes(activeTag)) && c.prompts.some(p => (!media || p.media === media) && (!lang || p.language === lang)) && (!q || c.search.includes(q) || c.tags.some(tag => tag.toLowerCase().includes(q))))
  }, [cases, query, lang, media, activeTag])
  const pages = Math.ceil(result.length / pageSize)
  const currentPage = Math.min(page, Math.max(0, pages - 1))
  useEffect(() => {
    const point = returnPoint.current
    if (busy || !point) return
    // The card is not mounted until the local library has finished loading.
    const frame = requestAnimationFrame(() => {
      const anchor = document.getElementById(point.anchorId)
      if (anchor) {
        const top = Math.max(72, Math.min(point.anchorTop, window.innerHeight - 48))
        anchor.focus({ preventScroll: true })
        window.scrollTo({ top: window.scrollY + anchor.getBoundingClientRect().top - top, behavior: 'instant' })
      } else {
        window.scrollTo({ top: point.scrollY, behavior: 'instant' })
      }
      returnPoint.current = null
    })
    return () => cancelAnimationFrame(frame)
  }, [busy])
  const changePage = (next: number) => {
    setPage(next)
    resultHeading.current?.focus({ preventScroll: true })
    resultHeading.current?.scrollIntoView({ block: 'start' })
  }
  const pickTag = (tag: string) => { setActiveTag(tag); changePage(0) }
  const saveCaseTags = async (id: string, tags: string[]) => {
    const next = { ...savedTags.current }
    if (tags.length) next[id] = tags
    else delete next[id]
    try { await idbWrite(tagsStorageKey, next) }
    catch { throw new Error('标签无法保存到当前浏览器，请检查本地存储。') }
    savedTags.current = next
    setCustomTags(next)
  }
  useEffect(() => {
    if (activeTag && !busy && !tagOptions.includes(activeTag)) { setActiveTag(''); setPage(0) }
  }, [activeTag, tagOptions, busy])
  const languages = useMemo(() => [...new Set(entries.map(e => e.language))].sort((a, b) => rank(a) - rank(b)), [entries])
  return (
    <>
      <PageHeader title="提示词库" />
      <Section title="我的浏览器资料库" desc="模板保留中英文原有关键词，可直接复制。「加入关键词」会用合成台预设填好人物、服装、姿势、风格，其余有内容的项接在后面。" className="@lg/section:grid-cols-1">
        <div className="flex flex-wrap gap-2">
          <Input className="max-w-md" aria-label="搜索提示词" placeholder="搜索中文、英文、标题、作者或模型" value={query} onChange={e => { setQuery(e.target.value); setPage(0) }} />
          <select className="h-9 rounded-md border bg-background px-2 text-sm" aria-label="筛选包含的语言" value={lang} onChange={e => { setLang(e.target.value); setPage(0) }}>
            <option value="">全部语言</option>{languages.map(v => <option key={v} value={v}>{labels[v] || v}</option>)}
          </select>
          <select className="h-9 rounded-md border bg-background px-2 text-sm" aria-label="类型" value={media} onChange={e => { setMedia(e.target.value); setPage(0) }}>
            <option value="">图像和视频</option><option value="image">图像</option><option value="video">视频</option>
          </select>
          <select className="h-9 max-w-44 rounded-md border bg-background px-2 text-sm" aria-label="按标签筛选" value={activeTag} onChange={e => { setActiveTag(e.target.value); setPage(0) }}>
            <option value="">全部标签</option>{tagOptions.map(tag => <option key={tag} value={tag}>{tag}（{tagCounts.get(tag)}）</option>)}
          </select>
        </div>
        {quickTags.length > 0 && <div className="flex flex-wrap items-center gap-1.5" aria-label="常用标签筛选">
          <span className="mr-1 text-xs text-muted-foreground">常用标签</span>
          {quickTags.map(tag => <Button key={tag} type="button" size="sm" className="h-7 rounded-full px-2.5 text-xs" variant={activeTag === tag ? 'default' : 'outline'} aria-pressed={activeTag === tag} onClick={() => { setActiveTag(activeTag === tag ? '' : tag); setPage(0) }}>{tag}</Button>)}
        </div>}
        <details className="text-sm text-muted-foreground" open={!busy && entries.length === 0 ? true : undefined}>
          <summary className="cursor-pointer">导入本地资料</summary>
          <p className="my-2">选择整理包，重复内容会自动合并。资料保存在当前浏览器。</p>
          <Input aria-label="导入整理文件" disabled={busy} type="file" accept=".json,application/json" onChange={async e => {
            const file = e.currentTarget.files?.[0]; e.currentTarget.value = ''
            if (!file) return
            setBusy(true)
            try {
              const next = merge(entries, JSON.parse(await file.text()))
              await idbWrite(storageKey, next)
              setEntries(next); setPage(0); setMessage(`新增 ${next.length - entries.length} 条正文，已保存在当前浏览器。`)
            } catch (err) { setMessage(err instanceof Error ? err.message : '导入失败，原资料未更改。') }
            finally { setBusy(false) }
          }} />
        </details>
        <p role="status" className="text-xs text-muted-foreground">{busy ? '读取中…' : message || `本地共 ${cases.length} 个案例，${entries.length} 条正文`}</p>
      </Section>
      <section aria-label="筛选结果" className="grid gap-3">
        <p ref={resultHeading} tabIndex={-1} className="scroll-mt-20 text-sm text-muted-foreground outline-none">{result.length} 个案例 · 点击封面查看示例大图</p>
        {activeTag && <Button variant="outline" size="sm" className="justify-self-start" onClick={() => pickTag('')}>清除标签筛选：{activeTag}</Button>}
        {pages > 1 && <CollectionPagination page={currentPage} pages={pages} position="顶部翻页" onPage={changePage} />}
        {!busy && entries.length > 0 && !result.length && <p className="rounded-lg border p-4 text-sm text-muted-foreground">没有符合条件的案例，可以换个标签或关键词。</p>}
        <div className="grid items-start gap-4 [grid-template-columns:repeat(auto-fit,minmax(min(100%,385px),1fr))]">
          {result.slice(currentPage * pageSize, (currentPage + 1) * pageSize).map(item => <CaseCard key={item.id} item={item} tags={item.tags} customTags={customTags[item.id] || []} options={tagOptions} activeTag={activeTag} preset={apiConfig.stylePreset} onJoin={handleJoin} onTag={pickTag} onSaveTags={tags => saveCaseTags(item.id, tags)} />)}
        </div>
        {pages > 1 && <CollectionPagination page={currentPage} pages={pages} position="底部翻页" onPage={changePage} />}
      </section>
    </>
  )
}
