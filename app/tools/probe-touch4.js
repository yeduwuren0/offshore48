const { chromium, webkit, firefox } = require('playwright-core');
const path = require('path');
const APP = path.resolve(__dirname, '..');
const FILE = 'file:///' + path.join(APP, 'dist/index.html').replace(/\\/g, '/');
const CHROME = 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const E = [['chrome', async () => chromium.launch({ executablePath: CHROME, headless: true })],
           ['webkit', async () => webkit.launch({ headless: true })],
           ['firefox', async () => firefox.launch({ headless: true })]];
(async () => {
  const res = {};
  for (const [name, launch] of E) {
    const b = await launch();
    const c = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, hasTouch: true, offline: true });
    const p = await c.newPage();
    await p.goto(FILE);
    await p.evaluate(() => document.fonts.ready);
    await p.waitForTimeout(1200);
    const stop = await p.evaluate(() => {
      const r = document.querySelector('#tlsvg .tl-stop[data-id="S08"]').getBoundingClientRect();
      return { x: r.x + r.width / 2, y: r.y + r.height / 2 };
    });
    await p.touchscreen.tap(stop.x, stop.y);
    await p.waitForTimeout(2500);
    const stopTap = { clock: await p.textContent('#clock'), t: await p.getAttribute('#track', 'aria-valuenow') };
    const gap = await p.evaluate(() => {
      const r = document.querySelector('#track').getBoundingClientRect();
      return { x: r.x + r.width * 0.30, y: r.y + r.height * 0.55 };
    });
    const hit = await p.evaluate(({ x, y }) => { const e = document.elementFromPoint(x, y); return e ? (e.getAttribute('class') || e.tagName) : null; }, gap);
    await p.touchscreen.tap(gap.x, gap.y);
    await p.waitForTimeout(2500);
    res[name] = { stopTap, gapTap: { hit, clock: await p.textContent('#clock'), t: await p.getAttribute('#track', 'aria-valuenow') } };
    await c.close(); await b.close();
  }
  console.log(JSON.stringify(res, null, 2));
})();
