import { describe, expect, it } from 'vitest'
import { costumesQuery, posesQuery, portraitsQuery } from '../../tools/ai-pose/src/api/gallery'
import { costumeSourceId } from '../../tools/ai-pose/src/lib/costumeSources'
import { poseImagePath, poseThumbPath, recipeBackup, referenceImageUrl, supportsPoseDepth } from '../../tools/ai-pose/src/lib/recipeImages'
import type { CostumeItem, PortraitItem, PoseItem } from '../../tools/ai-pose/src/types/gallery'
import customIndex from '../../public/ai-pose/data/open-pose-custom-zh.json'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { vi } from 'vitest'

const source = 'Open Pose & Costume'
const index = customIndex as { pose: PoseItem[]; costume: CostumeItem[]; character: PortraitItem[] }
const galleryContext = { signal: new AbortController().signal, meta: undefined }

describe('授权图库增量', () => {
  it('按分类合并，不重复收录已有 ID，保留每组多视角和人像原分类', async () => {
    vi.stubGlobal('fetch', vi.fn(async (url: string) => ({
      ok: true,
      json: async () => JSON.parse(readFileSync(resolve('public', url.replace(/^\//, '')), 'utf8')),
    })))
    try {
      const [poses, costumes, portraits] = await Promise.all([
        posesQuery.queryFn!({ ...galleryContext, queryKey: posesQuery.queryKey } as never),
        costumesQuery.queryFn!({ ...galleryContext, queryKey: costumesQuery.queryKey } as never),
        portraitsQuery.queryFn!({ ...galleryContext, queryKey: portraitsQuery.queryKey } as never),
      ])
      const groups = poses.groups.filter(group => group.system === source)
      expect(groups).toHaveLength(55)
      expect(poses.items).toHaveLength(1439 + 275)
      expect(new Set(poses.items.map(item => item.id)).size).toBe(poses.items.length)
      expect(groups.every(group => group.order.map(item => item.角度).join() === '正面,俯视,仰视,侧面,斜侧')).toBe(true)
      expect(costumes.filter(item => costumeSourceId(item) === 'open-pose-custom')).toHaveLength(94)
      expect(costumes.filter(item => costumeSourceId(item) === 'open-pose-custom' && item.一级分类 === '二次元')).toHaveLength(30)
      expect(new Set(costumes.map(item => item.id)).size).toBe(costumes.length)
      expect(portraits.filter(item => item.来源 === source && item.分区 === '正脸参考')).toHaveLength(40)
      expect(new Set(portraits.map(item => item.id)).size).toBe(portraits.length)
    } finally {
      vi.unstubAllGlobals()
    }
  })

  it('服装关键词不含人物、动作或原站制图备注，标签可按单品和材质筛选', () => {
    expect(index.costume.every(item => item.标签.length && !/(?:女性|男性|舞蹈|无人物|隐形人台|服饰提取|身材|肤色|抬手|转身)/u.test(item.关键词))).toBe(true)
    expect(new Set(index.costume.flatMap(item => item.标签)).size).toBeGreaterThan(25)
    const sample = index.costume.find(item => item.id === 'custom_costume_street_037')!
    expect(sample.标签).toEqual(expect.arrayContaining(['上衣', '裤装', '靴子', '格纹']))
    expect(sample.关键词).toContain('藏蓝')
  })

  it('保留明确的深度图及普通图地址，没有深度图时不生成猜测路径', () => {
    const pose = index.pose.find(item => item.深度图)!
    const noDepth = index.pose.find(item => !item.深度图)!
    expect(index.pose.filter(item => supportsPoseDepth(item))).toHaveLength(270)
    expect(poseThumbPath(pose, true)).toBe(pose.深度图!.缩略图)
    expect(poseImagePath(pose, true)).toBe(pose.深度图!.原图)
    expect(poseImagePath(pose, false)).toBe(pose.原图)
    expect(poseImagePath(noDepth, true)).toBe(noDepth.原图)
    expect(referenceImageUrl(poseImagePath(pose, true))).toMatch(/^https:\/\//)
    expect(recipeBackup({ pose: { ...pose, useDepth: true }, costume: index.costume[0], portrait: index.character[0] }).pose?.深度图).toEqual(pose.深度图)
  })
})
