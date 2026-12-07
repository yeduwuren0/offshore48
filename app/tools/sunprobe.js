// Per-day sunrise/sunset check: cone label, compass note, timeline markers, legend.
const { chromium } = require('playwright-core');
const path = require('path');
const FILE = 'file:///' + path.join(__dirname, '../dist/index.html').replace(/\\/g, '/');
const CHROME = 'C:/Program Files/Google/Chrome/Application/chrome.exe';
(async () => {
  const b = await chromium.launch({ executablePath: CHROME, headless: true });
  const out = {};
  const cases = [['FRI sunset-5', '#t=FRI-18:02&s=S02'], ['SAT sunset-5', '#t=SAT-18:03&s=S07'], ['SUN dawn', '#t=SUN-06:55'], ['FRI dusk', '#t=FRI-19:30'], ['SUN sunset-5', '#t=SUN-18:03']];
  for (const [label, hash] of cases) {
    const p = await b.newPage({ viewport: { width: 1440, height: 900 } });
    const errs = []; p.on('pageerror', (e) => errs.push(e.message));
    await p.goto(FILE + hash);
    await p.waitForTimeout(1000);
    out[label] = await p.evaluate(() => ({
      clock: document.querySelector('#clock').textContent,
      phase: document.querySelector('#nowline').textContent,
      sunread: document.querySelector('#sunread').textContent,
      cone: [...document.querySelectorAll('.cone-lbl')].map((e) => e.textContent),
      sunMarks: document.querySelectorAll('.tl-sun').length,
      legend: [...document.querySelectorAll('#tlsvg text')].map((e) => e.textContent).filter((t) => /日落|sunset/.test(t)),
      days: window.ROUTE.meta.sun.days.map((d) => d.date + ' ' + d.sunrise + '/' + d.sunset),
      approx: window.ROUTE.meta.sun.approx,
    }));
    out[label].errors = errs;
    await p.close();
  }
  console.log(JSON.stringify(out, null, 1));
  await b.close();
})();
