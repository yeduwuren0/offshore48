// Auto-cruise pacing + camera test (polls every 100 ms so dwell is observable).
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
    const read = () => p.evaluate(() => ({ t: document.querySelector('#clock').textContent, now: document.querySelector('#nowline').textContent, playing: document.body.classList.contains('cruising'), world: document.querySelector('#world').getAttribute('transform') || '' }));
    await p.click('#sail');
    const t0 = Date.now();
    const log = [];
    let last = null, still = 0, dwellMs = 0;
    while (Date.now() - t0 < 70000) {
      const s = await read();
      if (!s.playing) { log.push(`STOPPED at ${s.t} after ${((Date.now() - t0) / 1000).toFixed(1)}s`); break; }
      if (last && s.t === last.t) { still++; dwellMs += 100; } else if (last) { if (still >= 6) log.push(`dwell ${(still * 0.1).toFixed(1)}s at ${last.t} (${last.now})`); still = 0; }
      last = s;
      await p.waitForTimeout(100);
    }
    const s = await read();
    out[name] = {
      finished: !s.playing, endClock: s.t, totalSec: +((Date.now() - t0) / 1000).toFixed(1),
      dwellTotalSec: +(dwellMs / 1000).toFixed(1), dwellEvents: log.length, log: log.slice(0, 20),
      worldTransformSample: s.world, errors: errs,
    };
    await p.close();
  }
  console.log(JSON.stringify(out, null, 1));
  await b.close();
})();
