// Island status on the map at times when it is not the focus item (drawer chip only shows for the focus stop).
const { chromium } = require('playwright-core');
const path = require('path');
const FILE = 'file:///' + path.join(__dirname, '../dist/index.html').replace(/\\/g, '/');
const CHROME = 'C:/Program Files/Google/Chrome/Application/chrome.exe';
(async () => {
  const b = await chromium.launch({ executablePath: CHROME, headless: true });
  const errs = [];
  for (const t of ['SAT-11:00', 'SAT-17:20', 'SAT-17:40', 'SAT-18:10', 'SAT-19:00']) {
    const p = await b.newPage({ viewport: { width: 1440, height: 900 } });
    p.on('pageerror', (e) => errs.push(t + ': ' + e.message));
    await p.goto(FILE + '#t=' + t + '&cam=fit');
    await p.waitForTimeout(900);
    const r = await p.evaluate(() => {
      const g = [...document.querySelectorAll('#map .mk')].find((e) => /分界洲岛/.test(e.getAttribute('aria-label') || ''));
      if (!g) return null;
      const lock = g.querySelector('.lock');
      return { cls: g.getAttribute('class'), lockShown: lock ? getComputedStyle(lock).display !== 'none' : null, opacity: getComputedStyle(g).opacity };
    });
    console.log(t, JSON.stringify(r));
    await p.close();
  }
  console.log('errors', errs);
  await b.close();
})();
