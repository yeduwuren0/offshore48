const { chromium, webkit, firefox } = require('playwright-core');
const path = require('path');
const APP = path.resolve('.');
const FILE = 'file:///' + path.join(APP, 'dist/index.html').replace(/\\/g, '/');
const CHROME = 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const E = [['chrome', async () => chromium.launch({ executablePath: CHROME, headless: true })],
           ['webkit', async () => webkit.launch({ headless: true })],
           ['firefox', async () => firefox.launch({ headless: true })]];
(async () => {
  const out = {};
  for (const [name, launch] of E) {
    const b = await launch();
    const c = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, offline: true });
    const p = await c.newPage();
    await p.goto(FILE + '#t=SAT-16:40&s=S07&dock=full');
    await p.evaluate(() => document.fonts.ready);
    await p.waitForTimeout(1400);
    out[name] = await p.evaluate(() => {
      const info = (s) => { const e = document.querySelector(s); if (!e) return null; const r = e.getBoundingClientRect(); const cs = getComputedStyle(e); return { rect: [r.x, r.y, r.width, r.height].map(v => +v.toFixed(1)), flex: cs.flex, overflow: cs.overflow, textOverflow: cs.textOverflow, whiteSpace: cs.whiteSpace, scrollW: e.scrollWidth, clientW: e.clientWidth, text: (e.innerText || '').slice(0, 40) }; };
      return { tlleft: info('.tl-left'), now: info('.now'), steps: info('.steps'), next: info('#next'), prev: info('#prev') };
    });
    await c.close(); await b.close();
  }
  console.log(JSON.stringify(out, null, 2));
})();
