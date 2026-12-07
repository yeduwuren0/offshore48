// v2 acceptance probe: reads real DOM text + state, no eyeballing.
// Usage: node app/tools/verify-v2.js
const { chromium } = require('playwright-core');
const path = require('path');
const FILE = 'file:///' + path.join(__dirname, '../dist/index.html').replace(/\\/g, '/');
const CHROME = 'C:/Program Files/Google/Chrome/Application/chrome.exe';

const out = {};
const txt = (p, sel) => p.evaluate((s) => { const e = document.querySelector(s); return e ? e.innerText.replace(/\s+/g, ' ').trim() : null; }, sel);

(async () => {
  const b = await chromium.launch({ executablePath: CHROME, headless: true });
  const errs = [];

  // ---------- 1. coordinates + business-hours semantics ----------
  const cases = [
    ['FRI-17:10', 's=S03'], ['SAT-08:20', 's=S04'], ['FRI-14:30', 'l=en&s=S02'],
    ['SAT-10:40', 's=S05'], ['SUN-07:10', 's=S09'], ['SAT-21:30', 's=S12'],
  ];
  out.stations = {};
  for (const [t, extra] of cases) {
    const p = await b.newPage({ viewport: { width: 1440, height: 900 } });
    p.on('pageerror', (e) => errs.push('PAGEERROR ' + e.message));
    await p.goto(`${FILE}#t=${t}&${extra}`);
    await p.waitForTimeout(900);
    out.stations[t + '|' + extra] = {
      header: await txt(p, 'header'),
      drawer: await txt(p, '#drawer'),
      lockShown: await p.evaluate(() => !!document.querySelector('#drawer .lock, #drawer [class*=lock]')),
      marks: await p.evaluate(() => [...document.querySelectorAll('#map [class*=mark], #map [class*=pin], #map circle')].length),
    };
    await p.close();
  }

  // ---------- 2. M1: drag starting ON a station block ----------
  const p = await b.newPage({ viewport: { width: 1440, height: 900 } });
  p.on('pageerror', (e) => errs.push('PAGEERROR ' + e.message));
  await p.goto(FILE);
  await p.waitForTimeout(900);
  const clock = () => txt(p, '#clock');
  const track = await p.locator('#track').boundingBox();
  // find a station block element inside the track
  const blocks = await p.evaluate(() => {
    const t = document.querySelector('#track');
    return [...t.querySelectorAll('[data-stop], .stop, .block, [class*=stop]')].slice(0, 30).map((e) => {
      const r = e.getBoundingClientRect();
      return { cls: e.className && e.className.baseVal !== undefined ? e.className.baseVal : e.className, x: r.x + r.width / 2, y: r.y + r.height / 2, w: r.width, h: r.height };
    });
  });
  out.trackBox = track;
  out.blocks = blocks.slice(0, 6);
  out.blockCount = blocks.length;
  if (blocks.length) {
    const blk = blocks[1] || blocks[0];
    out.m1 = { start: await clock(), block: blk };
    await p.mouse.move(blk.x, blk.y);
    await p.mouse.down();
    for (let i = 1; i <= 20; i++) { await p.mouse.move(blk.x + i * 12, blk.y); await p.waitForTimeout(16); }
    await p.mouse.up();
    await p.waitForTimeout(200);
    out.m1.afterDragFromBlock = await clock();
    // control: drag from blank track area
    const blank = await p.evaluate(() => {
      const t = document.querySelector('#track');
      const r = t.getBoundingClientRect();
      return { x: r.x + r.width * 0.5, y: r.y + r.height - 4 };
    });
    out.m1.blankStart = await clock();
    await p.mouse.move(blank.x, blank.y);
    await p.mouse.down();
    for (let i = 1; i <= 20; i++) { await p.mouse.move(blank.x + i * 12, blank.y); await p.waitForTimeout(16); }
    await p.mouse.up();
    await p.waitForTimeout(200);
    out.m1.afterDragFromBlank = await clock();
  }

  // ---------- 3. M9: leg percent while cursor moves ----------
  await p.goto(`${FILE}#t=SAT-14:22&s=S07`);
  await p.waitForTimeout(900);
  out.m9 = {};
  const t2 = await p.locator('#track').boundingBox();
  const pct = () => p.evaluate(() => {
    const m = document.body.innerText.match(/(\d{1,3})\s*%/);
    return m ? m[1] : null;
  });
  out.m9.at1422 = { clock: await clock(), pct: await pct() };
  await p.mouse.move(t2.x + t2.width * 0.62, t2.y + t2.height - 4);
  await p.mouse.down();
  for (let i = 1; i <= 10; i++) { await p.mouse.move(t2.x + t2.width * 0.62 + i * 6, t2.y + t2.height - 4); await p.waitForTimeout(16); }
  await p.mouse.up();
  await p.waitForTimeout(200);
  out.m9.afterDrag = { clock: await clock(), pct: await pct() };

  // ---------- 4. dock param on desktop vs mobile ----------
  out.dock = {};
  for (const [name, w, h] of [['desk', 1440, 900], ['mob', 390, 844]]) {
    for (const d of ['half', 'full']) {
      await p.setViewportSize({ width: w, height: h });
      await p.goto(`${FILE}#t=SAT-16:40&s=S07&dock=${d}`);
      await p.waitForTimeout(800);
      out.dock[`${name}-${d}`] = await p.evaluate(() => {
        const el = document.querySelector('#dock, #drawer, [class*=dock]');
        const r = el ? el.getBoundingClientRect() : null;
        return { h: r ? Math.round(r.height) : null, cls: el ? el.className : null, scrollH: el ? el.scrollHeight : null };
      });
    }
  }
  await p.close();

  // ---------- 5. static checks on dist ----------
  const fs = require('fs');
  const html = fs.readFileSync(path.join(__dirname, '../dist/index.html'), 'utf8');
  out.static = {
    bytes: html.length,
    urls: (html.match(/https?:\/\/[^\s"'<>)]+/g) || []).length,
    mediaPrint: /@media\s+print/.test(html),
    storage: /localStorage|sessionStorage|document\.cookie/.test(html),
  };
  out.errors = errs;
  console.log(JSON.stringify(out, null, 1));
  await b.close();
})();
