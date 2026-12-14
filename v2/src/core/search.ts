import type { Lang, Poi, Stop } from './types';

export interface SearchablePlace {
  id: string;
  name_zh: string;
  name_en: string;
  category?: string;
  address_zh?: string;
  one_liner_zh?: string;
  one_liner_en?: string;
  opening_hours?: string | null;
  best_time?: string;
  cost_min?: number;
  cost_max?: number;
}

/** Curated Pinyin + initials + synonym lexicon for Lingshui landmarks & travel intents. */
const KEYWORD_SYNONYMS: readonly [string, readonly string[]][] = [
  ['日落', ['sunset', '晚霞', '落日', '傍晚', '黄昏', 'rili', 'riluo', 'wanxia', '夕阳']],
  ['赶海', ['tidepool', '退潮', '礁石', '螃蟹', '贝壳', 'ganhai', 'tuichao', 'jiaoshi', '海胆']],
  ['海鲜', ['seafood', '渔排', '鱼排', '大排档', '市场', 'haixian', 'yupai', '龙虾', '石斑']],
  ['美食', ['food', '酸粉', '清补凉', '糟粕醋', '椰子鸡', '鹅肉', '阉鸡', '老爸茶', '夜市', '小吃', '吃', 'meishi', 'suanfen', 'qingbuliang', 'zaopocu']],
  ['冲浪', ['surf', '桨板', '潜水', '摩托艇', '水上', '海上运动', 'chonglang', 'jiangban', 'qianshui']],
  ['拍照', ['photo', '打卡', '网红', '灯塔', '粉色', '消失的她', 'paizhao', 'daka', 'dengta', '海归小镇', '呆呆岛']],
  ['海岛', ['island', '分界洲', '猴岛', '呆呆岛', '上岛', '渡轮', '索道', 'haidao', 'fjz', 'fenjiezhou', 'houdao', 'daidai']],
  ['沙滩', ['beach', '会唱歌', '清水湾', '香水湾', '土福湾', '富力湾', 'shatan', 'qsw', 'qingshui', 'xsw', 'xiangshui', 'tfw', 'tufu']],
  ['雨林', ['rainforest', '吊罗山', '瀑布', '徒步', '爬山', '森林', 'yulin', 'dls', 'diaoluoshan', 'pubu']],
  ['文化', ['culture', '博物馆', '疍家', '非遗', '黎族', '苗族', '椰田古寨', '苏维埃', '美术馆', 'museum', 'tanka', 'art', 'wenhua']],
  ['咖啡', ['cafe', 'coffee', '甜品', '下午茶', '老爸茶', 'kafei', 'tianpin', 'jianjian', '渐见', '牛岭']],
  ['夜市', ['night', '夜宵', '集市', '新村夜市', '英州夜市', '滨河南', 'yeshi', 'nightlife', 'market']],
  ['免费', ['free', '0元', '不花钱', '免费开放', 'mianfei']],
  ['新村', ['xincun', 'xcg', 'xc', '渔港', '红树林', '疍家', '猴岛']],
  ['黎安', ['lian', 'la', '海归', '潟湖', '港门岭', '海草', '校区']],
  ['清水湾', ['qingshui', 'qsw', '灯塔', '龙头岭', '东榕', '会唱歌']],
  ['赤岭', ['chiling', 'cl', '渔村', '赶海']],
  ['分界洲', ['fenjiezhou', 'fjz', '分界']],
  ['呆呆岛', ['daidai', 'ddd', '呆呆']],
  ['吊罗山', ['diaoluoshan', 'dls', '吊罗', '枫果山']],
  ['光坡', ['guangpo', 'gp', '阉鸡', '鸡']],
  ['椰田', ['yetian', 'yt', '古寨', '黎苗']],
];

export const QUICK_SEARCH_TAGS: readonly { q: string; zh: string; en: string }[] = [
  { q: '日落', zh: '看日落', en: 'Sunset' },
  { q: '赶海', zh: '赶海礁石', en: 'Tidepool' },
  { q: '美食', zh: '酸粉/糟粕醋', en: 'Local food' },
  { q: '海鲜', zh: '渔排海鲜', en: 'Seafood' },
  { q: '拍照', zh: '灯塔/拍照', en: 'Photo spots' },
  { q: '冲浪', zh: '冲浪/玩水', en: 'Surf & water' },
  { q: '雨林', zh: '热带雨林', en: 'Rainforest' },
  { q: '免费', zh: '免费打卡', en: 'Free' },
];

/** Expand user query tokens with matching Pinyin/intent synonyms. */
function expandQueryTokens(raw: string): { rawTokens: string[]; expanded: string[] } {
  const clean = raw.trim().toLowerCase();
  if (!clean) return { rawTokens: [], expanded: [] };
  const rawTokens = clean.split(/[\s,，、/+]+/).filter(Boolean);
  const expanded = new Set<string>(rawTokens);

  for (const tok of rawTokens) {
    for (const [canon, syns] of KEYWORD_SYNONYMS) {
      const group = [canon, ...syns];
      if (group.some((w) => w.includes(tok) || tok.includes(w))) {
        for (const w of group) expanded.add(w);
      }
    }
  }
  return { rawTokens, expanded: [...expanded] };
}

/**
 * Score a POI/Stop against a search query (0 = no match, higher = better relevance).
 * Supports Chinese, English, Pinyin abbreviations, category tags, free filter & travel intents.
 */
export function scorePlaceSearch(item: SearchablePlace, query: string): number {
  const q = query.trim().toLowerCase();
  if (!q) return 1;

  const nameZh = (item.name_zh || '').toLowerCase();
  const nameEn = (item.name_en || '').toLowerCase();
  const desc = `${item.one_liner_zh || ''} ${item.one_liner_en || ''} ${item.address_zh || ''} ${item.category || ''} ${item.best_time || ''}`.toLowerCase();
  const full = `${nameZh} ${nameEn} ${desc}`;

  let score = 0;

  // Direct full-phrase match gets highest boost
  if (nameZh === q || nameEn === q) score += 120;
  else if (nameZh.startsWith(q) || nameEn.startsWith(q)) score += 90;
  else if (nameZh.includes(q) || nameEn.includes(q)) score += 72;
  else if (desc.includes(q)) score += 42;

  const { rawTokens, expanded } = expandQueryTokens(q);

  // Special "free / 免费" check
  if (expanded.includes('free') || expanded.includes('免费')) {
    if ((item.cost_max ?? 0) === 0) score += 46;
  }
  // Special "sunset / 日落" check
  if (expanded.includes('sunset') || expanded.includes('日落')) {
    if (item.best_time === 'sunset') score += 38;
  }

  // Direct multi-token coverage
  let directHits = 0;
  for (const tok of rawTokens) {
    if (nameZh.includes(tok) || nameEn.includes(tok)) {
      score += 36;
      directHits++;
    } else if (full.includes(tok)) {
      score += 20;
      directHits++;
    }
  }

  // Synonym & Pinyin expansion coverage
  let synHits = 0;
  for (const syn of expanded) {
    if (syn.length < 2) continue;
    if (nameZh.includes(syn) || nameEn.includes(syn)) {
      score += 24;
      synHits++;
    } else if (full.includes(syn)) {
      score += 10;
      synHits++;
    }
  }

  // Require at least one real match (direct, synonym, or special free/sunset)
  if (score === 0) return 0;
  if (rawTokens.length > 1 && directHits === rawTokens.length) score += 28;
  if (synHits > 0 && directHits === 0) score = Math.min(score, 58);

  return score;
}

export function searchPois(pois: readonly Poi[], categoryFilter: string, query: string): Poi[] {
  const base = categoryFilter === 'all' ? pois : pois.filter((p) => p.category === categoryFilter);
  const q = query.trim();
  if (!q) return [...base];
  const scored: { poi: Poi; score: number }[] = [];
  for (const poi of base) {
    const sc = scorePlaceSearch(
      {
        id: poi.id,
        name_zh: poi.name_zh,
        name_en: poi.name_en,
        category: poi.category,
        address_zh: poi.address_zh,
        one_liner_zh: poi.one_liner_zh,
        one_liner_en: poi.one_liner_en,
        opening_hours: poi.opening_hours,
        best_time: poi.best_time,
        cost_min: poi.cost_cny_pp?.min,
        cost_max: poi.cost_cny_pp?.max,
      },
      q
    );
    if (sc > 0) scored.push({ poi, score: sc });
  }
  scored.sort((a, b) => b.score - a.score);
  return scored.map((s) => s.poi);
}

export function searchCatalogStops(stops: readonly Stop[], query: string, _lang?: Lang): Stop[] {
  const q = query.trim();
  if (!q) return [...stops];
  const scored: { stop: Stop; score: number }[] = [];
  for (const stop of stops) {
    const costMax = (stop.costs || []).reduce((acc, c) => acc + c.max, 0);
    const sc = scorePlaceSearch(
      {
        id: stop.id,
        name_zh: stop.name_zh,
        name_en: stop.name_en,
        category: stop.themes?.join(' '),
        address_zh: stop.address_zh,
        one_liner_zh: stop.one_liner_zh,
        one_liner_en: stop.one_liner_en,
        best_time: stop.view_sunset ? 'sunset' : undefined,
        cost_max: costMax,
      },
      q
    );
    if (sc > 0) scored.push({ stop, score: sc });
  }
  scored.sort((a, b) => b.score - a.score);
  return scored.map((s) => s.stop);
}
