// Checklist ticking + map-app hand-off + language switch keeps ticks.
const { chromium } = require('playwright-core');
const path = require('path');
const FILE = 'file:///' + path.join(__dirname, '../dist/index.html').replace(/\\/g, '/');
const CHROME = 'C:/Program Files/Google/Chrome/Application/chrome.exe';
(async () => {
  const b = await chromium.launch({ executablePath: CHROME, headless: true });
  const out = {};
  const p = await b.newPage({ viewport: { width: 1440, height: 900 } });
  const errs = []; p.on('pageerror', (e) => errs.push(e.message)); p.on('console', (m) => { if (m.type() === 'error') errs.push(m.text()); });
  await p.goto(FILE + '#p=check');
  await p.waitForTimeout(900);
  out.progress0 = await p.evaluate(() => document.querySelector('.chkprog').innerText.replace(/\s+/g, ' '));
  out.checkboxes = await p.evaluate(() => document.querySelectorAll('[data-chk]').length);
  await p.click('[data-chk]');
  await p.waitForTimeout(200);
  await p.evaluate(() => document.querySelectorAll('[data-chk]')[1].click());
  await p.waitForTimeout(200);
  out.progress2 = await p.evaluate(() => document.querySelector('.chkprog').innerText.replace(/\s+/g, ' '));
  out.rowDone = await p.evaluate(() => [...document.querySelectorAll('.chk')].slice(0, 2).map((c) => c.classList.contains('done')));
  out.barWidth = await p.evaluate(() => document.querySelector('.chkprog .vbar2 i').style.width);
  // language switch must keep the ticks
  await p.evaluate(() => document.querySelector('#langSeg button[data-l="en"]').click());
  await p.waitForTimeout(400);
  out.afterLang = await p.evaluate(() => ({ prog: document.querySelector('.chkprog').innerText.replace(/\s+/g, ' '), checked: document.querySelectorAll('[data-chk]:checked').length }));
  // map-app hand-off link on a stop
  await p.goto(FILE + '#t=FRI-17:10&s=S02');
  await p.waitForTimeout(900);
  out.nav = await p.evaluate(() => { const a = document.querySelector('.navlink'); return a ? { text: a.textContent.trim(), href: a.getAttribute('href'), target: a.getAttribute('target'), rel: a.getAttribute('rel') } : null; });
  out.navCount = await p.evaluate(() => document.querySelectorAll('.navlink').length);
  out.errors = errs;
  await p.close();
  console.log(JSON.stringify(out, null, 1));
  await b.close();
})();
