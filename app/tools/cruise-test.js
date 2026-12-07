// Auto-cruise behaviour test: does it run, dwell, follow, and hand back control?
const { chromium } = require('playwright-core');
const path = require('path');
const FILE = 'file:///' + path.join(__dirname, '../dist/index.html').replace(/\\/g, '/');
const CHROME = 'C:/Program Files/Google/Chrome/Application/chrome.exe';
(async () => {
  const b = await chromium.launch({ executablePath: CHROME, headless: true });
  const out = {};
  for (const [name, w, h] of [['desk', 1440, 900], ['mob', 390, 844]]) {
    const p = await b.newPage({ viewport: { width: w, height: h } });
    const errs = []; p.on('pageerror', (e) => errs.push(e.message)); p.on('console', (m) => { if (m.type() === 'error') errs.push(m.text()); });
    await p.goto(FILE);
    await p.waitForTimeout(900);
    const snap = () => p.evaluate(() => ({ clock: document.querySelector('#clock').textContent, now: document.querySelector('#nowline').textContent, playing: document.body.classList.contains('cruising'), cam: document.querySelector('#map').getAttribute('viewBox') || null, dock: document.querySelector('#drawer').dataset.dock, hash: location.hash }));
    const r = { before: await snap() };
    await p.click('#sail');
    await p.waitForTimeout(300);
    r.justStarted = await snap();
    const samples = [];
    for (let i = 0; i < 12; i++) { await p.waitForTimeout(1500); samples.push(await snap()); }
    r.samples = samples.map((s) => `${s.clock} | ${s.now} | playing=${s.playing}`);
    r.dwellSeen = samples.some((s, i) => i > 0 && s.clock === samples[i - 1].clock);
    r.camMoved = new Set(samples.map((s) => s.cam)).size > 1;
    // interrupt with a click on the map
    await p.mouse.click(w / 2, h / 3);
    await p.waitForTimeout(300);
    r.afterClick = await snap();
    // restart with the keyboard
    await p.keyboard.press('p');
    await p.waitForTimeout(1200);
    r.afterP = await snap();
    await p.keyboard.press('p');
    await p.waitForTimeout(300);
    r.afterP2 = await snap();
    // play button toggle
    await p.click('#play');
    await p.waitForTimeout(800);
    r.afterPlayBtn = await snap();
    await p.click('#play');
    await p.waitForTimeout(300);
    r.afterPlayBtn2 = await snap();
    r.errors = errs;
    out[name] = r;
    await p.close();
  }
  console.log(JSON.stringify(out, null, 1));
  await b.close();
})();
