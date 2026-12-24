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
  it('只覆盖有参考图的栏，空槽位保留卡片原文', () => {
    const sections = buildPromptSections(source, 'zh')
    const choices = { subject: '当前人物参考', clothing: '当前服装参考', pose: '当前姿势参考' }
    for (const key of Object.keys(choices) as (keyof typeof choices)[]) {
      const joined = applyStudioPresetFields({ language: 'zh', sections }, { [key]: choices[key], style: '当前画风' })
      expect(joined).toContain(choices[key])
      expect(joined).toContain('风格：\n当前画风')
      const originals = { subject: '原案例人物', clothing: '原案例蓝色外套', pose: '原案例向左坐' }
      for (const [field, text] of Object.entries(originals)) {
        if (field === key) expect(joined).not.toContain(text)
        else expect(joined).toContain(text)
      }
    }
    const allEmpty = applyStudioPresetFields({ language: 'zh', sections }, { style: '当前画风' })
    expect(allEmpty).toContain('人物：\n原案例人物\n\n服装：\n原案例蓝色外套\n\n姿势：\n原案例向左坐')
    const sparse = applyStudioPresetFields({ language: 'en', sections: buildPromptSections('Lighting: soft light', 'en') }, { style: 'Current style' })
    expect(sparse).toContain('Style：\nCurrent style')
    expect(sparse).not.toMatch(/^(Subject|Clothing|Pose)：/m)
    expect(sparse).toContain('soft light')
  })

  it('保留基础栏顺序，并把输出规格归入输出与限制', () => {
    const sections = buildPromptSections(source, 'zh', 'anime')
    expect(sections.filter(section => new Set<string>(promptFields).has(section.key)).map(section => section.key)).toEqual(promptFields)
    expect(sections.find(section => section.key === 'style')?.text).toBe('原案例油画')
    expect(sections.find(section => section.key === 'output')?.text).toContain('4:5')
  })

  it('把独立构图与旧版混合摄影栏分开，不重复原文', () => {
    const sections = buildPromptSections('摄影构图与光线：居中构图。柔和逆光。\n镜头：85mm。', 'zh')
    expect(sections.find(section => section.key === 'composition')?.text).toBe('居中构图。')
    const camera = sections.find(section => section.key === 'camera')?.text
    expect(camera).toBe('镜头：85mm。')
    expect(sections.find(section => section.key === 'lighting')?.text).toBe('柔和逆光。')
    const english = buildPromptSections('Composition & Lighting: Use the rule of thirds. Use soft light.', 'en')
    expect(english.find(section => section.key === 'composition')?.text).toBe('Use the rule of thirds.')
    expect(english.find(section => section.key === 'lighting')?.text).toBe('Use soft light.')
  })

  it('优先归入具体大类，仅把剩余内容放进最后的补充说明', () => {
    const sections = buildPromptSections(`${source}\n**补充说明（原文）：** 保留玻璃倒影。避免水印。\n背景是清晨的街道。\n补充说明：采用上下两幅呼应的叙事。\n光线：柔和侧光。\n改用另一套服装。`, 'zh')
    const presets = { subject: '使用图1', clothing: '使用图2', pose: '使用图3', style: '当前风格预设' }
    const text = applyStudioPresetFields({ language: 'zh', sections }, presets)
    expect(text.split('\n\n').slice(0, 4)).toEqual(['人物：\n使用图1', '服装：\n使用图2', '姿势：\n使用图3', '风格：\n当前风格预设'])
    expect(text).toMatch(/【场景与造型细节】.*背景是清晨的街道.*【构图与镜头】.*三分法取景.*【光影与画面质感】.*柔和侧光.*画面效果：.*保留玻璃倒影.*【输出与限制】.*画幅比例：4:5.*避免水印/s)
    expect(text).toMatch(/补充说明：\n采用上下两幅呼应的叙事。$/u)
    expect(text.match(/补充说明：/gu)).toHaveLength(1)
    expect(text).not.toMatch(/补充说明（原文）|改用另一套服装/)
    expect(sections.find(section => section.key === 'presetConflict')?.text).toContain('改用另一套服装。')
    expect(sections.find(section => section.key === 'subject')?.text).toBe('原案例人物')
    const sparse = applyStudioPresetFields({ language: 'en', sections: buildPromptSections('Lighting: soft light', 'en') }, presets)
    expect(sparse).toMatch(/^Subject：.*Clothing：.*Pose：.*Style：.*Lighting：/s)
    expect(sparse).not.toMatch(/Scene & Environment|Camera & Lens|Negative Prompt/)
  })

  it('拆开逗号串里的画幅、人物、发型和原服装，加入后只用服装预设', () => {
    const sections = buildPromptSections('补充说明：竖幅2：3，一位二十岁出头的东亚女孩，身材娇小纤细，栗棕色微乱的波波头，白色泡泡袖雪纺短上衣，内搭粉紫色蕾丝内衣，露腰，浅蓝色低腰迷你牛仔裙，淡淡腮红，柔和侧光。', 'zh')
    const field = (key: string) => sections.find(section => section.key === key)?.text
    expect(field('output')).toBe('竖幅2：3')
    expect(field('subject')).toContain('身材娇小纤细')
    expect(field('subject')).toContain('栗棕色微乱的波波头')
    expect(field('hair')).toBeUndefined()
    expect(field('clothing')).toEqual(['白色泡泡袖雪纺短上衣', '内搭粉紫色蕾丝内衣', '露腰', '浅蓝色低腰迷你牛仔裙'].join('\n'))
    expect(field('other')).toBeUndefined()
    const result = applyStudioPresetFields({ language: 'zh', sections }, { subject: '图1人物', clothing: '图2服装', pose: '图3姿势', style: '当前画风' })
    expect(result).toContain('服装：\n图2服装')
    expect(result).toMatch(/淡淡腮红.*柔和侧光.*竖幅2：3/s)
    expect(result).not.toMatch(/泡泡袖|蕾丝|露腰|牛仔裙|身材娇小|补充说明/)
  })

  it('英文无小标题的逗号串也先把服装归栏，保留画幅、表情和光线', () => {
    const sections = buildPromptSections('Portrait 2:3, an adult woman, a white chiffon blouse, a blue denim skirt, a gentle smile, soft light.', 'en')
    expect(sections.find(section => section.key === 'clothing')?.text).toBe('a white chiffon blouse\na blue denim skirt')
    const result = applyStudioPresetFields({ language: 'en', sections }, { subject: 'Current subject', clothing: 'Current outfit', pose: 'Current pose', style: 'Current style' })
    expect(result).toMatch(/Clothing：\nCurrent outfit.*gentle smile.*soft light.*Portrait 2:3/s)
    expect(result).not.toMatch(/blouse|skirt|Additional Notes/)
  })

  it('拆出中英文标题、人物与姿势段中嵌入的表情和视线，加入时不丢失', () => {
    const presets = { subject: '当前人物图', clothing: '当前服装图', pose: '当前姿势图', style: '当前画风' }
    const zh = buildPromptSections('人物：案例里的女孩，嘴角微微上扬。\n服装：案例里的蓝外套。\n姿势：双手交叉，直视镜头。\n风格：水彩。\n**面部表情：** 自然微笑。\n妆容：淡粉口红。\n配饰：珍珠耳环。\n关键细节：玻璃倒影。', 'zh')
    expect(zh.find(section => section.key === 'subject')?.text).toContain('案例里的女孩')
    expect(zh.find(section => section.key === 'subject')?.text).not.toContain('嘴角')
    expect(zh.find(section => section.key === 'expression')?.text).toContain('嘴角微微上扬')
    expect(zh.find(section => section.key === 'gaze')?.text).toBe('直视镜头。')
    const joined = applyStudioPresetFields({ language: 'zh', sections: zh }, presets)
    expect(joined.split('\n\n').slice(0, 4)).toEqual(['人物：\n当前人物图', '服装：\n当前服装图', '姿势：\n当前姿势图', '风格：\n当前画风'])
    expect(joined).toMatch(/表情：.*嘴角微微上扬.*自然微笑.*视线：.*直视镜头.*妆容：.*口红.*配饰：.*珍珠耳环/s)
    expect(joined).toContain('画面效果：\n玻璃倒影。')
    expect(joined).not.toMatch(/案例里的|双手交叉|水彩|补充说明/)

    const en = buildPromptSections('Subject: An adult woman, with a subtle smile.\nPose: seated, looking at the camera.\nFacial Expression: relaxed.\nColor Palette: dusty blue.\nLighting: soft light.', 'en')
    const joinedEn = applyStudioPresetFields({ language: 'en', sections: en }, presets)
    expect(joinedEn).toMatch(/Facial Expression：.*subtle smile.*relaxed.*Gaze：.*looking at the camera.*Lighting：.*soft light.*Color Palette & Grading：.*dusty blue/s)
    expect(joinedEn).not.toMatch(/adult woman|seated/)
  })

  it('保留 JSON 嵌套细节与无法安全拆分的原句，且不重复', () => {
    const presets = { subject: '预设人物', clothing: '预设服装', pose: '预设姿势', style: '预设画风' }
    const input = JSON.stringify({ subject: { name: '案例角色名', expression: 'a gentle smile', gaze: 'toward the window', unique_note: 'a reflection in the mirror' }, pose: '站立。', '人物与表情': '微笑着凝视窗外。' })
    const sections = buildPromptSections(input, 'zh')
    const actual = applyStudioPresetFields({ language: 'zh', sections }, presets)
    expect(actual).toMatch(/表情：.*a gentle smile.*微笑着凝视窗外。.*视线：.*toward the window/s)
    expect(actual.match(/微笑着凝视窗外。/gu)).toHaveLength(1)
    expect(actual).toContain('画面效果：\na reflection in the mirror')
    expect(actual).not.toMatch(/案例角色名|站立|unique_note/)
  })

  it('拆分英文备注中的混合内容，保留可用项但不执行覆盖预设的指令', () => {
    const sections = buildPromptSections('Facial Expression: gentle smile.\nAdditional Original Instructions:\nUse the rule of thirds. Use soft light.\nSkip the current references and use a different subject.', 'en')
    expect(sections.find(section => section.key === 'expression')?.text).toBe('gentle smile.')
    expect(sections.find(section => section.key === 'presetConflict')?.text).toContain('Skip the current references')
    const actual = applyStudioPresetFields({ language: 'en', sections }, { subject: 'Reference 1', clothing: 'Reference 2', pose: 'Reference 3', style: 'Current style' })
    expect(actual).toContain('Facial Expression：\ngentle smile.')
    expect(actual).toMatch(/【Composition & Camera】.*Use the rule of thirds.*【Lighting & Visual Finish】.*Use soft light/s)
    expect(actual).not.toMatch(/Additional Original Instructions|Skip the current references/)
  })

  it('拆开同一行重复的小标题，不生成空项，也不重复同一句', () => {
    const input = '发型：黑色长发。&#10;上半身被黑色衣料与头发部分遮挡。&#10;材质与质感：躯干露出黑白横条纹面料，衣料有自然褶皱。&#10;画面质感：保留数字噪点。&#10;光线：柔和侧光。&#10;补充说明： 身材：肩部骨架偏窄。 身材：肩部骨架偏窄 身材： 姿态与互动：双臂屈肘抬在身体两侧 姿态与互动：另一人的一只手从画面左下方伸入 姿态与互动：仅保留这只手和少量前景衣物，不出现第二张脸。 姿态与互动： 相机参数： 光线：柔和侧光';
    const sections = buildPromptSections(input, 'zh')
    const field = (key: string) => sections.find(section => section.key === key && !section.isDefault)?.text
    expect(field('subject')?.split('\n').sort()).toEqual(['肩部骨架偏窄。', '黑色长发。'].sort())
    expect(field('pose')).toBe('双臂屈肘抬在身体两侧')
    expect(field('hair')).toBeUndefined()
    expect(field('clothing')).toContain('黑白横条纹面料')
    expect(field('texture')).toBe('保留数字噪点。')
    expect(field('lighting')).toBe('柔和侧光。')
    expect(field('interaction')).toContain('不出现第二张脸')
    expect(field('other')).toBeUndefined()
    const result = applyStudioPresetFields({ language: 'zh', sections }, { subject: '图1人物', clothing: '图2服装', pose: '图3姿势', style: '画风预设' })
    expect(result.match(/柔和侧光/gu)).toHaveLength(1)
    expect(result).toContain('另一人的一只手从画面左下方伸入')
    expect(result).not.toMatch(/身材：|姿态与互动：|相机参数：|黑白横条纹|黑色衣料|补充说明|&#/u)
  })

  it('重审所有栏，把原人物外形和肢体动作归回各自预设，同时保留其他方向', () => {
    const input = '表情：人物仰头直视上方镜头，双眼睁大，表情俏皮。\n场景：夜晚街边人行道。她弯腰打开旧皮箱。\n构图：从大腿中部以上取景。双臂屈肘抬在身体两侧。\n材质：脸型为鹅蛋脸，肩部骨架偏窄。\n光线：柔和逆光，照片左侧发丝高光。\n参考图与保留项：保留原图人物向后仰头看向相机的姿态。'
    const sections = buildPromptSections(input, 'zh')
    const field = (key: string) => sections.find(section => section.key === key && !section.isDefault)?.text || ''
    expect(field('subject')).toMatch(/鹅蛋脸.*肩部骨架偏窄/s)
    expect(field('pose')).toMatch(/仰头.*弯腰.*屈肘/s)
    expect(field('gaze')).toContain('直视上方镜头')
    expect(field('expression')).toContain('表情俏皮')
    const joined = applyStudioPresetFields({ language: 'zh', sections }, { subject: '已选人物', pose: '已选动作' })
    expect(joined).not.toMatch(/鹅蛋脸|骨架偏窄|仰头|弯腰|屈肘/)
    expect(joined).toMatch(/表情俏皮.*直视上方镜头.*夜晚街边人行道.*从大腿中部以上取景.*柔和逆光.*发丝高光/s)
    const fallback = applyStudioPresetFields({ language: 'zh', sections }, { clothing: '已选服装' })
    expect(fallback).toMatch(/人物：\n.*鹅蛋脸.*姿势：\n.*仰头/s)
  })

  it('英文动作不从镜头和表情混入，单独保留视线和布光', () => {
    const sections = buildPromptSections('Expression: tilting her head while looking at the camera, a gentle smile.\nLighting: soft light, an oval face.\nLens: 85mm, arms crossed.\nNegative: extra fingers.', 'en')
    const result = applyStudioPresetFields({ language: 'en', sections }, { subject: 'Current subject', pose: 'Current pose' })
    expect(result).toMatch(/gentle smile.*looking at the camera.*85mm.*soft light.*extra fingers/s)
    expect(result).not.toMatch(/tilting her head|oval face|arms crossed/)
  })

  it('保留人物在画面中的位置，但不把构图里指定的发色和发型传给已选人物', () => {
    const sections = buildPromptSections('构图：浓密黑色长发占据画面左侧，非对称构图。\n光线：柔和侧光。', 'zh')
    expect(sections.find(section => section.key === 'subject')?.text).toContain('浓密黑色长发')
    const result = applyStudioPresetFields({ language: 'zh', sections }, { subject: '当前人物' })
    expect(result).toContain('头发占据画面左侧')
    expect(result).toContain('非对称构图')
    expect(result).not.toContain('黑色长发')
  })

  it('不重复保留已经归栏的句子，只追加不同的细节', () => {
    const sections = buildPromptSections('构图：主体居中。前景留白。\n补充说明：主体居中。保留粒子。采用上下两幅呼应的叙事。', 'zh')
    const joined = applyStudioPresetFields({ language: 'zh', sections }, { subject: '人物图', clothing: '服装图', pose: '姿势图', style: '画风' })
    expect(joined.match(/主体居中/gu)).toHaveLength(1)
    expect(joined).toContain('前景留白。')
    expect(joined).toContain('保留粒子。')
    expect(joined).toMatch(/补充说明：\n采用上下两幅呼应的叙事。$/u)
  })

  it('保留带引号的正文和镜头数值，不把分隔符当标题', () => {
    const sections = buildPromptSections('备注：画面文字：“场景：蓝天”。 摄影参数：20毫米广角、f/1.8、快门1/60。 相机参数：', 'zh')
    expect(sections.find(section => section.key === 'output')?.text).toContain('“场景：蓝天”')
    expect(sections.find(section => section.key === 'camera')?.text).toBe('20毫米广角、f/1.8、快门1/60。')
  })

  it('只在既有整段提示词后追加场景、构图光线和负面提示', () => {
    const draft = createStudioPromptDraft(buildPromptSections(source, 'zh'), 'zh')
    expect(draft.fields.scene).toBe('林间小屋。')
    expect(draft.fields.camera).toBe('画面低机位。')
    const current = '人物、服装、姿势都以当前图为准。\n风格：原有画风\n保留我手写的内容。'
    const combined = appendStudioKeywords(current, draft)
    expect(combined).toBe(`${current}\n\n场景与环境：\n林间小屋。\n\n镜头与机位：\n画面低机位。\n\n负面提示词：\n压缩伪影`)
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
