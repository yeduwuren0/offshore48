// Photo-feature screenshots + keyboard/credit checks (offline, file://). Usage: node app/tools/shoot-photos.js
const { chromium } = require('playwright-core');
const path = require('path');
const fs = require('fs');
const APP = path.resolve(__dirname, '..');
const FILE = 'file:///' + path.join(APP, 'dist/index.html').split(path.sep).join('/');
const OUT = path.join(APP, 'shots');
const SHOTS = [
  ['20-photo-fjz', '#s=S06', 'drawer'],
  ['21-photo-rafts', '#s=S08', 'drawer'],
  ['22-photo-monkey', '#s=S11', 'drawer'],
  ['23-photo-suanfen', '#s=S05', 'drawer'],
  ['24-photo-binhe', '#s=S03', 'drawer'],
  ['25-nophoto-lian', '#s=S02', 'drawer'],
  ['26-nophoto-museum', '#s=S07', 'drawer'],
  ['27-credits', '#p=photos', 'full'],
  ['28-en-photo', '#s=S11&l=en', 'drawer'],
  ['29-en-credits', '#p=photos&l=en', 'full'],
  ['30-log', '#s=S06&l=bi', 'log'],
];
(async () => {
  const filter = process.argv[2] || '';
  const browser = await chromium.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true });
  const rep = { external: [], errors: [], remote: [] };
  for (const [sz, w, h] of [['desk', 1440, 900], ['mob', 390, 844]]) {
    for (const [name, hash, kind] of SHOTS) {
      if (filter && !(name + '-' + sz).includes(filter)) continue;
      const ctx = await browser.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: sz === 'mob' ? 2 : 1, offline: true });
      const page = await ctx.newPage();
      page.on('request', (r) => { if (!/^(file|data|about|blob):/.test(r.url())) rep.external.push(r.url()); });
      page.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning') rep.errors.push(`${name}-${sz}: ${m.text()}`); });
      page.on('pageerror', (e) => rep.errors.push(`${name}-${sz}: PAGEERROR ${e.message}`));
      await page.goto(FILE + hash + (sz === 'mob' && (kind === 'drawer' || kind === 'log') ? '&dock=full' : ''));
      await page.evaluate(() => document.fonts.ready);
      await page.waitForTimeout(1500);
      if (sz === 'mob' && (kind === 'drawer' || kind === 'log')) {
        await page.evaluate(() => { document.querySelector('#grab'); });
        await page.waitForTimeout(500);
      }
      if (kind === 'log') {
        await page.evaluate(() => { document.querySelector('#drawer .tabs [data-tab=log]').click(); });
        await page.waitForTimeout(500);
        await page.evaluate(() => { const d = document.querySelector('#drawer'); d.scrollTop = d.scrollHeight; });
        await page.waitForTimeout(300);
      }
      await page.screenshot({ path: path.join(OUT, `${name}-${sz}.png`) });
      if (kind === 'drawer' && /fjz|monkey/.test(name)) {
        // scroll drawer to the bottom? no: capture only the top. Second shot with next photo selected.
        await page.evaluate(() => document.querySelector('.ph-frame') && document.querySelector('.ph-frame').focus());
        await page.keyboard.press('ArrowRight');
        await page.waitForTimeout(250);
        await page.screenshot({ path: path.join(OUT, `${name}-2-${sz}.png`) });
      }
      await ctx.close();
    }
  }
  await browser.close();
  console.log('external requests:', rep.external.length, rep.external.slice(0, 5));
  console.log('console errors:', rep.errors.length ? rep.errors : 'none');
})();
