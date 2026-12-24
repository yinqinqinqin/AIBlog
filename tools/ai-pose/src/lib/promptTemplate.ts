export const promptFields = ['subject', 'clothing', 'pose', 'style', 'scene', 'composition', 'camera', 'negative'] as const
export const optionalPromptFields = ['reference', 'output', 'other'] as const
type PromptField = typeof promptFields[number] | typeof optionalPromptFields[number]
type Parts = Partial<Record<PromptField, string[]>>
type TextPair = readonly [zh: string, en: string]

const headings: Record<PromptField, TextPair> = {
  subject: ['人物', 'Subject'], clothing: ['服装', 'Clothing'], pose: ['姿势', 'Pose'],
  style: ['风格', 'Style'], scene: ['场景与环境', 'Scene & Environment'], composition: ['构图', 'Composition'],
  camera: ['摄影与光线', 'Camera & Lighting'],
  negative: ['负面提示词', 'Negative Prompt'], reference: ['参考图与保留项', 'References & Details to Preserve'],
  output: ['输出规格', 'Output Specifications'], other: ['补充说明（原文）', 'Additional Original Instructions'],
}

const aliases: Record<Exclude<PromptField, 'other'>, string> = {
  subject: '人物|主体|主体内容|主要人物|主角|角色|角色设定|人物设定|人物描述|人物与表情|面部|五官|头发|发型|妆容|肤色|身形|人种|气质标签|眼睛|表情|subject|subjects|main subject|main character|person|character|characters|character setting|character description|character and expression|character expression|face|facial features|expression|hair|hairstyle|skin|skin tone|makeup|eyes|body type|age|identity',
  clothing: '服装|服饰|服装方向|衣着|穿搭|衣服|服装与姿势|服装造型|造型与配饰|服装与配饰|面料|配饰|上装|下装|鞋子|clothing|clothes|clothing direction|clothing and pose|clothing pose|wardrobe|garment|garments|outfit|attire|costume|accessories|shoes|footwear|dress',
  pose: '姿势|姿态|动作|体态|手势|肢体语言|姿势与动作|姿势与表情|pose|poses|pose and action|pose and expression|posture|action|gesture|body language|positioning|stance',
  style: '风格|艺术风格|摄影风格|视觉风格|画风|质感|质感与风格|画面质感|美学|调色|调色板|色彩控制|色彩|风格与色彩|风格与氛围|style|visual style|photography style|art style|texture|texture style|texture and style|aesthetic|aesthetics|rendering style|palette|color palette|colour palette|color grading|tone|the vibe',
  scene: '场景|场景与环境|场景方向|环境|背景|场景与背景|地点|时间与天气|前景|道具|背景与光线|scene|scene direction|setting|environment|scene and environment|scene environment|background|background and lighting|background lighting|location|foreground|props|weather',
  composition: '构图|摄影构图|画面构图|画面布局|构图与取景|取景|景别|主体位置|留白|composition|framing|visual composition|image composition|subject placement|shot size|shot type',
  camera: '摄影|摄影与光线|摄影构图与光线|拍摄角度|光线|布光|打光|光照|照明|镜头|镜头角度|焦距|景深|机位|构图与光线|构图与镜头|光线与质感|lighting|composition and lighting|composition lighting|composition and lens|composition lens|camera and lighting|camera lighting|camera|photography|camera angle|camera style|camera settings|lens|depth of field|focal length|lighting effect',
  negative: '负面提示词|负面提示|负面|负向提示词|负向约束|负面约束|反向提示词|避免|禁止|不要|排除|negative|negatives|negative prompt|negative prompts|negative constraints|avoid|avoidance|exclude|exclusions|undesired',
  reference: '参考图|图像参考|参考图与保留项|参考图片|参考素材|人物参考|服装参考|姿势参考|保留项|保留原样|一致性要求|重点锁定|reference|references|reference image|reference images|image reference|image references|references and details to preserve|source image|input image|must keep|preserve original|identity lock|face lock',
  output: '输出规格|输出设置|输出格式|格式|画幅|画幅比例|长宽比|宽高比|纵横比|分辨率|尺寸|排版|版面|文字排版|画面文字|输出数量|output|output format|output specifications|format|aspect ratio|ratio|resolution|size|canvas size|dimensions|layout|panel layout|typography|text overlay|image count',
}

const headingKey = (text: string) => text.toLowerCase().trim().replace(/[\s_／/＆&–—-]+/gu, ' ').replace(/\s+/gu, ' ')
const aliasIndex = new Map(Object.entries(aliases).flatMap(([key, values]) => values.split('|').map(label => [headingKey(label), key as PromptField] as const)))
const lookup = (label: string) => aliasIndex.get(headingKey(label))
const combinedFramingHeading = (label: string) => lookup(label) === 'camera' && /构图|\bcomposition\b/iu.test(label)

const cues: Partial<Record<PromptField, RegExp>> = {
  subject: /人物|主角|女孩|女性|男性|少女|发型|长发|短发|五官|肤色|妆容|\b(?:woman|women|man|men|girl|boy|person|portrait of|subject|character|hairstyle|hair|makeup|skin tone|facial features)\b/iu,
  clothing: /穿着|身穿|穿戴|上衣|外套|夹克|裙子|连衣裙|卫衣|衬衫|裤子|配饰|鞋袜|服装|穿搭|\b(?:wears?|wearing|dressed in|dress|shirt|blouse|skirt|jacket|coat|trousers|pants|jeans|hoodie|outfit|wardrobe|clothing|accessories)\b/iu,
  pose: /坐在|站在|站立|侧卧|蹲下|跪坐|回头|转身|抬手|抬头|低头|双手|姿势|手势|\b(?:posing|pose|standing|sitting|seated|kneeling|leaning|arms crossed|hands on|looking at|looks? away|lying on|turning toward)\b/iu,
  style: /写实|插画|赛璐璐|动漫风|电影感|胶片质感|水彩|厚涂|画风|色调|视觉风格|\b(?:photorealistic|hyperrealistic|illustration|watercolor|anime|cel shading|pixel art|cinematic aesthetic|film grain|color palette|colour palette|rendering style|editorial aesthetic)\b/iu,
  scene: /场景|环境|背景|城市街道|街道上|室内|室外|摄影棚|咖啡馆|卧室|雨夜|\b(?:setting|backdrop|background|foreground|outdoors|indoors|on a street|bedroom|cafe|café|in a studio|in a forest|scenery)\b/iu,
  composition: /构图|取景|留白|景别|特写|全景|半身|三分法|对称|居中|引导线|低机位取景|\b(?:composition|framing|close[- ]up|wide shot|medium shot|full[- ]body shot|rule of thirds|symmetrical|centered|centred|negative space|leading lines|subject placement)\b/iu,
  camera: /景深|机位|焦距|毫米镜头|长焦|广角|布光|侧光|逆光|轮廓光|自然光|光线|\b(?:lighting|key light|rim light|backlighting|side light|soft light|natural light|lens|depth of field|eye level|camera angle)\b|\b\d{2,3}\s?mm\b/iu,
}

function guess(text: string): PromptField {
  const line = text.trim().replace(/^(?:[-*•>]+\s*|\d+[.)、]\s*)+/u, '')
  if (/^(?:避免|禁止|不要|切勿|排除|avoid\b|exclude\b|do not\b|don't\b)/iu.test(line)) return 'negative'
  if (/^(?:保留|严格保持|仅参考|依据参考|以参考|参考(?:图|图片)|(?:keep|preserve|retain)\b.+\b(?:original|same|reference|identity|face)\b|(?:use|based on|match|follow)\b.{0,55}\b(?:reference|input image|uploaded image)\b)/iu.test(line)) return 'reference'
  if (/^(?:画幅|尺寸|分辨率|长宽比|宽高比|纵横比|输出(?:规格|格式|尺寸|分辨率|一张|两张)|版面|排版|aspect ratio\b|resolution\b|output (?:format|size|dimensions|one|two|a single)\b|canvas size\b|typography\b|(?:vertical|horizontal|portrait|landscape)\s+\d{1,2}\s*[:：]\s*\d{1,2}\b|(?:竖版|横版|纵向|横向)\s*\d{1,2}\s*[:：]\s*\d{1,2})/iu.test(line)) return 'output'
  // Mixed directions stay together. Separating a clause on a keyword can change its meaning.
  if (/(?:不要|切勿|避免|禁止|\b(?:avoid|without|don't|do not)\b)/iu.test(line)) return 'other'
  if (/^(?:身穿|穿着|穿戴|服装|穿搭|配饰|鞋袜|(?:wearing|dressed in|outfit|wardrobe)\b)/iu.test(line)) return 'clothing'
  if (/^(?:坐在|站在|站立|侧卧|回头|转身|抬手|抬头|低头|(?:sitting|standing|seated|kneeling|looking at)\b)/iu.test(line)) return 'pose'
  if (/^(?:背景|场景|环境|(?:background|backdrop)\b)/iu.test(line)) return 'scene'
  if (/^(?:构图|取景|留白|景别|(?:framing|composition|negative space|subject placement)\b)/iu.test(line)) return 'composition'
  if (/^(?:光线|布光|景深|机位|镜头|(?:lighting|camera)\b)/iu.test(line)) return 'camera'
  if (/^(?:画风|色调|(?:photorealistic|watercolor|cel shading)\b)/iu.test(line)) return 'style'
  const matches = Object.entries(cues).filter(([, re]) => re.test(line)).map(([key]) => key as PromptField)
  return matches.length === 1 ? matches[0] : 'other'
}

function readHeading(line: string): { field: PromptField; body: string; mixed?: boolean } | undefined {
  const trimmed = line.trim()
  const markdown = /^(?:#{1,6}\s+|\*\*|__|【|\[)/u.test(trimmed)
  const clean = trimmed.replace(/^(?:(?:#{1,6}|[-*•>])\s+|\d+[.)、]\s*|[（(]\d+[）)]\s*)+/u, '')
    .replace(/^[【\[]([^】\]]+)[】\]]\s*[:：]?\s*/u, '$1: ')
    .replace(/^(\*\*|__)(.+?)\1\s*[:：]?\s*/u, (_, _marker, label: string) => `${label.replace(/[:：]\s*$/u, '')}: `)
  const split = clean.match(/^([^:：]{1,56})\s*[:：]\s*(.*)$/u)
  const label = (split ? split[1] : clean).trim()
  const field = lookup(label)
  if (field) {
    const body = split?.[2].trim() || ''
    if (combinedFramingHeading(label)) return { field, body, mixed: true }
    // Keep noncanonical subheadings such as Hair, Lens, or Aspect Ratio.
    return { field, body: headings[field].some(name => headingKey(name) === headingKey(label)) ? body : body ? `${label}：${body}` : split ? `${label}：` : '' }
  }
  const otherHeading = /^(?:主题|标题|提示词|补充|重要|要求|细节|分镜|氛围|情绪|材质|文字|第.{1,3}格|(?:theme|title|prompt|details|important|additional|notes?|constraints|mood|atmosphere|materials?|text|panel\s*\d|shot\s*\d)\b)/iu
  if (markdown || (split && /^[\p{L}\p{N}_ &/()-]{1,45}$/u.test(label) && (split[2] === '' || otherHeading.test(label)))) return { field: 'other', body: trimmed }
  return undefined
}

function push(parts: Parts, key: PromptField, value: string) {
  if (value.trim()) (parts[key] ??= []).push(value.trim())
}

const clauseStart = /^(?:身穿|穿着|穿戴|服装|穿搭|配饰|鞋袜|坐在|站在|站立|侧卧|回头|转身|抬手|抬头|低头|背景|场景|环境|光线|布光|构图|景深|机位|镜头|画风|色调|避免|不要|禁止|仅参考|保留|(?:wearing|dressed in|sitting|standing|seated|kneeling|looking at|background|backdrop|lighting|framing|composition|camera|avoid|do not|preserve)\b)/iu

// Keep quoted image text and parenthetical qualifiers intact. Only split comma lists at explicit directions.
function proseUnits(line: string): string[] {
  if (/['“”‘’「」『』"()[\]（）【】]/u.test(line)) return [line]
  const sentences = line.split(/(?<=[。！？；;])\s*|(?<=[.!?])\s+(?=[A-Z][a-z])/u)
  return sentences.flatMap(sentence => {
    if (/^(?:避免|不要|禁止|仅参考|保留|avoid\b|do not\b|preserve\b)/iu.test(sentence.trim())) return [sentence]
    const chunks = sentence.split(/(?<=[，,])\s*/u)
    const units: string[] = []
    for (const chunk of chunks) {
      if (!units.length || clauseStart.test(chunk) && guess(chunk) !== 'other') units.push(chunk)
      else units[units.length - 1] += ` ${chunk}`
    }
    return units
  })
}

function splitSections(text: string): Parts {
  const parts: Parts = {}
  const pushMixed = (text: string) => {
    for (const line of text.split('\n')) {
      // Keep an inseparable clause once, but split clearly marked framing and lighting directions.
      for (const part of proseUnits(line)) {
        const composition = cues.composition?.test(part)
        const camera = cues.camera?.test(part)
        push(parts, composition && !camera ? 'composition' : 'camera', part)
      }
    }
  }
  const raw = text.trim()
  const content = raw.match(/^```(?:json|text|markdown)?\s*\r?\n([\s\S]*?)\r?\n```$/iu)?.[1] ?? raw
  // Read machine-formatted prompts as data, keeping whole nested values together.
  if (/^[{[]/u.test(content)) {
    try {
      const parsed: unknown = JSON.parse(content)
      if (parsed && !Array.isArray(parsed) && typeof parsed === 'object' && Object.keys(parsed).some(key => lookup(key))) {
        for (const [key, value] of Object.entries(parsed)) {
          const field = lookup(key) || 'other'
          if (value == null || value === '' || (Array.isArray(value) && !value.length)) continue
          const body = typeof value === 'string' ? value.trim() : JSON.stringify(value, null, 2)
          if (body && typeof value === 'string' && combinedFramingHeading(key)) pushMixed(body)
          else if (body) push(parts, field, `${key}：${body}`)
        }
      } else push(parts, 'other', raw)
      return parts
    } catch {
      // A JSON-like prompt that cannot be parsed stays intact when used as a supplement.
      if (content.startsWith('{') || /^\[\s*(?:\{|\[|")/u.test(content) || content !== raw) {
        push(parts, 'other', raw)
        return parts
      }
    }
  }
  const prose: string[] = []
  let current: { field: PromptField; lines: string[]; mixed?: boolean } | undefined
  const flushProse = () => {
    for (const line of prose.splice(0)) {
      for (const sentence of proseUnits(line)) push(parts, guess(sentence), sentence)
    }
  }
  const flushBlock = () => {
    if (current?.mixed) pushMixed(current.lines.join('\n'))
    else if (current) push(parts, current.field, current.lines.join('\n'))
    current = undefined
  }
  for (const line of content.split(/\r?\n/u)) {
    const heading = readHeading(line)
    if (heading) {
      flushProse()
      flushBlock()
      current = { field: heading.field, mixed: heading.mixed, lines: heading.body ? [heading.body] : [] }
    } else if (current) current.lines.push(line)
    else if (line.trim()) prose.push(line)
  }
  flushProse()
  flushBlock()
  return parts
}

// These are field-specific defaults for the existing studio presets; keep details optional when the source doesn't call for a person.
const styleDefaults: Record<string, TextPair> = {
  none: ['沿用原文与参考图的风格，不额外指定。', 'Follow the source and reference style; do not impose a preset.'],
  realistic: ['在适用时采用写实商业摄影质感，保留自然的表面纹理与材质细节。', 'When appropriate, use a realistic commercial-photography look with natural textures and material detail.'],
  fashion: ['在适用时采用日韩时尚杂志画报质感，色调克制，突出造型与材质。', 'When appropriate, use a Korean/Japanese fashion-editorial look with restrained tones and clear styling and materials.'],
  film: ['在适用时采用 35mm 胶片质感、轻微颗粒与柔和暖调。', 'When appropriate, use a 35 mm film look with light grain and warm tones.'],
  semi_real: ['在适用时采用 2.5D 半写实游戏原画，强调厚涂和材质层次。', 'When appropriate, use semi-realistic 2.5D game concept art with painterly depth and clear materials.'],
  anime: ['在适用时采用日系动漫插画风格、轻盈赛璐璐光影和干净色彩。', 'When appropriate, use Japanese anime illustration with cel shading and clean colors.'],
  cel_anime: ['在适用时采用动画电影质感、清透色彩与细腻体积光。', 'When appropriate, use an animated-film look with luminous color and subtle volumetric light.'],
  manga: ['在适用时采用黑白漫画，突出线稿、网点和层次对比。', 'When appropriate, use black-and-white manga with clean linework, screentone, and contrast.'],
  render3d: ['在适用时采用次世代 3D 渲染质感与精细材质。', 'When appropriate, use a modern 3D-rendered look with detailed materials.'],
  chibi_box: ['在适用时采用精致 PVC 潮玩手办质感。', 'When appropriate, use the polished material look of a painted PVC designer figure.'],
  cyberpunk: ['在适用时采用赛博朋克氛围，使用冷暖霓虹与未来感材质。', 'When appropriate, use a cyberpunk aesthetic with contrasting neon and futuristic materials.'],
  concept_sheet: ['在适用时采用角色设定集的清晰表现方式，但以原文布局为准。', 'When appropriate, use the clarity of a character concept sheet while respecting the original layout.'],
}

const studioScene: TextPair = ['若适合原主题，采用干净的摄影棚背景；原文有要求时以原文为准。', 'Use a clean studio backdrop if it fits the concept; follow the source where specified.']
const cameraDefaults: Record<string, TextPair> = {
  realistic: ['若适用，采用自然柔光；仅在适合的人像中使用 85mm 人像镜头，构图以原主题为准。', 'Use soft natural light where appropriate and an 85 mm lens only where suitable for portraits. Frame for the original subject.'],
  fashion: ['若适用，采用干净的杂志构图与柔和棚灯，保留主题需要的画面范围。', 'Where appropriate, use clean editorial framing and soft studio light, keeping the framing required by the subject.'],
  film: ['若适用，采用自然街拍光影与电影式构图。', 'Where appropriate, use natural street-photography lighting and cinematic framing.'],
  anime: ['若适用，采用清晰的轮廓与细腻的赛璐璐明暗。', 'Where appropriate, use clear silhouettes and nuanced cel shading.'],
  concept_sheet: ['若适用，使用均匀柔光，清晰呈现主体结构。', 'Where appropriate, use even soft lighting to show the subject clearly.'],
}

function defaultsFor(preset: string, hasSourceStyle: boolean): Record<typeof promptFields[number], TextPair> {
  return {
    subject: ['沿用原文或参考图的主体；非人物题材不额外添加人物。', 'Keep the original or referenced subject. Do not add people to a non-person scene.'],
    clothing: ['有人物时沿用参考服装；无参考则按原主题搭配，不强加服饰。', 'For people, keep the reference outfit if provided; otherwise dress for the subject. Do not add clothing where inapplicable.'],
    pose: ['适用时自然呈现姿态，保持原文或参考图的动作。', 'Where applicable, use a natural pose consistent with the original or the reference.'],
    style: Object.prototype.hasOwnProperty.call(styleDefaults, preset) ? styleDefaults[preset] : styleDefaults.realistic,
    scene: !hasSourceStyle && preset === 'fashion' ? studioScene : !hasSourceStyle && preset === 'concept_sheet'
      ? ['若适合原主题，使用干净的纯白背景。', 'Use a clean white backdrop if suitable for the original subject.']
      : ['沿用原文或参考图的场景；未指定时选择与主题协调、不喧宾夺主的环境。', 'Preserve the original or reference setting. If unspecified, choose an unobtrusive setting suited to the subject.'],
    composition: ['按原主题安排主体位置、取景范围与留白。', 'Choose subject placement, framing, and negative space to suit the original concept.'],
    camera: !hasSourceStyle && Object.prototype.hasOwnProperty.call(cameraDefaults, preset) ? cameraDefaults[preset] : ['按原文画风与主体选择合适的镜头和光线，保留已指定的机位。', 'Choose the lens and lighting to suit the original style and subject. Keep the requested camera angle.'],
    negative: ['避免非预期的模糊、压缩伪影或主体变形；不排除原文明确要求的效果。', 'Avoid unintended blur, compression artifacts, or subject distortion. Keep any such effects explicitly requested by the source.'],
  }
}

export type PromptSection = { key: PromptField; label: string; text: string; isDefault: boolean }

export function buildPromptSections(text: string, language: string, preset = 'realistic'): PromptSection[] {
  if (!text.trim()) return []
  const l = language === 'zh' ? 0 : 1
  const parts = splitSections(text)
  const defaults = defaultsFor(preset, Boolean(parts.style?.length))
  return [
    ...promptFields.map(key => ({ key, label: headings[key][l], text: parts[key]?.join('\n') || defaults[key][l], isDefault: !parts[key]?.length })),
    ...optionalPromptFields.flatMap(key => parts[key]?.length ? [{ key, label: headings[key][l], text: parts[key].join('\n'), isDefault: false }] : []),
  ]
}

export const formatPromptSections = (sections: PromptSection[]) => sections.map(section => `${section.label}：\n${section.text}`).join('\n\n')

const studioPresetFields = ['subject', 'clothing', 'pose', 'style'] as const
export type StudioPresetField = typeof studioPresetFields[number]

export type StudioTemplate = { language: string; sections: PromptSection[] }

export function applyStudioPresetFields(template: StudioTemplate, presets: Record<StudioPresetField, string>): string {
  const { sections, language } = template
  const presetKeys = new Set<PromptField>(studioPresetFields)
  const labels = language === 'zh' ? 0 : 1
  return formatPromptSections([
    ...studioPresetFields.map(key => ({ key, label: headings[key][labels], text: presets[key], isDefault: true })),
    ...sections.filter(section => !presetKeys.has(section.key) && !section.isDefault && section.text.trim()),
  ])
}

const editablePromptFields = ['scene', 'camera', 'negative'] as const
type EditableField = typeof editablePromptFields[number]
export type StudioPromptDraft = { language: 'zh' | 'en'; fields: Record<EditableField, string> }

const promptFieldLabel = (key: PromptField, language: string) => headings[key][language === 'zh' ? 0 : 1]

// Original-gallery image numbers are not the numbers of the current studio references.
const sourceImageBinding = /(?:第\s*[一二三四五六七八九十\d]+\s*张图|(?:参考图|图片|图)\s*[#＃]?\s*[一二三四五六七八九十\d]+(?![a-z0-9])|\b(?:image|ref(?:erence)?|photo|picture)\s*(?:no\.?\s*|#\s*)?(?:\d+|one|two|three)\b)/iu
const sourceSubjectDirection = /(?:脸部朝向|头部朝向|脸型|脸部特征|发型|发色|发量|发束|发梢|刘海|每根头发|换装|姿势变化|(?:表情|视线).{0,20}(?:改变|随机|变化)|\b(?:facial expression|hairstyle|hair colou?r|hair strands|hair volume|body pose|change the pose|change the outfit|face direction|facial features)\b)/iu
const conflictsWithPresets = (text: string) => sourceImageBinding.test(text) || sourceSubjectDirection.test(text)
  || Boolean(cues.clothing?.test(text) || cues.pose?.test(text) || cues.style?.test(text))

function transferableText(text: string, key: EditableField): string {
  const keep = (part: string) => !conflictsWithPresets(part)
    && (key === 'negative' || !cues.subject?.test(part) || Boolean(cues[key]?.test(part)))
  return text.split('\n').flatMap(line => {
    if (keep(line)) return [line]
    // Leave mixed clauses in the preview; only transfer independently usable directions.
    return proseUnits(line).filter(keep)
  }).join('\n').trim()
}

export function createStudioPromptDraft(sections: PromptSection[], language: string): StudioPromptDraft {
  const lang = language === 'zh' ? 'zh' : 'en'
  const getField = (key: EditableField) => {
    const section = sections.find(section => section.key === key)
    if (!section || (section.isDefault && key !== 'negative')) return ''
    return transferableText(section.text, key)
  }
  return { language: lang, fields: { scene: getField('scene'), camera: getField('camera'), negative: getField('negative') } }
}

function studioDraftSections(draft: StudioPromptDraft): PromptSection[] {
  return editablePromptFields.flatMap(key => {
    const text = draft.fields[key].trim()
    return text ? [{ key, label: promptFieldLabel(key, draft.language), text, isDefault: false }] : []
  })
}

export function appendStudioKeywords(current: string, draft: StudioPromptDraft): string {
  const existing = current.trimEnd().replace(/\r\n/gu, '\n')
  const newSections = studioDraftSections(draft).filter(section => {
    const block = formatPromptSections([section]).replace(/\r\n/gu, '\n')
    return !`\n${existing}\n`.includes(`\n${block}\n`)
  })
  if (newSections.length === 0) return current
  const separator = !current || /\n\n$/u.test(current) ? '' : /\n$/u.test(current) ? '\n' : '\n\n'
  return current + separator + formatPromptSections(newSections)
}
