// 中国地偶官方微博资料库（按上海/广州主要事务所分组）+ 链接团名识别 + 官博成员文案智能解析器
// 覆盖：STARRY / STAR 事务所、究极事务所 UltimaIdols、MOMENTIA、绮丽偶像日 KFC、真实文化 STAY REAL、ITOB、MINERAL 等沪粤主力团体！

export const COLOR_LEXICON = [
  { hex: '#6becc3', name: '薄荷曼波绿', keys: ['薄荷曼波绿', '薄水绿', '薄青色', '薄荷绿', '薄荷'] },
  { hex: '#00aa90', name: '葱绿色', keys: ['葱绿', '青绿', '孔雀绿'] },
  { hex: '#f9e2e6', name: '浅樱花粉', keys: ['浅樱粉', '淡樱粉'] },
  { hex: '#ff6fa5', name: '桃色', keys: ['桃色', '桃粉', '蜜桃粉', '玫瑰粉', 'rose pink', '樱花粉', '粉红', '粉色', '粉担', 'pink', '🩷', '💖', '💗', '🌸'] },
  { hex: '#e11d48', name: '莓色', keys: ['莓色', '珊瑚珠色', '珊瑚红', '草莓红', '酒红', '玫红', '洋红', '品红', 'magenta'] },
  { hex: '#ef4444', name: '赤红色', keys: ['赤色', '赤红', '绯红', '烈焰红', '正红', '红色', '红担', 'red', '❤️', '❤', '🔴', '🟥'] },
  { hex: '#7dd3fc', name: '粉蓝色', keys: ['粉蓝', '浅天蓝', '婴儿蓝'] },
  { hex: '#38bdf8', name: '水色', keys: ['水色', '空色', '天蓝', '天蓝色', '浅蓝', '冰川蓝', '冰蓝', 'sky', 'aqua', 'light blue', '🩵', '💧'] },
  { hex: '#2563eb', name: '宝石蓝', keys: ['宝石蓝', '深蓝', '深蓝色', '藏蓝', '皇家蓝', '蓝色', '蓝担', 'sapphire', 'blue', '💙', '🔵', '🟦'] },
  { hex: '#facc15', name: '柠檬黄', keys: ['柠檬黄', '鹅黄', '嫩黄', '黄色', '黄担', 'yellow', '💛', '🟡', '🟨'] },
  { hex: '#f59e0b', name: '金色', keys: ['山吹色', '金色', '金黄', '琥珀金', '香槟金', 'gold'] },
  { hex: '#fb923c', name: '元气橙', keys: ['橙色', '橘色', '橘红', '元气橙', '橙担', 'orange', '🧡', '🟠', '🟧'] },
  { hex: '#22c55e', name: '翠绿色', keys: ['翠绿', '嫩绿', '草绿', '森林绿', '绿色', '绿担', 'green', '💚', '🟢', '🟩'] },
  { hex: '#a855f7', name: '星云紫', keys: ['藤紫色', '香芋紫', '浅紫', '薰衣草紫', '星云紫', '深紫', '紫色', '紫担', 'purple', 'violet', '💜', '🟣', '🟪'] },
  { hex: '#cbd5e1', name: '月光银', keys: ['银色', '月光银', '银白', 'silver', '❄️'] },
  { hex: '#fff7ed', name: '奶油白', keys: ['奶油白', '奶白', '米白', '珍珠白'] },
  { hex: '#f8fafc', name: '纯白色', keys: ['月白色', '白色', '纯白', '雪白', '白担', 'white', '🤍', '⚪', '⬜'] },
  { hex: '#334155', name: '暗夜黑', keys: ['黑色', '暗黑', '曜石黑', '黑担', '黑白', 'black', '🖤', '⚫', '⬛'] },
  { hex: '#06b6d4', name: '青色', keys: ['青色', '青蓝', '赛博青', 'cyan', 'teal'] },
];

const DEFAULT_PALETTE = [
  { hex: '#ff5ca8', name: '樱花粉' },
  { hex: '#ef4444', name: '赤红色' },
  { hex: '#38bdf8', name: '水色' },
  { hex: '#facc15', name: '柠檬黄' },
  { hex: '#22c55e', name: '翠绿色' },
  { hex: '#a855f7', name: '星云紫' },
  { hex: '#f8fafc', name: '纯白色' },
  { hex: '#fb923c', name: '元气橙' },
];

const HAIR_POOL = ['#23172b', '#1b1622', '#3a241c', '#1c2438', '#2c1f24', '#33243b', '#1e2824', '#d8dee9'];

export const IDOL_AGENCIES = [
  { id: 'all', label: '全部事务所', weibo: '' },
  { id: 'starry', label: 'STAR / STARRY', weibo: '@STARRY_ENTERTAINMENT', cities: '上海 · 广州' },
  { id: 'ultima', label: '究极事务所 Ultima', weibo: '@Ultimaidols_official', cities: '上海 · 广州' },
  { id: 'momentia', label: 'MOMENTIA', weibo: '@MOMENTIA', cities: '广州' },
  { id: 'kfc', label: '绮丽偶像日 KFC', weibo: '@绮丽偶像日KileFestivalCity', cities: '上海 · 广州' },
  { id: 'jp-hit', label: '日系地偶人气金曲', weibo: 'B站高播放MV', cities: '东京 · 全国翻跳定番' },
  { id: 'other', label: '真实文化 / 沪粤热门', weibo: '', cities: '上海 · 广州' },
];

function makeMembers(groupKey, list) {
  return list.map((m, idx) => ({
    id: `${groupKey}-${idx + 1}`,
    name: m.name,
    en: m.en || m.name,
    color: m.color,
    colorName: m.colorName,
    weibo: m.weibo || '',
    hairColor: m.hairColor || HAIR_POOL[idx % HAIR_POOL.length],
    quote: m.quote || `${m.name}在舞台上看到你的${m.colorName}荧光棒啦！谢谢应援♡`,
  }));
}

export const CN_IDOL_GROUPS = [
  // ==================== 1. STAR / STARRY ENTERTAINMENT（上海 & 广州双核心） ====================
  {
    id: 'cn-starlight',
    agencyId: 'starry',
    agencyName: 'STAR / STARRY',
    name: 'StarLight',
    city: '上海',
    tag: 'STARRY · 上海王道',
    tagline: 'STARRY ENTERTAINMENT 旗下上海人气王道女子偶像团体',
    weiboHandle: '@STARRY_ENTERTAINMENT',
    weiboUrl: 'https://s.weibo.com/user?q=STARRY_ENTERTAINMENT',
    source: 'STARRY 官博 / 中国偶像Wiki',
    themeColor: '#7dd3fc',
    aliases: ['starlight', 'star light', '小遥haruka', '砂羽sawawa', '白鲸shiro'],
    members: makeMembers('stl', [
      { name: '小遥 Haruka', en: 'Haruka', color: '#7dd3fc', colorName: '浅天蓝' },
      { name: '小岛 Shima', en: 'Shima', color: '#ef4444', colorName: '红色' },
      { name: '童话 Douwa', en: 'Douwa', color: '#facc15', colorName: '黄色' },
      { name: '砂羽 Sawawa', en: 'Sawawa', color: '#a855f7', colorName: '紫色' },
      { name: '里里 Yurii', en: 'Yurii', color: '#f8fafc', colorName: '白色' },
      { name: '眠眠 Nemuru', en: 'Nemuru', color: '#ff5ca8', colorName: '粉色' },
      { name: '白鲸 Shiro', en: 'Shiro', color: '#6becc3', colorName: '薄水绿' },
    ]),
  },
  {
    id: 'cn-starwink',
    agencyId: 'starry',
    agencyName: 'STAR / STARRY',
    name: 'StarWinK',
    city: '上海',
    tag: 'STARRY · 闪耀王道',
    tagline: 'STARRY ENTERTAINMENT 旗下上海代表性女子地下偶像团体',
    weiboHandle: '@StarWinK_Official',
    weiboUrl: 'https://s.weibo.com/user?q=StarWinK',
    source: '官方微博 / 中国偶像Wiki',
    themeColor: '#a855f7',
    aliases: ['starwink', 'star wink', 'remiki', '熹熹'],
    members: makeMembers('sw', [
      { name: '熹熹 Remiki', en: 'Remiki', color: '#a855f7', colorName: '紫色', weibo: '@StarWinK_熹熹' },
      { name: '饼饼 Mochi', en: 'Mochi', color: '#facc15', colorName: '黄色', weibo: '@StarWinK_饼饼' },
      { name: '奈奈 Nana', en: 'Nana', color: '#fb923c', colorName: '橙色', weibo: '@StarWinK_奈奈' },
      { name: '羽悠 Yuu', en: 'Yuu', color: '#38bdf8', colorName: '水色', weibo: '@StarWinK_羽悠' },
    ]),
  },
  {
    id: 'cn-sparkle',
    agencyId: 'starry',
    agencyName: 'STAR / STARRY',
    name: 'Sparkle',
    city: '上海',
    tag: 'STARRY · 活力系',
    tagline: 'STARRY 旗下活跃于上海各 Livehouse 的元气女子偶像组合',
    weiboHandle: '@Sparkle_Official',
    weiboUrl: 'https://s.weibo.com/user?q=Sparkle%20%E5%9C%B0%E5%81%B6',
    source: '官方微博 / 中国偶像Wiki',
    themeColor: '#ff5ca8',
    aliases: ['sparkle', '菜籽kina', '凛华rinka'],
    members: makeMembers('spk', [
      { name: '菜籽 Kina', en: 'Kina', color: '#ff5ca8', colorName: '粉色' },
      { name: '三月 Mitsuki', en: 'Mitsuki', color: '#facc15', colorName: '黄色' },
      { name: '小宛 Yukari', en: 'Yukari', color: '#f8fafc', colorName: '白色' },
      { name: '凛华 Rinka', en: 'Rinka', color: '#ef4444', colorName: '红色' },
      { name: '日和 Hiyori', en: 'Hiyori', color: '#22c55e', colorName: '绿色' },
    ]),
  },
  {
    id: 'cn-staraxis',
    agencyId: 'starry',
    agencyName: 'STAR / STARRY',
    name: 'StarAxis (StarAx1s)',
    city: '上海',
    tag: 'STARRY · 电子摇滚',
    tagline: 'STARRY 旗下活跃于上海的电子摇滚风女子偶像团体',
    weiboHandle: '@StarAx1s',
    weiboUrl: 'https://s.weibo.com/user?q=StarAx1s',
    source: '官方微博 / 中国偶像Wiki',
    themeColor: '#2563eb',
    aliases: ['staraxis', 'starax1s', '須川kieru', '天照芥ririka', '海城shiyo'],
    members: makeMembers('stx', [
      { name: '須川 Kieru', en: 'Kieru', color: '#2563eb', colorName: '蓝色' },
      { name: '天照芥 RIRIKA', en: 'RIRIKA', color: '#a855f7', colorName: '紫色' },
      { name: '海城 Shiyo', en: 'Shiyo', color: '#38bdf8', colorName: '水色' },
      { name: '缘 Yukari', en: 'Yukari', color: '#ef4444', colorName: '红色' },
      { name: '無名 Hana', en: 'Hana', color: '#f8fafc', colorName: '白色' },
      { name: '小柴 Chai', en: 'Chai', color: '#facc15', colorName: '黄色' },
    ]),
  },
  {
    id: 'cn-starhoney',
    agencyId: 'starry',
    agencyName: 'STAR / STARRY',
    name: 'StarHoney',
    city: '广州',
    tag: 'STARRY · 广州超王道',
    tagline: '活跃于广州 MAO 的 STARRY 旗下超王道系女子偶像团体',
    weiboHandle: '@StarHoneyOfficial',
    weiboUrl: 'https://s.weibo.com/user?q=StarHoneyOfficial',
    source: '官方微博 / 中国偶像Wiki',
    themeColor: '#ff6fa5',
    aliases: ['starhoney', 'star honey', '恋恋renren', '恋恋生日', 'starry starhoney'],
    members: makeMembers('sh', [
      { name: '恋恋 Renren', en: 'Renren', color: '#ff6fa5', colorName: '桃色', weibo: '@StarHoney_恋恋' },
      { name: '梦梦 Yumeri', en: 'Yumeri', color: '#f8fafc', colorName: '白色', weibo: '@StarHoney_梦梦' },
      { name: '兔兔 Poppy', en: 'Poppy', color: '#38bdf8', colorName: '水色', weibo: '@StarHoney_兔兔' },
      { name: '小唯 Yui', en: 'Yui', color: '#facc15', colorName: '黄色', weibo: '@StarHoney_小唯' },
      { name: '白泠 Mio', en: 'Mio', color: '#ef4444', colorName: '赤色', weibo: '@StarHoney_白泠' },
      { name: '理理 Riri', en: 'Riri', color: '#a855f7', colorName: '紫色', weibo: '@StarHoney_理理' },
    ]),
  },
  {
    id: 'cn-sirius',
    agencyId: 'starry',
    agencyName: 'STAR / STARRY',
    name: 'SIRIUS',
    city: '广州',
    tag: 'STARRY · 广州',
    tagline: 'STARRY 旗下活跃于广州的星光系女子偶像团体',
    weiboHandle: '@SIRIUS_Official',
    weiboUrl: 'https://s.weibo.com/user?q=SIRIUS_Official',
    source: '官方微博 / 中国偶像Wiki',
    themeColor: '#2563eb',
    aliases: ['sirius', '天狼星sirius', '苋苋hiyu', '糖纸ameko', '灵婉rinwa'],
    members: makeMembers('srs', [
      { name: '梦梦 Yumeri', en: 'Yumeri', color: '#2563eb', colorName: '蓝色' },
      { name: '苋苋 Hiyu', en: 'Hiyu', color: '#22c55e', colorName: '绿色' },
      { name: '糖纸 Ameko', en: 'Ameko', color: '#ff5ca8', colorName: '粉色' },
      { name: '灵婉 Rinwa', en: 'Rinwa', color: '#a855f7', colorName: '紫色' },
    ]),
  },
  {
    id: 'cn-nebula',
    agencyId: 'starry',
    agencyName: 'STAR / STARRY',
    name: '弥漫星雲 Nebula',
    city: '广州',
    tag: 'STARRY · 广州',
    tagline: 'STARRY 旗下活跃于广州的星云梦幻系女子偶像团体',
    weiboHandle: '@弥漫星雲Official',
    weiboUrl: 'https://s.weibo.com/user?q=%E5%BC%A5%E6%BC%AB%E6%98%9F%E9%9B%B2Official',
    source: '官方微博 / 中国偶像Wiki',
    themeColor: '#38bdf8',
    aliases: ['弥漫星雲', '弥漫星云', 'nebula', '咲悠sakuyu', '七奈kaname'],
    members: makeMembers('nbl', [
      { name: '咲悠 Sakuyu', en: 'Sakuyu', color: '#38bdf8', colorName: '水色' },
      { name: '小南 Minami', en: 'Minami', color: '#f8fafc', colorName: '白色' },
      { name: '七奈 Kaname', en: 'Kaname', color: '#ff5ca8', colorName: '粉色' },
      { name: '优子 Yuuko', en: 'Yuuko', color: '#facc15', colorName: '黄色' },
    ]),
  },
  {
    id: 'cn-azuretrace',
    agencyId: 'starry',
    agencyName: 'STAR / STARRY',
    name: '空色轨迹 AzureTrace',
    city: '广州',
    tag: 'STARRY · 音游原创',
    tagline: '活跃于广州的音游概念原创女子地下偶像团体',
    weiboHandle: '@空色轨迹Official',
    weiboUrl: 'https://s.weibo.com/user?q=%E7%A9%BA%E8%89%B2%E8%BD%A8%E8%BF%B9Official',
    source: '官方微博 / 地偶情报馆',
    themeColor: '#38bdf8',
    aliases: ['空色轨迹', 'azuretrace', 'azure trace'],
    members: makeMembers('azt', [
      { name: 'Eriko', en: 'Eriko', color: '#ff5ca8', colorName: '粉色' },
      { name: 'Aina', en: 'Aina', color: '#ef4444', colorName: '赤色' },
      { name: 'Seiko', en: 'Seiko', color: '#2563eb', colorName: '蓝色' },
      { name: 'Mizu', en: 'Mizu', color: '#38bdf8', colorName: '水色' },
      { name: 'Duo', en: 'Duo', color: '#22c55e', colorName: '绿色' },
      { name: 'Kukkii', en: 'Kukkii', color: '#a855f7', colorName: '紫色' },
    ]),
  },
  {
    id: 'cn-starfairy',
    agencyId: 'starry',
    agencyName: 'STAR / STARRY',
    name: 'StarFairy',
    city: '华南 / 长沙',
    tag: 'STARRY · 华南联动',
    tagline: 'STARRY 旗下华南巡演联动系女子偶像团体',
    weiboHandle: '@StarFairy_official',
    weiboUrl: 'https://s.weibo.com/user?q=StarFairy_official',
    source: '官方微博 / 中国偶像Wiki',
    themeColor: '#ff5ca8',
    aliases: ['starfairy', 'star fairy', '七七nanachi', '卷卷ruma'],
    members: makeMembers('stf', [
      { name: '七七 nanachi', en: 'nanachi', color: '#ff5ca8', colorName: '粉色' },
      { name: '卷卷 Ruma', en: 'Ruma', color: '#ef4444', colorName: '红色' },
      { name: '婷子 Leilia', en: 'Leilia', color: '#facc15', colorName: '黄色' },
    ]),
  },

  // ==================== 2. 究极事务所 UltimaIdols Production（上海玖极文化） ====================
  {
    id: 'cn-ultima',
    agencyId: 'ultima',
    agencyName: '究极事务所 Ultima',
    name: '究極Ultima',
    city: '上海',
    tag: '究极 · 摇滚EDM传奇',
    tagline: 'UltimaIdols 旗舰高燃摇滚 EDM 偶像团体（上海/全国地偶现象级现场）',
    weiboHandle: '@究極Ultima_',
    weiboUrl: 'https://s.weibo.com/user?q=%E7%A9%B6%E6%A5%B5Ultima',
    source: 'UltimaIdols 官博 / 中国偶像Wiki',
    themeColor: '#2563eb',
    aliases: ['究极ultima', '究極ultima', 'ultima', '究极事务所', '小千chika', '渡边洛黎', '梦子yumeko'],
    members: makeMembers('ult', [
      { name: '小千 Chika', en: 'Chika', color: '#2563eb', colorName: '蓝色', weibo: '@小千Chika-ULTIMA' },
      { name: '渡边洛黎 Mio', en: 'Mio', color: '#a855f7', colorName: '紫色', weibo: '@渡边洛黎' },
      { name: '梦子 Yumeko', en: 'Yumeko', color: '#facc15', colorName: '黄色', weibo: '@夢子Yumeko-ULTIMA' },
      { name: '纸兔 RiKu', en: 'RiKu', color: '#22c55e', colorName: '绿色' },
      { name: '熹熹 Remiki', en: 'Remiki', color: '#f8fafc', colorName: '白色' },
    ]),
  },
  {
    id: 'cn-vortex',
    agencyId: 'ultima',
    agencyName: '究极事务所 Ultima',
    name: '惑星VORTEX',
    city: '上海 / 广州',
    tag: '究极 · 电子摇滚',
    tagline: 'UltimaIdols Production 旗下强节奏概念电子摇滚偶像团体',
    weiboHandle: '@惑星VORTEX',
    weiboUrl: 'https://s.weibo.com/user?q=%E6%83%91%E6%98%9FVORTEX',
    source: 'UltimaIdols 官博 / 中国偶像Wiki',
    themeColor: '#ef4444',
    aliases: ['惑星vortex', 'vortex', '小未mika', '小船chiyori', '星歌uta'],
    members: makeMembers('vtx', [
      { name: '小未 Mika', en: 'Mika', color: '#ef4444', colorName: '红色' },
      { name: '小船 CHIYORI', en: 'CHIYORI', color: '#2563eb', colorName: '蓝色' },
      { name: '星歌 UTA', en: 'UTA', color: '#ff6fa5', colorName: '赤粉色' },
      { name: '海羽 Rione', en: 'Rione', color: '#38bdf8', colorName: '水色' },
    ]),
  },
  {
    id: 'cn-lapislazuli',
    agencyId: 'ultima',
    agencyName: '究极事务所 Ultima',
    name: '碎夜瑠璃 LapisLazuli',
    city: '上海',
    tag: '究极 · 和风幻想',
    tagline: 'UltimaIdols 旗下高人气和风幻想系女子地下偶像团体',
    weiboHandle: '@碎夜瑠璃LapisLazuli',
    weiboUrl: 'https://s.weibo.com/user?q=%E7%A2%8E%E5%A4%9C%E7%91%A0%E7%92%83LapisLazuli',
    source: 'UltimaIdols 官博 / 成员微博',
    themeColor: '#a78bfa',
    aliases: ['碎夜瑠璃', '碎夜琉璃', 'lapislazuli', 'lapis lazuli', '珊珊shio', '梨梨子airi', '陌乌momoku', '夏烧eri', '烏野冬udon', '波子ramune'],
    members: makeMembers('lps', [
      { name: '珊珊 Shio', en: 'Shio', color: '#f43f5e', colorName: '珊瑚珠色', weibo: '@珊珊Shio-LapisLazuli' },
      { name: '梨梨子 Airi', en: 'Airi', color: '#f59e0b', colorName: '山吹色', weibo: '@梨梨子Airi-LapisLazuli' },
      { name: '陌乌 Momoku', en: 'Momoku', color: '#a78bfa', colorName: '藤紫色', weibo: '@陌乌Momoku-LapisLazuli' },
      { name: '夏烧 Eri', en: 'Eri', color: '#f1f5f9', colorName: '月白色', weibo: '@夏烧Eri-LapisLazuli' },
      { name: '烏野冬 Udon', en: 'Udon', color: '#5eead4', colorName: '薄青色', weibo: '@烏野冬Udon-LapisLazuli' },
      { name: '波子 Ramune', en: 'Ramune', color: '#38bdf8', colorName: '空色', weibo: '@波子Ramune-LapisLazuli' },
    ]),
  },
  {
    id: 'cn-annyx',
    agencyId: 'ultima',
    agencyName: '究极事务所 Ultima',
    name: 'ANNYX',
    city: '上海',
    tag: '究极 · 先锋酷炫',
    tagline: 'UltimaIdols Production 旗下上海先锋摇滚女子偶像团体',
    weiboHandle: '@ANNYX_official',
    weiboUrl: 'https://s.weibo.com/user?q=ANNYX_official',
    source: 'UltimaIdols 官博 / 中国偶像Wiki',
    themeColor: '#ef4444',
    aliases: ['annyx', 'anny x', 'imori', '小桥chiru', '松弥matsumi', '馬門渓mamenchi', '小茜akane', 'nell404'],
    members: makeMembers('anx', [
      { name: 'imori', en: 'imori', color: '#ef4444', colorName: '红色', weibo: '@imori-ANNYX' },
      { name: '小桥 Chiru', en: 'Chiru', color: '#facc15', colorName: '黄色', weibo: '@小桥Chiru-ANNYX' },
      { name: '松弥 Matsumi', en: 'Matsumi', color: '#f472b6', colorName: '玫瑰粉', weibo: '@松弥Matsumi-ANNYX' },
      { name: '馬門渓 Mamenchi', en: 'Mamenchi', color: '#a855f7', colorName: '紫色', weibo: '@馬門渓Mamenchi-ANNYX' },
      { name: '小茜 Akane', en: 'Akane', color: '#f8fafc', colorName: '白色', weibo: '@小茜Akane-ANNYX' },
      { name: 'NELL404', en: 'NELL404', color: '#cbd5e1', colorName: '银色', weibo: '@NELL404-ANNYX' },
    ]),
  },
  {
    id: 'cn-misology',
    agencyId: 'ultima',
    agencyName: '究极事务所 Ultima',
    name: 'Misology',
    city: '上海',
    tag: '究极 · 电子核摇滚',
    tagline: 'UltimaIdols 旗下硬核电子核摇滚系女子偶像团体',
    weiboHandle: '@Ultimaidols_official',
    weiboUrl: 'https://s.weibo.com/user?q=Misology%20%E5%9C%B0%E5%81%B6',
    source: 'UltimaIdols 官博 / 中国偶像Wiki',
    themeColor: '#ef4444',
    aliases: ['misology', '唯一ue', '琦琦kiki', '吉chizzu'],
    members: makeMembers('msl', [
      { name: '唯一 Ue', en: 'Ue', color: '#ef4444', colorName: '红色' },
      { name: '琦琦 Kiki', en: 'Kiki', color: '#facc15', colorName: '黄色' },
      { name: 'Panda', en: 'Panda', color: '#f8fafc', colorName: '黑白' },
      { name: '吉 Chizzu', en: 'Chizzu', color: '#2563eb', colorName: '蓝色' },
      { name: '小千 Chika', en: 'Chika', color: '#06b6d4', colorName: '青色' },
    ]),
  },

  // ==================== 3. MOMENTIA（广州核心主办与运营厂牌） ====================
  {
    id: 'cn-gozen4ji',
    agencyId: 'momentia',
    agencyName: 'MOMENTIA',
    name: '午前4時',
    city: '广州',
    tag: 'MOMENTIA · 广州直属',
    tagline: 'MOMENTIA 厂牌旗下活跃于广州 MAO 的情绪日系女子偶像团体',
    weiboHandle: '@午前4時_official',
    weiboUrl: 'https://s.weibo.com/user?q=%E5%8D%88%E5%89%8D4%E6%99%82',
    source: 'MOMENTIA 官博 / 中国偶像Wiki',
    themeColor: '#38bdf8',
    aliases: ['午前4時', '午前4时', '茶子tyako', '单曲kioku', '無名nanari'],
    members: makeMembers('g4j', [
      { name: '茶子 Tyako', en: 'Tyako', color: '#facc15', colorName: '黄色' },
      { name: '凛凛 Rin', en: 'Rin', color: '#2563eb', colorName: '蓝色' },
      { name: '单曲 Kioku', en: 'Kioku', color: '#38bdf8', colorName: '水色' },
      { name: '無名 NanaRi', en: 'NanaRi', color: '#ef4444', colorName: '红色' },
    ]),
  },
  {
    id: 'cn-meltic',
    agencyId: 'momentia',
    agencyName: 'MOMENTIA',
    name: 'Meltic',
    city: '广州',
    tag: 'MOMENTIA · 摇滚系',
    tagline: 'MOMENTIA 旗下广州摇滚风格新生代女子偶像团体',
    weiboHandle: '@Meltic_Official',
    weiboUrl: 'https://s.weibo.com/user?q=Meltic_Official',
    source: 'MOMENTIA 官博 / 中国偶像Wiki',
    themeColor: '#a855f7',
    aliases: ['meltic', '白夏shiroka'],
    members: makeMembers('mlt', [
      { name: '白夏 shiroka', en: 'shiroka', color: '#f8fafc', colorName: '白色' },
      { name: '富田', en: 'Tomita', color: '#7dd3fc', colorName: '粉蓝色' },
      { name: '璃子', en: 'Riko', color: '#a855f7', colorName: '紫色' },
      { name: 'Ria', en: 'Ria', color: '#06b6d4', colorName: '青色' },
    ]),
  },
  {
    id: 'cn-seafoam',
    agencyId: 'momentia',
    agencyName: 'MOMENTIA',
    name: 'SeaFoam',
    city: '广州',
    tag: 'MOMENTIA · 清新海泡',
    tagline: 'MOMENTIA 旗下寓意「海泡·透明起点」的广州新生代偶像团体',
    weiboHandle: '@SeaFoam_official',
    weiboUrl: 'https://s.weibo.com/user?q=SeaFoam_official',
    source: 'MOMENTIA 官博 / 中国偶像Wiki',
    themeColor: '#38bdf8',
    aliases: ['seafoam', 'sea foam', '弥优miyuu', '可娅kiya'],
    members: makeMembers('sfm', [
      { name: '弥优 Miyuu', en: 'Miyuu', color: '#2563eb', colorName: '蓝色' },
      { name: '可娅 Kiya', en: 'Kiya', color: '#38bdf8', colorName: '水色' },
      { name: '梨子 Ririko', en: 'Ririko', color: '#f8fafc', colorName: '白色' },
      { name: '戳戳 Choko', en: 'Choko', color: '#ff5ca8', colorName: '粉色' },
      { name: '七七 Kiki', en: 'Kiki', color: '#facc15', colorName: '黄色' },
    ]),
  },
  {
    id: 'cn-gfo4ce',
    agencyId: 'momentia',
    agencyName: 'MOMENTIA',
    name: 'G-FO4CE',
    city: '广州',
    tag: 'MOMENTIA · 广州新锐',
    tagline: '活跃于广州 MOMENTIA 拼盘与专场的新锐力量系组合',
    weiboHandle: '@MOMENTIA',
    weiboUrl: 'https://s.weibo.com/user?q=G-FO4CE',
    source: 'MOMENTIA 官博',
    themeColor: '#ef4444',
    aliases: ['g-fo4ce', 'gfo4ce', '鳄猫omo'],
    members: makeMembers('gf4', [
      { name: 'Cheri', en: 'Cheri', color: '#ef4444', colorName: '红色' },
      { name: 'Omo 鳄猫', en: 'Omo', color: '#2563eb', colorName: '蓝色' },
    ]),
  },

  // ==================== 4. 绮丽偶像日 KFC（上海 & 广州跨城厂牌） ====================
  {
    id: 'cn-kire',
    agencyId: 'kfc',
    agencyName: '绮丽偶像日 KFC',
    name: 'Kire',
    city: '上海',
    tag: '绮丽偶像日 · 上海主力',
    tagline: '绮丽偶像日 KFC 旗下上海高人气主力女子偶像团体',
    weiboHandle: '@Kire_info',
    weiboUrl: 'https://s.weibo.com/user?q=Kire_info',
    source: '绮丽偶像日官博 / 中国偶像Wiki',
    themeColor: '#ff5ca8',
    aliases: ['kire', '熊猫remua', '樱味aji', '小林juri', '叶凌00'],
    members: makeMembers('kir', [
      { name: '熊猫 Remua', en: 'Remua', color: '#2563eb', colorName: '蓝色', weibo: '@熊猫Remua-Kire' },
      { name: '樱味 Aji', en: 'Aji', color: '#22c55e', colorName: '绿色', weibo: '@樱味Aji-Kire' },
      { name: '小林 Juri', en: 'Juri', color: '#ff5ca8', colorName: '粉色', weibo: '@小林Juri-Kire' },
      { name: '叶凌 00', en: '00', color: '#ef4444', colorName: '红色', weibo: '@叶凌00-Kire' },
    ]),
  },
  {
    id: 'cn-kismetis',
    agencyId: 'kfc',
    agencyName: '绮丽偶像日 KFC',
    name: '绮幻人形 KisMetis',
    city: '广州',
    tag: '绮丽偶像日 · 广州代表',
    tagline: '绮丽偶像日 KFC 旗下以「绮幻游园梦」为主题的广州代表团',
    weiboHandle: '@绮幻人形KisMetis_official',
    weiboUrl: 'https://s.weibo.com/user?q=%E7%BB%AE%E5%B9%BB%E4%BA%BA%E5%BD%A2KisMetis',
    source: '官方微博 / 中国偶像Wiki',
    themeColor: '#f9e2e6',
    aliases: ['绮幻人形', 'kismetis', '飘飘fuwari', '茉哩molly', '饱饱mando'],
    members: makeMembers('ksm', [
      { name: '飘飘 Fuwari', en: 'Fuwari', color: '#f9e2e6', colorName: '樱花粉', weibo: '@飘飘Fuwari_绮幻人形' },
      { name: '茉哩 Molly', en: 'Molly', color: '#2563eb', colorName: '蓝色', weibo: '@茉哩Molly_绮幻人形' },
      { name: '饱饱 Mando', en: 'Mando', color: '#facc15', colorName: '黄色', weibo: '@饱饱Mando_绮幻人形' },
      { name: '摆摆 Yurari', en: 'Yurari', color: '#f8fafc', colorName: '白色' },
      { name: '猫宫 Moka', en: 'Moka', color: '#38bdf8', colorName: '蓝色' },
    ]),
  },
  {
    id: 'cn-parapara',
    agencyId: 'kfc',
    agencyName: '绮丽偶像日 KFC',
    name: 'Parapara',
    city: '广州',
    tag: 'KFC 广州常驻',
    tagline: '活跃于广州各大 Livehouse 与绮丽偶像日专场的活力女团',
    weiboHandle: '@Parapara_official',
    weiboUrl: 'https://s.weibo.com/user?q=Parapara%20%E5%9C%B0%E5%81%B6',
    source: '官方微博 / 中国偶像Wiki',
    themeColor: '#ff6fa5',
    aliases: ['parapara', '花澪mio', '银溪komori', '小棉mofu'],
    members: makeMembers('prp', [
      { name: '花澪 Mio', en: 'Mio', color: '#ff6fa5', colorName: '桃色' },
      { name: '银溪 Komori', en: 'Komori', color: '#ef4444', colorName: '红色' },
      { name: '小棉 Mofu', en: 'Mofu', color: '#f8fafc', colorName: '白色' },
      { name: '优梨 Yuri', en: 'Yuri', color: '#38bdf8', colorName: '水色' },
      { name: '佩佩 Kinaki', en: 'Kinaki', color: '#22c55e', colorName: '绿色' },
      { name: '妮娅 Nya', en: 'Nya', color: '#a855f7', colorName: '紫色' },
    ]),
  },

  // ==================== 5. 真实文化 STAY REAL / ITOB / MINERAL / 沪粤热门独立团 ====================
  {
    id: 'cn-beginmidnight',
    agencyId: 'other',
    agencyName: 'UFO 偶像 / 重型独立',
    name: '凌晨12点 Begin Midnight',
    city: '上海 / 福州',
    tag: '重型摇滚 · 电子核',
    tagline: '以重型摇滚与电子核炸裂现场闻名的中国地下偶像团体（官博 @凌晨12点_Official）',
    weiboHandle: '@凌晨12点_Official',
    weiboUrl: 'https://s.weibo.com/user?q=%E5%87%8C%E6%99%A812%E7%82%B9_Official',
    source: '官方微博 / 中国偶像Wiki',
    themeColor: '#2563eb',
    aliases: ['凌晨12点', '凌晨十二点', 'begin midnight', 'beginmidnight', '午前零時まで', 'aoyi', 'mina', 'akiyo'],
    members: makeMembers('bm', [
      { name: 'Aoyi', en: 'Aoyi', color: '#2563eb', colorName: '蓝色', weibo: '@凌晨12点_Official' },
      { name: 'Mina', en: 'Mina', color: '#a855f7', colorName: '紫色', weibo: '@凌晨12点_Official' },
      { name: 'Akiyo', en: 'Akiyo', color: '#facc15', colorName: '黄色', weibo: '@凌晨12点_Official' },
    ]),
  },
  {
    id: 'cn-serenitas',
    agencyId: 'other',
    agencyName: '上海清新王道',
    name: '青空日记 Serenitas',
    city: '上海',
    tag: '上海 · 清新王道',
    tagline: '活跃于上海及 Starry Fes 等各大拼盘现场的清新王道系女子偶像团体',
    weiboHandle: '@青空日记Serenitas',
    weiboUrl: 'https://s.weibo.com/user?q=%E9%9D%92%E7%A9%BA%E6%97%A5%E8%AE%B0Serenitas',
    source: '官方微博 / 中国偶像Wiki',
    themeColor: '#38bdf8',
    aliases: ['青空日记', '青空日記', 'serenitas', '青空日记serenitas', '纸盒', '沾沾', '饺神', '玖九', '小肉', '咩咩'],
    members: makeMembers('srn', [
      { name: '纸盒', en: 'Zhihe', color: '#facc15', colorName: '黄色', weibo: '@青空日记-纸盒' },
      { name: '沾沾', en: 'Zhanzhan', color: '#f8fafc', colorName: '白色', weibo: '@青空日记-沾沾' },
      { name: '饺神', en: 'Jiaoshen', color: '#a855f7', colorName: '紫色', weibo: '@青空日记-饺神' },
      { name: 'Sora', en: 'Sora', color: '#ef4444', colorName: '红色', weibo: '@青空日记-Sora' },
      { name: '玖九', en: 'Jiujiu', color: '#2563eb', colorName: '蓝色', weibo: '@青空日记-玖九' },
      { name: '小肉', en: 'Xiaorou', color: '#fb923c', colorName: '橙色', weibo: '@青空日记-小肉' },
      { name: '咩咩', en: 'Miemie', color: '#ff5ca8', colorName: '粉色', weibo: '@青空日记-咩咩' },
    ]),
  },
  {
    id: 'cn-real1ty',
    agencyId: 'other',
    agencyName: '真实文化 STAY REAL',
    name: 'REAL1TY',
    city: '上海',
    tag: '真实文化 · 头部团',
    tagline: '真实文化 STAY REAL 计划上海头部女子偶像团体',
    weiboHandle: '@REALITY_OFFICIAL',
    weiboUrl: 'https://s.weibo.com/user?q=REAL1TY%20%E5%9C%B0%E5%81%B6',
    source: '官方微博 / 中国偶像Wiki',
    themeColor: '#ef4444',
    aliases: ['real1ty', 'stay real', '周雪yuki', '点点noriko'],
    members: makeMembers('r1', [
      { name: '周雪 Yuki', en: 'Yuki', color: '#ff5ca8', colorName: '粉色' },
      { name: '饼饼 Yakimo', en: 'Yakimo', color: '#38bdf8', colorName: '天蓝色' },
      { name: '点点 Noriko', en: 'Noriko', color: '#ef4444', colorName: '红色' },
      { name: '小飞 Tobi', en: 'Tobi', color: '#2563eb', colorName: '深蓝色' },
      { name: '澪空 Sora', en: 'Sora', color: '#f8fafc', colorName: '白色' },
      { name: '叶子 Youko', en: 'Youko', color: '#22c55e', colorName: '绿色' },
      { name: '小圆 Madoka', en: 'Madoka', color: '#a855f7', colorName: '紫色' },
      { name: '长安 Anna', en: 'Anna', color: '#facc15', colorName: '黄色' },
    ]),
  },
  {
    id: 'cn-mirage',
    agencyId: 'other',
    agencyName: '真实文化系 / 新体制',
    name: '月令时 Mirage',
    city: '上海',
    tag: '上海 · 新体制',
    tagline: '以细腻旋律与燃系现场著称的上海偶像团体',
    weiboHandle: '@月令时Mirage',
    weiboUrl: 'https://s.weibo.com/user?q=%E6%9C%88%E4%BB%A4%E6%97%B6Mirage',
    source: '官方微博 / 中国偶像Wiki',
    themeColor: '#a855f7',
    aliases: ['月令时', 'mirage', '月令时mirage'],
    members: makeMembers('mr', [
      { name: '小南 MINA', en: 'MINA', color: '#ef4444', colorName: '红色' },
      { name: '霁幽 yoyo', en: 'yoyo', color: '#fb923c', colorName: '橙色' },
      { name: '北北 KATO', en: 'KATO', color: '#38bdf8', colorName: '水色' },
      { name: '黑泽 Yoru', en: 'Yoru', color: '#2563eb', colorName: '蓝色' },
      { name: '磷 Rin', en: 'Rin', color: '#a855f7', colorName: '紫色' },
      { name: '星泪 Rui', en: 'Rui', color: '#ff5ca8', colorName: '粉色' },
    ]),
  },
  {
    id: 'cn-yumedoll',
    agencyId: 'other',
    agencyName: '上海独立王道',
    name: '夢㒖 YUMEDOLL',
    city: '上海',
    tag: '上海王道系',
    tagline: '活跃于上海的王道梦幻女子偶像团体',
    weiboHandle: '@YUMEDOLL',
    weiboUrl: 'https://s.weibo.com/user?q=YUMEDOLL',
    source: '官方微博 / 中国偶像Wiki',
    themeColor: '#38bdf8',
    aliases: ['yumedoll', '夢㒖', '梦偶', '芽依yayi'],
    members: makeMembers('yd', [
      { name: '芽依 Yayi', en: 'Yayi', color: '#38bdf8', colorName: '水色', weibo: '@YUMEDOLL-芽依0306' },
      { name: '夏悠 Nayuyu', en: 'Nayuyu', color: '#ef4444', colorName: '红色', weibo: '@YUMEDOLL-夏悠1224' },
      { name: '佑酱 Miyoo', en: 'Miyoo', color: '#ff6fa5', colorName: '桃色', weibo: '@YUMEDOLL-佑酱1201' },
      { name: '芙芙 nini', en: 'nini', color: '#facc15', colorName: '黄色', weibo: '@YUMEDOLL-芙芙0421' },
      { name: '茄茄 neinei', en: 'neinei', color: '#f8fafc', colorName: '白色', weibo: '@YUMEDOLL-茄茄0421' },
      { name: '汐奈 Hinaka', en: 'Hinaka', color: '#22c55e', colorName: '绿色', weibo: '@YUMEDOLL-汐奈0728' },
      { name: '小铁 TT', en: 'TT', color: '#a855f7', colorName: '紫色', weibo: '@YUMEDOLL-小铁0820' },
    ]),
  },
  {
    id: 'cn-psychelles',
    agencyId: 'other',
    agencyName: '上海王道蝶系',
    name: '她蝶效应 Psychelles',
    city: '上海',
    tag: '王道蝶系',
    tagline: '以上海为中心活动的王道蝶系女子偶像团体',
    weiboHandle: '@她蝶效应Psychelles',
    weiboUrl: 'https://s.weibo.com/user?q=%E5%A5%B9%E8%9D%B6%E6%95%88%E5%BA%94',
    source: '官方微博 / 中国偶像Wiki',
    themeColor: '#ff5ca8',
    aliases: ['她蝶效应', 'psychelles', '步梦ayumu', '熠然yrane'],
    members: makeMembers('psy', [
      { name: '步梦 Ayumu', en: 'Ayumu', color: '#f8fafc', colorName: '白色' },
      { name: '熠然 Yrane', en: 'Yrane', color: '#f59e0b', colorName: '金色' },
      { name: '花凛 Karin', en: 'Karin', color: '#ff5ca8', colorName: '粉色' },
      { name: '鹿小雨', en: 'Xiaoyu', color: '#22c55e', colorName: '绿色' },
      { name: '莓宝', en: 'Meibao', color: '#e11d48', colorName: '莓色' },
    ]),
  },
  {
    id: 'cn-affloret',
    agencyId: 'other',
    agencyName: '上海花语系',
    name: '花与心事 Affloret',
    city: '上海',
    tag: '花语系王道',
    tagline: '上海高人气花系女子地下偶像团体',
    weiboHandle: '@花与心事Affloret',
    weiboUrl: 'https://s.weibo.com/user?q=%E8%8A%B1%E4%B8%8E%E5%BF%83%E4%BA%8B',
    source: '官方微博 / 中国偶像Wiki',
    themeColor: '#e879f9',
    aliases: ['花与心事', 'affloret', '花与心事affloret'],
    members: makeMembers('aff', [
      { name: '伽贝', en: 'Jiabei', color: '#f8fafc', colorName: '白色', weibo: '@花与心事-伽贝' },
      { name: '菲尼 Fini', en: 'Fini', color: '#fb923c', colorName: '橙色', weibo: '@菲尼Fini_' },
      { name: '小爱 Ai', en: 'Ai', color: '#e879f9', colorName: '洋红色' },
      { name: '饭籽 Koniko', en: 'Koniko', color: '#2563eb', colorName: '宝石蓝' },
      { name: '小奏 Rhythm', en: 'Rhythm', color: '#ff5ca8', colorName: '粉色' },
      { name: '夏悠 Nayuyu', en: 'Nayuyu', color: '#ef4444', colorName: '红色' },
    ]),
  },
  {
    id: 'cn-sizzle',
    agencyId: 'other',
    agencyName: 'ITOB 事务所',
    name: '蛋黄派 Sizzle',
    city: '上海 / 杭州',
    tag: 'ITOB · 元气王道',
    tagline: '活跃于上海与杭州的元气王道系女子地下偶像团体',
    weiboHandle: '@蛋黄派Sizzle',
    weiboUrl: 'https://s.weibo.com/user?q=%E8%9B%8B%E9%BB%84%E6%B4%BESizzle',
    source: '官方微博 / 中国偶像Wiki',
    themeColor: '#6becc3',
    aliases: ['蛋黄派', 'sizzle', '蛋黄派sizzle', '白米hakumai', '贝卡becca'],
    members: makeMembers('sz', [
      { name: '白米 Hakumai', en: 'Hakumai', color: '#38bdf8', colorName: '水色', weibo: '@白米Hakumai-蛋黄派Sizzle' },
      { name: '贝卡 Becca', en: 'Becca', color: '#6becc3', colorName: '薄荷曼波绿', weibo: '@贝卡Becca-蛋黄派Sizzle' },
      { name: '荔七 Litchi', en: 'Litchi', color: '#ff5ca8', colorName: '粉色', weibo: '@荔七Litchi-蛋黄派Sizzle' },
      { name: '小弥 Mikuru', en: 'Mikuru', color: '#facc15', colorName: '黄色', weibo: '@小弥Mikuru-蛋黄派Sizzle' },
      { name: '猫猫敏 Neko', en: 'Neko', color: '#fb923c', colorName: '橙色', weibo: '@猫猫敏Neko-蛋黄派Sizzle' },
    ]),
  },
  {
    id: 'cn-null',
    agencyId: 'other',
    agencyName: '上海概念系',
    name: 'NULL空值变量',
    city: '上海',
    tag: '上海 · 概念系',
    tagline: '活跃于上海的赛博概念女子地下偶像团体',
    weiboHandle: '@NULL空值变量',
    weiboUrl: 'https://s.weibo.com/user?q=NULL%E7%A9%BA%E5%80%BC%E5%8F%98%E9%87%8F',
    source: '官方微博 / 中国偶像Wiki',
    themeColor: '#facc15',
    aliases: ['null空值变量', '空值变量', '兮仔memocy', '星诺noya'],
    members: makeMembers('nul', [
      { name: '兮仔 Memocy', en: 'Memocy', color: '#facc15', colorName: '黄色' },
      { name: '星诺 Noya', en: 'Noya', color: '#a855f7', colorName: '紫色' },
      { name: '瓜瓜 Uri', en: 'Uri', color: '#f8fafc', colorName: '白色' },
      { name: '荧惑 Phoenix', en: 'Phoenix', color: '#ef4444', colorName: '红色' },
      { name: '小巡 Meguru', en: 'Meguru', color: '#fb923c', colorName: '橙色' },
      { name: '十秒 Azusa', en: 'Azusa', color: '#22c55e', colorName: '绿色' },
    ]),
  },
  {
    id: 'cn-magicalcontract',
    agencyId: 'other',
    agencyName: '广州独立王道',
    name: '恋音契约 Magical Contract',
    city: '广州',
    tag: '广州魔法王道',
    tagline: '活跃于广州 Livehouse 的超人气王道地下偶像团体',
    weiboHandle: '@恋音契约',
    weiboUrl: 'https://s.weibo.com/user?q=%E6%81%8B%E9%9F%B3%E5%A5%91%E7%BA%A6',
    source: '官方微博 / 中国偶像Wiki',
    themeColor: '#ff5ca8',
    aliases: ['恋音契约', 'magical contract', 'magicalcontract', '加澜', '阿漓', '法儿', '玉子', '阿白omochi'],
    members: makeMembers('mc', [
      { name: '加澜 aika', en: 'aika', color: '#ff5ca8', colorName: '粉色', weibo: '@加澜aika_恋音契约' },
      { name: '阿漓 himeri', en: 'himeri', color: '#ef4444', colorName: '红色', weibo: '@阿漓himeri_恋音契约' },
      { name: '法儿 fuwari', en: 'fuwari', color: '#38bdf8', colorName: '水色', weibo: '@法儿fuwari_恋音契约' },
      { name: '玉子 tamako', en: 'tamako', color: '#facc15', colorName: '黄色', weibo: '@玉子tamako_恋音契约' },
      { name: '阿白 omochi', en: 'omochi', color: '#fff7ed', colorName: '奶油白', weibo: '@阿白omochi_恋音契约' },
    ]),
  },
  {
    id: 'cn-miraitowa',
    agencyId: 'other',
    agencyName: 'MINERAL 事务所',
    name: '镜中世界 MiraiTowa',
    city: '广州',
    tag: 'MINERAL · 广州',
    tagline: '广州 MINERAL 旗下的人气女子偶像团体',
    weiboHandle: '@镜中世界MiraiTowa_OFFICIAL',
    weiboUrl: 'https://s.weibo.com/user?q=%E9%95%9C%E4%B8%AD%E4%B8%96%E7%95%8CMiraiTowa',
    source: '官方微博 / 中国偶像Wiki',
    themeColor: '#38bdf8',
    aliases: ['镜中世界', 'miraitowa', '镜中世界miraitowa', '蜗牛muli'],
    members: makeMembers('mt', [
      { name: '蜗牛 Muli', en: 'Muli', color: '#ff5ca8', colorName: '粉色', weibo: '@蜗牛Muli_MiraiTowa' },
      { name: '薄荷 Minto', en: 'Minto', color: '#f8fafc', colorName: '白色' },
      { name: '吐司 Tosuto', en: 'Tosuto', color: '#38bdf8', colorName: '水色' },
      { name: '希希 Saki', en: 'Saki', color: '#ef4444', colorName: '红色' },
      { name: '妙妙 Myona', en: 'Myona', color: '#fb923c', colorName: '橙色' },
    ]),
  },
  {
    id: 'cn-token',
    agencyId: 'other',
    agencyName: '上海独立地偶',
    name: 'Token',
    city: '上海',
    tag: '上海地偶',
    tagline: '活跃于上海的个性女子地下偶像团体',
    weiboHandle: '@Token_Official',
    weiboUrl: 'https://s.weibo.com/user?q=Token%20%E5%9C%B0%E5%81%B6',
    source: '官方微博 / 中国偶像Wiki',
    themeColor: '#ef4444',
    aliases: ['token', '猫敏miyo', '淼淼hisame'],
    members: makeMembers('tk', [
      { name: '猫敏 Miyo', en: 'Miyo', color: '#ef4444', colorName: '红色' },
      { name: '淼淼 Hisame', en: 'Hisame', color: '#38bdf8', colorName: '水色' },
      { name: 'Noa', en: 'Noa', color: '#a855f7', colorName: '紫色' },
      { name: 'Kuna', en: 'Kuna', color: '#facc15', colorName: '黄色' },
    ]),
  },
  {
    id: 'cn-lumina',
    agencyId: 'other',
    agencyName: '广州独立地偶',
    name: 'Lumina',
    city: '广州',
    tag: '广州地偶',
    tagline: '活跃于广州 Livehouse 的闪耀女子偶像团体',
    weiboHandle: '@Lumina_Official',
    weiboUrl: 'https://s.weibo.com/user?q=Lumina%20%E5%9C%B0%E5%81%B6',
    source: '官方微博 / 中国偶像Wiki',
    themeColor: '#a855f7',
    aliases: ['lumina', '巫歌yokiko', '涂小喵'],
    members: makeMembers('lm', [
      { name: '巫歌 Yokiko', en: 'Yokiko', color: '#a855f7', colorName: '紫色' },
      { name: 'Nakona', en: 'Nakona', color: '#facc15', colorName: '黄色' },
      { name: '涂小喵 Tutu', en: 'Tutu', color: '#ef4444', colorName: '红色' },
      { name: '唯一 Yuii', en: 'Yuii', color: '#38bdf8', colorName: '蓝色' },
      { name: 'Kaeru', en: 'Kaeru', color: '#ff5ca8', colorName: '粉色' },
    ]),
  },
  {
    id: 'cn-chronostower',
    agencyId: 'other',
    agencyName: '上海 2.5 次元',
    name: 'ChronosTower',
    city: '上海',
    tag: '2.5次元地偶',
    tagline: '来自上海的 2.5 次元世界观地下偶像团体',
    weiboHandle: '@ChronosTower',
    weiboUrl: 'https://s.weibo.com/user?q=ChronosTower',
    source: '官方微博 / 中国偶像Wiki',
    themeColor: '#38bdf8',
    aliases: ['chronostower', 'chronos tower', '阿尔希斯', '夏澄栞礼'],
    members: makeMembers('ct', [
      { name: '阿尔希斯', en: 'Alcis', color: '#38bdf8', colorName: '蓝色' },
      { name: '魘夢月', en: 'Enmu', color: '#a855f7', colorName: '紫色' },
      { name: '夏澄栞礼', en: 'Shiori', color: '#ff5ca8', colorName: '粉色' },
      { name: '藤原真理', en: 'Mari', color: '#ef4444', colorName: '红色' },
    ]),
  },
  {
    id: 'cn-mirugumi',
    agencyId: 'other',
    agencyName: '上海人气地偶',
    name: 'MIRUGUMI',
    city: '上海',
    tag: '王道元气 · 网易云+B站',
    tagline: '活跃于上海世界树剧场与新歌空间的高人气王道元气女团',
    weiboHandle: '@MIRUGUMI_Official',
    weiboUrl: 'https://s.weibo.com/user?q=MIRUGUMI',
    source: '官方微博 / 网易云音乐',
    themeColor: '#ff6fa5',
    aliases: ['mirugumi', '夏色苏打', '小桃'],
    members: makeMembers('mrg', [
      { name: '小桃 Momo', en: 'Momo', color: '#ff6fa5', colorName: '桃粉色' },
      { name: '小绒 Rong', en: 'Rong', color: '#f8fafc', colorName: '纯白色' },
      { name: '豆腐 Tofu', en: 'Tofu', color: '#facc15', colorName: '柠檬黄' },
      { name: '鱼籽 Yuzi', en: 'Yuzi', color: '#38bdf8', colorName: '水色' },
      { name: '袭 Xi', en: 'Xi', color: '#a855f7', colorName: '星云紫' },
    ]),
  },
  {
    id: 'cn-shuangjiang',
    agencyId: 'other',
    agencyName: '上海国风地偶',
    name: '霜降魔法部',
    city: '上海',
    tag: '国风原创 · 高播放MV',
    tagline: '上海高人气国风原创地下偶像团体，代表作《天下第一小神仙》',
    weiboHandle: '@霜降魔法部',
    weiboUrl: 'https://s.weibo.com/user?q=%E9%9C%9C%E9%99%8D%E9%AD%94%E6%B3%95%E9%83%A8',
    source: 'B站官方频道 / 官博',
    themeColor: '#ef4444',
    aliases: ['霜降魔法部', '天下第一小神仙'],
    members: makeMembers('sjm', [
      { name: '赤霜', en: 'Chishuang', color: '#ef4444', colorName: '赤红色' },
      { name: '青璃', en: 'Qingli', color: '#38bdf8', colorName: '水色' },
      { name: '云裳', en: 'Yunshang', color: '#facc15', colorName: '琥珀金' },
      { name: '桃夭', en: 'Taoyao', color: '#ff5ca8', colorName: '樱花粉' },
      { name: '月白', en: 'Yuebai', color: '#f8fafc', colorName: '月白色' },
    ]),
  },
  {
    id: 'cn-fansirecord',
    agencyId: 'other',
    agencyName: '西南破圈原创',
    name: '反思Record!',
    city: '云南 / 巡演',
    tag: '民族风破圈 · 5.4万播MV',
    tagline: 'B站破圈热播民族风原创地下偶像团体，代表作《阿兴皮尼哩!》',
    weiboHandle: '@反思Record',
    weiboUrl: 'https://s.weibo.com/user?q=%E5%8F%8D%E6%80%9DRecord',
    source: 'B站官方频道',
    themeColor: '#fb923c',
    aliases: ['反思record', '阿兴皮尼哩'],
    members: makeMembers('fsr', [
      { name: '小夏', en: 'Xia', color: '#fb923c', colorName: '元气橙' },
      { name: '阿禾', en: 'Ahe', color: '#22c55e', colorName: '翠绿色' },
      { name: '星彩', en: 'Xingcai', color: '#ef4444', colorName: '烈焰红' },
      { name: '月瑶', en: 'Yueyao', color: '#38bdf8', colorName: '天蓝色' },
    ]),
  },
  // ==================== 日系地偶超人气定番金曲团体（中国地偶圈必听必打Call！） ====================
  {
    id: 'jp-ilife',
    agencyId: 'jp-hit',
    agencyName: 'HEROINES / 日系顶流',
    name: 'iLiFE!',
    city: '东京 / 中日必打定番',
    tag: 'HEROINES · 百万再生神曲',
    tagline: '地下偶像打Call教科书《偶像生活新手包 / 典藏包》原唱现象级女团',
    weiboHandle: '@iLiFE_official',
    weiboUrl: 'https://s.weibo.com/user?q=iLiFE',
    source: 'HEROINES 官方 / B站高播Call教学',
    themeColor: '#ff5ca8',
    aliases: ['ilife', 'i-life', '偶像生活新手包', '偶像生活典藏包', 'アイドルライフスターターパック', 'アイドルライフエクストラパック', 'あいらいふ'],
    members: makeMembers('ilf', [
      { name: '心花りり (Riri)', en: 'Riri', color: '#ef4444', colorName: '红色' },
      { name: 'あいす (Ice)', en: 'Ice', color: '#f8fafc', colorName: '白色' },
      { name: '福丸うさ (Usa)', en: 'Usa', color: '#facc15', colorName: '黄色' },
      { name: '若葉のあ (Noa)', en: 'Noa', color: '#22c55e', colorName: '绿色' },
      { name: '空詩かれん (Karen)', en: 'Karen', color: '#2563eb', colorName: '蓝色' },
      { name: '小熊まむ (Mamu)', en: 'Mamu', color: '#fb923c', colorName: '橙色' },
    ]),
  },
  {
    id: 'jp-yoruami',
    agencyId: 'jp-hit',
    agencyName: 'HEROINES / 日系顶流',
    name: '夜光性アミューズ',
    city: '东京 / HEROINES',
    tag: 'HEROINES · 45万播直拍',
    tagline: 'HEROINES 旗舰夜游系人气偶像团体，B站高人气《えっと干支がーる》',
    weiboHandle: '@Yoruami_official',
    weiboUrl: 'https://s.weibo.com/user?q=%E5%A4%9C%E5%85%89%E6%80%A7',
    source: 'HEROINES 官方 / B站高播直拍',
    themeColor: '#a855f7',
    aliases: ['夜光性アミューズ', '夜光性', 'yoruami', '神乐日菜子', '神楽ひなこ', 'えっと干支がーる'],
    members: makeMembers('yrm', [
      { name: '神楽ひなこ', en: 'Hinako', color: '#ff5ca8', colorName: '粉色' },
      { name: '白空こあい', en: 'Koai', color: '#f8fafc', colorName: '白色' },
      { name: 'みぽたぽた', en: 'Mipotapota', color: '#ef4444', colorName: '红色' },
      { name: 'ふてこ', en: 'Futeko', color: '#a855f7', colorName: '紫色' },
      { name: '炎谷莉奈', en: 'Rina', color: '#fb923c', colorName: '橙色' },
    ]),
  },
  {
    id: 'jp-utage',
    agencyId: 'jp-hit',
    agencyName: '日系狂欢定番',
    name: 'UtaGe!（宴）',
    city: '东京 / 大字T原型',
    tag: '宴大字T · 开圈狂欢神曲',
    tagline: '以极致热烈现场与「宴」大字T闻名的日系地下偶像代表团',
    weiboHandle: '@info_UtaGe',
    weiboUrl: 'https://s.weibo.com/user?q=UtaGe',
    source: 'UtaGe! 官方 MV',
    themeColor: '#ef4444',
    aliases: ['utage', 'party high', 'さよならトワイライト'],
    members: makeMembers('utg', [
      { name: '茜音ぱぴこ', en: 'Papiko', color: '#ef4444', colorName: '红色' },
      { name: '伊吹うに', en: 'Uni', color: '#facc15', colorName: '黄色' },
      { name: '羽賀うるな', en: 'Uruna', color: '#38bdf8', colorName: '水色' },
      { name: '咲乃ゆい', en: 'Yui', color: '#ff5ca8', colorName: '粉色' },
      { name: '葉月みう', en: 'Miu', color: '#22c55e', colorName: '绿色' },
    ]),
  },
  {
    id: 'jp-appare',
    agencyId: 'jp-hit',
    agencyName: '日系王道沸腾',
    name: 'Appare!',
    city: '东京 / 武道馆级地偶',
    tag: '开圈神曲 · ぱぴぷぺPOP!',
    tagline: '以《ぱぴぷぺPOP!》席卷中日地下偶像翻跳与开圈现场的超人气女团',
    weiboHandle: '@official_appare',
    weiboUrl: 'https://s.weibo.com/user?q=Appare',
    source: 'Appare! 官方 MV',
    themeColor: '#38bdf8',
    aliases: ['appare', 'ぱぴぷぺpop', '天晴'],
    members: makeMembers('apr', [
      { name: '朝比奈れい', en: 'Rei', color: '#ef4444', colorName: '红色' },
      { name: '永堀ゆめ', en: 'Yume', color: '#22c55e', colorName: '绿色' },
      { name: '藤宮めい', en: 'Mei', color: '#f8fafc', colorName: '白色' },
      { name: '七瀬れあ', en: 'Rea', color: '#facc15', colorName: '黄色' },
      { name: '藍井すず', en: 'Suzu', color: '#2563eb', colorName: '蓝色' },
      { name: '橋本あみ', en: 'Ami', color: '#ff5ca8', colorName: '粉色' },
    ]),
  },
  {
    id: 'jp-orchestratokyo',
    agencyId: 'jp-hit',
    agencyName: '日系实力派金曲',
    name: 'THE ORCHESTRA TOKYO',
    city: '东京 / 地偶神曲原唱',
    tag: 'オーケストラトウキョウ · STRiNGS原唱',
    tagline: '以现象级地下偶像金曲《STRiNGS》闻名的东京实力派四人偶像团体',
    weiboHandle: '@OrchestraTokyo',
    weiboUrl: 'https://s.weibo.com/user?q=THE%20ORCHESTRA%20TOKYO',
    source: 'THE ORCHESTRA TOKYO 官方资料',
    themeColor: '#a855f7',
    aliases: ['the orchestra tokyo', 'orchestra tokyo', 'オーケストラトウキョウ', 'オケトー', 'strings', '平澤芽衣', '楠ろあ', '流川乃莉子', '裕木真生'],
    members: makeMembers('otk', [
      { name: '平澤芽衣 (Mei)', en: 'Mei', color: '#f8fafc', colorName: '纯白色' },
      { name: '楠ろあ (Roa)', en: 'Roa', color: '#22c55e', colorName: '翠绿色' },
      { name: '流川乃莉子 (Noriko)', en: 'Noriko', color: '#ef4444', colorName: '赤红色' },
      { name: '裕木真生 (Mai)', en: 'Mai', color: '#a855f7', colorName: '星云紫' },
    ]),
  },
];

// 从文本/颜色词/Emoji 推断精确 HEX 与应援色名
export function detectColorFromText(text) {
  if (!text) return null;
  const hexMatch = text.match(/#[0-9a-fA-F]{6}\b/);
  const lower = text.toLowerCase();
  for (const item of COLOR_LEXICON) {
    for (const k of item.keys) {
      if (lower.includes(k.toLowerCase())) {
        return { hex: hexMatch ? hexMatch[0] : item.hex, name: item.name };
      }
    }
  }
  if (hexMatch) {
    return { hex: hexMatch[0], name: hexMatch[0].toUpperCase() };
  }
  return null;
}

// 从视频标题、B站标签、分享文案、URL 或搜索词中匹配真实中国地偶团体
export function matchCnIdolGroupFromSignals({ title = '', tags = [], rawText = '', url = '' } = {}, customGroups = []) {
  const haystack = [title, ...(Array.isArray(tags) ? tags : []), rawText, url]
    .filter(Boolean)
    .join(' ')
    .toLowerCase();
  if (!haystack.trim()) return null;

  const pool = [...(customGroups || []), ...CN_IDOL_GROUPS];
  let best = null;
  let bestScore = 0;

  for (const g of pool) {
    const keys = [g.name, g.weiboHandle?.replace(/^@/, ''), ...(g.aliases || [])]
      .filter((k) => k && k.length >= 2)
      .map((k) => k.toLowerCase());
    let score = 0;
    let matchedKey = '';
    for (const k of keys) {
      if (haystack.includes(k)) {
        const s = k.length * 10 + (k === g.name.toLowerCase() ? 40 : 0);
        if (s > score) {
          score = s;
          matchedKey = k;
        }
      }
    }
    for (const t of tags || []) {
      const tl = String(t).toLowerCase();
      if (keys.some((k) => tl === k)) {
        score += 60;
      }
    }
    if (score > bestScore) {
      bestScore = score;
      best = { group: g, matchedKey, score };
    }
  }

  return best;
}

// 解析从官方微博置顶/成员公示复制的文案（支持 "成员名（应援色）"、"❤️成员名 💙成员名"、"@官博-成员 颜色" 等）
export function parseOfficialWeiboRosterText(groupNameInput, rawText, weiboHandle = '') {
  const cleanGroup = (groupNameInput || '').trim() || '自定义地偶团体';
  const lines = String(rawText || '')
    .replace(/[、，,;/|]+/g, '\n')
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l.length >= 1);

  const members = [];
  const seenNames = new Set();

  for (const line of lines) {
    const chunks = line.split(/(?=[❤️❤🧡💛💚💙🩵💜🩷💖💗🤍🖤🔴🟠🟡🟢🔵🟣⚪⚫])/u).filter((s) => s.trim());
    for (const chunk of chunks) {
      const colorInfo = detectColorFromText(chunk);
      let name = chunk
        .replace(/#[0-9a-fA-F]{6}\b/g, '')
        .replace(/@[^\s\-_]+[-_]/g, '')
        .replace(/@/g, '')
        .replace(/[❤️❤🧡💛💚💙🩵💜🩷💖💗🤍🖤🔴🟠🟡🟢🔵🟣⚪⚫🌸💧]/gu, '')
        .replace(/(?:担当色|应援色|代表色|成员色|担当|颜色|队长|副队长|初始成员|研修生|兼任)[:：]?\s*/g, ' ')
        .replace(/[()（）【】\[\]：:·\-—]+/g, ' ');

      for (const item of COLOR_LEXICON) {
        for (const k of item.keys) {
          if (k.length >= 2 && /[a-z\u4e00-\u9fa5]/i.test(k)) {
            name = name.replace(new RegExp(k.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'gi'), ' ');
          }
        }
      }
      name = name.replace(/\s+/g, ' ').trim();
      if (!name || name.length > 22 || /^(成员|名单|微博|官博|活动|时间|地点)$/.test(name)) continue;
      if (seenNames.has(name.toLowerCase())) continue;
      seenNames.add(name.toLowerCase());

      const fallback = DEFAULT_PALETTE[members.length % DEFAULT_PALETTE.length];
      const finalColor = colorInfo || fallback;
      members.push({
        id: `custom-${Date.now()}-${members.length + 1}`,
        name,
        en: name,
        color: finalColor.hex,
        colorName: finalColor.name,
        hairColor: HAIR_POOL[members.length % HAIR_POOL.length],
        quote: `${name}看到你的${finalColor.name}荧光棒啦！今天也要全力打Call哦♡`,
      });
    }
  }

  if (!members.length) return null;

  return {
    id: `cn-custom-${Date.now()}`,
    agencyId: 'other',
    agencyName: '自定义官博导入',
    name: cleanGroup,
    city: '中国地偶',
    tag: '官博资料导入',
    tagline: `根据官方微博资料解析同步（共 ${members.length} 名成员）`,
    weiboHandle: weiboHandle.trim() || `@${cleanGroup}`,
    weiboUrl: `https://s.weibo.com/user?q=${encodeURIComponent(cleanGroup)}`,
    source: '官方微博文案解析',
    themeColor: members[0].color || '#ec4899',
    aliases: [cleanGroup.toLowerCase()],
    members,
  };
}
