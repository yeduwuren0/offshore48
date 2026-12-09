// ---------------------------------------------------------------- strings, bilingual helpers
const UI = {
  stops: ['站', 'stops'], cost: ['花费', 'Costs'], check: ['出发前核实', 'Confirm before you go'],
  fit: ['全览', 'All'], prev: ['← 上一站', '← Prev'], next: ['下一站 →', 'Next →'],
  tabStop: ['本站', 'This stop'], tabLog: ['航程', 'Log'],
  lastLeg: ['上一段交通', 'Getting here'], here: ['本站花费', 'Spend here'], coord: ['位置', 'Position'],
  guide: ['向导实话', "Local's take"], note: ['国际室友便签', "Roommate's note"], costs: ['本站花费明细', 'Cost lines'],
  hours: ['营业', 'Hours'], enroute: ['在路上', 'En route'], sleeping: ['夜宿', 'Overnight'],
  sources: ['来源与依据', 'Sources and basis'], checked: ['查证', 'checked'],
  launchK: ['FRI 12·18 14:00 出发', 'Leaves FRI 12·18 at 14:00'], sail: ['启航 · 1 分钟看完行程', 'Sail · 1-Min Tour'], browse: ['自由看图', 'Browse the chart'],
  play: ['播放 48 小时', 'Play the 48 hours'], pause: ['暂停', 'Pause'],
  cruiseHint: ['约 1 分钟看完 48 小时：镜头跟着走，到站停一下。点任意处或按 P 暂停。', 'The whole 48 hours in about a minute: the camera follows and rests on each stop. Click anywhere or press P to pause.'],
  party: ['两人同行：打车均摊、住宿合住。', 'Two travellers: cab fares split, rooms shared.'],
  legsTable: ['48 小时交通衔接表', '48-hour transport sheet'],
  checkLead: ['标 ≈ 的数字和时间都在这里。出发前把这几件事问清楚，路线就从"有依据的估计"变成"已确认"。', 'Every number and time marked ≈ is here. Confirm these before you go and the route moves from reasoned estimate to confirmed.'],
  roommateSig: ['室友原文 · 英文', 'IN THEIR WORDS'],
  impact: { high: ['高', 'HIGH'], medium: ['中', 'MED'], low: ['低', 'LOW'] },
  legend: ['专线/缆车', 'cable/bus', '网约车', 'ride-hail', '渡船', 'ferry', '步行', 'walk', '夜宿', 'night'],
  print: ['印一张船票', 'Print Boarding Pass'], mainPlan: ['主方案', 'Main plan'], altPlan: ['备选', 'Alternate'],
  planned: ['计划', 'planned'], gate: ['换乘点', 'Transfer point'],
  tilt25d: ['2.5D 沙盘', '2.5D'], delayBtn: ['晚点推演', 'Delay'],
  seaCalm: ['晴·登渔排', 'Calm·Rafts'], seaWind: ['大风·岸上', 'Wind·Shore'],
  notesBtn: ['室友便签', 'Notes'], rulerBtn: ['分规测距', 'Ruler'], soundBtn: ['海风声景', 'Sound'],
  delayMissed: ['赶不上', 'Missed'], delaySunset: ['错过日落', 'Missed sunset'],
  delayTight: ['余量紧张', 'Tight'], delayPast48: ['超出 48h', 'Past 48h'],
  delayReset: ['复位准点', 'Reset'],
  inRoute: ['已纳入行程', 'In route'], skippedStop: ['已跳过', 'Skipped'],
  skipStop: ['跳过此站', 'Skip stop'], restoreStop: ['恢复此站', 'Restore stop'],
  resetRoute: ['重置全线', 'Reset route'],
  emptyRoute: ['航线已清空。哪儿也不去，在黎安海边发两天呆也行——或者点这里重置路线。', 'All stops cleared. Doing nothing by the Li\'an bay is valid too—or reset the route.'],
  routeClassic: ['经典山海', 'Classic Bay'], routeLight: ['灯塔慢游', 'Lighthouse'], routeWindy: ['岸上吃货', 'Shoreline'],
  routeCustom: ['自定义路线', 'Custom'], navPlay: ['模拟导航', 'Navigate'],
  poiAll: ['探索地标', 'Explore POIs'], poiCoast: ['海湾灯塔', 'Coast'], poiFood: ['美食夜市', 'Food'], poiFun: ['人文乐园', 'Sights'], poiOff: ['隐藏地标', 'Hide POIs'],
  addToRoute: ['+ 加入当前路线', '+ Add to route'], replaceStop: ['替换当前站', 'Replace current'],
  inCurrentRoute: ['已在当前路线中', 'Already in route'], resetPreset: ['恢复推荐路线', 'Reset route'],
  addStopBtn: ['+ 添加陵水地点到行程', '+ Add Lingshui spot'],
  followLock: ['视角跟随: 锁定', 'Cam: Follow'], followFree: ['视角跟随: 自由', 'Cam: Free'],
  lensBtn: ['时空拉帘', 'Split Portal'], lensCurtain: ['昼夜拉帘', 'Day⇄Night Split'], lensNight: ['夜潮圆镜', 'Night Lens'], lensCulture: ['室友文化', 'Roommate'],
  snapBtn: ['明信片', 'Postcard'], stampBtn: ['盖章打卡', 'Stamp'], stampedBtn: ['✓ 已盖章', '✓ Stamped'],
  stampsLbl: ['航海印章', 'Port stamps'],
  bmChart: ['手绘海图', 'Chart'], bmSat: ['真实卫星', 'Satellite'], bmTopo: ['实景地形', 'Topo'],
  ferryBtn: ['末班船', 'Last Ferry'], tideBtn: ['12月潮汐', 'Dec Tides'],
};
const conf = { verified: ['已核实', 'Verified'], likely: ['有出处', 'Sourced'], estimate: ['≈ 估计', '≈ Estimate'], unverified: ['待确认', 'To confirm'] };
const PREC = { exact: ['精确点', 'exact point'], street: ['街道级，约', 'street-level, approx.'], area: ['范围级，约', 'area-level, approx.'], town: ['镇级，约', 'town-level, approx.'], approx: ['示意位置，约', 'indicative, approx.'] };
const tx = (pair) => (state.lang === 'en' ? pair[1] : pair[0]);
const zh_en = (o, k) => (state.lang === 'en' ? o[k + '_en'] : o[k + '_zh']);
function bi(zh, en, cls) {
  if (state.lang === 'zh') return esc(zh);
  if (state.lang === 'en') return esc(en);
  return esc(zh) + ' <span class="en ' + (cls || '') + '">' + esc(en) + '</span>';
}
const badge = (c) => `<span class="badge ${c}">${esc(tx(conf[c]))}</span>`;
const approxTag = (p) => (p === 'exact' ? '' : `<span class="approx-tag">${esc(tx(PREC[p]))}</span>`);
const legMins = (l) => (l.minutes[0] === l.minutes[1] ? l.minutes[0] : l.minutes[0] + '–' + l.minutes[1]);
