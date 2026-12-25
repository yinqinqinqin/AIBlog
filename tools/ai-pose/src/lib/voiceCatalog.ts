// Catalog names and speaker IDs: https://docs.volcengine.com/docs/doubao-voice/tone-list-3?lang=zh
// Keep only standard TTS 2.0 speaker IDs (no ICL, S2S-only, or other model versions).
export const voiceCategories = {
  general: '日常口播', video: '视频解说', story: '有声阅读', character: '角色演绎', education: '教学与客服', foreign: '外语配音',
} as const
export type VoiceCategory = keyof typeof voiceCategories
export const previewScripts = {
  中文: '你好，欢迎来到我的频道。今天，让我们用声音讲一个不一样的故事。',
  美式英语: 'Hello, and welcome. Today, let’s tell a different kind of story, one word at a time.',
  英式英语: 'Hello, and welcome. Today, let’s tell a different kind of story, one word at a time.',
  日语: 'こんにちは。今日は、声でちょっと違う物語をお届けします。',
  韩语: '안녕하세요. 오늘은 목소리로 조금 특별한 이야기를 들려드릴게요.',
  法语: 'Bonjour et bienvenue. Aujourd’hui, je vous raconte une histoire un peu différente.',
  德语: 'Hallo und willkommen. Heute erzähle ich euch eine etwas andere Geschichte.',
  西班牙语: 'Hola, y bienvenidos. Hoy vamos a contar una historia un poco diferente.',
  墨西哥西语: 'Hola, y bienvenidos. Hoy vamos a contar una historia un poco diferente.',
  意大利语: 'Ciao e benvenuti. Oggi vi racconto una storia un po’ diversa.',
  巴西葡萄牙语: 'Olá, seja bem-vindo. Hoje vamos contar uma história um pouco diferente.',
  印尼语: 'Halo, selamat datang. Hari ini, mari kita ceritakan kisah yang sedikit berbeda.',
  越南语: 'Xin chào. Hôm nay, chúng ta sẽ kể một câu chuyện hơi khác một chút.',
  泰语: 'สวัสดีค่ะ วันนี้เราจะมาเล่าเรื่องราวที่แตกต่างออกไปสักหน่อย',
  马来语: 'Helo, selamat datang. Hari ini, mari kita ceritakan kisah yang sedikit berbeza.',
  菲律宾语: 'Kumusta, at maligayang pagdating. Ngayon, magkukuwento tayo ng isang kakaibang kuwento.',
  阿拉伯语: 'مرحباً وأهلاً بكم. اليوم سنحكي قصة مختلفة قليلاً.',
} as const
export type VoiceLanguage = keyof typeof previewScripts
export type CatalogVoice = { id: string; name: string; hint: string; category: VoiceCategory; language: VoiceLanguage; gender: '男声' | '女声'; supportsPrompt: boolean }

export const voiceLanguageCodes: Record<VoiceLanguage, string> = {
  中文: 'zh-cn', 美式英语: 'en', 英式英语: 'en', 日语: 'ja', 韩语: 'ko', 法语: 'fr', 德语: 'de', 西班牙语: 'es', 墨西哥西语: 'es-mx',
  意大利语: 'it', 巴西葡萄牙语: 'pt-br', 印尼语: 'id', 越南语: 'vi', 泰语: 'th', 马来语: 'ms', 菲律宾语: 'tl', 阿拉伯语: 'ar',
}

const contextOnly = new Set(['en_male_ryan', 'ja_male_yusuke', 'de_male_sven', 'mx_male_migu', 'it_male_luca', 'pt_male_eduardo-s', 'tl_male_jonathan-palad'])

type Row = readonly [name: string, shortId: string, hint: string, language?: VoiceLanguage]
const rows: Record<VoiceCategory, readonly Row[]> = {
  general: [
    ['Vivi', 'zh_female_vv', '通用配音'], ['小何', 'zh_female_xiaohe', '日常口播'], ['云舟', 'zh_male_m191', '通用配音'],
    ['小天', 'zh_male_taocheng', '通用配音'], ['团子', 'zh_female_tuanzi', '通用配音'], ['刘飞', 'zh_male_liufei', '日常口播'],
    ['魅力苏菲', 'zh_female_sophie', '日常口播'], ['清新女声', 'zh_female_qingxinnvsheng', '清新口播'],
    ['清澈梓梓', 'zh_female_qingchezizi', '清晰旁白'], ['阳光青年', 'zh_male_yangguangqingnian', '自然口播'],
    ['甜美小源', 'zh_female_tianmeixiaoyuan', '甜美口播'], ['甜美桃子', 'zh_female_tianmeitaozi', '甜美口播'],
    ['爽快思思', 'zh_female_shuangkuaisisi', '利落口播'], ['邻家女孩', 'zh_female_linjianvhai', '日常口播'], ['邻家男孩', 'zh_male_linjiananhai', '日常口播'],
    ['温暖阿虎', 'zh_male_wennuanahu', '日常口播'], ['活力小哥', 'zh_male_huolixiaoge', '活力口播'], ['开朗姐姐', 'zh_female_kailangjiejie', '活力口播'],
    ['开朗弟弟', 'zh_male_kailangdidi', '活力口播'], ['知性女声', 'zh_female_zhixingnv', '日常旁白'], ['清爽男大', 'zh_male_qingshuangnanda', '日常口播'],
    ['甜美悦悦', 'zh_female_tianmeiyueyue', '甜美口播'],
  ],
  video: [
    ['广告解说', 'zh_male_guanggaojieshuo', '广告与宣传'], ['磁性解说男声', 'zh_male_cixingjieshuonan', '视频解说'],
    ['流畅女声', 'zh_female_liuchangnv', '视频旁白'], ['儒雅逸辰', 'zh_male_ruyayichen', '视频旁白'],
    ['解说小明', 'zh_male_jieshuoxiaoming', '视频解说'], ['大壹', 'zh_male_dayi', '视频配音'],
    ['悬疑解说', 'zh_male_xuanyijieshuo', '悬疑旁白'], ['TVB女声', 'zh_female_tvbnv', '影视配音风格'], ['译制片男', 'zh_male_yizhipiannan', '影视配音风格'],
    ['鸡汤女', 'zh_female_jitangnv', '短视频旁白'],
  ],
  story: [
    ['温柔小雅', 'zh_female_wenrouxiaoya', '温柔讲述'], ['温柔小哥', 'zh_male_wenrouxiaoge', '柔和叙述'], ['深夜播客', 'zh_male_shenyeboke', '播客旁白'],
    ['儿童绘本', 'zh_female_xiaoxue', '绘本朗读'], ['少儿故事', 'zh_female_shaoergushi', '故事朗读'], ['霸气青叔', 'zh_male_baqiqingshu', '有声书'],
    ['温柔妈妈', 'zh_female_wenroumama', '温柔讲述'], ['儒雅青年', 'zh_male_ruyaqingnian', '故事旁白'], ['文静毛毛', 'zh_female_wenjingmaomao', '故事旁白'],
    ['温柔淑女', 'zh_female_wenroushunv', '有声书'], ['心灵鸡汤', 'zh_female_xinlingjitang', '情感旁白'],
  ],
  character: [
    ['高冷御姐', 'zh_female_gaolengyujie', '角色对白'], ['高冷沉稳', 'zh_male_gaolengchenwen', '角色对白'],
    ['擎苍', 'zh_male_qingcang', '角色对白'], ['古风少御', 'zh_female_gufengshaoyu', '古风角色'], ['四郎', 'zh_male_silang', '古风角色'],
    ['知性灿灿', 'zh_female_cancan', '角色对白'], ['直率英子', 'zh_female_zhishuaiyingzi', '角色对白'], ['林潇', 'zh_female_linxiao', '角色对白'],
    ['玲玲姐姐', 'zh_female_lingling', '角色对白'], ['俏皮女声', 'zh_female_qiaopinv', '活泼对白'], ['傲娇霸总', 'zh_male_aojiaobazong', '角色对白'],
    ['婆婆', 'zh_female_popo', '长辈角色'], ['天才童声', 'zh_male_tiancaitongsheng', '童声角色'], ['奶气萌娃', 'zh_male_naiqimengwa', '童声角色'],
    ['少年梓辛', 'zh_male_shaonianzixin', '少年角色'], ['懒音绵宝', 'zh_male_lanyinmianbao', '趣味角色'],
    ['猴哥', 'zh_male_sunwukong', '趣味角色'], ['唐僧', 'zh_male_tangseng', '古风角色'], ['猪八戒', 'zh_male_zhubajie', '趣味角色'],
  ],
  education: [
    ['Tina老师', 'zh_female_yingyujiaoxue', '教学讲解'], ['暖阳女声', 'zh_female_kefunvsheng', '客服提示'],
    ['亲切女声', 'zh_female_qinqienv', '服务播报'], ['贴心女声', 'zh_female_tiexinnvsheng', '服务提示'],
    ['渊博小叔', 'zh_male_yuanboxiaoshu', '知识讲解'], ['东方浩然', 'zh_male_dongfanghaoran', '知识讲解'],
  ],
  foreign: [
    ['Tim', 'en_male_tim', '通用英语', '美式英语'], ['Dacey', 'en_female_dacey', '通用英语', '美式英语'], ['Stokie', 'en_female_stokie', '通用英语', '美式英语'],
    ['Ryan', 'en_male_ryan', '有声阅读', '美式英语'], ['Alex', 'en_male_alex', '视频配音', '美式英语'], ['Allison', 'en_female_allison', '视频配音', '美式英语'],
    ['Margaret', 'en_female_authoritative-informative', '有声阅读', '美式英语'], ['Jenny', 'en_female_jenny', '通用与客服', '美式英语'],
    ['Charlotte', 'en_female_authoritative-british', '教学与配音', '英式英语'], ['Russell', 'en_male_russell', '通用与教学', '英式英语'],
    ['Bonnie', 'ja_female_bv024', '通用与教学', '日语'], ['Ken', 'ja_male_bv524', '视频配音', '日语'], ['Poppy', 'ja_female_bv520', '角色配音', '日语'],
    ['Yusuke', 'ja_male_yusuke', '有声阅读', '日语'], ['Jay', 'ko_male_bv545', '视频配音', '韩语'], ['Momo', 'ko_female_bv546', '角色配音', '韩语'],
    ['Minho', 'ko_male_m03', '通用与客服', '韩语'],
    ['Simone', 'fr_female_fr_bv078', '视频配音', '法语'], ['Maurice', 'fr_male_fr_m29', '有声阅读', '法语'],
    ['Stella', 'de_female_bv081', '教学与客服', '德语'], ['Sven', 'de_male_sven', '通用与教学', '德语'],
    ['Mariano', 'es_male_mariano', '通用口播', '西班牙语'], ['Romina', 'es_female_romina', '通用口播', '西班牙语'], ['Migu', 'mx_male_migu', '有声阅读', '墨西哥西语'],
    ['Luca', 'it_male_luca', '有声阅读', '意大利语'], ['Eduardo-S', 'pt_male_eduardo-s', '有声阅读', '巴西葡萄牙语'],
    ['Cesna', 'id_female_cesna', '通用与客服', '印尼语'], ['Ikbal', 'id_male_ikbal', '通用与客服', '印尼语'],
    ['Hannah', 'vi_female_f01507b', '通用与客服', '越南语'], ['Angpao', 'th_male_angpao', '通用口播', '泰语'], ['Elle', 'th_female_elle', '通用口播', '泰语'],
    ['Hazeem', 'ms_male_hazeem', '通用口播', '马来语'], ['Qis', 'ms_female_qis', '通用口播', '马来语'],
    ['Jonathan-Palad', 'tl_male_jonathan-palad', '有声阅读', '菲律宾语'], ['Dina', 'ar_female_dina', '埃及口音 · 视频配音', '阿拉伯语'], ['Youssef', 'ar_male_youssef', '有声阅读', '阿拉伯语'],
  ],
}

export const voices: readonly CatalogVoice[] = (Object.keys(rows) as VoiceCategory[]).flatMap(category => rows[category].map(([name, shortId, hint, language = '中文']) => ({
  id: `${shortId}_uranus_bigtts`, name, hint, category, language, gender: shortId.includes('_female_') ? '女声' : '男声', supportsPrompt: !contextOnly.has(shortId),
})))
export const voiceById = new Map(voices.map(voice => [voice.id, voice]))
export const quickVoiceIds = ['zh_female_vv', 'zh_female_qingchezizi', 'zh_female_wenrouxiaoya', 'zh_male_yangguangqingnian', 'zh_male_wenrouxiaoge', 'zh_male_guanggaojieshuo'].map(id => `${id}_uranus_bigtts`)

export function filterVoices(query: string, category: VoiceCategory | 'all' = 'all', language: VoiceLanguage | 'all' = 'all', gender: CatalogVoice['gender'] | 'all' = 'all') {
  const terms = query.normalize('NFKC').trim().toLowerCase().split(/\s+/u).filter(Boolean)
  return voices.filter(v => (category === 'all' || category === v.category) && (language === 'all' || language === v.language) && (gender === 'all' || gender === v.gender)
    && terms.every(term => `${v.name} ${v.hint} ${v.language} ${v.gender} ${voiceCategories[v.category]} ${v.id}`.toLowerCase().includes(term)))
}
