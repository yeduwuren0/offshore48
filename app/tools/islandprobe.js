// Island stop after the ferry research: hours, last-entry chip, ferry schedules, ticket range, origin note.
const { chromium } = require('playwright-core');
const path = require('path');
const FILE = 'file:///' + path.join(__dirname, '../dist/index.html').replace(/\\/g, '/');
const CHROME = 'C:/Program Files/Google/Chrome/Application/chrome.exe';
(async () => {
  const b = await chromium.launch({ executablePath: CHROME, headless: true });
  const out = {}; const errs = [];
  for (const [label, hash] of [['island 11:00', '#t=SAT-11:00&s=S06'], ['island 17:40 (after last entry)', '#t=SAT-17:40&s=S06'], ['island 18:10 (after last boat)', '#t=SAT-18:10&s=S06'], ['origin', '#t=FRI-14:00&s=S00'], ['ferry back', '#t=SAT-13:30']]) {
    const p = await b.newPage({ viewport: { width: 1440, height: 900 } });
    p.on('pageerror', (e) => errs.push(label + ': ' + e.message));
    await p.goto(FILE + hash);
    await p.waitForTimeout(900);
    out[label] = await p.evaluate(() => {
      const d = document.querySelector('#drawer').innerText.replace(/\s+/g, ' ');
      const chip = (document.querySelector('#statusChip') || {}).innerText || null;
      const i = d.indexOf('营业');
      const j = d.indexOf('上一段交通');
      return { chip, hours: i > 0 ? d.slice(i, i + 80) : null, leg: j > 0 ? d.slice(j, j + 110) : null, ticket: (d.match(/门船票[^位]{0,60}/) || [null])[0] };
    });
    await p.close();
  }
  out.errors = errs;
  console.log(JSON.stringify(out, null, 1));
  await b.close();
})();
