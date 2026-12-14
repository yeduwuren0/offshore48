// Build app/dist/index.html: one self-contained file (data, geo, fonts, CSS, JS inlined).
// Usage from the repo root: node app/build.js [--sync-docs]
const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');
const esbuild = require('esbuild');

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

// ---- real-place photos (Wikimedia Commons and NASA). Inline only ids listed in photo-captions.json,
// WebP from research/photos/web. research/photos/raw is never read. Attribution comes straight from manifest.json.
const phManifest = JSON.parse(rd(path.join(ROOT, 'research/photos/manifest.json')));
const phPlan = JSON.parse(rd(path.join(APP, 'photo-captions.json')));
const PH_BANNED = new Set(['lagoon-1', 'fjz-3', 'regional-1']); // wrong subject / unusable / not Lingshui
const photos = { total: phManifest.length, stops: {}, items: {} };
for (const [sid, list] of Object.entries(phPlan.stops)) {
  photos.stops[sid] = [];
  for (const c of list) {
    const m = phManifest.find((x) => x.id === c.id);
    if (!m) throw new Error('photo not in manifest: ' + c.id);
    if (PH_BANNED.has(c.id)) throw new Error('photo is banned: ' + c.id);
    if (photos.items[c.id]) throw new Error('photo used twice: ' + c.id);
    const nasaPhoto = m.id === 'nasa-lagoons' && m.license === 'NASA public domain'
      && m.source_url === 'https://eol.jsc.nasa.gov/SearchPhotos/photo.pl?frame=31198&mission=ISS065&roll=E'
      && m.license_url === 'https://eol.jsc.nasa.gov/collections/earthfromspace/faq.htm';
    const commonsPhoto = /^CC BY(-SA)? \d\.\d$/.test(m.license)
      && /^https:\/\/commons\.wikimedia\.org\/wiki\/File:/.test(m.source_url)
      && /^https:\/\/creativecommons\.org\/licenses\//.test(m.license_url);
    if (!nasaPhoto && !commonsPhoto) throw new Error('unexpected photo licence or source for ' + c.id);
    const fp = path.join(ROOT, 'research/photos', m.file_web);
    if (/[\\/]raw[\\/]/.test(fp)) throw new Error('raw photo not allowed: ' + fp);
    photos.stops[sid].push(c.id);
    photos.items[c.id] = {
      id: c.id,
      u: 'data:image/webp;base64,' + fs.readFileSync(fp).toString('base64'),
      w: m.web_px[0], h: m.web_px[1], st: sid,
      au: m.author, lic: m.license, lu: m.license_url, src: m.source_url, yr: (m.taken_date || '').slice(0, 4),
      line: m.attribution_line_en, sa: !!m.share_alike, nasa: nasaPhoto,
      cz: c.cap_zh, ce: c.cap_en, fz: c.flag_zh || '', fe: c.flag_en || '',
    };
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
const phText = JSON.stringify(Object.values(photos.items).map((i) => [i.cz, i.ce, i.fz, i.fe]));
const text = phText + JSON.stringify(route) + JSON.stringify(extraPois) + JSON.stringify(detailGeo.peaks) + JSON.stringify(detailGeo.roadNames) + src.js + src.html;
const cjk = new Set();
for (const ch of text) if (/[\u2000-\u206f\u3000-\u9fff\uff00-\uffef]/.test(ch)) cjk.add(ch);
let ascii = '';
for (let i = 32; i < 127; i++) ascii += String.fromCharCode(i);
const charsFile = path.join(APP, 'fonts/chars.txt');
fs.writeFileSync(charsFile, [...cjk].sort().join('') + ascii + '¥·—–…’“”°′″×→←↗✓✂▸≈′');
const serifOut = path.join(APP, 'fonts/noto-serif-sc-sub.woff2');
const sansOut = path.join(APP, 'fonts/noto-sans-sc-sub.woff2');
const prevChars = fs.existsSync(charsFile + '.done') ? rd(charsFile + '.done') : '';
const serifFontSrc = process.env.NOTO_SERIF_FONT || 'C:\\Windows\\Fonts\\NotoSerifSC-VF.ttf';
const sansFontSrc = process.env.NOTO_SANS_FONT || 'C:\\Windows\\Fonts\\NotoSansSC-VF.ttf';
if (prevChars !== rd(charsFile) || !fs.existsSync(serifOut) || !fs.existsSync(sansOut)) {
  const py = path.join(APP, 'tools/subset_cjk.py');
  execFileSync('python', ['-B', py, charsFile, serifOut, '600', serifFontSrc], { stdio: 'inherit' });
  execFileSync('python', ['-B', py, charsFile, sansOut, '420', sansFontSrc], { stdio: 'inherit' });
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
// Include ?demo=1 so scanning the boarding-pass QR on trip weekend still opens the cover ticket cleanly.
const passQr = encodeQr('https://yeduwuren0.github.io/offshore48/?demo=1');
const safe = (o) => JSON.stringify(o).replace(/</g, '\\u003c');

// Compact 1e5 integer delta polyline encoder for GEO coordinates (lossless vs r5()).
function encodePoly(pts) {
  let out = '', px = 0, py = 0;
  const encVal = (v) => {
    let n = v < 0 ? ~(v << 1) : (v << 1);
    while (n >= 0x20) { out += String.fromCharCode((0x20 | (n & 0x1f)) + 63); n >>>= 5; }
    out += String.fromCharCode(n + 63);
  };
  for (const [lng, lat] of pts) {
    const x = Math.round(lng * 1e5), y = Math.round(lat * 1e5);
    encVal(x - px); encVal(y - py);
    px = x; py = y;
  }
  return out;
}
function packGeo(g) {
  const packRings = (arr) => (arr || []).map((f) => ({ ...f, r: (f.r || []).map(encodePoly) }));
  const packLines = (arr) => (arr || []).map((f) => ({ ...f, c: encodePoly(f.c || []) }));
  const dt = g.detail || {};
  return {
    enc: 1,
    bbox: g.bbox,
    land: packRings(g.land),
    water: packRings(g.water),
    roads: packLines(g.roads),
    rail: packLines(g.rail),
    detail: {
      ...dt,
      beaches: (dt.beaches || []).map(encodePoly),
      greens: (dt.greens || []).map(encodePoly),
      urban: (dt.urban || []).map(encodePoly),
      aqua: (dt.aqua || []).map(encodePoly),
      buildings: (dt.buildings || []).map(encodePoly),
      rivers: packLines(dt.rivers),
      piers: packLines(dt.piers),
      streets: packLines(dt.streets),
      roadNames: packLines(dt.roadNames),
    },
  };
}
const packedGeo = packGeo(geo);

// Minify CSS and JS via esbuild (preserve identifiers so existing in-memory test hooks stay compatible).
const minCss = esbuild.transformSync(src.css, { loader: 'css', minify: true }).code.trim();
const minJsRaw = esbuild.transformSync(src.js, {
  loader: 'js',
  minifyWhitespace: true,
  minifySyntax: true,
  minifyIdentifiers: false,
  target: 'es2020',
}).code.trim();
const minJs = minJsRaw.replace(/([;,\n])init\(\);?\s*\}\)\(\);?$/, ';\ninit();})();');

const fieldRecordings = ['coast-waves', 'street-market'].map(id =>
  fs.readFileSync(path.join(ROOT,'research/sound',id+'.mp3')).toString('base64'));
const dataPayload = `window.FIELD_AUDIO=${safe(fieldRecordings)};window.ROUTE=${safe(route)};window.GEO=${safe(packedGeo)};window.POIS=${safe(extraPois)};window.BASEMAPS=${safe(bmData)};window.PASS_QR=${safe(passQr)};`;
const photosPayload = safe(photos);
const out = src.html
  .replace('/*@FONTS*/', () => fontCss)
  .replace('/*@CSS*/', () => minCss)
  .replace('/*@DATA*/', () => dataPayload)
  .replace('/*@PHOTOS*/', () => photosPayload)
  .replace('/*@JS*/', () => minJs);
const dest = path.join(APP, 'dist/index.html');
const byteLength = Buffer.byteLength(out, 'utf8');
if (byteLength >= 6 * 1024 * 1024) {
  throw new Error(`dist/index.html must be smaller than 6 MiB (generated ${byteLength} bytes)`);
}
fs.mkdirSync(path.dirname(dest), { recursive: true });
fs.writeFileSync(dest, out);
// Emit build-stats.json for automated doc-number consistency checks.
const statsOut = {
  generated_at: new Date().toISOString(),
  bytes: {
    total: byteLength,
    limit: 6 * 1024 * 1024,
    headroom: 6 * 1024 * 1024 - byteLength,
    fonts_css: Buffer.byteLength(fontCss, 'utf8'),
    css_raw: Buffer.byteLength(src.css, 'utf8'),
    css_min: Buffer.byteLength(minCss, 'utf8'),
    js_raw: Buffer.byteLength(src.js, 'utf8'),
    js_min: Buffer.byteLength(minJs, 'utf8'),
    geo_raw: Buffer.byteLength(safe(geo), 'utf8'),
    geo_packed: Buffer.byteLength(safe(packedGeo), 'utf8'),
    route: Buffer.byteLength(safe(route), 'utf8'),
    pois: Buffer.byteLength(safe(extraPois), 'utf8'),
    basemaps: Buffer.byteLength(safe(bmData), 'utf8'),
    photos: Buffer.byteLength(photosPayload, 'utf8'),
    audio: Buffer.byteLength(safe(fieldRecordings), 'utf8'),
  },
  classic: {
    reference_weekend: route.meta.reference_weekend,
    numbered_stops: route.stops.filter((s) => s.kind === 'stop').length,
    gates: route.stops.filter((s) => s.kind === 'gate').length,
    legs: route.legs.length,
    nights: route.nights.length,
    budget_pp: route.cost_summary || null,
    verify: route.meta.verify || null,
    verify_checklist_count: (route.verify_checklist || []).length,
    photos_count: Object.keys(photos.items).length,
    cjk_chars: cjk.size,
  },
};
fs.writeFileSync(path.join(APP, 'dist/build-stats.json'), JSON.stringify(statsOut, null, 2) + '\n');
if (process.argv.includes('--sync-docs', 2)) {
  const publishedSw = path.join(ROOT, 'docs/sw.js');
  if (fs.existsSync(publishedSw) && !process.argv.includes('--force-legacy-docs', 2)) {
    throw new Error(
      'Refusing to overwrite v2 Pure PWA in docs/ with legacy app/ single-file build. Run "npm run --prefix v2 build && npm run --prefix v2 release:sync" instead (or pass --force-legacy-docs).'
    );
  }
  const published = path.join(ROOT, 'docs/index.html');
  fs.mkdirSync(path.dirname(published), { recursive: true });
  fs.copyFileSync(dest, published);
  console.log('synced', published);
}
const kib = (value) => (Buffer.byteLength(value, 'utf8') / 1024).toFixed(0) + ' KiB';
console.log('wrote', dest, byteLength + ' bytes', '| geo', kib(safe(packedGeo)), '(raw ' + kib(safe(geo)) + ')', '| js', kib(minJs), '(raw ' + kib(src.js) + ')', '| css', kib(minCss), '| route', kib(safe(route)), '| cjk chars', cjk.size, '| photos', Object.keys(photos.items).length, kib(photosPayload));
