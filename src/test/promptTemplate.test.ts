import { describe, expect, it } from 'vitest'
import {
  appendStudioKeywords, applyStudioPresetFields, buildPromptSections, createStudioPromptDraft, promptFields,
} from '../../tools/ai-pose/src/lib/promptTemplate'
import { defaultStudioReferenceIds, fillStudioReferences, missingStudioReferences } from '../../tools/ai-pose/src/lib/defaultStudioReferences'
import type { RecipeState } from '../../tools/ai-pose/src/types/gallery'

const source = `人物：原案例人物
服装：原案例蓝色外套
姿势：原案例向左坐
风格：原案例油画
场景与环境：林间小屋。改变发型和脸部朝向。
构图：三分法取景，右侧留白。
摄影与光线：从图1取景。画面低机位。
负面提示词：压缩伪影
画幅比例：4:5`

describe('图库模板与合成台预设', () => {
  it('八栏顺序固定，并保留原案例的输出规格供参考', () => {
    const sections = buildPromptSections(source, 'zh', 'anime')
    expect(sections.slice(0, 8).map(section => section.key)).toEqual(promptFields)
    expect(sections.find(section => section.key === 'style')?.text).toBe('原案例油画')
    expect(sections.find(section => section.key === 'output')?.text).toContain('4:5')
  })

  it('把独立构图与旧版混合摄影栏分开，不重复原文', () => {
    const sections = buildPromptSections('摄影构图与光线：居中构图。柔和逆光。\n镜头：85mm。', 'zh')
    expect(sections.find(section => section.key === 'composition')?.text).toBe('居中构图。')
    const camera = sections.find(section => section.key === 'camera')?.text
    expect(camera).toBe('柔和逆光。\n镜头：85mm。')
    const english = buildPromptSections('Composition & Lighting: Use the rule of thirds. Use soft light.', 'en')
    expect(english.find(section => section.key === 'composition')?.text).toBe('Use the rule of thirds.')
    expect(english.find(section => section.key === 'camera')?.text).toBe('Use soft light.')
  })

  it('加入时固定四项在前，场景、摄影、负面词和附加项原样保留在后面', () => {
    const sections = buildPromptSections(`${source}\n细节：保留玻璃倒影。`, 'zh')
    const presets = { subject: '使用图1', clothing: '使用图2', pose: '使用图3', style: '当前风格预设' }
    const text = applyStudioPresetFields({ language: 'zh', sections }, presets)
    expect(text).toBe('人物：\n使用图1\n\n服装：\n使用图2\n\n姿势：\n使用图3\n\n风格：\n当前风格预设\n\n场景与环境：\n林间小屋。改变发型和脸部朝向。\n\n构图：\n三分法取景，右侧留白。\n\n摄影与光线：\n从图1取景。画面低机位。\n\n负面提示词：\n压缩伪影\n\n输出规格：\n画幅比例：4:5\n\n补充说明（原文）：\n细节：保留玻璃倒影。')
    expect(sections.find(section => section.key === 'subject')?.text).toBe('原案例人物')
    const sparse = applyStudioPresetFields({ language: 'en', sections: buildPromptSections('Lighting: soft light', 'en') }, presets)
    expect(sparse).toMatch(/^Subject：.*Clothing：.*Pose：.*Style：.*Camera & Lighting：/s)
    expect(sparse).not.toMatch(/Scene & Environment|Negative Prompt/)
  })

  it('只在既有整段提示词后追加场景、构图光线和负面提示', () => {
    const draft = createStudioPromptDraft(buildPromptSections(source, 'zh'), 'zh')
    expect(draft.fields.scene).toBe('林间小屋。')
    expect(draft.fields.camera).toBe('画面低机位。')
    const current = '人物、服装、姿势都以当前图为准。\n风格：原有画风\n保留我手写的内容。'
    const combined = appendStudioKeywords(current, draft)
    expect(combined).toBe(`${current}\n\n场景与环境：\n林间小屋。\n\n摄影与光线：\n画面低机位。\n\n负面提示词：\n压缩伪影`)
    expect(combined).not.toMatch(/原案例|4:5|从图1取景|脸部朝向/)
    expect(appendStudioKeywords(combined, draft)).toBe(combined)
  })

  it('即使在场景和光线段中混有预设相关描述，也只追加可独立复用的句子', () => {
    const sections = buildPromptSections('场景与环境：城市街道。画风为水彩插画。改穿蓝色夹克。\n摄影构图与光线：采用柔和逆光。双手交叠站立。', 'zh')
    const text = appendStudioKeywords('', createStudioPromptDraft(sections, 'zh'))
    expect(text).toContain('城市街道。')
    expect(text).toContain('采用柔和逆光。')
    expect(text).not.toMatch(/水彩|夹克|站立/)
  })

  it('缺失的场景与镜头不强加要求，英文正文也能加入', () => {
    const draft = createStudioPromptDraft(buildPromptSections('Style: watercolor', 'en', 'anime'), 'en')
    expect(draft.fields.scene).toBe('')
    expect(draft.fields.camera).toBe('')
    expect(draft.fields.negative).toContain('unintended blur')
    expect(appendStudioKeywords('Current references', draft)).toContain('Negative Prompt：')
    expect(appendStudioKeywords('', draft)).not.toMatch(/watercolor|\bStyle\b/)
  })

  it('不能安全拆分的片段保留在参考内容，不自动套用到合成台', () => {
    const input = 'A paper poster with the line "Blue sky, red moon".'
    const sections = buildPromptSections(input, 'en')
    expect(sections.find(section => section.key === 'other')?.text).toBe(input)
    expect(appendStudioKeywords('', createStudioPromptDraft(sections, 'en'))).not.toContain('Blue sky')
  })
})

describe('加入关键词的默认参考图', () => {
  const empty: RecipeState = { mode: 'mix', portrait: null, costume: null, pose: null }
  const defaults = {
    portrait: { id: defaultStudioReferenceIds.portrait } as NonNullable<RecipeState['portrait']>,
    costume: { id: defaultStudioReferenceIds.costume } as NonNullable<RecipeState['costume']>,
    pose: { id: defaultStudioReferenceIds.pose } as NonNullable<RecipeState['pose']>,
  }
  it('三个槽位都空时使用固定图库预设', () => {
    expect(missingStudioReferences(empty)).toEqual(['portrait', 'costume', 'pose'])
    const filled = fillStudioReferences(empty, defaults)
    expect(filled).toMatchObject(defaults)
    expect(missingStudioReferences(filled)).toEqual([])
  })
  it('只补空位，保留自选服装和角色卡', () => {
    const costume = { id: 'existing-costume' } as NonNullable<RecipeState['costume']>
    const character = { id: 'existing-character' } as NonNullable<RecipeState['character']>
    const recipe: RecipeState = { ...empty, mode: 'character', character, costume }
    expect(missingStudioReferences(recipe)).toEqual(['pose'])
    const filled = fillStudioReferences(recipe, defaults)
    expect(filled).toMatchObject({ mode: 'character', character, costume, pose: defaults.pose, portrait: null })
    expect(fillStudioReferences(filled, defaults)).toBe(filled)
  })
  it('角色卡模式没有角色时，补齐普通人像并切到自由组合', () => {
    const filled = fillStudioReferences({ ...empty, mode: 'character' }, defaults)
    expect(filled.mode).toBe('mix')
    expect(filled.portrait).toBe(defaults.portrait)
  })
})
