// v2 acceptance probe round 3: M9 inside one leg, Space/Enter on markers, coordinate precision sweep.
const { chromium } = require('playwright-core');
const path = require('path');
const FILE = 'file:///' + path.join(__dirname, '../dist/index.html').replace(/\\/g, '/');
const CHROME = 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const out = { errors: [] };
const open = async (b, hash, w = 1440, h = 900) => {
  const p = await b.newPage({ viewport: { width: w, height: h } });
  p.on('pageerror', (e) => out.errors.push('PAGEERROR ' + e.message));
  await p.goto(FILE + (hash || ''));
  await p.waitForTimeout(900);
  return p;
};
(async () => {
  const b = await chromium.launch({ executablePath: CHROME, headless: true });

  // ---- M9: nudge the cursor a few pixels at a time inside a single leg ----
  {
    const p = await open(b, '#t=SAT-14:10');
    const read = () => p.evaluate(() => ({ clock: document.querySelector('#clock').textContent, now: document.querySelector('#nowline').textContent, pct: (document.querySelector('#drawer').innerText.match(/(\d{1,3})%/) || [])[1] || null }));
    const tb = await p.locator('#track').boundingBox();
    const y = tb.y + tb.height - 3;
    out.m9 = [await read()];
    // find x of current cursor by scanning for the cursor element
    const cx = await p.evaluate(() => { const c = document.querySelector('#cursor, .tl-cursor, [id*=cursor]'); if (!c) return null; const r = c.getBoundingClientRect(); return r.x + r.width / 2; });
    out.m9CursorX = cx;
    if (cx != null) {
      await p.mouse.move(cx, y); await p.mouse.down();
      for (let i = 1; i <= 6; i++) { await p.mouse.move(cx + i * 3, y); await p.waitForTimeout(30); out.m9.push(await read()); }
      await p.mouse.up();
    }
    await p.close();
  }

  // ---- M7: real keyboard Space vs Enter on a focused map marker ----
  {
    const p = await open(b, '#t=FRI-17:10&s=S03');
    const focusFirst = () => p.evaluate(() => { const m = document.querySelectorAll('#map .mk')[3] || document.querySelector('#map .mk'); m.focus(); return m.getAttribute('aria-label'); });
    out.m7 = {};
    out.m7.target = await focusFirst();
    out.m7.before = await p.evaluate(() => document.querySelector('#clock').textContent);
    await p.keyboard.press('Space');
    await p.waitForTimeout(500);
    out.m7.afterSpace = await p.evaluate(() => document.querySelector('#clock').textContent);
    await focusFirst();
    await p.keyboard.press('Enter');
    await p.waitForTimeout(900);
    out.m7.afterEnter = await p.evaluate(() => document.querySelector('#clock').textContent);
    // track slider keyboard
    await p.evaluate(() => document.querySelector('#track').focus());
    out.m7.trackBefore = await p.evaluate(() => document.querySelector('#clock').textContent);
    await p.keyboard.press('ArrowRight');
    await p.waitForTimeout(600);
    out.m7.trackAfterArrow = await p.evaluate(() => document.querySelector('#clock').textContent);
    await p.close();
  }

  // ---- coordinate precision sweep, fresh page per stop ----
  out.coords = [];
  for (const id of ['S00', 'S01', 'S02', 'S03', 'S04', 'S05', 'S06', 'S07', 'S08', 'S09', 'S10', 'S11', 'S12', 'N1', 'N2']) {
    const p = await open(b, '#s=' + id);
    const t = await p.evaluate(() => {
      const d = document.querySelector('#drawer').innerText;
      const i = d.indexOf('位置');
      return i < 0 ? null : d.slice(i, i + 70).replace(/\s+/g, ' ');
    });
    out.coords.push([id, t]);
    await p.close();
  }
  console.log(JSON.stringify(out, null, 1));
  await b.close();
})();
