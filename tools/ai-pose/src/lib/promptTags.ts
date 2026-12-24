const rules: [string, RegExp][] = [
  ['人像摄影', /人像|肖像|写真|自拍|特写|模特|portrait|selfie|headshot/i],
  ['角色设定', /角色|人设|设定卡|设定集|三视图|character|turnaround/i],
  ['时尚穿搭', /穿搭|服装|时尚|高定|时装|礼服|旗袍|fashion|outfit|couture/i],
  ['插画动漫', /插画|动漫|漫画|卡通|二次元|绘本|手绘|illustrat|anime|manga|cartoon/i],
  ['海报设计', /海报|排版|字体|标志|封面|平面设计|信息图|poster|typography|infographic/i],
  ['产品与广告', /产品|商品|电商|包装|广告|品牌|商业拍摄|product|advertis|packaging|branding/i],
  ['场景与建筑', /场景|风景|建筑|室内|街景|空间|城市|landscape|architecture|interior|cityscape/i],
  ['美食与静物', /美食|食物|饮品|静物|甜点|料理|菜谱|food|still life|dessert/i],
  ['电影感', /电影|分镜|cinematic|film still|storyboard/i],
  ['写实', /写实|逼真|photorealis|realistic/i],
  ['复古', /复古|怀旧|胶片|retro|vintage/i],
  ['表情包与贴纸', /表情包|贴纸|emoji|sticker/i],
  ['3D 与模型', /3d|三维|渲染|模型|render/i],
  ['动物', /动物|猫咪|小猫|小狗|宠物|animal|kitten|puppy/i],
  ['节日主题', /圣诞|春节|新年|万圣|节日|christmas|halloween/i],
  ['参考图与模板', /参考图|模板|宫格|网格|对比图|template|grid|reference sheet/i],
]

export function suggestedPromptTags(titles: string[]): string[] {
  const title = titles.join(' ')
  const tags = rules.filter(([, match]) => match.test(title)).map(([tag]) => tag)
  return tags.length ? tags : ['待分类']
}

export function normalizePromptTags(input: string): string[] {
  const tags = new Map<string, string>()
  for (const raw of input.split(/[,，、;；\r\n]+/u)) {
    const name = raw.normalize('NFKC').trim().replace(/\s+/gu, ' ')
    if (name && !tags.has(name.toLowerCase())) tags.set(name.toLowerCase(), name)
  }
  const items = [...tags.values()]
  if (items.length > 10) throw new Error('每个案例最多保存 10 个自定义标签。')
  if (items.some(tag => [...tag].length > 20)) throw new Error('每个标签最多 20 个字符。')
  return items
}
