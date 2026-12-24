export const promptFields = ['subject', 'clothing', 'pose', 'style', 'scene', 'composition', 'camera', 'negative'] as const
const detailFields = ['expression', 'gaze', 'hair', 'makeup', 'accessories', 'props', 'interaction', 'palette', 'texture', 'mood', 'lighting', 'effects'] as const
export const optionalPromptFields = [...detailFields, 'reference', 'output', 'other', 'presetConflict'] as const
const studioPresetFields = ['subject', 'clothing', 'pose', 'style'] as const
const presetKeys = new Set<PromptField>(studioPresetFields)
type PromptField = typeof promptFields[number] | typeof optionalPromptFields[number]
type InferredField = PromptField | 'mixed'
type Parts = Partial<Record<PromptField, string[]>>
export const promptGroups = [
  { label: ['基础预设', 'Base Presets'], fields: studioPresetFields },
  { label: ['人物细节', 'Character Details'], fields: ['expression', 'gaze', 'hair', 'makeup'] },
  { label: ['场景与造型细节', 'Scene & Styling'], fields: ['accessories', 'props', 'interaction', 'scene', 'mood'] },
  { label: ['构图与镜头', 'Composition & Camera'], fields: ['composition', 'camera'] },
  { label: ['光影与画面质感', 'Lighting & Visual Finish'], fields: ['lighting', 'palette', 'texture', 'effects'] },
  { label: ['输出与限制', 'Output & Constraints'], fields: ['reference', 'output', 'negative'] },
  { label: ['', ''], fields: ['other', 'presetConflict'] },
] as const satisfies readonly { label: TextPair; fields: readonly PromptField[] }[]
const sectionOrder = promptGroups.flatMap(group => [...group.fields] as PromptField[])
type TextPair = readonly [zh: string, en: string]

const headings: Record<PromptField, TextPair> = {
  subject: ['人物', 'Subject'], clothing: ['服装', 'Clothing'], pose: ['姿势', 'Pose'],
  style: ['风格', 'Style'], scene: ['场景与环境', 'Scene & Environment'], composition: ['构图', 'Composition'],
  expression: ['表情', 'Facial Expression'], gaze: ['视线', 'Gaze'], hair: ['发型与发色', 'Hair & Hair Color'],
  makeup: ['妆容', 'Makeup'], accessories: ['配饰', 'Accessories'], props: ['道具', 'Props'], interaction: ['画面互动', 'Interaction'],
  palette: ['色彩与调色', 'Color Palette & Grading'], texture: ['材质与质感', 'Materials & Texture'],
  mood: ['氛围与情绪', 'Mood & Atmosphere'], lighting: ['光线与布光', 'Lighting'],
  camera: ['镜头与机位', 'Camera & Lens'], effects: ['画面效果', 'Visual Effects'],
  negative: ['负面提示词', 'Negative Prompt'], reference: ['参考图与保留项', 'References & Details to Preserve'],
  output: ['输出规格', 'Output Specifications'], other: ['补充说明', 'Additional Notes'],
  presetConflict: ['与预设冲突（不自动加入）', 'Conflicts With Presets (Not Added)'],
}

const aliases: Record<Exclude<PromptField, 'presetConflict' | 'other'>, string> = {
  subject: '人物|主体|主体内容|主要人物|主角|角色|角色设定|人物设定|人物描述|人物与表情|面部|五官|肤色|身形|人种|气质标签|眼睛|subject|subjects|main subject|main character|person|character|characters|character setting|character description|character and expression|face|facial features|skin|skin tone|eyes|body type|age|identity',
  clothing: '服装|服饰|服装方向|衣着|穿搭|衣服|服装与姿势|服装造型|造型与配饰|服装与配饰|上装|下装|鞋子|clothing|clothes|clothing direction|clothing and pose|clothing pose|wardrobe|garment|garments|outfit|attire|costume|shoes|footwear|dress',
  pose: '姿势|姿态|动作|体态|手势|肢体语言|姿势与动作|姿势与表情|pose|poses|pose and action|pose and expression|posture|action|gesture|body language|positioning|stance',
  style: '风格|艺术风格|摄影风格|视觉风格|画风|质感与风格|美学|风格与色彩|风格与氛围|style|visual style|photography style|art style|texture style|texture and style|aesthetic|aesthetics|rendering style',
  scene: '场景|场景与环境|场景方向|环境|背景|场景与背景|地点|时间与天气|前景|背景与光线|scene|scene direction|setting|environment|scene and environment|scene environment|background|background and lighting|background lighting|location|foreground|weather',
  expression: '表情|面部表情|神情|面部神情|人物表情|微表情|嘴部表情|表情描述|面部表情描述|expression|expressions|facial expression|facial expressions|character expression|microexpression|micro expression',
  gaze: '视线|眼神|目光|视线方向|眼神与视线|目光方向|gaze|gaze direction|eye direction|eye contact|line of sight',
  hair: '发型与发色|头发|发型|发色|hair|hairstyle|haircut|hair style|hair color|hair colour|hair and hair color',
  makeup: '妆容|妆面|彩妆|makeup|make up|cosmetics',
  accessories: '配饰|首饰|饰品|珠宝|accessories|accessory|jewelry|jewellery',
  props: '道具|手持道具|props|prop|handheld props',
  interaction: '画面互动|互动|人物互动|interaction|subject interaction',
  palette: '色彩与调色|调色|调色板|色彩控制|色彩|色调|palette|color palette|colour palette|color grading|colour grading|color palette and grading|tone',
  texture: '材质与质感|材质|面料|质感|画面质感|纹理|texture|textures|material|materials|materials and texture|fabric',
  mood: '氛围与情绪|氛围|情绪|气氛|情感氛围|mood|atmosphere|mood and atmosphere|the vibe',
  lighting: '光线与布光|光线|布光|打光|光照|照明|lighting|lighting effect|light',
  effects: '画面效果|视觉效果|特效|倒影|反射|粒子效果|visual effects|effects|reflection|reflections|vfx',
  composition: '构图|摄影构图|画面构图|画面布局|构图与取景|取景|景别|主体位置|留白|composition|framing|visual composition|image composition|subject placement|shot size|shot type',
  camera: '镜头与机位|camera and lens|摄影|摄影与光线|摄影构图与光线|拍摄角度|镜头|镜头角度|焦距|景深|机位|构图与光线|构图与镜头|光线与质感|composition and lighting|composition lighting|composition and lens|composition lens|camera and lighting|camera lighting|camera|photography|camera angle|camera style|camera settings|lens|depth of field|focal length',
  negative: '负面提示词|负面提示|负面|负向提示词|负向约束|负面约束|反向提示词|避免|禁止|不要|排除|negative|negatives|negative prompt|negative prompts|negative constraints|avoid|avoidance|exclude|exclusions|undesired',
  reference: '参考图|图像参考|参考图与保留项|参考图片|参考素材|人物参考|服装参考|姿势参考|保留项|保留原样|一致性要求|重点锁定|reference|references|reference image|reference images|image reference|image references|references and details to preserve|source image|input image|must keep|preserve original|identity lock|face lock',
  output: '输出规格|输出设置|输出格式|格式|画幅|画幅比例|长宽比|宽高比|纵横比|分辨率|尺寸|排版|版面|文字排版|画面文字|输出数量|output|output format|output specifications|format|aspect ratio|ratio|resolution|size|canvas size|dimensions|layout|panel layout|typography|text overlay|image count',
}

const headingKey = (text: string) => text.toLowerCase().trim().replace(/[\s_／/＆&–—-]+/gu, ' ').replace(/\s+/gu, ' ')
const aliasIndex = new Map(Object.entries(aliases).flatMap(([key, values]) => values.split('|').map(label => [headingKey(label), key as PromptField] as const)))
const noteHeadings = /^(?:补充(?:说明|备注|要求|细节)?(?:[（(]原文[）)])?|备注|说明|细节|关键细节|额外要求|notes?|details|key details|additional (?:original )?(?:instructions|notes|details)|supplementary (?:instructions|notes|details))$/iu
const lookup = (label: string): PromptField | undefined => {
  const key = headingKey(label)
  if (noteHeadings.test(key)) return 'other'
  if (/^(?:身材|体型|body shape|physique)$/iu.test(key)) return 'subject'
  if (/^(?:姿态与互动|动作与互动|pose and interaction|pose interaction)$/iu.test(key)) return 'pose'
  if (/^(?:相机参数|摄影参数|camera parameters)$/iu.test(key)) return 'camera'
  return aliasIndex.get(key) ?? combinedHeadingField(label)
}
function combinedHeadingField(label: string): PromptField | undefined {
  const text = headingKey(label)
  if (/^(?:(?:人物|角色)[与和、 ](?:表情|神情|视线|发型|妆容)|(?:character|subject)(?: and)? (?:expression|gaze))$/iu.test(text)) return 'subject'
  if (/^(?:姿势[与和、 ](?:表情|视线)|pose(?: and)? (?:expression|gaze))$/iu.test(text)) return 'pose'
  if (/^(?:服装[与和、 ]配饰|(?:outfit|clothing)(?: and)? accessories)$/iu.test(text)) return 'clothing'
  if (/^(?:风格[与和、 ](?:色彩|氛围|质感)|style(?: and)? (?:colou?r|mood|texture))$/iu.test(text)) return 'style'
  return undefined
}
const combinedFramingHeading = (label: string) => lookup(label) === 'camera' && /构图|\bcomposition\b/iu.test(label)
const combinedPresetHeading = (label: string) => /(?:人物|角色)[与和、/ ](?:表情|神情|视线|发型|妆容)|姿势[与和、/ ](?:表情|视线)|服装[与和、/ ]配饰|造型与配饰|风格[与和、/ ](?:色彩|氛围|质感)|质感与风格|\b(?:(?:character|subject|pose)(?: and)? (?:expression|gaze)|(?:outfit|clothing)(?: and)? accessories|style(?: and)? (?:colou?r|mood|texture)|texture(?: and)? style)\b/iu.test(headingKey(label))

const detailCues: Record<typeof detailFields[number], RegExp> = {
  expression: /表情|神情|微笑|[浅轻淡灿苦冷傻]笑|笑容|一笑|含笑|嘴角|抿嘴|嘟嘴|皱眉|蹙眉|瞪眼|闭眼|眨眼|\b(?:facial expressions?|expressions?|smil(?:e[sd]?|ing)|smirks?|smirking|grin(?:s|ning)?|frown(?:s|ing)?|pout(?:s|ing)?|winks?|winking|furrowed brows?|mouth (?:slightly )?(?:open|closed)|closed eyes)\b/iu,
  gaze: /视线|目光|眼神|凝视|注视|看向|看着|望向|直视|\b(?:gaze[sd]?|gazing|eye contact|look(?:s|ing)? (?:directly |straight )?(?:at|into|toward[s]?|away|up|down)|staring|glancing)\b/iu,
  hair: /发型|发色|头发|刘海|发丝|发髻|长发|短发|马尾|卷发|波波头|齐肩发|\b(?:hair|hairstyle|bangs|ponytail|braids?|bob haircut|bob cut)\b/iu,
  makeup: /妆容|妆面|眼妆|唇妆|腮红|口红|眼线|\b(?:makeup|make-up|lipstick|eyeliner|eyeshadow|blush makeup)\b/iu,
  accessories: /配饰|首饰|饰品|耳环|耳饰|项链|手链|戒指|\b(?:accessories|jewell?ery|earrings?|necklace|bracelet)\b/iu,
  props: /道具|手持|手拿|\b(?:props?|holding|holds)\b/iu,
  interaction: /(?:另一人|他人|第二人)(?:的|一只|伸出)|(?:手|手臂)从(?:画面|镜头).{0,14}伸入|仅保留这只手|不出现第二张脸|\b(?:another person's hand|someone else's hand|no second face)\b/iu,
  palette: /色彩|色调|调色|配色|低饱和|冷暖对比|\b(?:colou?r palette|colou?r grading|monochromatic palette|muted tones|desaturated colou?rs)\b/iu,
  texture: /材质|面料|质感|纹理|\b(?:texture[ds]?|materials?|fabric|film grain)\b/iu,
  mood: /氛围|气氛|情绪|氛围感|\b(?:mood|atmosphere|ambience|vibe)\b/iu,
  lighting: /布光|光线|侧光|逆光|轮廓光|自然光|柔光|补光|\b(?:lighting|key light|rim light|backlighting|side light|soft light|natural light|fill light)\b/iu,
  effects: /倒影|反射|反光|镜面|光晕|眩光|拖影|动感模糊|粒子|\b(?:reflections?|glare|lens flare|motion blur|bokeh|particles?|light trails?)\b/iu,
}
const detectedDetails = (text: string) => detailFields.filter(key => detailCues[key].test(text))

const garmentCues = /(?:穿着|身穿|内搭|外搭|上衣|外套|夹克|裙|卫衣|衬衫|裤|衣料|衣物|衣服|服装|服饰|内衣|短袜|丝袜|鞋袜|泳装|胸衣|露腰)|\b(?:wears?|wearing|dressed in|dress(?:es)?|shirts?|tops?|blouses?|skirts?|jackets?|coats?|trousers|pants|jeans|shorts|hoodies?|outfits?|wardrobe|clothing|underwear|lingerie|bras?|socks|shoes|boots)\b/iu
const outputRatio = /^(?:竖幅|横幅|竖版|横版|纵向|横向|画幅比例|画幅|宽高比|长宽比|纵横比|aspect ratio|portrait|landscape|vertical|horizontal)\s*[:：]?\s*\d{1,3}\s*[:：/／]\s*\d{1,3}(?=$|[\s，,。；;])/iu

const cues: Partial<Record<PromptField, RegExp>> = {
  subject: /人物|主角|女孩|女性|男性|少女|发型|五官|肤色|妆容|身材|身形|体型|\b(?:woman|women|man|men|girl|boy|person|portrait of|subject|character|hairstyle|hair|makeup|skin tone|facial features|petite|slender|physique|build)\b/iu,
  clothing: garmentCues,
  pose: /坐在|站在|站立|侧卧|蹲下|跪坐|回头|转身|抬手|抬头|低头|双手|姿势|手势|\b(?:posing|pose|standing|sitting|seated|kneeling|leaning|arms crossed|hands on|looking at|looks? away|lying on|turning toward)\b/iu,
  style: /写实|插画|赛璐璐|动漫风|电影感|胶片质感|水彩|厚涂|画风|色调|视觉风格|\b(?:photorealistic|hyperrealistic|illustration|watercolor|anime|cel shading|pixel art|cinematic aesthetic|film grain|color palette|colour palette|rendering style|editorial aesthetic)\b/iu,
  scene: /场景|环境|背景|城市街道|街道上|室内|室外|摄影棚|咖啡馆|卧室|雨夜|\b(?:setting|backdrop|background|foreground|outdoors|indoors|on a street|bedroom|cafe|café|in a studio|in a forest|scenery)\b/iu,
  composition: /构图|取景|留白|景别|特写|全景|半身|三分法|对称|居中|引导线|低机位取景|\b(?:composition|framing|close[- ]up|wide shot|medium shot|full[- ]body shot|rule of thirds|symmetrical|centered|centred|negative space|leading lines|subject placement)\b/iu,
  camera: /景深|机位|焦距|毫米镜头|长焦|广角|镜头|\b(?:lens|depth of field|eye level|camera angle|low angle|high angle|low-angle|high-angle)\b|\b\d{2,3}\s?mm\b/iu,
}

function guess(text: string): InferredField {
  const line = text.trim().replace(/^(?:[-*•>]+\s*|\d+[.)、]\s*)+/u, '')
  if (/^(?:避免|禁止|不要|切勿|排除|avoid\b|exclude\b|do not\b|don't\b)/iu.test(line)) return 'negative'
  if (/^(?:保留|严格保持|仅参考|依据参考|以参考|参考(?:图|图片)|(?:keep|preserve|retain)\b.+\b(?:original|same|reference|identity|face)\b|(?:use|based on|match|follow)\b.{0,55}\b(?:reference|input image|uploaded image)\b)/iu.test(line)) return 'reference'
  if (outputRatio.test(line) || /^(?:画幅|尺寸|分辨率|长宽比|宽高比|纵横比|输出(?:规格|格式|尺寸|分辨率|一张|两张)|版面|排版|aspect ratio\b|resolution\b|output (?:format|size|dimensions|one|two|a single)\b|canvas size\b|typography\b)/iu.test(line)) return 'output'
  // Mixed directions stay together. Separating a clause on a keyword can change its meaning.
  if (/(?:不要|切勿|避免|禁止|\b(?:avoid|without|don't|do not)\b)/iu.test(line)) return 'other'
  if (detailCues.interaction.test(line)) return 'interaction'
  // Keep the clothing on the subject separate from an observer's foreground clothing.
  if (/^(?:前景|底部近景|foreground\b)/iu.test(line)) return 'scene'
  // Garment cut, fabric and layering belong to the outfit, not independent visual details.
  if (garmentCues.test(line)) return 'clothing'
  const details = detectedDetails(line)
  if (details.length === 1) return details[0]
  if (details.length > 1) return 'mixed'
  if (/^(?:身穿|穿着|穿戴|服装|穿搭|鞋袜|(?:wearing|dressed in|outfit|wardrobe)\b)/iu.test(line)) return 'clothing'
  if (/^(?:双臂|两臂|手臂|前臂).{0,10}(?:抬起|抬高|屈肘|弯曲|交叉|伸直|举起)|^(?:both |the )?arms?\s+(?:raised|bent|crossed|extended)/iu.test(line)) return 'pose'
  if (/^(?:坐在|站在|站立|侧卧|回头|转身|抬手|抬头|低头|(?:sitting|standing|seated|kneeling|looking at)\b)/iu.test(line)) return 'pose'
  if (/^(?:背景|场景|环境|(?:background|backdrop)\b)/iu.test(line)) return 'scene'
  if (/^(?:构图|取景|留白|景别|(?:framing|composition|negative space|subject placement)\b)/iu.test(line)) return 'composition'
  if (/^(?:光线|布光|景深|机位|镜头|(?:lighting|camera)\b)/iu.test(line)) return 'camera'
  if (/^(?:画风|色调|(?:photorealistic|watercolor|cel shading)\b)/iu.test(line)) return 'style'
  const matches = Object.entries(cues).filter(([, re]) => re.test(line)).map(([key]) => key as PromptField)
  return matches.length === 1 ? matches[0] : 'other'
}

function readHeading(line: string): { field: PromptField; label: string; body: string } | undefined {
  const trimmed = line.trim()
  const markdown = /^(?:#{1,6}\s+|\*\*|__|【|\[)/u.test(trimmed)
  const clean = trimmed.replace(/^(?:(?:#{1,6}|[-*•>])\s+|\d+[.)、]\s*|[（(]\d+[）)]\s*)+/u, '')
    .replace(/^[【\[]([^】\]]+)[】\]]\s*[:：]?\s*/u, '$1: ')
    .replace(/^(\*\*|__)(.+?)\1\s*[:：]?\s*/u, (_, _marker, label: string) => `${label.replace(/[:：]\s*$/u, '')}: `)
  const split = clean.match(/^([^:：]{1,56})\s*[:：]\s*(.*)$/u)
  const label = (split ? split[1] : clean).trim()
  const field = lookup(label)
  if (field) return { field, label, body: split?.[2].trim() || '' }
  // An unfamiliar heading is a supplement, not a continuation of the preceding preset field.
  if (!outputRatio.test(clean) && (markdown || (split && /^\p{L}[\p{L}\p{N}_ &/()、与-]{0,34}$/u.test(label) && label.split(/\s+/u).length <= 6))) {
    return split ? { field: 'other', label, body: split[2].trim() } : { field: 'other', label: '', body: trimmed }
  }
  return undefined
}

function push(parts: Parts, key: PromptField, value: string) {
  const clean = value.trim()
  if (!clean) return
  const list = (parts[key] ??= [])
  if (!list.includes(clean)) list.push(clean)
}

// Separate the subject's fixed appearance and body actions from descriptions of how they are filmed.
const subjectAppearance = /脸型|鹅蛋脸|瓜子脸|圆脸|方脸|五官|鼻梁(?:高|挺|低)|肤色|白皙(?:的)?(?:皮肤|肌肤)|(?:小麦|深褐|古铜|冷白|瓷白)色?皮肤|身材|体型|身形|肤质|骨架|(?:纤细|粗壮|修长|细长)(?:的)?(?:上臂|手臂|手腕|双腿|长腿|四肢|身体)|(?:肩部|肩膀|手腕|上臂|双腿)(?:较|很|略|偏)?(?:纤细|窄|圆润|修长)|(?:身材)?娇小|(?:十|二十|三十|四十|五十|\d{1,2})(?:岁|出头)|(?:一名|一位|一个)(?:[^，。；,;]{0,14})(?:女孩|女人|男子|女生|男生|女性|男性)|\b(?:facial features|face shape|oval face|round face|jawline|skin tone|(?:fair|pale|tan|olive|dark|porcelain) skin|body (?:type|shape|build)|physique|petite|slender (?:build|arms|body)|narrow shoulders|(?:an?|the) (?:[\w-]+ ){0,2}(?:woman|man|girl|boy))\b/iu
const bodyAction = /抬头|仰头|低头|回眸|回头|扭头|转头|偏头|歪头|侧过头|转身|扭身|后仰|弯腰|俯身|前倾|侧倾|站立|站在|坐在|坐着|侧坐|盘腿|蹲下|跪坐|跪立|侧卧|躺着|单膝|屈膝|屈肘|抬手|举手|抬起(?:双|左|右)?手|(?:双手|双臂|左手|右手|双腿|膝盖|手臂|前臂|手肘|肩部|头部|身体).{0,10}(?:交叉|交叠|抬起|抬高|抬在|张开|托腮|扶脸|弯曲|伸出|伸直|垂在|搭在|撑在|转向|抱住|侧转)|(?:脸部|头部)朝向|\b(?:tilt(?:s|ed|ing)? (?:her |his |the )?head|rais(?:e[sd]?|ing) (?:her |his |the )?head|(?:head|body) (?:tilted|turned)|lean(?:s|ed|ing)? (?:over|forward|back|to)|bend(?:s|ing)? (?:over|forward)|turn(?:s|ed|ing)? (?:around|back|her head|his head)|(?:standing|sitting|seated|kneeling|crouching)|(?:arms?|legs?|elbows?) (?:are )?(?:raised|bent|crossed|extended)|(?:crossed|raised|bent) (?:arms?|legs?|elbows?))\b/iu
const framedBody = /裁切|入镜|构图|取景|景别|画面(?:边缘|下缘|上缘|上方|下方|底部|中部|下半部|上半部).{0,18}(?:位置|出现|延伸|露出|位于|靠近)|(?:位于|靠近|朝向|出现在|延伸至|占据).{0,10}(?:画面|边缘)|(?:(?:近景|特写|画面).{0,10}(?:展示|呈现|截到)|由.{0,12}以上取景)|\b(?:cropped|cropping|framed|framing|edge of the frame|bottom of the frame|top of the frame|in the (?:top|lower|upper|bottom) half|close[- ]up)\b/iu
const hairAppearance = /(?:长发|短发|中发|卷发|直发|湿发|波波头|马尾|刘海|发髻|发型|发色|(?:头发|发丝).{0,8}(?:蓬松|凌乱|披散|黑色|金色))|\b(?:hairstyle|hair color|hair colour|(?:black|brown|blonde|long|short|wavy|curly) hair|bangs|ponytails?|braids?|bob haircut|bob cut)\b/iu
const hairLight = /(?:头发|发丝|刘海).{0,12}(?:高光|边缘光|轮廓光)|(?:高光|边缘光|轮廓光).{0,12}(?:头发|发丝)|\b(?:rim light|highlights?).{0,18}\bhair\b/iu

function subjectOrPose(text: string, context?: PromptField): 'subject' | 'pose' | undefined {
  if (detailCues.interaction.test(text)) return undefined
  if (bodyAction.test(text)) return 'pose'
  if (hasFixedAppearance(text) || !framedBody.test(text) && context === 'hair' && !cues.scene?.test(text) && !cues.camera?.test(text) && !detailCues.lighting.test(text) && !detailCues.expression.test(text) && !detailCues.gaze.test(text) && !garmentCues.test(text)) return 'subject'
  return undefined
}

const eyeAppearance = /(?:瞳色|虹膜颜色|(?:灰蓝|棕色|褐色|蓝色|绿色|黑色)(?:的)?(?:虹膜|瞳孔|眼睛)|(?:双眼皮|单眼皮|眼型)|\b(?:eye colou?r|(?:brown|blue|green|hazel|gray|grey) eyes|pointed chin|high cheekbones)\b)/iu
const hasFixedAppearance = (text: string) => subjectAppearance.test(text) || eyeAppearance.test(text) || hairAppearance.test(text) && !hairLight.test(text)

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
      const field = classifyNote(chunk)
      if (!units.length || (clauseStart.test(chunk) || garmentCues.test(chunk) || detectedDetails(chunk).length > 0) && field !== 'other') units.push(chunk)
      else units[units.length - 1] += ` ${chunk}`
    }
    return units
  })
}

const presetOverride = /(?:忽略|替换|更换|改用|不要沿用|不使用).{0,20}(?:参考图|预设|原人物|角色|服装|姿势|画风)|\b(?:ignore|skip|replace|override|discard|do not use)\b.{0,35}\b(?:references?|presets?|subject|outfit|pose|style)\b|\b(?:change|use)\b.{0,16}\b(?:different|another) (?:subject|character|outfit|pose|style)\b/iu

// Split notes at top-level boundaries, not inside quoted text or parenthetical qualifiers.
function noteUnits(text: string, splitCommas = true): string[] {
  const close: Record<string, string> = { '“': '”', '‘': '’', '「': '」', '『': '』', '（': '）', '(': ')', '[': ']', '【': '】', '"': '"' }
  const stack: string[] = []
  const result: string[] = []
  let start = 0
  for (let i = 0; i < text.length; i++) {
    const char = text[i]
    if (char === stack.at(-1)) { stack.pop(); continue }
    const inQuote = ['"', '”', '’', '」', '』'].includes(stack.at(-1) ?? '')
    if (inQuote) continue
    if (Object.prototype.hasOwnProperty.call(close, char)) { stack.push(close[char]); continue }
    if (stack.length) continue
    const next = text.slice(i + 1)
    let boundary = /[。！？；;]/u.test(char) || /[.!?]/u.test(char) && /^\s+[A-Z]/u.test(next)
    if (splitCommas && /[,，]/u.test(char) && !/^(?:避免|不要|禁止|排除|avoid\b|exclude\b|do not\b|no\b)/iu.test(text.slice(start, i).trim())) {
      const rest = next.trimStart()
      const lead = classifyNote(rest.split(/[,，;；。]/u, 1)[0])
      boundary = clauseStart.test(rest) || lead !== 'other' || Boolean(subjectOrPose(rest.split(/[,，;；。]/u, 1)[0]))
    }
    if (boundary) {
      result.push(text.slice(start, i + 1))
      start = i + 1
    }
  }
  result.push(text.slice(start))
  return result
}

function classifyNote(text: string): PromptField {
  if (presetOverride.test(text)) return 'presetConflict'
  const field = guess(text)
  const details = detectedDetails(text)
  // “Keep the reflection” describes an effect; actual reference bindings stay separate.
  if (field === 'reference' && details.length && !/参考|\b(?:references?|input|uploaded|source image)\b/iu.test(text)) return details[0]
  if (field !== 'mixed' && field !== 'other') return field
  // Keep a multi-detail clause whole under its main visual category, without duplicating it.
  if (field === 'mixed') return details.find(key => key !== 'mood' && key !== 'palette') ?? details[0] ?? 'other'
  if (/(?:不要|切勿|避免|禁止|\b(?:avoid|without|don't|do not)\b)/iu.test(text)) return 'other'
  if (cues.composition?.test(text)) return 'composition'
  if (cues.camera?.test(text)) return 'camera'
  if (cues.scene?.test(text)) return 'scene'
  return 'other'
}

// Recognize only known headings after a boundary. Never split a ratio, camera value,
// quote, parenthetical qualifier, or arbitrary prose at a colon.
function expandInlineHeadings(line: string): string[] {
  const ends: Record<string, string> = { '“': '”', '‘': '’', '「': '」', '『': '』', '（': '）', '(': ')', '[': ']', '【': '】', '"': '"' }
  const stack: string[] = []
  const chunks: string[] = []
  let start = 0
  for (let i = 0; i < line.length; i++) {
    const char = line[i]
    if (char === stack.at(-1)) { stack.pop(); continue }
    if (['"', '”', '’', '」', '』'].includes(stack.at(-1) ?? '')) continue
    if (!stack.length && (i === start || /[\s:：。！？；;.!?]/u.test(line[i - 1])) && /[\p{L}*_]/u.test(char)) {
      const marker = line.slice(i, i + 70).match(/^(?:\*\*|__)?([\p{L}][\p{L}\p{N}_ /／＆&、与-]{0,39}?)(?:\*\*|__)?\s*[:：]/u)
      if (marker && lookup(marker[1]) && !outputRatio.test(line.slice(i))) {
        if (i > start && line.slice(start, i).trim()) chunks.push(line.slice(start, i).trim())
        start = i
        i += marker[0].length - 1
        continue
      }
    }
    if (Object.prototype.hasOwnProperty.call(ends, char)) stack.push(ends[char])
  }
  chunks.push(line.slice(start))
  return chunks
}

const redundantLabels: Partial<Record<PromptField, RegExp>> = {
  subject: /^(?:身材|体型|身形|body shape|body type|physique)$/iu,
  camera: /^(?:相机参数|摄影参数|camera parameters)$/iu,
  pose: /^(?:姿态与互动|动作与互动|pose and interaction|pose interaction)$/iu,
  scene: /^(?:场景|环境|背景|scene|setting|environment|background)$/iu,
  hair: /^(?:发型|头发|hair|hairstyle)$/iu,
  lighting: /^(?:光线|布光|lighting|light)$/iu,
  texture: /^(?:质感|画面质感|texture)$/iu,
}

function splitSections(text: string): Parts {
  const parts: Parts = {}
  const withLabel = (field: PromptField, label: string, body: string) => {
    const key = headingKey(label)
    return label && !redundantLabels[field]?.test(key) && !headings[field].some(name => headingKey(name) === key) ? `${label}：${body}` : body
  }

  function pushNotes(label: string, body: string) {
    for (const line of body.split('\n')) {
      const nested = readHeading(line)
      const content = (nested?.body || line).trim()
      for (const unit of noteUnits(content)) {
        const text = unit.trim().replace(/^(?:(?:[-*•>]\s*)|\d+[.)、]\s*)+/u, '').replace(/[，,]$/u, '')
        const inferred = classifyNote(text)
        const target = inferred === 'other' && nested && !presetOverride.test(text) ? nested.field : inferred
        const originalLabel = nested?.label || label
        push(parts, target, target === 'other' && originalLabel && !noteHeadings.test(headingKey(originalLabel)) ? withLabel(target, originalLabel, text) : text)
      }
    }
  }

  function pushBlock(field: PromptField, label: string, body: string) {
    if (!body.trim()) return
    if (field === 'other') { pushNotes(label, body); return }
    const combined = combinedPresetHeading(label)
    const cameraOrScene = field === 'camera' || /背景与光线|background (?:and )?lighting/iu.test(label)
    const cleanDetail = field === 'hair' || field === 'texture'
    if (!presetKeys.has(field) && !cameraOrScene && !cleanDetail) {
      if (!presetOverride.test(body)) push(parts, field, withLabel(field, label, body))
      else {
        const kept: string[] = []
        for (const unit of body.split('\n').flatMap(line => noteUnits(line))) {
          if (presetOverride.test(unit)) push(parts, 'presetConflict', unit)
          else if (unit.trim()) kept.push(unit.trim())
        }
        if (kept.length) push(parts, field, withLabel(field, label, kept.join('\n')))
      }
      return
    }
    const units = body.split('\n').flatMap(line => cleanDetail ? noteUnits(line) : proseUnits(line)).map(unit => unit.trim()).filter(Boolean)
    const grouped: Parts = {}
    for (const unit of units) {
      const inferred = classifyNote(unit)
      let target: PromptField = field
      if (inferred === 'presetConflict') target = inferred
      else if (cleanDetail && (inferred === 'clothing' || (field === 'texture' && /(?:躯干|上半身|胸口|袖口|腰部).{0,24}(?:露出|露着|覆盖|裹着).{0,16}(?:面料|布料|织物)/u.test(unit)))) target = 'clothing'
      else if (cleanDetail && (inferred === 'scene' || inferred === 'interaction' || inferred === 'composition' || inferred === 'camera' || inferred === 'pose')) target = inferred
      else if (presetKeys.has(field)) {
        if (inferred !== 'other') target = inferred
        else if (combined) target = 'other'
      } else if (cameraOrScene) {
        const composition = combinedFramingHeading(label) && Boolean(cues.composition?.test(unit))
        const lighting = detailCues.lighting.test(unit)
        const camera = Boolean(cues.camera?.test(unit))
        if (lighting && !camera && !composition) target = 'lighting'
        else if (composition && !camera && !lighting) target = 'composition'
      }
      push(grouped, target, target === field ? unit : unit.replace(/[，,]\s*$/u, ''))
    }
    for (const [target, lines] of Object.entries(grouped) as [PromptField, string[]][]) {
      const text = lines.join('\n')
      push(parts, target, target === field && !combinedFramingHeading(label) && !/^(?:摄影与光线|camera (?:and )?lighting)$/iu.test(headingKey(label)) ? withLabel(field, label, text) : text)
    }
  }

  function pushJson(key: string, value: unknown) {
    if (value == null || value === '' || Array.isArray(value) && !value.length) return
    const field = lookup(key) || 'other'
    if (typeof value === 'string') {
      pushBlock(field, key, value.trim())
      return
    }
    if (field === 'other' && typeof value === 'object') {
      if (Array.isArray(value)) for (const item of value) pushJson(key, item)
      else for (const [nestedKey, nestedValue] of Object.entries(value)) pushJson(nestedKey, nestedValue)
      return
    }
    if (presetKeys.has(field) && value && typeof value === 'object' && !Array.isArray(value)) {
      const base: Record<string, unknown> = Object.create(null)
      for (const [nestedKey, nestedValue] of Object.entries(value)) {
        const nestedField = lookup(nestedKey)
        if (nestedField && nestedField !== field) pushJson(nestedKey, nestedValue)
        else if (nestedField === field) base[nestedKey] = nestedValue
        else if (/^(?:name|age|gender|identity|description|type|name of character|姓名|年龄|性别|身份|描述|类型)$/iu.test(nestedKey)) {
          if (typeof nestedValue === 'string' && /^(?:description|描述)$/iu.test(nestedKey)) pushBlock(field, '', nestedValue)
          else base[nestedKey] = nestedValue
        } else pushJson(nestedKey, nestedValue)
      }
      if (Object.keys(base).length) push(parts, field, `${key}：${JSON.stringify(base, null, 2)}`)
      return
    }
    // Inspect text arrays inside preset fields so their separable details can be sorted too.
    if (presetKeys.has(field) && Array.isArray(value) && value.every(item => typeof item === 'string')) {
      for (const item of value) pushBlock(field, key, item)
      return
    }
    const serialized = JSON.stringify(value, null, 2)
    const inferred = presetKeys.has(field) ? classifyNote(serialized) : field
    push(parts, inferred === 'other' && presetKeys.has(field) && !combinedPresetHeading(key) ? field : inferred, `${key}：${serialized}`)
  }

  const raw = text.trim()
  const content = raw.match(/^```(?:json|text|markdown)?\s*\r?\n([\s\S]*?)\r?\n```$/iu)?.[1] ?? raw
  if (/^[{[]/u.test(content)) {
    try {
      const parsed: unknown = JSON.parse(content)
      if (parsed && !Array.isArray(parsed) && typeof parsed === 'object' && Object.keys(parsed).some(key => lookup(key))) {
        for (const [key, value] of Object.entries(parsed)) pushJson(key, value)
      } else push(parts, 'other', raw)
      return parts
    } catch {
      if (content.startsWith('{') || /^\[\s*(?:\{|\[|")/u.test(content) || content !== raw) {
        push(parts, 'other', raw)
        return parts
      }
    }
  }
  let current: { field: PromptField; label: string; lines: string[] } | undefined
  const flush = () => { if (current) pushBlock(current.field, current.label, current.lines.join('\n')) }
  for (const line of content.replace(/(?:&#0*10;|&#x0*a;)/giu, '\n').split(/\r?\n/u).flatMap(expandInlineHeadings)) {
    const heading = readHeading(line)
    if (heading) {
      flush()
      current = { field: heading.field, label: heading.label, lines: heading.body ? [heading.body] : [] }
    } else if (current && (current.field === 'other' || !presetOverride.test(line.trim()))) current.lines.push(line)
    else if (presetOverride.test(line.trim())) {
      flush()
      current = { field: 'other', label: '', lines: [line] }
    } else {
      const units = noteUnits(line)
      for (const unit of units) push(parts, classifyNote(unit), units.length > 1 ? unit.replace(/[，,]\s*$/u, '') : unit)
    }
  }
  flush()
  return parts
}

const exportDetailSplit = /\s+(?:and\s+(?=(?:look\w*|gaz\w*|smil\w*|the camera|soft light|background|her |his |arms? |legs? ))|while\s+(?=(?:look\w*|gaz\w*|smil\w*|lean\w*|tilt\w*|rais\w*|turn\w*|bend\w*))|as\s+(?=(?:she|he)\s+(?:tilts?|raises?|turns?|looks?|gazes?|smiles?|leans?)))|(?<=[\p{Script=Han}])(?:，?并且?|同时)(?=(?:视线|眼神|目光|看向|直视|望向|面带|浅笑|微笑|抬头|仰头|低头|转身|伸手|弯腰|双手|光线|背景|镜头|相机))|(?<=[\p{Script=Han}])(?:向上|向下)?时(?=(?:视线|眼神|目光|看向|直视|望向|面带|浅笑|微笑))/iu

function isolateDirections(body: string): string[] {
  const lines = body.split('\n').flatMap(line => noteUnits(line))
  return lines.flatMap(line => {
    if (!subjectOrPose(line) || /[“”‘’「」『』"()[\]（）【】]/u.test(line)) return [line]
    const linked = line.split(exportDetailSplit)
    // “仰头直视镜头” contains a head movement and an independently reusable gaze.
    return linked.flatMap(unit => unit
      .split(/(?<=(?:仰头|抬头|低头|回头|扭头|偏头|歪头|转身|俯身|站立|坐着|跪坐))(?=(?:然后|再|并)?(?:直视|看向|看着|望向|注视|凝视|微笑|浅笑))|\s+(?=(?:looking|gazing|staring|glancing)\s+(?:straight|at|into|toward|ahead|up|down)\b)/iu))
  }).map(unit => unit.trim().replace(/^(?:然后|再|并)(?=(?:直视|看向|看着|望向|注视|凝视|微笑|浅笑))/u, '').replace(/[，,]\s*$/u, '')).filter(Boolean)
}

// Re-audit every parsed field, including scene/lighting/composition and re-opened saved templates.
function auditDirections(parts: Parts): Parts {
  const audited: Parts = {}
  for (const [field, blocks] of Object.entries(parts) as [PromptField, string[]][]) {
    for (const block of blocks) {
      if (field === 'negative' || field === 'presetConflict' || /^[{[]/u.test(block) || /：[{[]/u.test(block)) {
        push(audited, field, block)
        continue
      }
      for (const line of block.split('\n')) {
        const parsed = readHeading(line)
        const body = parsed?.body || line
        const prefix = parsed?.body ? subjectOrPose(parsed.label) : undefined
        if (prefix && !lookup(parsed!.label)) push(audited, prefix, parsed!.label)
        if (!subjectOrPose(body, field)) {
          if (prefix && parsed?.body && !lookup(parsed.label)) push(audited, classifyNote(body), body)
          else push(audited, field, line)
          continue
        }
        // Light describing hair, or the framing of a stationary body part, is not an identity/pose override.
        for (const unit of isolateDirections(body)) {
          if (presetOverride.test(unit)) { push(audited, 'presetConflict', unit); continue }
          const owner = subjectOrPose(unit, field)
          if (owner === 'subject' && hasFixedAppearance(unit) && framedBody.test(unit)) {
            // Keep layout, but remove fixed identity modifiers from the framing instruction.
            const neutral = unit.replace(/(?:浓密|稀疏|柔顺|凌乱)?(?:黑色|金色|栗棕色|棕色|白色|银色|深色|浅色)?(?:长发|短发|中发|卷发|直发|波波头|马尾)/gu, '头发')
              .replace(/\b(?:(?:thick|long|short|wavy|curly|black|brown|blonde|silver)\s+)+hair\b/giu, 'hair')
            if (neutral !== unit && !hasFixedAppearance(neutral)) {
              const appearance = unit.match(/^(.*?)\s*(?:占据|位于|出现在|靠近|延伸至|is (?:in|at)|fills?|occupies)/iu)?.[1]
              if (appearance && hasFixedAppearance(appearance)) push(audited, 'subject', appearance)
              else push(audited, 'subject', unit)
              push(audited, 'composition', neutral)
              continue
            }
          }
          const hint = classifyNote(unit)
          const target = owner || (hint !== 'other' && hint !== 'reference' ? hint : field)
          const text = target === field && parsed?.body && !(prefix && !lookup(parsed.label)) ? `${parsed.label}：${unit}` : unit
          push(audited, target, text)
        }
      }
    }
  }
  return audited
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
  const parts = auditDirections(splitSections(text))
  const defaults = defaultsFor(preset, Boolean(parts.style?.length))
  const seen = new Set<string>()
  const seenConflicts = new Set<string>()
  return sectionOrder.flatMap<PromptSection>(key => {
    const keys = key === 'presetConflict' ? seenConflicts : seen
    const original = parts[key]?.flatMap(block => block.split('\n')).flatMap(line => {
      const trimmed = line.trim()
      if (!trimmed || /[:：]\s*$/u.test(trimmed) && !readHeading(trimmed)?.body) return []
      const units = noteUnits(line, false)
      const kept = units.filter(unit => {
        const text = unit.trim()
        const parsed = readHeading(text)
        const normalized = (parsed?.body || text).normalize('NFKC').replace(/\s+/gu, ' ').replace(/[。.!！?？,，;；]+$/u, '').toLowerCase()
        if (!normalized || keys.has(normalized)) return false
        keys.add(normalized)
        return true
      })
      if (!kept.length) return []
      return [kept.length === units.length ? line : kept.join('').trim()]
    }).join('\n')
    if (original) return [{ key, label: headings[key][l], text: original, isDefault: false }]
    if (Object.prototype.hasOwnProperty.call(defaults, key) && (key !== 'camera' || !parts.lighting?.length)) {
      return [{ key, label: headings[key][l], text: defaults[key as typeof promptFields[number]][l], isDefault: true }]
    }
    return []
  })
}

export function groupPromptSections(sections: readonly PromptSection[], language: string) {
  const byKey = new Map(sections.map(section => [section.key, section]))
  return promptGroups.flatMap(group => {
    const items = group.fields.flatMap(key => {
      const section = byKey.get(key)
      return section ? [section] : []
    })
    return items.length ? [{ label: group.label[language === 'zh' ? 0 : 1], sections: items }] : []
  })
}

export const formatPromptSections = (sections: PromptSection[]) => sections.map(section => `${section.label}：\n${section.text}`).join('\n\n')

export type StudioPresetField = typeof studioPresetFields[number]

export type StudioTemplate = { language: string; sections: PromptSection[] }

export function applyStudioPresetFields(template: StudioTemplate, presets: Partial<Record<StudioPresetField, string>>): string {
  const { sections, language } = template
  const labels = language === 'zh' ? 0 : 1
  const normalized = auditDirections(Object.fromEntries(sections.filter(section => !section.isDefault).map(section => [section.key, [section.text]])))
  const reviewed = sectionOrder.flatMap<PromptSection>(key => {
    const text = normalized[key]?.join('\n').trim()
    return text ? [{ key, label: headings[key][labels], text, isDefault: false }] : []
  })
  const base = formatPromptSections(studioPresetFields.flatMap<PromptSection>(key => {
    const preset = presets[key]?.trim()
    if (preset) return [{ key, label: headings[key][labels], text: preset, isDefault: true }]
    return reviewed.filter(section => section.key === key)
  }))
  const details = reviewed.filter(section => section.key !== 'presetConflict' && !presetKeys.has(section.key)).flatMap(section => {
    if (section.key === 'negative') return [section]
    const text = section.text.split('\n').filter(line => {
      const parsed = readHeading(line)
      const body = parsed?.body || line
      if (presets.pose?.trim() && (subjectOrPose(body, section.key) === 'pose' || parsed?.body && subjectOrPose(parsed.label) === 'pose')) return false
      if (presets.subject?.trim() && (hasFixedAppearance(body) || parsed?.body && hasFixedAppearance(parsed.label))) return false
      if ((presets.subject?.trim() || presets.pose?.trim() || presets.clothing?.trim()) && sourceImageBinding.test(body)) return false
      return true
    }).join('\n').trim()
    return text ? [{ ...section, text }] : []
  })
  const groups = groupPromptSections(details, language).map(group => {
    const lines = formatPromptSections(group.sections)
    return group.label ? `【${group.label}】\n${lines}` : lines
  })
  return [base, ...groups].filter(Boolean).join('\n\n')
}

const editablePromptFields = ['scene', 'camera', 'lighting', 'negative'] as const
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
  return { language: lang, fields: { scene: getField('scene'), camera: getField('camera'), lighting: getField('lighting'), negative: getField('negative') } }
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
