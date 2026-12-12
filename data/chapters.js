// 系列（作品集的基本单位）：文案与配色是审美相关内容，手工维护。顺序 = 页面上的顺序（新 → 旧）。
// title/titleEn = 系列名（概念，不是地名）；zh/en = 地点；date = 年份；
// note = 一句话；statement = 系列陈述（讲"为什么拍"，不是"去了哪"）。tone = 该系列的底色。
// 这些都是初稿，用你自己的话改掉最好。
window.CHAPTERS = [
  { id: 'venezia',   title: '雾中城',     titleEn: 'A City in Fog',       zh: '威尼斯',     en: 'Venezia',      date: '2026', coord: '45.4408°N  12.3155°E',  tone: '#16303f',
    note: '雾从泻湖里升起来，整座城只剩轮廓。',
    statement: '十一月的威尼斯几乎每天都起雾。钟楼、贡多拉、路灯一层层淡下去，城市像一张还没显影完的底片。我等的不是晴天，是雾最浓的那几个小时。' },
  { id: 'dolomiti',  title: '初雪',       titleEn: 'First Snow',          zh: '多洛米蒂',   en: 'Dolomiti',     date: '2026', coord: '46.6197°N  11.7720°E',  tone: '#26323b',
    note: '初雪落在锯齿状的山脊上。',
    statement: '雪刚落下的第一天，山还没被游客踩出路。锯齿状的山脊、木屋、长椅，全都安静得像在等人。' },
  { id: 'madrid',    title: '冬日序曲',   titleEn: 'Before Christmas',    zh: '马德里',     en: 'Madrid',       date: '2026', coord: '40.4168°N  3.7038°W',   tone: '#0c3c45',
    note: '圣诞树还挂在吊车上。',
    statement: '节日还没开始，城市正在给自己布景：吊车把圣诞树举上天，叉车开进广场，雕像的影子落在蓝色的墙上。我喜欢这种“还没准备好”的样子。' },
  { id: 'shikoku',   title: '慢车',       titleEn: 'Slow Train',          zh: '四国',       en: 'Shikoku',      date: '2026', coord: '33.7480°N  133.5150°E', tone: '#173c3c',
    note: '海、慢车，和海边的小站。',
    statement: '在四国坐一站停一站的慢车，沿着海走。海鸥雕塑、红色灯塔、车窗外的少年——时间在这里被拉得很长。' },
  { id: 'sichuan',   title: '经幡与雾',   titleEn: 'Prayer Flags & Fog',  zh: '川西',       en: 'West Sichuan', date: '2026', coord: '30.0500°N  101.9600°E', tone: '#1f3526',
    note: '经幡、马和一整天的雾。',
    statement: '高原上的雾来得很快，十分钟就能吞掉一整片草场。骑马的人从经幡下穿过去，又消失在白里。' },
  { id: 'chongqing', title: '桥',         titleEn: 'Bridges',             zh: '重庆',       en: 'Chongqing',    date: '2026', coord: '29.5630°N  106.5516°E', tone: '#0a2836',
    note: '桥是这座城的骨头。',
    statement: '重庆的夜是被桥撑起来的。钢梁、灯光和江面，一层叠一层。' },
  { id: 'yangshuo',  title: '山水之间',   titleEn: 'Between the Karsts',  zh: '阳朔',       en: 'Yangshuo',     date: '2026', coord: '24.7786°N  110.4966°E', tone: '#1c3524',
    note: '漓江在山间拐了一个弯。',
    statement: '从日出等到星空，看漓江在喀斯特的山峰之间拐弯。山水画里的东西，原来真的存在。' },
  { id: 'france',    title: '画框之外',   titleEn: 'Outside the Frame',   zh: '法国',       en: 'France',       date: '2026', coord: '48.8566°N  2.3522°E',   tone: '#101e44',
    note: '美术馆、游行，和蓝调时刻。',
    statement: '在美术馆里，我更想拍看画的人和挂画的墙；走出美术馆，街上的游行和蓝调时刻的城市，本身就是一幅画。' },
  { id: 'istanbul',  title: '海峡',       titleEn: 'The Strait',          zh: '伊斯坦布尔', en: 'İstanbul',     date: '2026', coord: '41.0082°N  28.9784°E',  tone: '#12304d',
    note: '海鸥掠过博斯普鲁斯。',
    statement: '欧洲和亚洲之间只隔一道海峡。海鸥、渡轮、在街角玩耍的孩子——这座城的光又硬又亮。' },
  { id: 'yukiguni',  title: '雪国',       titleEn: 'Snow Country',        zh: '日本',       en: 'Nippon',       date: '2026', coord: '— — —',                 tone: '#1e2833',
    note: '雪、铁轨，和冬天的海。',
    statement: '二月的雪国和冬天的海边：铁轨埋在雪里，海鸥站在浅滩上，路口的反光镜里装着一整个日落。冬天把一切都变得很安静。' },
  { id: 'chiangmai', title: '橙色',       titleEn: 'Saffron',             zh: '清迈',       en: 'Chiang Mai',   date: '2026', coord: '18.7883°N  98.9853°E',  tone: '#3d2410',
    note: '橙色的袈裟，古老的佛塔。',
    statement: '清晨的僧人、古老的佛塔、象的眼睛。在清迈，橙色是一种光。' },
  { id: 'road',      title: '绿皮车',     titleEn: 'Green Train',         zh: '在路上',     en: 'On the Road',  date: '2025', coord: '— — —',                 tone: '#25301f',
    note: '绿皮车厢里的人间。',
    statement: '在绿皮车上度过的那些长夜：抽烟的人、睡着的人、拎着水桶的手。车厢是一个流动的小世界。' },
  { id: 'japan',     title: '日常',       titleEn: 'Ordinary Days',       zh: '日本',       en: 'Nippon',       date: '2025—2026', coord: '35.6762°N  139.6503°E', tone: '#33192a',
    note: '东京塔、海边，和冬天的铁轨。',
    statement: '不需要远行的那些日子：雨夜的路口、海边的孩子、反光镜里的夕阳、雪地里的铁轨。最普通的地方，也有光。' },
];

// 精选：跨系列挑出的代表作，按这个顺序展示；首屏背景用第 1 张；首屏轨迹从全部照片里按系列轮流随机抽，不受这里影响。改顺序或换图只改这里（id 见 data/photos.js）。
window.SELECTED = [
  'venezia-dsc-7118', 'japan-8d05c059', 'istanbul-dsc-2661', 'japan-dsc-2248', 'sichuan-dsc-5705', 'japan-dsc-2107',
  'france-dsc-3583', 'road-dsc-9388', 'japan-img-4821', 'dolomiti-dsc-7269-pano', 'chiangmai-img-6891', 'japan-dsc-6626',
  'yukiguni-dsc-1050-2', 'shikoku-dsc-5926', 'japan-f9b2d231', 'france-dsc-3614', 'chongqing-dsc-4899', 'sichuan-dsc-5784',
  'japan-dsc-0835-3', 'madrid-dsc-6844',
];
