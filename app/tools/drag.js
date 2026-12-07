// Drag the timeline cursor across the whole 48 h with real mouse events; report frame cost and palette samples.
const { chromium } = require('playwright-core');
const path = require('path');
(async () => {
  const b = await chromium.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe' });
  const p = await b.newPage({ viewport: { width: 1440, height: 900 } });
  const errs = []; p.on('pageerror', (e) => errs.push(e.message));
  await p.goto('file:///' + path.join(__dirname, '../dist/index.html').split(path.sep).join('/'));
  await p.waitForTimeout(800);
  const box = await p.locator('#track').boundingBox();
  await p.mouse.move(box.x + 20, box.y + 60); await p.mouse.down();
  const N = 120, ms = [], samples = [];
  for (let i = 0; i <= N; i++) {
    const x = box.x + 20 + (box.width - 40) * (i / N);
    const t0 = Date.now();
    await p.mouse.move(x, box.y + 60);
    await p.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
    ms.push(Date.now() - t0);
    if (i % 20 === 0) samples.push(await p.evaluate(() => [document.querySelector('#clock').textContent, getComputedStyle(document.documentElement).getPropertyValue('--land').trim(), getComputedStyle(document.documentElement).getPropertyValue('--deep').trim()]));
  }
  await p.mouse.up();
  ms.sort((a, c) => a - c);
  console.log('per-move ms (incl. 2 rAF): median', ms[N >> 1], 'p95', ms[Math.floor(N * 0.95)], 'max', ms[N]);
  console.log(samples.map((s) => s.join(' ')).join('\n'));
  console.log('errors', errs);
  await b.close();
})();
