const { chromium, webkit, firefox } = require('playwright-core');
const path = require('path');
const FILE = 'file:///' + path.join(process.cwd(), 'dist/index.html').replace(/\\/g, '/');
const CHROME = 'C:/Program Files/Google/Chrome/Application/chrome.exe';
(async () => {
  for (const [n, l] of [['chrome', () => chromium.launch({ executablePath: CHROME, headless: true })], ['webkit', () => webkit.launch({ headless: true })], ['firefox', () => firefox.launch({ headless: true })]]) {
    const b = await l(); const c = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, offline: true }); const p = await c.newPage();
    await p.goto(FILE + '#t=SUN-09:00&p=check'); await p.evaluate(() => document.fonts.ready); await p.waitForTimeout(1700);
    console.log(n, JSON.stringify(await p.evaluate(() => { const a = document.activeElement; return { tag: a.tagName, id: a.id, cls: a.className && a.className.baseVal !== undefined ? a.className.baseVal : a.className, fv: a.matches(':focus-visible') }; })));
    await c.close(); await b.close();
  }
})();
