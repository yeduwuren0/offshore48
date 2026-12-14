import { legDistanceKm } from './planner';
import { dayOf } from './time';
import type { ChainItem, Lang, UnpackedGeo } from './types';
import { isNonZhLang } from '../i18n/multilingual';

type Point = [number, number];
type StopItem = Extract<ChainItem, { type: 'stop' }>;
export type JournalStop = StopItem & { day: number; xPos: number; yPos: number; name: string };
type Caption = { title: string; x: number; y: number; w: number; anchor: JournalStop; members: JournalStop[] };
export type CoastChart = ReturnType<typeof buildCoastChart>;

// All days share the same frame. Preserve the Li'an–Fenjiezhou composition when
// possible, then widen it for the western bays or a custom inland itinerary.
function projector(chain: readonly ChainItem[]) {
  const local = ([lng, lat]: Point): Point => [(lng - 109.9) * 1430, (18.665 - lat) * 1506];
  let left = Infinity, right = -Infinity, top = Infinity, bottom = -Infinity;
  const include = (coord: Point) => {
    const [x, y] = local(coord);
    left = Math.min(left, x);
    right = Math.max(right, x);
    top = Math.min(top, y);
    bottom = Math.max(bottom, y);
  };
  for (const c of chain) {
    if (c.type === 'leg') c.x.coords.forEach(include);
    else if (c.type !== 'night') include([c.x.coord.wgs84.lng, c.x.coord.wgs84.lat]);
  }
  const scale = Math.min(1, 382 / Math.max(1, right - left), 344 / Math.max(1, bottom - top));
  const dx = Math.max(68 - left * scale, Math.min(0, 450 - right * scale));
  const dy = Math.max(70 - top * scale, Math.min(0, 414 - bottom * scale));
  return (p: Point): Point => {
    const [x, y] = local(p);
    return [Math.round((x * scale + dx) * 10) / 10, Math.round((y * scale + dy) * 10) / 10];
  };
}

// Preferred callout directions in the 520 × 520 journal illustration. A place
// can cover several visits, but each stop retains its own precise coordinate.
const places: [string[], string, string, number, number][] = [
  [['S06'], '分界洲岛', 'Fenjiezhou', -48, 36],
  [['P_qingshui-lighthouse', 'P_qingshui-bay'], '清水湾', 'Clearwater Bay', 12, 43],
  [['S01', 'S03', 'S05'], '陵水县城', 'Lingshui', -78, -11],
  [['S08', 'S08a', 'S10', 'S07', 'S08b', 'S09'], '新村港', 'Xincun', -61, -31],
  [['S02'], '黎安潟湖', "Li'an Lagoon", 79, 3],
  [['S11'], '南湾猴岛', 'Monkey Island', -34, 44],
  [['S14'], '海归小镇', "Li'an Town", 75, -10],
  [['S12'], '黎安校区', "Li'an Campus", 50, 32],
  [['P_yingzhou-night-market'], '英州夜市', 'Yingzhou', -5, -49],
  [['P_xiangshui-bay'], '香水湾', 'Perfume Bay', 72, 18],
];

function placeCaptions(stops: JournalStop[], en: boolean) {
  const labels: Caption[] = [];
  function add(anchor: JournalStop, title: string, dx: number, dy: number, gap = 33) {
    if (labels.length >= 8 || labels.some(l => Math.hypot(l.anchor.xPos - anchor.xPos, l.anchor.yPos - anchor.yPos) < gap)) return;
    const w = Math.min(150, Math.max(60, title.length * (en ? 9.5 : 18) + 10));
    for (const [vx, vy] of [[dx, dy], [0, -43], [0, 43], [w / 2 + 26, -12], [-w / 2 - 26, -12], [45, 51], [-45, -51], [82, 51], [-82, -51]]) {
      const x = Math.min(513 - w / 2, Math.max(7 + w / 2, anchor.xPos + vx));
      const y = anchor.yPos + vy;
      if (y < 21 || y > 471 || (x - w / 2 < 82 && y < 95)) continue;
      if (labels.some(l => Math.abs(l.x - x) < (l.w + w) / 2 + 8 && Math.abs(l.y - y) < 36)) continue;
      if (stops.some(s => Math.abs(s.xPos - x) < w / 2 + 7 && Math.abs(s.yPos - y) < 22)) continue;
      labels.push({ x, y, w, anchor, title, members: [] });
      return;
    }
  }
  for (const [ids, zh, english, dx, dy] of places) {
    const match = ids.map(id => stops.find(s => s.x.id === id)).find(Boolean);
    if (match) add(match, en ? english : zh, dx, dy, 16);
  }
  for (const s of stops) {
    const title = (en ? s.x.card_title_en : s.x.card_title_zh)?.split(/[·（(]/)[0].trim() || s.name;
    const max = en ? 15 : 7;
    add(s, title.length > max ? title.slice(0, max - 1) + '…' : title, 50, -42);
  }
  for (const s of stops) {
    let nearest: Caption | undefined;
    let best = 47;
    for (const l of labels) {
      const distance = Math.hypot(s.xPos - l.anchor.xPos, s.yPos - l.anchor.yPos);
      if (distance < best) { nearest = l; best = distance; }
    }
    nearest?.members.push(s);
  }
  return labels;
}

function dayTitle(items: JournalStop[], en: boolean) {
  const ids = items.map(s => s.x.id);
  if (!ids.length) return en ? 'Free time' : '自由安排';
  if (ids.includes('P_qingshui-lighthouse')) return en ? 'Clearwater lighthouse' : '去清水湾看灯塔';
  if (ids.includes('S06') && ids.some(id => ['S08', 'S08a', 'S08b'].includes(id) && ids.indexOf(id) > ids.indexOf('S06')))
    return en ? 'Island to Xincun' : '从分界洲岛到新村港';
  if (ids.includes('S11')) return en ? 'A view from the cable car' : '从缆车上看渔排';
  if (items.some(s => s.x.id === 'S02' && s.a % 1440 >= 960 && s.a % 1440 < 1140)) return en ? "Sunset in Li'an" : '在黎安等日落';
  if (ids.includes('S08b')) return en ? 'Xincun night market' : '逛新村夜市';
  if (ids.includes('S03')) return en ? 'Lingshui after dark' : '县城夜市寻味';
  if (ids.includes('S10')) return en ? 'Xincun morning market' : '新村港赶早市';
  return (en ? items[0].x.card_title_en : items[0].x.card_title_zh) || items[0].name;
}

export function buildCoastChart(geo: UnpackedGeo, chain: readonly ChainItem[], lang: Lang) {
  const en = isNonZhLang(lang);
  const project = projector(chain);
  const line = (coords: Point[]) => coords.length > 1 ? 'M' + coords.map(project).join(' ') : '';
  const areas = (rings: Point[][]) => rings.filter(r => r.length > 2).map(r => line(r) + 'Z').join('');
  const stops: JournalStop[] = [];
  const days = [0, 1, 2].map(day => ({ day, road: '', wet: '', km: 0, travel: 0, modes: new Set<string>(), stops: [] as JournalStop[], title: '' }));
  for (const c of chain) {
    const day = dayOf(c.a);
    if (c.type === 'leg') {
      const wet = c.x.mode === 'ferry' || c.x.mode === 'cable';
      days[day][wet ? 'wet' : 'road'] += line(c.x.coords);
      days[day].travel += c.b - c.a;
      days[day].km += legDistanceKm(c.x);
      days[day].modes.add(c.x.mode);
    } else if (c.type === 'stop' && c.x.kind === 'stop') {
      const [xPos, yPos] = project([c.x.coord.wgs84.lng, c.x.coord.wgs84.lat]);
      const stop = { ...c, day, xPos, yPos, name: en ? c.x.name_en : c.x.name_zh };
      stops.push(stop);
      days[day].stops.push(stop);
    }
  }
  for (const d of days) d.title = dayTitle(d.stops, en);
  const labels = placeCaptions(stops, en);
  return {
    days, stops, labels, en,
    land: areas(geo.land.flatMap(f => f.r)),
    lakes: areas(geo.water.flatMap(f => f.r)),
    greenery: areas(geo.detail.greens),
    urban: areas(geo.detail.urban),
    roads: geo.roads.filter(r => r.k !== 'secondary').map(r => line(r.c)).join(''),
    rivers: geo.detail.rivers.filter(r => r.k === 'river').map(r => line(r.c)).join(''),
    // Shift the illustration south when the map extends west to Clearwater Bay.
    seaY: Math.min(56, Math.max(0, Math.round((project([110.19, 18.43])[0] - 418) * .66))),
  };
}
