// Cross-engine rendering audit: Chrome (system) vs Playwright WebKit vs Playwright Firefox.
// Loads file:///app/dist/index.html offline and records layout, SVG, fonts, features and touch.
// Usage: node app/tools/audit-compare.js
const { chromium, webkit, firefox } = require('playwright-core');
const path = require('path');
const fs = require('fs');
const APP = path.resolve(__dirname, '..');
const FILE = 'file:///' + path.join(APP, 'dist/index.html').replace(/\\/g, '/');
const OUT = path.join(APP, 'shots', 'compare.json');
const CHROME = 'C:/Program Files/Google/Chrome/Application/chrome.exe';

const ENGINES = [
  ['chrome', async () => chromium.launch({ executablePath: CHROME, headless: true })],
  ['webkit', async () => webkit.launch({ headless: true })],
  ['firefox', async () => firefox.launch({ headless: true })],
];

const probe = async (page) => page.evaluate(() => {
  const q = (s) => document.querySelector(s);
  const rect = (s) => { const e = q(s); if (!e) return null; const r = e.getBoundingClientRect(); return [r.x, r.y, r.width, r.height].map((v) => +v.toFixed(2)); };
  const cs = (s, p) => { const e = q(s); return e ? getComputedStyle(e)[p] : null; };
  const texts = [...document.querySelectorAll('#map text, #tlsvg text')];
  let empty = 0, zero = 0;
  const samples = [];
  for (const t of texts) {
    const s = (t.textContent || '').trim();
    if (!s) { empty++; continue; }
    let b = null;
    try { b = t.getBBox(); } catch (e) {}
    if (!b || b.width < 0.5 || b.height < 0.5) { zero++; if (samples.length < 6) samples.push(s); }
  }
  const canvas = document.createElement('canvas');
  const cx = canvas.getContext('2d');
  const measure = (font, s) => { cx.font = font; return +cx.measureText(s).width.toFixed(2); };
  const families = {
    body: cs('body', 'fontFamily'),
    zhLogo: cs('.logo-zh', 'fontFamily'),
    enLogo: cs('.logo-en', 'fontFamily'),
    mono: cs('.mono', 'fontFamily'),
    geoLabel: cs('.geolbl', 'fontFamily'),
    markerLabel: cs('.mk .lbl', 'fontFamily'),
  };
  const fonts = [...document.fonts].map((f) => ({ family: f.family, weight: f.weight, style: f.style, status: f.status }));
  const res = performance.getEntriesByType('resource').map((e) => e.name);
  return {
    title: document.title,
    lang: document.documentElement.lang,
    online: navigator.onLine,
    dpr: devicePixelRatio,
    viewport: [innerWidth, innerHeight],
    scroll: [document.documentElement.scrollWidth, document.documentElement.scrollHeight],
    textCount: texts.length,
    emptyText: empty,
    zeroBBox: zero,
    zeroSamples: samples,
    fonts,
    fontChecks: {
      NR: document.fonts.check('16px "NR"'),
      PM: document.fonts.check('16px "PM"'),
      'SC Serif': document.fonts.check('16px "SC Serif"'),
      'SC Sans': document.fonts.check('16px "SC Sans"'),
    },
    measure: {
      zhSerif: measure('22px "SC Serif"', '离岸48小时'),
      zhSans: measure('14px "SC Sans"', '黎安试验区 · 起点/终点'),
      latinSerif: measure('22px "NR"', 'Offshore 48 Hours'),
      mono: measure('15px "PM"', 'FRI 14:00 ¥811'),
    },
    families,
    support: {
      paintOrder: CSS.supports('paint-order', 'stroke'),
      vectorEffect: CSS.supports('vector-effect', 'non-scaling-stroke'),
      mixBlend: CSS.supports('mix-blend-mode', 'multiply'),
      backdrop: CSS.supports('backdrop-filter', 'blur(2px)'),
      dvh: CSS.supports('height', '100dvh'),
      has: CSS.supports('selector(:has(*))'),
      textWrapBalance: CSS.supports('text-wrap', 'balance'),
      fontVar: CSS.supports('font-variation-settings', '"wght" 400'),
      scrollbarWidth: CSS.supports('scrollbar-width', 'thin'),
    },
    rects: {
      top: rect('#top'), stage: rect('#stage'), mapwrap: rect('#mapwrap'), drawer: rect('#drawer'),
      tl: rect('#tl'), launch: rect('#launch'), mapctl: rect('#mapctl'), pos: rect('#pos'),
      stats: rect('#stats'), tabs: rect('.tabs'), map: rect('#map'), track: rect('#track'),
    },
    counts: {
      worldChildren: q('#world') ? q('#world').childElementCount : -1,
      overlayChildren: q('#overlay') ? q('#overlay').childElementCount : -1,
      tlChildren: q('#tlsvg') ? q('#tlsvg').childElementCount : -1,
      paths: document.querySelectorAll('#map path').length,
      polygons: document.querySelectorAll('#map polygon').length,
      circles: document.querySelectorAll('#map circle').length,
      images: document.querySelectorAll('#map image, #tlsvg image').length,
      foreignObjects: document.querySelectorAll('foreignObject').length,
      filters: document.querySelectorAll('#map filter, #tlsvg filter').length,
      patterns: document.querySelectorAll('#map pattern').length,
      gradients: document.querySelectorAll('#map linearGradient, #map radialGradient').length,
    },
    perf: res,
  };
});

(async () => {
  const out = { file: FILE, engines: {}, touch: {} };
  for (const [name, launch] of ENGINES) {
    const browser = await launch();
    const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, offline: true });
    const page = await ctx.newPage();
    const errors = [], requests = [];
    page.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning') errors.push(`${m.type()}: ${m.text()}`); });
    page.on('pageerror', (e) => errors.push('PAGEERROR ' + e.message));
    page.on('request', (r) => requests.push(r.url()));
    await page.goto(FILE + '#t=SAT-16:40&s=S07');
    await page.evaluate(() => document.fonts.ready);
    await page.waitForTimeout(1500);
    out.engines[name] = { ...(await probe(page)), errors, browserVersion: browser.version(), requestEvents: requests.length };
    await ctx.close();

    // touch emulation where the engine allows it
    try {
      const tctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, hasTouch: true, offline: true });
      const tp = await tctx.newPage();
      const terr = [];
      tp.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning') terr.push(`${m.type()}: ${m.text()}`); });
      tp.on('pageerror', (e) => terr.push('PAGEERROR ' + e.message));
      await tp.goto(FILE);
      await tp.evaluate(() => document.fonts.ready);
      await tp.waitForTimeout(1200);
      const before = await tp.textContent('#clock');
      const box = await tp.locator('#track').boundingBox();
      await tp.touchscreen.tap(box.x + box.width * 0.6, box.y + box.height * 0.5);
      await tp.waitForTimeout(400);
      const after = await tp.textContent('#clock');
      const mq = await tp.evaluate(() => ({ coarse: matchMedia('(pointer: coarse)').matches, hoverNone: matchMedia('(hover: none)').matches, maxTouch: navigator.maxTouchPoints }));
      out.touch[name] = { clockBefore: before, clockAfter: after, changed: before !== after, mq, errors: terr };
      await tctx.close();
    } catch (e) {
      out.touch[name] = { unsupported: String(e.message).split('\n')[0] };
    }
    await browser.close();
  }
  fs.mkdirSync(path.dirname(OUT), { recursive: true });
  fs.writeFileSync(OUT, JSON.stringify(out, null, 2));
  console.log(JSON.stringify(out, null, 2));
})();
