// Verify the raft stop after the research landed: hours, dinner range, return leg, checklist item, alt branch.
const { chromium } = require('playwright-core');
const path = require('path');
const FILE = 'file:///' + path.join(__dirname, '../dist/index.html').replace(/\\/g, '/');
const CHROME = 'C:/Program Files/Google/Chrome/Application/chrome.exe';
(async () => {
  const b = await chromium.launch({ executablePath: CHROME, headless: true });
  const out = {};
  const errs = [];
  // 1. the raft stop card
  let p = await b.newPage({ viewport: { width: 1440, height: 900 } });
  p.on('pageerror', (e) => errs.push(e.message));
  await p.goto(FILE + '#t=SAT-17:30&s=S08');
  await p.waitForTimeout(1000);
  out.stop = await p.evaluate(() => {
    const d = document.querySelector('#drawer').innerText.replace(/\s+/g, ' ');
    const i = d.indexOf('营业');
    return { head: d.slice(0, 90), hours: i > 0 ? d.slice(i, i + 90) : null, hasPhone: /13389888456/.test(d), hasLastBoat: /21:15/.test(d), spend: (d.match(/本站花费[^位置]{0,40}/) || [null])[0] };
  });
  await p.close();
  // 2. the return leg card
  p = await b.newPage({ viewport: { width: 1440, height: 900 } });
  p.on('pageerror', (e) => errs.push(e.message));
  await p.goto(FILE + '#t=SAT-19:10&s=S09');
  await p.waitForTimeout(1000);
  out.leg = await p.evaluate(() => {
    const d = document.querySelector('#drawer').innerText.replace(/\s+/g, ' ');
    const i = d.indexOf('上一段交通');
    return { now: document.querySelector('#nowline').textContent, leg: i > 0 ? d.slice(i, i + 160) : null };
  });
  await p.close();
  // 3. checklist item
  p = await b.newPage({ viewport: { width: 1440, height: 900 } });
  p.on('pageerror', (e) => errs.push(e.message));
  await p.goto(FILE + '#p=check');
  await p.waitForTimeout(900);
  out.check = await p.evaluate(() => {
    const c = [...document.querySelectorAll('.chk')].find((x) => /渔排/.test(x.innerText));
    return c ? { text: c.innerText.replace(/\s+/g, ' ').slice(0, 260), jump: (c.querySelector('.jump') || {}).dataset ? c.querySelector('.jump').dataset.leg : null } : null;
  });
  await p.close();
  // 4. header numbers + alt branch still reachable
  p = await b.newPage({ viewport: { width: 1440, height: 900 } });
  p.on('pageerror', (e) => errs.push(e.message));
  await p.goto(FILE + '#t=SAT-17:30&b=alt&s=S08a');
  await p.waitForTimeout(1000);
  out.alt = await p.evaluate(() => ({ header: document.querySelector('#top').innerText.replace(/\s+/g, ' ').slice(0, 160), now: document.querySelector('#nowline').textContent }));
  await p.close();
  out.errors = errs;
  console.log(JSON.stringify(out, null, 1));
  await b.close();
})();
