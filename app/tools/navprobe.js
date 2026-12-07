// Which precision levels get a map-app pin, and which get the "search by name" hint instead.
const { chromium } = require('playwright-core');
const path = require('path');
const FILE = 'file:///' + path.join(__dirname, '../dist/index.html').replace(/\\/g, '/');
const CHROME = 'C:/Program Files/Google/Chrome/Application/chrome.exe';
(async () => {
  const b = await chromium.launch({ executablePath: CHROME, headless: true });
  for (const id of ['S00', 'S01', 'S02', 'S03', 'S05', 'S06', 'S07', 'S08', 'S11', 'S12', 'N1', 'N2', 'G1']) {
    const p = await b.newPage({ viewport: { width: 1440, height: 900 } });
    const errs = []; p.on('pageerror', (e) => errs.push(e.message));
    await p.goto(FILE + '#s=' + id);
    await p.waitForTimeout(800);
    const r = await p.evaluate(() => {
      const a = document.querySelector('.navlink'), h = document.querySelector('.navhint');
      return { pin: a ? a.getAttribute('href').replace(/^.*position=([^&]+).*$/, '$1') : null, hint: h ? h.textContent.slice(0, 14) : null, prec: (document.querySelector('.approx-tag') || {}).textContent || 'exact' };
    });
    console.log(id, JSON.stringify(r), errs.length ? 'ERR ' + errs.join('|') : '');
    await p.close();
  }
  await b.close();
})();
