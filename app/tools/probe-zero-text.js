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
    const c = await b.newContext({ viewport: { width: 1440, height: 900 }, offline: true });
    const p = await c.newPage();
    await p.goto(FILE + '#t=SAT-16:40&s=S07');
    await p.evaluate(() => document.fonts.ready);
    await p.waitForTimeout(1500);
    res[name] = await p.evaluate(() => {
      const rows = [];
      for (const t of document.querySelectorAll('#map text, #tlsvg text')) {
        const bb = t.getBBox();
        if (bb.width >= 0.5 && bb.height >= 0.5) continue;
        const cs = getComputedStyle(t);
        rows.push({ text: t.textContent, bbox: [bb.x, bb.y, bb.width, bb.height], parent: t.parentElement.tagName + '.' + (t.parentElement.getAttribute('class') || ''),
          display: cs.display, visibility: cs.visibility, font: cs.fontFamily, size: cs.fontSize, x: t.getAttribute('x'), y: t.getAttribute('y'),
          rect: (() => { const r = t.getBoundingClientRect(); return [r.x, r.y, r.width, r.height]; })() });
      }
      return rows;
    });
    await c.close(); await b.close();
  }
  console.log(JSON.stringify(res, null, 2));
})();
