// Probe: keyboard on the photo carousel, tab order, link text, 18:00 ferry thresholds, offline requests. Usage: node app/tools/probe-photos.js
const { chromium } = require('playwright-core');
const path = require('path');
const FILE = 'file:///' + path.join(__dirname, '..', 'dist/index.html').split(path.sep).join('/');
(async () => {
  const b = await chromium.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true });
  const ctx = await b.newContext({ viewport: { width: 1440, height: 900 }, offline: true });
  const page = await ctx.newPage();
  const ext = [], errs = [];
  page.on('request', (r) => { if (!/^(file|data|about|blob):/.test(r.url())) ext.push(r.url()); });
  page.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning') errs.push(m.text()); });
  page.on('pageerror', (e) => errs.push('PAGEERROR ' + e.message));
  await page.goto(FILE + '#s=S11&l=en');
  await page.waitForTimeout(1500);
  const snap = () => page.evaluate(() => ({ cap: document.querySelector('.ph-cap')?.textContent, n: document.querySelector('.ph-count')?.textContent, clock: document.querySelector('#clock')?.textContent, ae: document.activeElement.className || document.activeElement.tagName }));
  console.log('start', JSON.stringify(await snap()));
  await page.focus('.ph-frame');
  await page.keyboard.press('ArrowRight'); console.log('ArrowRight', JSON.stringify(await snap()));
  await page.keyboard.press('ArrowRight'); console.log('ArrowRight', JSON.stringify(await snap()));
  await page.keyboard.press('ArrowRight'); console.log('ArrowRight (wrap)', JSON.stringify(await snap()));
  await page.keyboard.press('ArrowLeft'); console.log('ArrowLeft (wrap back)', JSON.stringify(await snap()));
  // tab order from the frame
  const order = [];
  await page.focus('.ph-frame');
  for (let i = 0; i < 9; i++) { await page.keyboard.press('Tab'); order.push(await page.evaluate(() => { const e = document.activeElement; return (e.getAttribute('aria-label') || e.textContent || e.tagName).trim().slice(0, 48) + ' [' + e.tagName + ']'; })); }
  console.log('tab order after frame:', order);
  // Enter on prev button
  await page.focus('[data-ph-step="-1"]'); await page.keyboard.press('Enter'); console.log('Enter on prev', JSON.stringify(await snap()));
  // credit links
  console.log('credit links', JSON.stringify(await page.$$eval('.ph-credit a', (as) => as.map((a) => [a.textContent, a.href, a.target, a.rel]))));
  // thresholds
  for (const hh of ['SAT-17:55', 'SAT-18:00', 'SAT-18:05']) {
    await page.goto('about:blank'); await page.goto(FILE + '#t=' + hh + '&l=en'); await page.waitForTimeout(1200);
    console.log(hh, await page.evaluate(() => document.querySelector('#ferrydock')?.textContent?.replace(/\s+/g, ' ').slice(0, 120) || [...document.querySelectorAll('.fd-mini,.fd-full,#ferryDock')].map((e) => e.textContent).join('|').slice(0, 120)));
  }
  await page.goto('about:blank'); await page.goto(FILE + '#t=SAT-17:30&l=en'); await page.waitForTimeout(1200);
  await page.evaluate(() => document.querySelector('[data-ota-replay]').click()); await page.waitForTimeout(4200);
  console.log('OTA end', await page.evaluate(() => ({ clock: document.querySelector('#clock')?.textContent, text: document.querySelector('.fd-full')?.textContent.replace(/\s+/g, ' ').slice(0, 520) })));
  await page.screenshot({ path: path.join(__dirname, '..', 'shots', '31-ota-after-18-desk.png') });
  console.log('external', ext.length, 'errors', errs.length ? errs : 'none');
  await b.close();
})();
