// Build app/dist/index.html: one self-contained file (data, geo, fonts, CSS, JS inlined).
// Usage: node app/build.js (from repo root or app/)
const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');

const APP = __dirname;
const ROOT = path.resolve(APP, '..');
const rd = (p) => fs.readFileSync(p, 'utf8');
const route = JSON.parse(rd(path.join(ROOT, 'data/route.json')));
// developer-only provenance never ships to the page
const DEV = new Set(['basis_dev', 'dev', 'title_dev', 'poi_id', 'confidence_dev']);
(function strip(o) { if (Array.isArray(o)) o.forEach(strip); else if (o && typeof o === 'object') for (const k of Object.keys(o)) { if (DEV.has(k)) delete o[k]; else strip(o[k]); } })(route);
const base = JSON.parse(rd(path.join(ROOT, 'research/geo/base-map.geojson')));
const roads = JSON.parse(rd(path.join(ROOT, 'research/geo/roads.geojson')));
const poisRaw = JSON.parse(rd(path.join(ROOT, 'research/pois.json')));
const EXTRA_IDS = new Set([
  'qingshui-lighthouse', 'qingshui-bay', 'longtouling', 'xiangshui-bay', 'shuangfan-shi',
  'hainan-ocean-paradise', 'yingzhou-night-market', 'jianjian-cafe', 'sea-salted-fish-cafe',
  'lian-seagrass-reserve', 'lian-night-market', 'lingshui-museum',
  'gangmenling-park', 'dan-art-museum', 'diaoluoshan', 'daidai-island',
  'tufu-bay', 'chiling-sunset-village',
  'fengguo-waterfall', 'shuangfan-ocean-sports', 'awen-surf-club', 'chengnan-startup-market',
  'anma-suanfen', 'zhengzong-suanfen-wang', 'laowen-goose', 'yunshang-niuling-coffee',
  'dongdongyuan-studio', 'xincun-night-market', 'danjia-yuyue',
  'lingshui-railway-station', 'xincun-mangrove-wetland-park', 'clearwater-bay-maritime-art-center',
  'lian-haifeng-town-shops', 'xincun-ebike-rental-charging', 'lingshui-people-hospital',
]);
const extraPois = (Array.isArray(poisRaw) ? poisRaw : []).filter((p) => EXTRA_IDS.has(p.id) && p.wgs84 && p.wgs84.lng).map((p) => ({
  id: p.id, name_zh: p.name_zh, name_en: p.name_en, category: p.category, address_zh: p.address_zh || '',
  wgs84: { lat: p.wgs84.lat, lng: p.wgs84.lng },
  opening_hours: p.opening_hours || null,
  visit_minutes: p.visit_minutes || { min: 45, max: 90 },
  cost_cny_pp: p.cost_cny_pp || { min: 0, max: 0, note: '' },
  best_time: p.best_time || 'any',
  one_liner_zh: p.one_liner_zh || '',
  one_liner_en: p.one_liner_en || '',
  intl_student_tip: p.intl_student_tip || '',
  sources: (p.sources || []).slice(0, 3),
  confidence: p.confidence || 'estimate',
}));

// ---- compact geo (WGS84 lng/lat, 5 decimals ≈ 1 m). Projection happens at runtime in one function.
const r5 = (v) => Math.round(v * 1e5) / 1e5;
const ring = (rg) => rg.map(([x, y]) => [r5(x), r5(y)]);
const polysOf = (g) => (g.type === 'Polygon' ? [g.coordinates] : g.coordinates);
const geo = { bbox: base.metadata.bbox, land: [], water: [], roads: [], rail: [] };
const extCoastPath = path.join(APP, 'fonts/ext-coast.json');
const extCoast = fs.existsSync(extCoastPath) ? JSON.parse(rd(extCoastPath)) : null;
for (let fi = 0; fi < base.features.length; fi++) {
  const f = base.features[fi], p = f.properties;
  if (p.kind === 'sea') continue; // sea is the background
  for (const poly of polysOf(f.geometry)) {
    let rings = poly.map(ring);
    // Splice extended real Hainan NE->SW coastline (Tufu Bay / Chiling to Riyue Bay) onto detailed Lingshui mainland ring
    if (fi === 0 && p.kind === 'mainland' && rings[0] && rings[0].length > 500) {
      if (extCoast && extCoast.east && extCoast.west) {
        const eastRev = [...extCoast.east].reverse();
        const westRev = [...extCoast.west].reverse();
        rings = [
          [...eastRev, ...rings[0].slice(13, -1), ...westRev, [109.25, 18.25], [109.25, 19.45], [110.85, 19.45], eastRev[0]],
          ...rings.slice(1),
        ];
      } else {
        rings = [
          [...rings[0].slice(13, -1), [109.1, 18.36], [109.1, 19.4], [110.8, 19.4], [110.8, 18.6643]],
          ...rings.slice(1),
        ];
      }
    }
    const item = { k: p.kind, n: p.name_zh || null, r: rings };
    (p.layer === 'land' ? geo.land : geo.water).push(item);
  }
}
if (extCoast && Array.isArray(extCoast.islands)) {
  for (const isl of extCoast.islands) geo.land.push({ k: 'island', n: null, r: [ring(isl)] });
}
for (const f of roads.features) {
  const p = f.properties;
  const lines = f.geometry.type === 'LineString' ? [f.geometry.coordinates] : f.geometry.coordinates;
  for (const ln of lines) (p.layer === 'rail' ? geo.rail : geo.roads).push({ k: p.kind, c: ring(ln) });
}

// ---- detail geo & fonts

const detailPath = path.join(APP, 'fonts/detail-geo.json');
if (!fs.existsSync(detailPath)) {
  execFileSync('python', ['-B', path.join(APP, 'tools/extract_detail.py')], { stdio: 'inherit' });
}
const detailGeo = JSON.parse(rd(detailPath));
if (Array.isArray(detailGeo.extRoads)) {
  for (const r of detailGeo.extRoads) geo.roads.push({ k: r.k, c: r.c });
  delete detailGeo.extRoads;
}
if (Array.isArray(detailGeo.extRail)) {
  for (const r of detailGeo.extRail) geo.rail.push({ k: r.k, c: r.c });
  delete detailGeo.extRail;
}
geo.detail = detailGeo;
const bmData = {};
const bmMetaPath = path.join(APP, 'fonts/basemaps.json');
if (fs.existsSync(bmMetaPath)) {
  const bmMeta = JSON.parse(rd(bmMetaPath));
  for (const [k, v] of Object.entries(bmMeta)) {
    const fp = path.join(APP, 'fonts', v.file);
    if (fs.existsSync(fp)) bmData[k] = { b: v.bounds, u: 'data:image/webp;base64,' + fs.readFileSync(fp).toString('base64') };
  }
}
const b64 = (p) => fs.readFileSync(p).toString('base64');
const NM = path.join(APP, 'node_modules');
const src = {
  html: rd(path.join(APP, 'src/index.html')),
  css: rd(path.join(APP, 'src/style.css')),
  js: ['(() => {', "'use strict';",
    ...fs.readdirSync(path.join(APP, 'src/js')).sort().map((f) => rd(path.join(APP, 'src/js', f))),
    '})();'].join('\n'),
};
const text = JSON.stringify(route) + JSON.stringify(extraPois) + JSON.stringify(detailGeo.peaks) + JSON.stringify(detailGeo.roadNames) + src.js + src.html;
const cjk = new Set();
for (const ch of text) if (/[\u2000-\u206f\u3000-\u9fff\uff00-\uffef]/.test(ch)) cjk.add(ch);
let ascii = '';
for (let i = 32; i < 127; i++) ascii += String.fromCharCode(i);
const charsFile = path.join(APP, 'fonts/chars.txt');
fs.writeFileSync(charsFile, [...cjk].sort().join('') + ascii + '¥·—–…’“”°′″×→←↗✓✂▸≈′');
const serifOut = path.join(APP, 'fonts/noto-serif-sc-sub.woff2');
const sansOut = path.join(APP, 'fonts/noto-sans-sc-sub.woff2');
const prevChars = fs.existsSync(charsFile + '.done') ? rd(charsFile + '.done') : '';
if (prevChars !== rd(charsFile) || !fs.existsSync(serifOut) || !fs.existsSync(sansOut)) {
  const py = path.join(APP, 'tools/subset_cjk.py');
  execFileSync('python', ['-B', py, charsFile, serifOut, '600', 'C:\\Windows\\Fonts\\NotoSerifSC-VF.ttf'], { stdio: 'inherit' });
  execFileSync('python', ['-B', py, charsFile, sansOut, '420', 'C:\\Windows\\Fonts\\NotoSansSC-VF.ttf'], { stdio: 'inherit' });
  fs.copyFileSync(charsFile, charsFile + '.done');
}
const fonts = [
  ['NR', path.join(NM, '@fontsource-variable/newsreader/files/newsreader-latin-wght-normal.woff2'), 'normal', '300 700'],
  ['NR', path.join(NM, '@fontsource-variable/newsreader/files/newsreader-latin-wght-italic.woff2'), 'italic', '300 700'],
  ['PM', path.join(NM, '@fontsource/ibm-plex-mono/files/ibm-plex-mono-latin-400-normal.woff2'), 'normal', '400'],
  ['PM', path.join(NM, '@fontsource/ibm-plex-mono/files/ibm-plex-mono-latin-500-normal.woff2'), 'normal', '500'],
  ['SC Serif', serifOut, 'normal', '600'],
  ['SC Sans', sansOut, 'normal', '400'],
];
const fontCss = fonts.map(([fam, file, style, weight]) =>
  `@font-face{font-family:"${fam}";src:url(data:font/woff2;base64,${b64(file)}) format("woff2");font-style:${style};font-weight:${weight};font-display:block}`).join('\n');

const { encodeQr } = require('./tools/qr_gen');
const passQr = encodeQr('https://yeduwuren0.github.io/offshore48/');
const safe = (o) => JSON.stringify(o).replace(/</g, '\\u003c');
const out = src.html
  .replace('/*@FONTS*/', () => fontCss)
  .replace('/*@CSS*/', () => src.css)
  .replace('/*@DATA*/', () => `window.ROUTE=${safe(route)};window.GEO=${safe(geo)};window.POIS=${safe(extraPois)};window.BASEMAPS=${safe(bmData)};window.PASS_QR=${safe(passQr)};`)
  .replace('/*@JS*/', () => src.js);
fs.mkdirSync(path.join(APP, 'dist'), { recursive: true });
const dest = path.join(APP, 'dist/index.html');
fs.writeFileSync(dest, out);
const kb = (n) => (n / 1024).toFixed(0) + ' KB';
console.log('wrote', dest, kb(out.length), '| geo', kb(safe(geo).length), '| route', kb(safe(route).length), '| cjk chars', cjk.size);
