// Prepare typed single-source data artifacts for v2 from ../data, ../research, and ../app/fonts.
// Keeps v2/src/generated/ compact, deterministic, and shared across both PWA and Single-File builds.
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const __dirname = path.dirname(fileURLToPath(import.meta.url));
const V2 = path.resolve(__dirname, '..');
const ROOT = path.resolve(V2, '..');
const GEN = path.join(V2, 'src/generated');

const { encodeQr } = require(path.join(ROOT, 'app/tools/qr_gen.js'));

const rd = (p) => fs.readFileSync(p, 'utf8');

function encodePoly(pts) {
  let out = '';
  let px = 0;
  let py = 0;
  const encVal = (v) => {
    let n = v < 0 ? ~(v << 1) : (v << 1);
    while (n >= 0x20) {
      out += String.fromCharCode((0x20 | (n & 0x1f)) + 63);
      n >>>= 5;
    }
    out += String.fromCharCode(n + 63);
  };
  for (const [lng, lat] of pts) {
    const x = Math.round(lng * 1e5);
    const y = Math.round(lat * 1e5);
    encVal(x - px);
    encVal(y - py);
    px = x;
    py = y;
  }
  return out;
}

const r5 = (v) => Math.round(v * 1e5) / 1e5;
const ring = (rg) => rg.map(([x, y]) => [r5(x), r5(y)]);
const polysOf = (g) => (g.type === 'Polygon' ? [g.coordinates] : g.coordinates);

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
  // Additional rich Lingshui travel-guide spots
  'lian-haigui-town', 'lian-kayak-donglong', 'lingshui-ich-hall', 'xincun-fish-port', 'bifenggang-dessert',
  'dongrong-food-plaza', 'singing-beach-qingshui', 'guangpo-poached-chicken', 'rf-bay-water-sports',
  'yetian-ancient-village', 'lingshui-soviet-site', 'lingshui-laoba-teahouse', 'chiling-tidepool-reef',
]);

const PH_BANNED = new Set(['lagoon-1', 'fjz-3', 'regional-1']);

function main() {
  fs.mkdirSync(GEN, { recursive: true });

  // 1. Run Python asset preparation (Web Mercator basemaps + 960px Q76 photos)
  execFileSync('python', ['-B', '-X', 'utf8', path.join(V2, 'scripts/prepare_assets.py')], {
    cwd: ROOT,
    stdio: 'inherit',
  });

  // 2. Route (strip dev-only fields)
  const route = JSON.parse(rd(path.join(ROOT, 'data/route.json')));
  const DEV = new Set(['basis_dev', 'dev', 'title_dev', 'poi_id', 'confidence_dev']);
  (function strip(o) {
    if (Array.isArray(o)) o.forEach(strip);
    else if (o && typeof o === 'object') {
      for (const k of Object.keys(o)) {
        if (DEV.has(k)) delete o[k];
        else strip(o[k]);
      }
    }
  })(route);

  // 3. Extra POIs
  const poisRaw = JSON.parse(rd(path.join(ROOT, 'research/pois.json')));
  const extraPois = (Array.isArray(poisRaw) ? poisRaw : [])
    .filter((p) => EXTRA_IDS.has(p.id) && p.wgs84 && p.wgs84.lng)
    .map((p) => ({
      id: p.id,
      name_zh: p.name_zh,
      name_en: p.name_en,
      category: p.category,
      address_zh: p.address_zh || '',
      location_precision: p.location_precision || (p.unverified_fields?.includes('wgs84') ? 'approx' : 'area'),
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

  // 4. Compact Polyline GEO (merging base-map, roads, ext-coast, detail-geo, and optional west-geo)
  const base = JSON.parse(rd(path.join(ROOT, 'research/geo/base-map.geojson')));
  const roads = JSON.parse(rd(path.join(ROOT, 'research/geo/roads.geojson')));
  const extCoastPath = path.join(ROOT, 'app/fonts/ext-coast.json');
  const extCoast = fs.existsSync(extCoastPath) ? JSON.parse(rd(extCoastPath)) : null;
  const detailGeo = JSON.parse(rd(path.join(ROOT, 'app/fonts/detail-geo.json')));
  const hdRoadsPath = path.join(V2, 'scripts/hd-roads.json');
  const hdRoads = fs.existsSync(hdRoadsPath) ? JSON.parse(rd(hdRoadsPath)) : null;
  const westGeoPath = path.join(V2, 'scripts/west-geo.json');
  const westGeo = fs.existsSync(westGeoPath) ? JSON.parse(rd(westGeoPath)) : null;

  const geo = { bbox: base.metadata.bbox, land: [], water: [], roads: [], rail: [] };
  for (let fi = 0; fi < base.features.length; fi++) {
    const f = base.features[fi];
    const p = f.properties;
    if (p.kind === 'sea') continue;
    for (const poly of polysOf(f.geometry)) {
      let rings = poly.map(ring);
      if (fi === 0 && p.kind === 'mainland' && rings[0] && rings[0].length > 500) {
        if (extCoast && extCoast.east && extCoast.west) {
          const eastRev = [...extCoast.east].reverse();
          const westRev = [...extCoast.west].reverse();
          rings = [
            [...eastRev, ...rings[0].slice(13, -1), ...westRev, [109.25, 18.25], [109.25, 19.45], [110.85, 19.45], eastRev[0]],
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
  if (hdRoads) {
    // Prefer 4m-precision unsimplified OSM road/street/rail network over coarse roads.geojson
    for (const r of hdRoads.roads || []) geo.roads.push({ k: r.k, c: ring(r.c) });
    for (const r of hdRoads.rail || []) geo.rail.push({ k: r.k, c: ring(r.c) });
    detailGeo.streets = (hdRoads.streets || []).map((s) => ({ ...s, c: ring(s.c) }));
    detailGeo.roadNames = (hdRoads.roadNames || []).map((r) => ({ ...r, c: ring(r.c) }));
  } else {
    for (const f of roads.features) {
      const p = f.properties;
      const lines = f.geometry.type === 'LineString' ? [f.geometry.coordinates] : f.geometry.coordinates;
      for (const ln of lines) (p.layer === 'rail' ? geo.rail : geo.roads).push({ k: p.kind, c: ring(ln) });
    }
  }
  if (Array.isArray(detailGeo.extRoads)) {
    for (const r of detailGeo.extRoads) geo.roads.push({ k: r.k, c: r.c });
  }
  if (Array.isArray(detailGeo.extRail)) {
    for (const r of detailGeo.extRail) geo.rail.push({ k: r.k, c: r.c });
  }
  if (westGeo) {
    for (const r of westGeo.roads || []) geo.roads.push({ k: r.k, c: r.c });
    for (const r of westGeo.streets || []) detailGeo.streets.push(r);
    for (const r of westGeo.roadNames || []) detailGeo.roadNames.push(r);
    for (const r of westGeo.rivers || []) detailGeo.rivers.push(r);
    for (const g of westGeo.greens || []) detailGeo.greens.push(g);
    for (const pk of westGeo.peaks || []) detailGeo.peaks.push(pk);
  }

  const packRings = (arr) => (arr || []).map((f) => ({ ...f, r: (f.r || []).map(encodePoly) }));
  const packLines = (arr) => (arr || []).map((f) => ({ ...f, c: encodePoly(f.c || []) }));
  const packedGeo = {
    enc: 1,
    bbox: geo.bbox,
    land: packRings(geo.land),
    water: packRings(geo.water),
    roads: packLines(geo.roads),
    rail: packLines(geo.rail),
    detail: {
      beaches: (detailGeo.beaches || []).map(encodePoly),
      greens: (detailGeo.greens || []).map(encodePoly),
      urban: (detailGeo.urban || []).map(encodePoly),
      aqua: (detailGeo.aqua || []).map(encodePoly),
      buildings: (detailGeo.buildings || []).map(encodePoly),
      rivers: packLines(detailGeo.rivers),
      piers: packLines(detailGeo.piers),
      streets: packLines(detailGeo.streets),
      roadNames: packLines(detailGeo.roadNames),
      peaks: detailGeo.peaks || [],
    },
  };

  // 5. Photos metadata pointing to static public/media/photos/*.webp (zero Base64 JS heap bloat!)
  const phManifest = JSON.parse(rd(path.join(ROOT, 'research/photos/manifest.json')));
  const phPlan = JSON.parse(rd(path.join(ROOT, 'app/photo-captions.json')));
  const phSizes = JSON.parse(rd(path.join(GEN, 'photos-meta.json')));
  const photos = { total: phManifest.length, stops: {}, items: {} };
  for (const [sid, list] of Object.entries(phPlan.stops)) {
    photos.stops[sid] = [];
    for (const c of list) {
      const m = phManifest.find((x) => x.id === c.id);
      if (!m || PH_BANNED.has(c.id) || photos.items[c.id]) throw new Error(`Invalid photo entry: ${c.id}`);
      const nasaPhoto = m.id === 'nasa-lagoons' && m.license === 'NASA public domain';
      const dim = phSizes[c.id];
      photos.stops[sid].push(c.id);
      photos.items[c.id] = {
        id: c.id,
        u: `./media/photos/${c.id}.webp`,
        w: dim.w,
        h: dim.h,
        st: sid,
        au: m.author,
        lic: m.license,
        lu: m.license_url,
        src: m.source_url,
        yr: (m.taken_date || '').slice(0, 4),
        line: m.attribution_line_en,
        sa: !!m.share_alike,
        nasa: nasaPhoto,
        cz: c.cap_zh,
        ce: c.cap_en,
        fz: c.flag_zh || '',
        fe: c.flag_en || '',
      };
    }
  }

  // 6. Web Mercator HD basemaps pointing to static public/media/basemaps/*.webp
  const bmMeta = JSON.parse(rd(path.join(GEN, 'basemaps-meta.json')));
  const basemaps = {};
  for (const [k, v] of Object.entries(bmMeta)) {
    basemaps[k] = {
      bounds: v.bounds,
      url: `./media/basemaps/${v.file}`,
    };
  }

  // 7. Copy static WOFF2 fonts to public/media/fonts/ and emit lightweight @font-face CSS
  const NM = path.join(ROOT, 'app/node_modules');
  const FONT_OUT = path.join(V2, 'public/media/fonts');
  fs.mkdirSync(FONT_OUT, { recursive: true });
  const fonts = [
    ['OffshoreNR', path.join(NM, '@fontsource-variable/newsreader/files/newsreader-latin-wght-normal.woff2'), 'newsreader-normal.woff2', 'normal', '300 700'],
    ['OffshoreMono', path.join(NM, '@fontsource/ibm-plex-mono/files/ibm-plex-mono-latin-400-normal.woff2'), 'ibm-plex-mono-400.woff2', 'normal', '400'],
    ['OffshoreMono', path.join(NM, '@fontsource/ibm-plex-mono/files/ibm-plex-mono-latin-500-normal.woff2'), 'ibm-plex-mono-500.woff2', 'normal', '500'],
    ['OffshoreSC', path.join(ROOT, 'app/fonts/noto-sans-sc-sub.woff2'), 'noto-sans-sc-sub.woff2', 'normal', '400 700'],
  ];
  for (const [, srcFile, outName] of fonts) {
    fs.copyFileSync(srcFile, path.join(FONT_OUT, outName));
  }
  const fontCss = fonts
    .map(
      ([fam, , outName, style, weight]) =>
        `@font-face{font-family:"${fam}";src:url("./fonts/${outName}") format("woff2");font-style:${style};font-weight:${weight};font-display:swap}`
    )
    .join('\n');

  const passQr = encodeQr('https://yeduwuren0.github.io/offshore48/?demo=1');

  fs.writeFileSync(path.join(GEN, 'route.json'), JSON.stringify(route));
  fs.writeFileSync(path.join(GEN, 'pois.json'), JSON.stringify(extraPois));
  fs.writeFileSync(path.join(GEN, 'geo.json'), JSON.stringify(packedGeo));
  fs.writeFileSync(path.join(GEN, 'photos.json'), JSON.stringify(photos));
  fs.writeFileSync(path.join(GEN, 'basemaps.json'), JSON.stringify(basemaps));
  fs.writeFileSync(path.join(GEN, 'qr.json'), JSON.stringify(passQr));
  fs.writeFileSync(path.join(V2, 'public/media/fonts.css'), fontCss);

  const kb = (f) => Math.round(fs.statSync(path.join(GEN, f)).size / 1024) + ' KiB';
  console.log(
    '[prepare-data] generated:',
    'route', kb('route.json'),
    '| pois', kb('pois.json'),
    '| geo', kb('geo.json'),
    '| basemaps-meta', kb('basemaps.json'),
    '| photos-meta', kb('photos.json')
  );
}

main();
