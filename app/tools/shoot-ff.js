// Screenshot + offline audit with headless Firefox (playwright-core).
// Usage: node app/tools/shoot-ff.js [filter]
const { firefox } = require('playwright-core');
const path = require('path');
const fs = require('fs');
const APP = path.resolve(__dirname, '..');
const FILE = 'file:///' + path.join(APP, 'dist/index.html').replace(/\\/g, '/');
const OUT = path.join(APP, 'shots', 'ff');
const SHOTS = [
  ['01-home', ''],
  ['02-sunset', '#t=SAT-17:55&s=S07'],
  ['03-night', '#t=SAT-21:30&cam=fit'],
  ['04-drawer', '#t=SAT-16:40&s=S07'],
  ['05-cost', '#t=FRI-17:10&p=cost'],
  ['06-check', '#t=SUN-09:00&p=check'],
  ['07-en', '#t=SAT-08:40&l=en'],
  ['08-fjz', '#t=SAT-10:40&s=S05'],
  ['09-xincun', '#t=SUN-07:10&s=S09'],
  ['10-pass', '#t=FRI-17:10&p=pass'],
  ['11-dock-half', '#t=SAT-16:40&s=S07&dock=half'],
  ['12-dock-full', '#t=SAT-16:40&s=S07&dock=full'],
];
const SIZES = [['desk', 1440, 900], ['mob', 390, 844]];
(async () => {
  const filter = process.argv[2] || '';
  fs.mkdirSync(OUT, { recursive: true });
  const browser = await firefox.launch({ headless: true });
  const report = { file: FILE, browser: 'firefox', requests: [], external: [], errors: [] };
  for (const [sz, w, h] of SIZES) {
    for (const [name, hash] of SHOTS) {
      if (filter && !(name + '-' + sz).includes(filter)) continue;
      const ctx = await browser.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: sz === 'mob' ? 2 : 1, offline: true });
      const page = await ctx.newPage();
      page.on('request', (r) => { report.requests.push(r.url().slice(0, 80)); if (!/^(file|data|about|blob):/.test(r.url())) report.external.push(r.url()); });
      page.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning') report.errors.push(`${name}-${sz}: ${m.text()}`); });
      page.on('pageerror', (e) => report.errors.push(`${name}-${sz}: PAGEERROR ${e.message}`));
      await page.goto(FILE + hash);
      await page.evaluate(() => document.fonts.ready);
      await page.waitForTimeout(1700);
      if (name === '04-drawer') await page.evaluate(() => { const d = document.querySelector('#drawer'); if (innerWidth <= 760) d.scrollTop = 0; });
      await page.screenshot({ path: path.join(OUT, `${name}-${sz}.png` ) });
      await ctx.close();
    }
  }
  await browser.close();
  const uniq = [...new Set(report.requests.map((u) => u.replace(/#.*/, '')))];
  report.uniqueRequests = uniq;
  fs.writeFileSync(path.join(OUT, 'report.json'), JSON.stringify(report, null, 2));
  console.log('requests (unique):', uniq);
  console.log('external requests:', report.external.length, report.external.slice(0, 5));
  console.log('console errors:', report.errors.length ? report.errors : 'none');
})();
