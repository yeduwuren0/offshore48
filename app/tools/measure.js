// Precise re-measure: dot-only marker collisions, geo-label overlaps, SVG text contrast at night.
const { chromium } = require('playwright-core');
const path = require('path');
const FILE = 'file:///' + path.join(__dirname, '../dist/index.html').replace(/\\/g, '/');
const CHROME = 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const out = {};
(async () => {
  const b = await chromium.launch({ executablePath: CHROME, headless: true });
  for (const [name, w, h, hash] of [['desk', 1440, 900, ''], ['mob', 390, 844, '']]) {
    const p = await b.newPage({ viewport: { width: w, height: h } });
    await p.goto(FILE + hash);
    await p.waitForTimeout(1200);
    out[name] = await p.evaluate(() => {
      const dots = [...document.querySelectorAll('#map .mk .dot, #map .night-mk')].filter((e) => e.getBoundingClientRect().width > 0)
        .map((e) => { const r = e.getBoundingClientRect(); return { c: (e.parentElement.getAttribute('aria-label') || e.parentElement.textContent || '').slice(0, 10), x: r.x + r.width / 2, y: r.y + r.height / 2, r: r.width / 2 }; });
      const cols = [];
      for (let i = 0; i < dots.length; i++) for (let j = i + 1; j < dots.length; j++) {
        const d = Math.hypot(dots[i].x - dots[j].x, dots[i].y - dots[j].y);
        if (d < dots[i].r + dots[j].r) cols.push([dots[i].c, dots[j].c, +d.toFixed(1), +(dots[i].r + dots[j].r).toFixed(1)]);
      }
      const geo = [...document.querySelectorAll('#map .geolbl')].map((e) => { const r = e.getBoundingClientRect(); return { s: e.textContent.trim().slice(0, 12), x: r.x, y: r.y, w: r.width, h: r.height, vis: r.width > 0 }; });
      const lbl = [...document.querySelectorAll('#map .mk .lbl')].map((e) => { const r = e.getBoundingClientRect(); return { s: e.textContent.trim().slice(0, 12), x: r.x, y: r.y, w: r.width, h: r.height }; }).filter((l) => l.w > 0);
      const all = [...geo.filter((g) => g.vis), ...lbl];
      const ov = [];
      for (let i = 0; i < all.length; i++) for (let j = i + 1; j < all.length; j++) {
        const a = all[i], c = all[j];
        if (a.x < c.x + c.w && c.x < a.x + a.w && a.y < c.y + c.h && c.y < a.y + a.h) ov.push([a.s, c.s]);
      }
      return { dots: dots.length, dotCollisions: cols.length, cols: cols.slice(0, 8), geoCount: geo.filter((g) => g.vis).length, stopLabels: lbl.length, labelOverlaps: ov.length, ov: ov.slice(0, 10) };
    });
    await p.close();
  }
  // night contrast incl. SVG fill
  {
    const p = await b.newPage({ viewport: { width: 1440, height: 900 } });
    await p.goto(FILE + '#t=SAT-21:30&cam=fit');
    await p.waitForTimeout(1200);
    out.night = await p.evaluate(() => {
      const lum = (c) => { const m = c.match(/[\d.]+/g); if (!m) return null; const [r, g, b] = m.slice(0, 3).map(Number); const f = (v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); }; return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b); };
      const bgOf = (e) => { let n = e; while (n && n !== document.documentElement) { const c = getComputedStyle(n).backgroundColor; if (c && !/rgba\(0, 0, 0, 0\)|transparent/.test(c)) return c; n = n.parentElement; } return getComputedStyle(document.body).backgroundColor; };
      const res = [];
      const scan = (sel) => document.querySelectorAll(sel).forEach((e) => {
        const txt = (e.textContent || '').trim(); if (!txt) return;
        const cs = getComputedStyle(e);
        const fg = e instanceof SVGElement && cs.fill && cs.fill !== 'none' ? cs.fill : cs.color;
        const fs = parseFloat(cs.fontSize); if (fs > 18) return;
        const L1 = lum(fg), L2 = lum(bgOf(e)); if (L1 == null || L2 == null) return;
        const ratio = (Math.max(L1, L2) + 0.05) / (Math.min(L1, L2) + 0.05);
        if (ratio < 4.5) res.push({ sel, txt: txt.slice(0, 16), fs: +fs.toFixed(1), fg, bg: bgOf(e), ratio: +ratio.toFixed(2), op: cs.opacity });
      });
      scan('#drawer *'); scan('#tl *'); scan('#top *'); scan('#map text'); scan('#overlay text'); scan('#compass *'); scan('#scale *'); scan('#attrib');
      return res.sort((a, c) => a.ratio - c.ratio).slice(0, 20);
    });
    await p.close();
  }
  console.log(JSON.stringify(out, null, 1));
  await b.close();
})();
