// Night contrast audit with correct backdrops (dot numbers sit on the dot fill, not the map).
const { chromium } = require('playwright-core');
const path = require('path');
const FILE = 'file:///' + path.join(__dirname, '../dist/index.html').replace(/\\/g, '/');
const CHROME = 'C:/Program Files/Google/Chrome/Application/chrome.exe';
(async () => {
  const b = await chromium.launch({ executablePath: CHROME, headless: true });
  const p = await b.newPage({ viewport: { width: 1440, height: 900 } });
  await p.goto(FILE + '#t=SAT-21:30&cam=fit');
  await p.waitForTimeout(1200);
  const res = await p.evaluate(() => {
    const lum = (c) => { const m = (c || '').match(/[\d.]+/g); if (!m || m.length < 3) return null; const [r, g, b] = m.slice(0, 3).map(Number); const f = (v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); }; return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b); };
    const ratio = (a, c) => { const L1 = lum(a), L2 = lum(c); if (L1 == null || L2 == null) return null; return (Math.max(L1, L2) + 0.05) / (Math.min(L1, L2) + 0.05); };
    const css = (e, k) => getComputedStyle(e)[k];
    const land = getComputedStyle(document.documentElement).getPropertyValue('--land').trim();
    const deep = getComputedStyle(document.documentElement).getPropertyValue('--deep').trim();
    const out = [];
    const add = (kind, txt, fs, fg, bgs, op) => {
      for (const bg of bgs) { const r = ratio(fg, bg); if (r != null && r < 4.5) out.push({ kind, txt: txt.slice(0, 18), fs: +fs.toFixed(1), fg, bg, ratio: +r.toFixed(2), op }); }
    };
    // HTML text
    document.querySelectorAll('#drawer *, #tl *, #top *, #scale *, #attrib, #sunread').forEach((e) => {
      if (![...e.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim())) return;
      const cs = getComputedStyle(e); let n = e, bg = null;
      while (n && n !== document.documentElement) { const c = getComputedStyle(n).backgroundColor; if (c && !/rgba\(0, 0, 0, 0\)|transparent/.test(c)) { bg = c; break; } n = n.parentElement; }
      if (!bg) bg = getComputedStyle(document.body).backgroundColor;
      add('html', e.textContent.trim(), parseFloat(cs.fontSize), cs.color, [bg], cs.opacity);
    });
    // SVG text
    document.querySelectorAll('#map text, #overlay text, #compass text').forEach((e) => {
      const txt = (e.textContent || '').trim(); if (!txt) return;
      const cs = getComputedStyle(e); const fg = cs.fill && cs.fill !== 'none' ? cs.fill : cs.color;
      const fs = parseFloat(cs.fontSize); if (fs > 18) return;
      const cls = (e.getAttribute('class') || '') + ' ' + ((e.parentElement && e.parentElement.getAttribute('class')) || '');
      if (/\bnum\b/.test(cls)) { // number printed on its own dot
        const dot = e.parentElement.querySelector('.dot');
        add('svg-num', txt, fs, fg, dot ? [css(dot, 'fill')] : [land], cs.opacity);
      } else if (/gratlbl|geolbl|lbl|cone-lbl|tether/.test(cls)) {
        add('svg-map', txt, fs, fg, [land, deep], cs.opacity);
      } else add('svg', txt, fs, fg, [land], cs.opacity);
    });
    return { land, deep, fails: out.sort((a, c) => a.ratio - c.ratio) };
  });
  console.log('land', res.land, 'deep', res.deep, 'fails', res.fails.length);
  const seen = new Set();
  for (const f of res.fails) { const k = f.kind + '|' + f.fg + '|' + f.bg + '|' + f.fs; if (seen.has(k)) continue; seen.add(k); console.log(JSON.stringify(f)); }
  await b.close();
})();
