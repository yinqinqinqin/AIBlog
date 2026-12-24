import { ReferenceComparisonDialog } from '@/components/common/ReferenceComparisonDialog'
import { ImageViewer } from '@/components/common/ImageViewer'
import { useQueryClient } from '@tanstack/react-query'
import { createFileRoute, Link } from '@tanstack/react-router'
import {
  CircleAlertIcon,
  CopyIcon,
  DicesIcon,
  DownloadIcon,
  IdCardIcon,
  ImagePlusIcon,
  LayoutGridIcon,
  LinkIcon,
  LoaderCircleIcon,
  PersonStandingIcon,
  RotateCcwIcon,
  ShirtIcon,
  SparklesIcon,
  Trash2Icon,
  UserRoundIcon,
  XIcon,
} from 'lucide-react'
import { type ChangeEvent, type DragEvent, useEffect, useMemo, useRef, useState } from 'react'
import { toast } from '@/lib/notifications'
import { charactersQuery, costumesQuery, portraitsQuery, posesQuery } from '@/api/gallery'
import { Field, Section } from '@/components/common/FormSection'
import { GenerationControls } from '@/components/studio/GenerationControls'
import { ComfyConnectionStatus } from '@/components/studio/ComfyConnectionStatus'
import { validateReferenceCombinations, workflowIdentity } from '@/lib/comfyWorkflowParameters'
import { PageHeader } from '@/components/common/PageHeader'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Textarea } from '@/components/ui/textarea'
import {
  fileToDataUrl,
  parseComfyWorkflowNodes,
  stitchRecipeCanvas,
  STYLE_PRESETS,
} from '@/services/aiGenerator'
import { poseImagePath, poseThumbPath, referenceImageUrl, supportsPoseDepth, uploadedReferences } from '@/lib/recipeImages'
import { useStudio } from '@/store/studioStore'
import type { RandomScope, ReferenceSlot } from '@/lib/randomRecipe'
import { selectCostumeView } from '@/lib/costumeSources'
import type {
  GenerationHistoryItem,
} from '@/types/gallery'
import { characterName, characterTitle, costumeName, portraitStyle, portraitTitle, poseName, t, term } from '@/i18n'

export const Route = createFileRoute('/studio')({
  staticData: { title: 'AI 合成台' },
  component: StudioPage,
})


function StudioPage() {
  const {
    hydrated, activeTask, resumeGeneration, stopTracking, abandonTask, recoverPixAiTask,
    recipe,
    apiConfig,
    history,
    setCustomPrompt,
    collectionReturnPoint,
    currentPrompt: prompt,
    previewUrl,
    isGenerating,
    generatingModel,
    generationProgress,
    generationError,
    startGeneration,
    setRecipeMode,
    setCharacter,
    setPortrait,
    setCostume,
    setPose,
    toggleRecipePoseDepth,
    addExtraImage,
    removeExtraImage,
    updateExtraImageName,
    updateApiConfig,
    randomizeRecipe,
    randomizeSlot,
    removeHistoryItem,
    clearHistory,
  } = useStudio()
  const [comparisonResult, setComparisonResult] = useState<GenerationHistoryItem | null>(null)
  const previewResult = history.find((item) => item.imageUrl === previewUrl)
  const qc = useQueryClient()
  const fileInputRef = useRef<HTMLInputElement | null>(null)
  const slotInputRef = useRef<HTMLInputElement | null>(null)
  const uploadSlotRef = useRef<'portrait' | 'costume' | 'pose' | 'character'>('portrait')
  const [uploadingSlot, setUploadingSlot] = useState<string | null>(null)
  const [randomizingSlot, setRandomizingSlot] = useState<ReferenceSlot | 'character' | null>(null)
  const [randomScopes, setRandomScopes] = useState<Record<ReferenceSlot, RandomScope>>({ portrait: 'similar', costume: 'similar', pose: 'similar' })
  const costumeViews = recipe.costume?.views?.filter((view) => view.原图 && view.缩略图) || []
  const [showReferenceErrors, setShowReferenceErrors] = useState(false)
  const referenceErrorsRef = useRef<HTMLDivElement | null>(null)

  const activeProvider = apiConfig.activeProvider
  const providerCfg = apiConfig.providers[activeProvider]
  const activeWorkflowImages = activeProvider === 'comfyui' && recipe.workflowImagesIdentity === workflowIdentity(apiConfig.comfyuiParams.workflowJson) ? Object.values(recipe.workflowImages || {}) : []
  const [recoveryTaskId, setRecoveryTaskId] = useState('')
  const [extraUrlInput, setExtraUrlInput] = useState('')
  const [showUrlInput, setShowUrlInput] = useState(false)
  const [stitchModalUrl, setStitchModalUrl] = useState<string | null>(null)
  const [zoomImageUrl, setZoomImageUrl] = useState<string | null>(null)
  const [isDragging, setIsDragging] = useState(false)

  const parsedComfyNodes = useMemo(
    () => parseComfyWorkflowNodes(apiConfig.comfyuiParams.workflowJson),
    [apiConfig.comfyuiParams.workflowJson]
  )

  const handleSlotUpload = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    const slot = uploadSlotRef.current
    e.target.value = ''
    if (!file) return
    if (!file.type.startsWith('image/')) {
      toast.error(t('请选择图片文件'))
      return
    }
    setUploadingSlot(slot)
    try {
      const url = await fileToDataUrl(file)
      const image = new Image()
      image.src = url
      await image.decode()
      const name = file.name.replace(/\.[^.]+$/, '') || '上传图片'
      const items = uploadedReferences(name, url, image.width, image.height, file.size)
      if (slot === 'character') setCharacter(items.character)
      if (slot === 'portrait') setPortrait(items.portrait)
      if (slot === 'costume') setCostume(items.costume)
      if (slot === 'pose') setPose(items.pose)
    } catch (err) {
      toast.error(err instanceof Error ? err.message : t('图片读取失败'))
    } finally {
      setUploadingSlot(null)
    }
  }

  const isCharacterMode = recipe.mode === 'character'
  const missingReferences = activeProvider === 'comfyui' ? [
    { label: isCharacterMode ? '角色卡' : '人像', node: apiConfig.comfyuiParams.portraitNodeId, image: isCharacterMode ? recipe.character : recipe.portrait },
    { label: '服装', node: apiConfig.comfyuiParams.costumeNodeId, image: recipe.costume },
    { label: '姿势', node: apiConfig.comfyuiParams.poseNodeId, image: recipe.pose },
  ].filter((slot) => slot.node && slot.node !== 'none' && parsedComfyNodes.imageNodes.some((node) => node.id === slot.node && node.emptyValue === undefined) && !slot.image).map((slot) => slot.label) : activeProvider === 'pixai' ? [['人像', recipe.portrait], ['服装', recipe.costume], ['姿势', recipe.pose]].filter(([, image]) => !image).map(([label]) => String(label)) : []

  const extraImages = recipe.extraImages || []
  const hasStitchRefs = Boolean((isCharacterMode ? recipe.character : recipe.portrait) || recipe.costume || recipe.pose || extraImages.length > 0)
  const hasAnyRef = hasStitchRefs || activeWorkflowImages.length > 0

  const processFiles = async (files: File[]) => {
    if (activeProvider === 'pixai') { toast.error(t('PixAI 仅支持三张独立参考图，请使用各槽位的上传按钮')); return }
    const imgFiles = files.filter((f) => f.type.startsWith('image/'))
    if (!imgFiles.length) return
    try {
      for (const file of imgFiles) {
        const dataUrl = await fileToDataUrl(file)
        const baseName = file.name.replace(/\.[^.]+$/, '').slice(0, 16)
        addExtraImage({ name: baseName || '附加图', url: dataUrl })
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : t('图片读取失败'))
    }
  }

  // 支持在合成台直接 Cmd+V / Ctrl+V 粘贴剪贴板图片作为附加参考图
  useEffect(() => {
    const onPaste = (e: ClipboardEvent) => {
      const target = e.target as HTMLElement | null
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA')) return
      const items = Array.from(e.clipboardData?.items || [])
      const files = items
        .filter((it) => it.type.startsWith('image/'))
        .map((it) => it.getAsFile())
        .filter(Boolean) as File[]
      if (files.length > 0) {
        e.preventDefault()
        void processFiles(files)
      }
    }
    window.addEventListener('paste', onPaste)
    return () => window.removeEventListener('paste', onPaste)
  })

  const handleRandomCharacter = async () => {
    setRandomizingSlot('character')
    try {
      const list = await qc.ensureQueryData(charactersQuery)
      const pool = list.filter((c) => c.id !== recipe.character?.id)
      const picked = (pool.length ? pool : list)[Math.floor(Math.random() * (pool.length || list.length))]
      if (picked) {
        setCharacter(picked)
        toast.success(t('已随机切换角色卡：{name}', { name: characterName(picked) }))
      }
    } catch {
      toast.error(t('角色卡库加载失败，请稍后重试'))
    } finally {
      setRandomizingSlot(null)
    }
  }

  const handleRandom = async () => {
    if (isCharacterMode) {
      const [chars, posesRes] = await Promise.all([
        qc.ensureQueryData(charactersQuery),
        qc.ensureQueryData(posesQuery),
      ])
      const charPool = chars.filter((c) => c.id !== recipe.character?.id)
      const pickedChar = (charPool.length ? charPool : chars)[Math.floor(Math.random() * (charPool.length || chars.length))]
      if (pickedChar) setCharacter(pickedChar)
      randomizeRecipe({ poses: posesRes.items })
      return
    }
    const [posesRes, costumes, portraits] = await Promise.all([
      qc.ensureQueryData(posesQuery),
      qc.ensureQueryData(costumesQuery),
      qc.ensureQueryData(portraitsQuery),
    ])
    randomizeRecipe({
      poses: posesRes.items,
      costumes,
      portraits,
    })
  }

  const handleRandomSlot = async (slot: ReferenceSlot) => {
    const expectedId = recipe[slot]?.id ?? null
    setRandomizingSlot(slot)
    try {
      const pools = slot === 'portrait' ? { portraits: await qc.ensureQueryData(portraitsQuery) }
        : slot === 'costume' ? { costumes: await qc.ensureQueryData(costumesQuery) }
        : { poses: (await qc.ensureQueryData(posesQuery)).items }
      randomizeSlot(slot, randomScopes[slot], pools, expectedId)
    } catch {
      toast.error(t('素材库加载失败，请稍后重试'))
    } finally {
      setRandomizingSlot(null)
    }
  }

  const randomControls = (slot: ReferenceSlot, label: string) => <div className="flex basis-full flex-wrap items-center gap-2 border-t pt-2">
    <Select value={randomScopes[slot]} onValueChange={(value) => setRandomScopes((current) => ({ ...current, [slot]: value as RandomScope }))}>
      <SelectTrigger aria-label={t('{label}换样范围', { label: t(label) })} className="min-h-11 w-24"><SelectValue /></SelectTrigger>
      <SelectContent><SelectItem value="similar">{t('同类')}</SelectItem><SelectItem value="all">{t('全部')}</SelectItem></SelectContent>
    </Select>
    <Button type="button" variant="outline" className="min-h-11" disabled={uploadingSlot !== null || randomizingSlot !== null} onClick={() => void handleRandomSlot(slot)} aria-label={t('{label}换一个', { label: t(label) })}>
      {randomizingSlot === slot ? <LoaderCircleIcon className="size-4 animate-spin motion-reduce:animate-none" /> : <DicesIcon className="size-4" />}{t('换一个')}
    </Button>
  </div>

  const handleUploadFiles = async (e: ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || [])
    await processFiles(files)
    e.target.value = ''
  }

  const handleDropFiles = async (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault()
    setIsDragging(false)
    const files = Array.from(e.dataTransfer.files || [])
    await processFiles(files)
  }

  const handleAddUrl = () => {
    const trimmed = extraUrlInput.trim()
    if (!trimmed) return
    if (!/^https?:\/\//i.test(trimmed) && !trimmed.startsWith('data:image/')) {
      toast.error(t('请输入有效的 http(s):// 图片链接'))
      return
    }
    addExtraImage({ name: '外部参考图', url: trimmed })
    setExtraUrlInput('')
    setShowUrlInput(false)
  }

  const handleOpenStitchModal = async () => {
    try {
      const url = await stitchRecipeCanvas(recipe)
      setStitchModalUrl(url)
    } catch (e) {
      toast.error(e instanceof Error ? e.message : t('拼图失败'))
    }
  }

  const handleGenerate = () => {
    if (activeProvider === 'comfyui') {
      const cp = apiConfig.comfyuiParams
      const workflowImages = recipe.workflowImagesIdentity === workflowIdentity(cp.workflowJson) ? recipe.workflowImages || {} : {}
      const selected = [recipe.portrait ? cp.portraitNodeId : '', recipe.costume ? cp.costumeNodeId : '', recipe.pose ? cp.poseNodeId : '', ...Object.keys(workflowImages)].filter((id) => id && id !== 'none')
      const combinationError = validateReferenceCombinations(cp.workflowJson, selected)
      if (combinationError) { toast.error(combinationError); return }
    }
    if (missingReferences.length) {
      setShowReferenceErrors(true)
      requestAnimationFrame(() => referenceErrorsRef.current?.focus())
      return
    }
    void startGeneration(prompt)
  }

  return (
    <>
      <PageHeader title={t('AI 角色合成台')} actions={activeProvider === 'comfyui' ? <ComfyConnectionStatus compact /> : undefined} />

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12 lg:gap-6">
        {/* 左栏：参考图、模型参数与 Prompt */}
        <div
          className="flex min-w-0 flex-col gap-4 lg:col-span-7"
          onDragOver={(e) => {
            e.preventDefault()
            setIsDragging(true)
          }}
          onDragLeave={() => setIsDragging(false)}
          onDrop={handleDropFiles}
        >
          {/* 1. 参考图组合 */}
          <Section
            title={t('1. 参考图组合')}
            className="@lg/section:grid-cols-1"
            actions={
              <div className="flex flex-wrap items-center gap-1.5">
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/*"
                  multiple
                  className="hidden"
                  onChange={handleUploadFiles}
                />
                <Button
                  variant="outline"
                  size="sm"
                  className="h-8 px-2.5 text-xs"
                  onClick={handleRandom}
                >
                  <DicesIcon className="size-3.5" />
                  {t('随机')}
                </Button>
                {hasAnyRef && hasStitchRefs && (
                  <Button
                    variant="ghost"
                    size="sm"
                    className="h-8 px-2.5 text-xs"
                    onClick={handleOpenStitchModal}
                  >
                    <LayoutGridIcon className="size-3.5" />
                    {t('参考拼图')}
                  </Button>
                )}
              </div>
            }
          >

            <input ref={slotInputRef} type="file" accept="image/*" className="hidden" onChange={handleSlotUpload} />

            {/* 模式切换：自由组合 vs 角色卡模式 */}
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div
                role="tablist"
                aria-label={t('参考组合模式')}
                className="inline-flex rounded-xl bg-background p-1 shadow-xs ring-1 ring-border/60"
              >
                <button
                  type="button"
                  role="tab"
                  aria-selected={!isCharacterMode}
                  onClick={() => setRecipeMode('mix')}
                  className={`flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition ${
                    !isCharacterMode
                      ? 'bg-primary text-primary-foreground shadow-xs'
                      : 'text-muted-foreground hover:text-foreground'
                  }`}
                >
                  <UserRoundIcon className="size-3.5" />
                  {t('自由组合（人像+服装+姿势）')}
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={isCharacterMode}
                  onClick={() => setRecipeMode('character')}
                  className={`flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition ${
                    isCharacterMode
                      ? 'bg-primary text-primary-foreground shadow-xs'
                      : 'text-muted-foreground hover:text-foreground'
                  }`}
                >
                  <IdCardIcon className="size-3.5" />
                  {t('角色卡模式（角色卡+姿势）')}
                </button>
              </div>
              {isCharacterMode && recipe.costume && (
                <div className="flex items-center gap-1.5 rounded-lg bg-background px-2.5 py-1 text-[11px] text-muted-foreground ring-1 ring-border/60">
                  <ShirtIcon className="size-3 text-primary" />
                  <span className="max-w-[140px] truncate">{t('叠加换装：{name}', { name: costumeName(recipe.costume) })}</span>
                  <button
                    type="button"
                    aria-label={t('取消叠加换装')}
                    onClick={() => setCostume(null)}
                    className="rounded-full p-0.5 hover:bg-muted hover:text-foreground"
                  >
                    <XIcon className="size-3" />
                  </button>
                </div>
              )}
            </div>

            {showReferenceErrors && missingReferences.length > 0 && (
              <div id="reference-errors" ref={referenceErrorsRef} role="alert" tabIndex={-1} className="rounded-lg border border-destructive/50 bg-destructive/5 p-3 text-sm text-destructive focus-visible:outline-2">
                {t('请先选择或上传：{list}。这些槽位已绑定工作流节点。', { list: missingReferences.map((label) => t(label)).join(t('、')) })}
              </div>
            )}
            {/* 核心图库槽位 */}
            <div className="grid min-w-0 grid-cols-1 gap-2 @min-[42rem]/section:grid-cols-3">
              {isCharacterMode ? (
                /* 角色卡主槽（占 2 列，3:2 横版展示） */
                <div className={`relative flex min-w-0 flex-col justify-between gap-2.5 rounded-xl bg-background p-2.5 @min-[42rem]/section:col-span-2 ${showReferenceErrors && missingReferences.includes('角色卡') ? 'ring-1 ring-destructive' : ''}`}>
                  {recipe.character ? (
                    <div className="flex min-w-0 items-start gap-3">
                      <button
                        type="button"
                        aria-label={t('放大角色设定卡')}
                        className="shrink-0 cursor-zoom-in overflow-hidden rounded-lg transition-opacity hover:opacity-80 focus-visible:outline-2 focus-visible:outline-ring"
                        onClick={() => {
                          const item = recipe.character
                          if (item) setZoomImageUrl(referenceImageUrl(item.原图 || item.缩略图))
                        }}
                      >
                        <img
                          src={referenceImageUrl(recipe.character.缩略图)}
                          alt={characterName(recipe.character)}
                          className="h-20 w-30 shrink-0 rounded-lg object-cover"
                        />
                      </button>
                      <div className="flex min-w-0 flex-1 flex-col gap-1">
                        <div className="flex items-center justify-between gap-1">
                          <div className="flex items-center gap-1.5">
                            <span className="text-[11px] text-muted-foreground">{t('角色设定卡')}</span>
                            {recipe.character.分类 && (
                              <Badge variant="secondary" className="h-4 px-1.5 text-[10px] font-normal">
                                {term(recipe.character.分类)}
                              </Badge>
                            )}
                          </div>
                          <button
                            type="button"
                            aria-label={t('清除角色设定卡')}
                            onClick={() => setCharacter(null)}
                            className="-mr-0.5 -mt-0.5 flex size-5 shrink-0 items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-muted hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring"
                          >
                            <XIcon className="size-3.5" />
                          </button>
                        </div>
                        <div className="truncate text-sm font-semibold">{characterName(recipe.character)}</div>
                        <div className="line-clamp-2 text-xs text-muted-foreground">{characterTitle(recipe.character)}</div>
                      </div>
                    </div>
                  ) : (
                    <div className="flex min-h-20 items-center gap-2">
                      <Link
                        to="/characters"
                        className="flex min-h-14 min-w-0 flex-1 items-center gap-2.5 rounded-lg px-1 text-muted-foreground hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring"
                      >
                        <div className="flex h-12 w-16 shrink-0 items-center justify-center rounded-lg bg-muted">
                          <IdCardIcon className="size-5" />
                        </div>
                        <div className="min-w-0">
                          <div className="text-xs font-medium text-foreground">{t('+ 选原创角色卡（1,000 张）')}</div>
                          <div className="truncate text-[11px] text-muted-foreground">{t('自带三视图与全套服装拆解，多姿势一致性更高')}</div>
                        </div>
                      </Link>
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        aria-label={t('上传自定义角色卡')}
                        aria-busy={uploadingSlot === 'character'}
                        disabled={uploadingSlot !== null || randomizingSlot !== null}
                        className="h-12 shrink-0 border-l px-2.5 text-xs"
                        onClick={() => {
                          uploadSlotRef.current = 'character'
                          slotInputRef.current?.click()
                        }}
                      >
                        {uploadingSlot === 'character' ? <LoaderCircleIcon className="size-3.5 animate-spin motion-reduce:animate-none" /> : <ImagePlusIcon className="size-3.5" />}
                        {uploadingSlot === 'character' ? t('处理中') : t('上传')}
                      </Button>
                    </div>
                  )}
                  <div className="flex flex-wrap items-center gap-2 border-t pt-2">
                    <Button type="button" variant="outline" size="sm" className="min-h-9 text-xs" asChild>
                      <Link to="/characters">
                        <IdCardIcon className="size-3.5" />
                        {recipe.character ? t('更换角色卡') : t('浏览角色卡库')}
                      </Link>
                    </Button>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      className="min-h-9 text-xs"
                      disabled={uploadingSlot !== null || randomizingSlot !== null}
                      onClick={() => void handleRandomCharacter()}
                    >
                      {randomizingSlot === 'character' ? <LoaderCircleIcon className="size-3.5 animate-spin motion-reduce:animate-none" /> : <DicesIcon className="size-3.5" />}
                      {t('随机换一张')}
                    </Button>
                    {!recipe.costume && (
                      <Button type="button" variant="ghost" size="sm" className="ml-auto min-h-9 text-xs text-muted-foreground" asChild>
                        <Link to="/costumes">
                          <ShirtIcon className="size-3.5" />
                          {t('+ 可选换装')}
                        </Link>
                      </Button>
                    )}
                  </div>
                </div>
              ) : (
                <>
              {/* 人像槽 */}
              <div className={`relative flex min-w-0 flex-wrap items-start gap-2.5 rounded-xl bg-background p-2.5 ${showReferenceErrors && missingReferences.includes('人像') ? 'ring-1 ring-destructive' : ''}`}>
                {recipe.portrait ? (
                  <>
                    <button type="button" aria-label={t('放大人像参考图')} className="shrink-0 cursor-zoom-in overflow-hidden rounded-lg transition-opacity hover:opacity-80 focus-visible:outline-2 focus-visible:outline-ring" onClick={() => {
                      const item = recipe.portrait
                      if (item) setZoomImageUrl(referenceImageUrl(item.原图 || item.缩略图))
                    }}>
                      <img
                        src={referenceImageUrl(recipe.portrait.缩略图)}
                        alt={portraitTitle(recipe.portrait)}
                        className="h-12 w-10 shrink-0 rounded-lg object-cover"
                      />
                    </button>
                    <div className="flex min-h-12 min-w-0 flex-1 flex-col justify-between gap-1">
                      <div className="flex items-center justify-between gap-1">
                        <span className="shrink-0 text-[11px] text-muted-foreground">{t('人像')}</span>
                        <button
                          type="button"
                          aria-label={t('清除人像参考图')}
                          onClick={() => setPortrait(null)}
                          className="-mr-0.5 -mt-0.5 flex size-5 shrink-0 items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-muted hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring"
                        >
                          <XIcon className="size-3.5" />
                        </button>
                      </div>
                      <div className="line-clamp-2 text-xs font-medium leading-snug" title={portraitStyle(recipe.portrait)}>
                        {portraitStyle(recipe.portrait)}
                      </div>
                    </div>
                  </>
                ) : (
                  <>
                    <Link
                      to="/portraits"
                      className="flex min-h-12 min-w-0 flex-1 items-center gap-2 rounded-lg text-muted-foreground hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring"
                    >
                      <div className="flex h-10 w-8 shrink-0 items-center justify-center rounded-lg bg-muted">
                        <UserRoundIcon className="size-4" />
                      </div>
                      <span className="truncate text-xs">{t('+ 选人像')}</span>
                    </Link>
                    <Button type="button" variant="ghost" size="sm" aria-label={t('上传人像参考图')} aria-describedby={showReferenceErrors && missingReferences.includes('人像') ? 'reference-errors' : undefined} aria-busy={uploadingSlot === 'portrait'} disabled={uploadingSlot !== null || randomizingSlot !== null} className="h-12 shrink-0 border-l px-2 text-xs" onClick={() => { uploadSlotRef.current = 'portrait'; slotInputRef.current?.click() }}>
                      {uploadingSlot === 'portrait' ? <LoaderCircleIcon className="size-3.5 animate-spin motion-reduce:animate-none" /> : <ImagePlusIcon className="size-3.5" />}
                      {uploadingSlot === 'portrait' ? t('处理中') : t('上传')}
                    </Button>
                  </>
                )}
                {randomControls('portrait', '人像')}
              </div>

              {/* 服装槽 */}
              <div className={`relative flex min-w-0 flex-wrap items-start gap-2.5 rounded-xl bg-background p-2.5 ${showReferenceErrors && missingReferences.includes('服装') ? 'ring-1 ring-destructive' : ''}`}>
                {recipe.costume ? (
                  <>
                    <button type="button" aria-label={t('放大服装参考图')} className="shrink-0 cursor-zoom-in overflow-hidden rounded-lg transition-opacity hover:opacity-80 focus-visible:outline-2 focus-visible:outline-ring" onClick={() => {
                      const item = recipe.costume
                      if (item) setZoomImageUrl(referenceImageUrl(item.预览图 || item.原图 || item.缩略图))
                    }}>
                      <img
                        src={referenceImageUrl(recipe.costume.缩略图)}
                        alt={costumeName(recipe.costume)}
                        className="h-12 w-10 shrink-0 rounded-lg object-cover"
                      />
                    </button>
                    <div className="flex min-h-12 min-w-0 flex-1 flex-col justify-between gap-1">
                      <div className="flex items-center justify-between gap-1">
                        <span className="shrink-0 text-[11px] text-muted-foreground">{t('服装')}</span>
                        <button
                          type="button"
                          aria-label={t('清除服装参考图')}
                          onClick={() => setCostume(null)}
                          className="-mr-0.5 -mt-0.5 flex size-5 shrink-0 items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-muted hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring"
                        >
                          <XIcon className="size-3.5" />
                        </button>
                      </div>
                      <div className="line-clamp-2 text-xs font-medium leading-snug" title={costumeName(recipe.costume)}>
                        {costumeName(recipe.costume)}
                      </div>
                      {costumeViews.length > 0 && <Select
                        value={costumeViews.find((view) => view.id === recipe.costume?.selectedView)?.id || costumeViews.find((view) => view.id === 'front')?.id || costumeViews[0].id}
                        disabled={uploadingSlot !== null || randomizingSlot !== null}
                        onValueChange={(value) => {
                          if (recipe.costume && uploadingSlot === null && randomizingSlot === null) setCostume(selectCostumeView(recipe.costume, value))
                        }}
                      >
                        <SelectTrigger aria-label={t('已选服装视角')} className="h-8 w-full text-xs"><SelectValue /></SelectTrigger>
                        <SelectContent>{costumeViews.map((view) => <SelectItem key={view.id} value={view.id}>{term(view.label)}</SelectItem>)}</SelectContent>
                      </Select>}
                    </div>
                  </>
                ) : (
                  <>
                    <Link
                      to="/costumes"
                      className="flex min-h-12 min-w-0 flex-1 items-center gap-2 rounded-lg text-muted-foreground hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring"
                    >
                      <div className="flex h-10 w-8 shrink-0 items-center justify-center rounded-lg bg-muted">
                        <ShirtIcon className="size-4" />
                      </div>
                      <span className="truncate text-xs">{t('+ 选服装')}</span>
                    </Link>
                    <Button type="button" variant="ghost" size="sm" aria-label={t('上传服装参考图')} aria-describedby={showReferenceErrors && missingReferences.includes('服装') ? 'reference-errors' : undefined} aria-busy={uploadingSlot === 'costume'} disabled={uploadingSlot !== null || randomizingSlot !== null} className="h-12 shrink-0 border-l px-2 text-xs" onClick={() => { uploadSlotRef.current = 'costume'; slotInputRef.current?.click() }}>
                      {uploadingSlot === 'costume' ? <LoaderCircleIcon className="size-3.5 animate-spin motion-reduce:animate-none" /> : <ImagePlusIcon className="size-3.5" />}
                      {uploadingSlot === 'costume' ? t('处理中') : t('上传')}
                    </Button>
                  </>
                )}
                {randomControls('costume', '服装')}
              </div>
                </>
              )}

              {/* 姿势槽 */}
              <div className={`relative flex min-w-0 flex-wrap items-start gap-2.5 rounded-xl bg-background p-2.5 ${showReferenceErrors && missingReferences.includes('姿势') ? 'ring-1 ring-destructive' : ''}`}>
                {recipe.pose ? (
                  <>
                    <button type="button" aria-label={t('放大姿势参考图')} className="shrink-0 cursor-zoom-in overflow-hidden rounded-lg transition-opacity hover:opacity-80 focus-visible:outline-2 focus-visible:outline-ring" onClick={() => {
                      const item = recipe.pose
                      if (item) setZoomImageUrl(referenceImageUrl(poseImagePath(item)))
                    }}>
                      <img
                        src={referenceImageUrl(poseThumbPath(recipe.pose))}
                        alt={poseName(recipe.pose)}
                        className="h-12 w-10 shrink-0 rounded-lg object-cover"
                      />
                    </button>
                    <div className="flex min-h-12 min-w-0 flex-1 flex-col justify-between gap-1">
                      <div className="flex items-center justify-between gap-1">
                        <div className="flex min-w-0 flex-wrap items-center gap-1.5">
                          <span className="shrink-0 text-[11px] text-muted-foreground">{t('姿势')}</span>
                          {supportsPoseDepth(recipe.pose) && (
                            <div
                              role="group"
                              aria-label={t('切换素体白模或深度图')}
                              className="inline-flex shrink-0 items-center rounded-md border border-border/70 bg-muted/70 p-0.5 text-[10px] leading-none"
                            >
                              <button
                                type="button"
                                onClick={() => {
                                  if (recipe.pose?.useDepth) toggleRecipePoseDepth()
                                }}
                                className={`rounded px-1.5 py-0.5 font-medium transition ${
                                  !recipe.pose.useDepth
                                    ? 'bg-background text-foreground shadow-xs'
                                    : 'text-muted-foreground hover:text-foreground'
                                }`}
                              >
                                {t('白模')}
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  if (!recipe.pose?.useDepth) toggleRecipePoseDepth()
                                }}
                                className={`rounded px-1.5 py-0.5 font-medium transition ${
                                  recipe.pose.useDepth
                                    ? 'bg-primary text-primary-foreground shadow-xs'
                                    : 'text-muted-foreground hover:text-foreground'
                                }`}
                              >
                                {t('深度')}
                              </button>
                            </div>
                          )}
                        </div>
                        <button
                          type="button"
                          aria-label={t('清除姿势参考图')}
                          onClick={() => setPose(null)}
                          className="-mr-0.5 -mt-0.5 flex size-5 shrink-0 items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-muted hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring"
                        >
                          <XIcon className="size-3.5" />
                        </button>
                      </div>
                      <div
                        className="line-clamp-2 text-xs font-medium leading-snug"
                        title={recipe.pose.角度 ? `${poseName(recipe.pose)} · ${term(recipe.pose.角度)}` : poseName(recipe.pose)}
                      >
                        {recipe.pose.角度 ? `${poseName(recipe.pose)} · ${term(recipe.pose.角度)}` : poseName(recipe.pose)}
                      </div>
                    </div>
                  </>
                ) : (
                  <>
                    <Link
                      to="/poses"
                      className="flex min-h-12 min-w-0 flex-1 items-center gap-2 rounded-lg text-muted-foreground hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring"
                    >
                      <div className="flex h-10 w-8 shrink-0 items-center justify-center rounded-lg bg-muted">
                        <PersonStandingIcon className="size-4" />
                      </div>
                      <span className="truncate text-xs">{t('+ 选姿势')}</span>
                    </Link>
                    <Button type="button" variant="ghost" size="sm" aria-label={t('上传姿势参考图')} aria-describedby={showReferenceErrors && missingReferences.includes('姿势') ? 'reference-errors' : undefined} aria-busy={uploadingSlot === 'pose'} disabled={uploadingSlot !== null || randomizingSlot !== null} className="h-12 shrink-0 border-l px-2 text-xs" onClick={() => { uploadSlotRef.current = 'pose'; slotInputRef.current?.click() }}>
                      {uploadingSlot === 'pose' ? <LoaderCircleIcon className="size-3.5 animate-spin motion-reduce:animate-none" /> : <ImagePlusIcon className="size-3.5" />}
                      {uploadingSlot === 'pose' ? t('处理中') : t('上传')}
                    </Button>
                  </>
                )}
                {randomControls('pose', '姿势')}
              </div>
            </div>

            {/* 附加参考图列表 + 可视化拖拽/粘贴上传框 */}
            <div className="space-y-2 pt-1">
              {extraImages.length > 0 && (
                <div className="grid min-w-0 grid-cols-1 gap-2 @min-[42rem]/section:grid-cols-3">
                  {extraImages.map((img, idx) => (
                    <div
                      key={img.id}
                      className="flex items-center gap-2 rounded-xl border border-border/60 bg-background p-1.5"
                    >
                      <img
                        src={img.url}
                        alt={img.name}
                        className="h-11 w-9 shrink-0 rounded-lg object-cover"
                      />
                      <div className="min-w-0 flex-1">
                        <div className="text-[10px] text-muted-foreground">{t('附图 #')}{idx + 1}</div>
                        <input
                          type="text"
                          value={img.name}
                          onChange={(e) => updateExtraImageName(img.id, e.target.value)}
                          placeholder={t('备注(如:配饰/背景)')}
                          className="w-full truncate bg-transparent text-xs font-medium outline-none focus:underline"
                        />
                      </div>
                      <button
                        type="button"
                        onClick={() => removeExtraImage(img.id)}
                        className="rounded-full p-1 text-muted-foreground hover:bg-muted hover:text-foreground"
                      >
                        <XIcon className="size-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
              )}

              {activeProvider === 'pixai' && <p className="text-xs text-muted-foreground">{t('PixAI 需要人像、服装、姿势各一张，按此顺序上传，不发送拼图。')}{extraImages.length > 0 ? t('请先移除上方附加图后生成。') : t('附加图已禁用，请使用各槽位的上传按钮。')}</p>}
              {/* 显式虚线上传/拖拽/粘贴提示区 */}
              {activeProvider !== 'pixai' && <>
              <div
                onClick={() => fileInputRef.current?.click()}
                className={`flex cursor-pointer flex-col items-center justify-center gap-1 rounded-xl border border-dashed px-3 py-2.5 text-center transition sm:flex-row sm:justify-between ${
                  isDragging
                    ? 'border-primary bg-primary/8 text-primary'
                    : 'border-border bg-background/60 text-muted-foreground hover:border-primary/50 hover:bg-background hover:text-foreground'
                }`}
              >
                <div className="flex items-center gap-2 text-xs">
                  <ImagePlusIcon className="size-4 shrink-0" />
                  <span>
                    {isDragging
                      ? t('松开鼠标添加附加参考图')
                      : t('添加附加参考图：点击上传、拖拽图片至此，或直接按 Ctrl+V / ⌘V 粘贴')}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation()
                    setShowUrlInput((s) => !s)
                  }}
                  className="inline-flex shrink-0 items-center gap-1 rounded-md px-2 py-0.5 text-[11px] font-medium text-primary hover:bg-primary/10"
                >
                  <LinkIcon className="size-3" />
                  {t('输入图片 URL')}
                </button>
              </div>

              {showUrlInput && (
                <div className="flex items-center gap-2">
                  <Input
                    value={extraUrlInput}
                    onChange={(e) => setExtraUrlInput(e.target.value)}
                    placeholder={t('粘贴 https://... 图片地址')}
                    className="bg-background text-xs"
                    onKeyDown={(e) => e.key === 'Enter' && handleAddUrl()}
                  />
                  <Button size="sm" onClick={handleAddUrl}>
                    {t('添加')}
                  </Button>
                </div>
              )}
              </>}
            </div>
          </Section>

          <Section title={t('2. 模型与参数')} desc="火山方舟 Agent Plan · Seedream 5.5 · 2K，每次请求生成单张。">
            {!providerCfg.apiKey.trim() && <p className="col-span-full rounded-xl border bg-background p-3 text-sm">首次使用？先<Link to="/settings" className="mx-1 font-medium underline">配置浏览器密钥</Link>，再选择参考图。</p>}
            <Field label={t('画风预设')}>
              <Select
                value={apiConfig.stylePreset}
                onValueChange={(v) => updateApiConfig({ stylePreset: v })}
              >
                <SelectTrigger className="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {Object.entries(STYLE_PRESETS).map(([key, info]) => (
                    <SelectItem key={key} value={key}>
                      {t(info.label)}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </Field>

          </Section>

          {/* 3. 提示词与生成按钮 */}
          <div id="studio-prompt" className="scroll-mt-20">
            <Section
              title={t('3. 提示词 (Prompt)')}
              desc="可直接编辑整段提示词。「加入关键词」会替换当前草稿：有参考图的槽位使用预设，空槽位保留卡片原文，画风仍用当前预设。"
              className="@lg/section:grid-cols-1"
              actions={
                <div className="flex items-center gap-1.5">
                  <Link to="/collection" className="mr-1 rounded-md border bg-background px-2.5 py-1.5 text-xs font-medium hover:bg-muted focus-visible:outline-2 focus-visible:outline-primary">{collectionReturnPoint ? '← 返回刚才的卡片' : '提示词库'}</Link>
                  <Button variant="ghost" size="sm" onClick={() => setCustomPrompt(null)}>
                    <RotateCcwIcon className="size-3.5" />
                    {t('重置')}
                  </Button>
                  <Button variant="outline" size="sm" onClick={async () => {
                    try { await navigator.clipboard.writeText(prompt); toast.success(t('已复制')) }
                    catch { toast.error('无法访问剪贴板，可在文本框内手动复制。') }
                  }}>
                    <CopyIcon className="size-3.5" />
                    {t('复制')}
                  </Button>
                </div>
              }
            >
              <Textarea
                aria-label="合成提示词"
                value={prompt}
                onChange={e => setCustomPrompt(e.target.value)}
                rows={10}
                className="bg-background font-mono text-xs leading-relaxed"
              />
            </Section>
          </div>

          {/* 吸底悬浮生成操作栏：无论滚动到哪一步都能一键点击生成 */}
          <div className="sticky bottom-[max(0.75rem,env(safe-area-inset-bottom))] z-20 rounded-2xl border border-border/80 bg-card/95 p-3 shadow-lg backdrop-blur-md">
            <GenerationControls
              onGenerate={handleGenerate}
              disabled={!hydrated || !!activeTask || isGenerating || uploadingSlot !== null}
            />
          </div>
        </div>

        {/* 右栏：专注展示 AI 生成结果与生成状态（桌面端吸顶跟随） */}
        <div className="min-w-0 space-y-4 lg:sticky lg:top-16 lg:col-span-5 lg:self-start">
          <Section
            title={t('生成结果')}
            className="@lg/section:grid-cols-1"
            actions={
              previewUrl && !isGenerating ? (
                <Button variant="outline" size="sm" asChild>
                  <a href={previewUrl} download="image.png">
                    <DownloadIcon className="size-3.5" />
                    {t('下载图片')}
                  </a>
                </Button>
              ) : null
            }
          >
            {previewResult && !isGenerating && <Button className="min-h-11" variant="outline" onClick={() => setComparisonResult(previewResult)}>{t('对比参考')}</Button>}
            <div className="relative flex min-h-[340px] items-center justify-center overflow-hidden rounded-2xl bg-background p-4 sm:min-h-[460px]">
              {isGenerating ? (
                <div className="flex flex-col items-center gap-3 text-center">
                  <div className="flex size-12 items-center justify-center rounded-2xl bg-primary/10 text-primary">
                    <LoaderCircleIcon className="size-6 animate-spin" />
                  </div>
                  <div className="space-y-1">
                    <div className="text-sm font-semibold">{t('正在生成角色图…')}</div>
                    {generatingModel && (
                      <Badge variant="secondary" className="font-mono text-[11px]">
                        {generatingModel}
                      </Badge>
                    )}
                    {generationProgress && (
                      <div className="w-56 max-w-full space-y-1.5 pt-1">
                        <div className="text-xs text-foreground/80">{t(generationProgress.message)}</div>
                        {generationProgress.connection && <p className="text-xs text-muted-foreground">{t('连接：')}{t({connecting: 'WebSocket 连接中', connected: 'WebSocket 已连接', reconnecting: 'WebSocket 重连中，HTTP 保底跟踪', degraded: 'WebSocket 暂不可用，HTTP 保底跟踪'}[generationProgress.connection])}</p>}
                        {generationProgress.percent !== undefined && (
                          <div className="h-1.5 overflow-hidden rounded-full bg-muted">
                            <div
                              className="h-full rounded-full bg-primary transition-all"
                              style={{ width: `${generationProgress.percent}%` }}
                            />
                          </div>
                        )}
                      </div>
                    )}
                    <p className="pt-1 text-xs text-muted-foreground">
                      {t('切换页面不会中断当前任务')}
                    </p>
                  </div>
                </div>
              ) : generationError ? (
                <div className="flex max-w-md flex-col items-center gap-2 text-center">
                  <CircleAlertIcon className="size-7 text-destructive" />
                  <div className="text-sm font-semibold text-destructive">{t('生成失败')}</div>
                  <p className="whitespace-pre-wrap break-all text-left text-xs leading-relaxed text-muted-foreground">
                    {t(generationError)}
                  </p>
                  {previewUrl && (
                    <Button variant="ghost" size="sm" onClick={() => setZoomImageUrl(previewUrl)}>
                      {t('查看上一张结果')}
                    </Button>
                  )}
                </div>
              ) : previewUrl ? (
                <button type="button" aria-label={t('放大生成结果')} onClick={() => setZoomImageUrl(previewUrl)} className="cursor-zoom-in rounded-xl focus-visible:outline-2 focus-visible:outline-ring"><img src={previewUrl} alt={t('生成结果')} className="max-h-[480px] w-auto rounded-xl object-contain transition hover:opacity-95" /></button>
              ) : (
                <div className="flex flex-col items-center gap-2 text-center text-muted-foreground">
                  <SparklesIcon className="size-7 opacity-35" />
                  <span className="text-xs">{t('点击「生成角色图」后在此处展示生成结果')}</span>
                </div>
              )}
            </div>
          </Section>
          {activeTask && <Section title={t('待确认任务')} className="@lg/section:grid-cols-1">
            <p className="break-all text-xs">{activeTask.task ? t('任务 {id}：刷新后查询原任务，不重复提交。', { id: activeTask.task.provider === 'pixai' ? activeTask.task.taskId : activeTask.task.promptId }) : t('提交结果未知或提交前被中断，请核对后端队列；不会自动重试提交。')}</p>
            {!activeTask.task && activeTask.provider === 'pixai' && <div className="flex flex-wrap gap-2">
              <Input aria-label={t('PixAI 任务编号')} placeholder={t('已确认的 PixAI 任务编号')} value={recoveryTaskId} onChange={(e) => setRecoveryTaskId(e.target.value)} />
              <Button disabled={isGenerating || !recoveryTaskId.trim()} onClick={() => void recoverPixAiTask(recoveryTaskId)}>{t('按编号恢复（只查询）')}</Button>
            </div>}
            <div className="flex flex-wrap gap-2">
              <Button disabled={isGenerating || !activeTask.task} onClick={() => void resumeGeneration()}>{t('恢复跟踪')}</Button>
              <Button variant="outline" disabled={!isGenerating} onClick={() => void stopTracking()}>{t('暂停跟踪（保留记录）')}</Button>
              <Button variant="outline" disabled={isGenerating} onClick={() => void abandonTask()}>{t('放弃记录（不取消服务器任务）')}</Button>
            </div>
          </Section>}
        </div>
      </div>

      <Button asChild variant="outline">
        <Link to="/turntable">{previewUrl && !isGenerating ? '用当前图片生成多视图与旋转视频' : '打开多视图与旋转视频'} · 本地 ComfyUI</Link>
      </Button>
      {/* 生成历史记录 */}
      {history.length > 0 && (
        <Section
          title={t('生成记录 ({n})', { n: history.length })}
          className="grid-cols-2 @lg/section:grid-cols-3 @3xl/section:grid-cols-4"
          actions={
            <Button variant="ghost" size="sm" onClick={clearHistory}>
              <Trash2Icon className="size-3.5" />
              {t('清空')}
            </Button>
          }
        >
          {history.map((h) => (
            <div
              key={h.id}
              className="group flex flex-col justify-between overflow-hidden rounded-2xl bg-background p-2"
            >
              <div className="relative aspect-3/4 overflow-hidden rounded-xl bg-muted">
                <button type="button" aria-label={t('查看生成记录：{name}', { name: h.recipeSummary })} onClick={() => setZoomImageUrl(h.imageUrl)} className="block h-full w-full cursor-zoom-in focus-visible:outline-2 focus-visible:outline-ring">
                <img
                  src={h.imageUrl}
                  alt={h.recipeSummary}
                  className="h-full w-full object-cover transition group-hover:scale-105"
                />
                <span className="absolute bottom-1.5 left-1.5 max-w-[calc(100%-12px)] truncate rounded-md bg-black/70 px-1.5 py-0.5 font-mono text-[10px] text-white">
                  {h.model}
                </span>
                </button>
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation()
                    removeHistoryItem(h.id)
                  }}
                  title={t('删除此记录')}
                  className="absolute top-1.5 right-1.5 rounded-full bg-black/65 p-1 text-white opacity-85 transition hover:bg-destructive hover:opacity-100"
                >
                  <XIcon className="size-3" />
                </button>
              </div>

              <div className="mt-2 space-y-1.5 px-0.5">
                <div className="truncate text-xs font-medium">{h.recipeSummary}</div>
                <Button variant="outline" className="min-h-11 w-full" onClick={() => setComparisonResult(h)}>{t('对比参考')}</Button>
                <div className="grid grid-cols-2 gap-1.5">
                  <button
                    type="button"
                    onClick={() => {
                      setCustomPrompt(h.prompt)
                      toast.success(t('已恢复该图提示词'))
                    }}
                    className="flex h-7 items-center justify-center rounded-lg bg-muted text-[11px] font-medium whitespace-nowrap text-foreground transition hover:bg-muted/70"
                  >
                    {t('复用词')}
                  </button>
                  <a
                    href={h.imageUrl}
                    download={`character-${h.id}.png`}
                    className="flex h-7 items-center justify-center rounded-lg bg-primary/10 text-[11px] font-medium whitespace-nowrap text-primary transition hover:bg-primary/20"
                  >
                    {t('下载')}
                  </a>
                </div>
              </div>
            </div>
          ))}
        </Section>
      )}

      <ReferenceComparisonDialog result={comparisonResult} open={comparisonResult !== null} onOpenChange={(open) => !open && setComparisonResult(null)} />
      {/* 生成结果全屏放大灯箱 */}
      <ImageViewer imageUrl={zoomImageUrl || ''} open={Boolean(zoomImageUrl)} onOpenChange={(open) => !open && setZoomImageUrl(null)} />

      {/* 参考拼图独立弹窗（不占用主画布） */}
      <Dialog open={Boolean(stitchModalUrl)} onOpenChange={(o) => !o && setStitchModalUrl(null)}>
        <DialogContent className="max-h-[90dvh] w-[95vw] max-w-3xl overflow-y-auto p-4 sm:max-w-3xl">
          <DialogHeader className="flex flex-row flex-wrap items-center justify-between gap-3 pr-8">
            <DialogTitle className="text-base">{t('参考图拼合卡片')}</DialogTitle>
            {stitchModalUrl && (
              <Button size="sm" variant="outline" asChild>
                <a href={stitchModalUrl} download="reference-sheet.jpg">
                  <DownloadIcon className="size-3.5" />
                  {t('下载拼图')}
                </a>
              </Button>
            )}
          </DialogHeader>
          {stitchModalUrl && (
            <div className="mt-2 flex items-center justify-center overflow-hidden rounded-xl bg-muted p-2">
              <img
                src={stitchModalUrl}
                alt={t('参考拼图')}
                className="max-h-[70dvh] w-auto rounded-lg object-contain"
              />
            </div>
          )}
        </DialogContent>
      </Dialog>

    </>
  )
}
