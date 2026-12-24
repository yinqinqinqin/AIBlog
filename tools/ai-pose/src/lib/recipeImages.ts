import hostedImages from './hostedImages.json'
import type { CharacterCardItem, CostumeItem, PortraitItem, PoseItem, RecipeState } from '../types/gallery'

export function referenceImageUrl(src: string): string {
  if (/^(data:|blob:)/i.test(src)) return src
  const openPoseSource = 'https://hongye007.github.io/open-pose-costume/custom/'
  if (src.startsWith(openPoseSource)) {
    const key = (hostedImages as Record<string, string>)[`img/open-pose-custom/${src.slice(openPoseSource.length)}`]
    return key ? 'https://oss.an-hao.top/' + key : src
  }
  if (/^https?:\/\//i.test(src)) return src
  const path = src.replace(/^\/+/, '')
  const key = (hostedImages as Record<string, string>)[path]
  if (key) return 'https://oss.an-hao.top/' + key
  return 'https://raw.githubusercontent.com/anhao/ai-pose-gallery-zh/70ca565a4dde298357eec65dbe691572b16d292d/' + path
}

export function supportsPoseDepth(pose: PoseItem): boolean {
  if (pose.source === 'upload') return false
  return Boolean(pose.深度图 || /^\/?img\//.test(pose.原图 || pose.缩略图))
}

export function poseThumbPath(pose: PoseItem, useDepth = Boolean(pose.useDepth)): string {
  if (useDepth && pose.深度图) return pose.深度图.缩略图
  const raw = pose.缩略图
  if (pose.source === 'upload' || !useDepth || /^(data:|blob:|https?:\/\/)/i.test(raw)) return raw
  const clean = raw.replace(/^\/+/, '')
  if (clean.startsWith('thumbs/depth/')) return raw
  if (clean.startsWith('thumbs/')) {
    return `thumbs/depth/${clean.slice('thumbs/'.length).replace(/\.(jpe?g|png)$/i, '.webp')}`
  }
  return raw
}

export function poseImagePath(pose: PoseItem, useDepth = Boolean(pose.useDepth)): string {
  if (useDepth && pose.深度图) return pose.深度图.原图
  const raw = pose.原图 || pose.缩略图
  if (pose.source === 'upload' || !useDepth || /^(data:|blob:|https?:\/\/)/i.test(raw)) return raw
  const clean = raw.replace(/^\/+/, '')
  if (clean.startsWith('img/depth/')) return raw
  if (clean.startsWith('img/')) {
    return `img/depth/${clean.slice('img/'.length).replace(/\.(png|jpe?g)$/i, '.webp')}`
  }
  return raw
}

export function uploadedReferences(name: string, url: string, width: number, height: number, bytes: number) {
  const base = { id: crypto.randomUUID(), source: 'upload' as const, 原图: url, 缩略图: url, 检索: name }
  const portrait: PortraitItem = {
    ...base, 分区: '上传', 发长: '', 发型名称: name, 标题: name,
    宽: width, 高: height, 字节数: bytes, 精选: false, 热门: false,
  }
  const costume: CostumeItem = {
    ...base, 分类: '上传', 服装名称: name, 标签: [], 关键词: '', 预览图: url,
  }
  const pose: PoseItem = {
    ...base, 体系: '上传', 姿势编号: '', 分类: '上传', 姿势名称: name, 角度: '',
  }
  const character: CharacterCardItem = {
    ...base, 姓名: name, 性别: '', 年龄: '', 身高: '', 画风: '自定义', 分类: '上传',
    发型: '', 标题: name, 标签: [], 穿搭摘要: '', 色卡: [], 宽: width, 高: height, 字节数: bytes,
  }
  return { portrait, costume, pose, character }
}

export function recipeBackup(recipe: RecipeState): RecipeState {
  return {
    mode: recipe.mode,
    character: recipe.character?.source === 'upload' ? null : (recipe.character ?? null),
    portrait: recipe.portrait?.source === 'upload' ? null : recipe.portrait,
    costume: recipe.costume?.source === 'upload' ? null : recipe.costume,
    pose: recipe.pose?.source === 'upload' ? null : recipe.pose,
    extraImages: [],
    workflowImages: {},
  }
}
