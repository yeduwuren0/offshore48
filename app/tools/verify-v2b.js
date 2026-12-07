// v2 acceptance probe round 2: fresh page per case (hash-only goto does not reload).
// Usage: node app/tools/verify-v2b.js
const { chromium } = require('playwright-core');
const path = require('path');
const FILE = 'file:///' + path.join(__dirname, '../dist/index.html').replace(/\\/g, '/');
const CHROME = 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const out = {};
const open = async (b, hash, w = 1440, h = 900) => {
  const p = await b.newPage({ viewport: { width: w, height: h } });
  p.on('pageerror', (e) => out.errors.push('PAGEERROR ' + e.message));
  await p.goto(FILE + (hash || ''));
  await p.waitForTimeout(1000);
  return p;
};
out.errors = [];

(async () => {
  const b = await chromium.launch({ executablePath: CHROME, headless: true });

  // ---- M9: percent must move while the cursor moves inside one leg ----
  {
    const p = await open(b, '#t=SAT-14:22&s=S07');
    const read = () => p.evaluate(() => ({ clock: document.querySelector('#clock').textContent, pct: (document.querySelector('#pct') || {}).textContent || null, drawer: (document.querySelector('#drawer').innerText.match(/(\d{1,3})%/) || [])[1] || null }));
    const tb = await p.locator('#track').boundingBox();
    out.m9 = { start: await read() };
    await p.mouse.move(tb.x + tb.width * 0.6, tb.y + tb.height - 3);
    await p.mouse.down();
    for (let i = 1; i <= 12; i++) { await p.mouse.move(tb.x + tb.width * 0.6 + i * 4, tb.y + tb.height - 3); await p.waitForTimeout(16); }
    out.m9.mid = await read();
    await p.mouse.up();
    await p.waitForTimeout(150);
    out.m9.end = await read();
    await p.close();
  }

  // ---- M8: checklist "show this leg" must land on that leg, not the destination stop ----
  {
    const p = await open(b, '#p=check');
    out.m8 = { items: await p.evaluate(() => [...document.querySelectorAll('#sheet .chk')].map((c) => ({ t: c.querySelector('.t').innerText.slice(0, 40), jump: c.querySelector('.jump') ? c.querySelector('.jump').dataset.leg : null, refs: [...c.querySelectorAll('.refs button')].map((x) => x.dataset.go) }))) };
    const j = await p.$('#sheet .jump');
    if (j) {
      const leg = await j.evaluate((e) => e.dataset.leg);
      await j.click();
      await p.waitForTimeout(1400);
      out.m8.clicked = leg;
      out.m8.after = await p.evaluate(() => ({ clock: document.querySelector('#clock').textContent, now: document.querySelector('#nowline').textContent, drawerHead: document.querySelector('#drawer').innerText.slice(0, 120).replace(/\s+/g, ' '), sheetHidden: document.querySelector('#sheet').hidden }));
    }
    await p.close();
  }

  // ---- M7: keyboard reachability of log items + map markers ----
  {
    const p = await open(b, '#t=FRI-17:10&s=S03&tab=log');
    out.m7 = await p.evaluate(() => {
      const log = document.querySelector('#drawer');
      const clickable = [...log.querySelectorAll('[data-go],[data-stop],.row,.it')].slice(0, 40);
      const focusables = [...log.querySelectorAll('button,a[href],input,select,textarea,[tabindex]:not([tabindex="-1"])')];
      const mk = [...document.querySelectorAll('#map .mk')];
      return {
        logClickableCount: clickable.length,
        logClickableTagKinds: [...new Set(clickable.map((e) => e.tagName))],
        logFocusableCount: focusables.length,
        markerCount: mk.length,
        markerRole: mk[0] ? mk[0].getAttribute('role') : null,
        markerTabIndex: mk[0] ? mk[0].getAttribute('tabindex') : null,
        markerAria: mk[0] ? mk[0].getAttribute('aria-label') : null,
        trackRole: document.querySelector('#track').getAttribute('role'),
        trackTabIndex: document.querySelector('#track').getAttribute('tabindex'),
        trackAria: document.querySelector('#track').getAttribute('aria-label'),
      };
    });
    // does Space on a focused marker jump?
    out.m7.spaceJumps = await p.evaluate(() => {
      const mk = document.querySelector('#map .mk');
      if (!mk) return 'no marker';
      mk.focus();
      const before = document.querySelector('#clock').textContent;
      mk.dispatchEvent(new KeyboardEvent('keydown', { key: ' ', bubbles: true }));
      const afterSpace = document.querySelector('#clock').textContent;
      mk.dispatchEvent(new MouseEvent('click', { bubbles: true }));
      return { before, afterSpace, afterClick: document.querySelector('#clock').textContent };
    });
    await p.close();
  }

  // ---- m5: sunrise/sunset legend must say approx ----
  {
    const p = await open(b, '');
    out.m5 = await p.evaluate(() => {
      const t = document.querySelector('#tl').innerText.replace(/\s+/g, ' ');
      return { legend: t.slice(0, 400), hasApprox: /约|approx/i.test(t) };
    });
    await p.close();
  }

  // ---- mobile dock heights (fresh page each) ----
  out.dock = {};
  for (const d of ['peek', 'half', 'full']) {
    const p = await open(b, `#t=SAT-16:40&s=S07&dock=${d}`, 390, 844);
    out.dock[d] = await p.evaluate(() => { const e = document.querySelector('#drawer'); const r = e.getBoundingClientRect(); return { h: Math.round(r.height), dock: e.dataset.dock, scrollH: e.scrollHeight, innerH: innerHeight }; });
    await p.close();
  }

  // ---- mobile: overlapping marker labels at default view ----
  {
    const p = await open(b, '', 390, 844);
    out.mobileOverlap = await p.evaluate(() => {
      const labs = [...document.querySelectorAll('#map text, #overlay text')].map((e) => { const r = e.getBoundingClientRect(); return { s: e.textContent.trim().slice(0, 14), x: r.x, y: r.y, w: r.width, h: r.height }; }).filter((l) => l.w > 0);
      const hits = [];
      for (let i = 0; i < labs.length; i++) for (let j = i + 1; j < labs.length; j++) {
        const a = labs[i], c = labs[j];
        if (a.x < c.x + c.w && c.x < a.x + a.w && a.y < c.y + c.h && c.y < a.y + a.h) hits.push([a.s, c.s]);
      }
      const circles = [...document.querySelectorAll('#map .mk')].map((e) => { const r = e.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2, r: r.width / 2 }; });
      const crowded = [];
      for (let i = 0; i < circles.length; i++) for (let j = i + 1; j < circles.length; j++) {
        const d = Math.hypot(circles[i].x - circles[j].x, circles[i].y - circles[j].y);
        if (d < circles[i].r + circles[j].r) crowded.push(Math.round(d));
      }
      return { labelCount: labs.length, labelOverlaps: hits.length, overlapPairs: hits.slice(0, 12), markerCount: circles.length, markerCollisions: crowded.length };
    });
    await p.close();
  }

  // ---- coordinate precision across all stops ----
  {
    const p = await open(b, '#t=FRI-14:00&tab=log');
    out.coords = await p.evaluate(() => {
      const R = window.R || null;
      return null;
    });
    await p.close();
  }
  {
    const p = await open(b, '');
    out.coords = [];
    const ids = ['S00', 'S01', 'S02', 'S03', 'S04', 'S05', 'S06', 'S07', 'S08', 'S09', 'S10', 'S11', 'S12', 'N1', 'N2'];
    for (const id of ids) {
      await p.evaluate((i) => { location.hash = 's=' + i; }, id);
      await p.waitForTimeout(450);
      const t = await p.evaluate(() => { const m = document.querySelector('#drawer').innerText.match(/位置\s*([^\n]*)\n([^\n]*)/); return m ? m[1] + ' | ' + m[2] : null; });
      out.coords.push([id, t]);
    }
    await p.close();
  }

  // ---- night contrast (M10) ----
  {
    const p = await open(b, '#t=SAT-21:30&cam=fit');
    out.m10 = await p.evaluate(() => {
      const lum = (c) => { const [r, g, b] = c.match(/\d+(\.\d+)?/g).slice(0, 3).map(Number); const f = (v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); }; return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b); };
      const bgOf = (e) => { let n = e; while (n && n !== document.documentElement) { const c = getComputedStyle(n).backgroundColor; if (c && !/rgba\(0, 0, 0, 0\)|transparent/.test(c)) return c; n = n.parentElement; } return getComputedStyle(document.body).backgroundColor; };
      const res = [];
      for (const e of document.querySelectorAll('#drawer *, #tl *, #top *')) {
        if (!e.childNodes.length || ![...e.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim())) continue;
        const cs = getComputedStyle(e); const fs = parseFloat(cs.fontSize); if (fs > 18) continue;
        const fg = cs.color, bg = bgOf(e); const L1 = lum(fg), L2 = lum(bg);
        const ratio = (Math.max(L1, L2) + 0.05) / (Math.min(L1, L2) + 0.05);
        if (ratio < 4.5) res.push({ txt: e.textContent.trim().slice(0, 18), fs: +fs.toFixed(1), fg, bg, ratio: +ratio.toFixed(2) });
      }
      return res.sort((a, c) => a.ratio - c.ratio).slice(0, 12);
    });
    await p.close();
  }

  console.log(JSON.stringify(out, null, 1));
  await b.close();
})();
