// Run with node app/tools/test-finals.js after building. No network access or project files written.
const { launchBrowser } = require('./lib/browser');
const {pathToFileURL} = require('node:url');
const path = require('node:path');
const assert = require('node:assert/strict');

async function main() {
  const browser = await launchBrowser();
  const base = pathToFileURL(path.resolve(__dirname, '../dist/index.html')).href;
  try {
    for (const [width, height] of [[320, 640], [390, 844], [768, 1024], [1024, 768], [1280, 720], [1366, 768], [1440, 900]]) {
      const p = await browser.newPage({viewport: {width, height}, timezoneId:'Asia/Shanghai', offline:true, reducedMotion:'reduce'});
      p.setDefaultTimeout(5500);
      const problems = [];
      p.on('pageerror', e => problems.push(e.message));
      p.on('request', r => { if (/^https?:/.test(r.url())) problems.push(r.url()); });
      await p.clock.setFixedTime(new Date('2026-12-18T15:30:00+08:00'));
      async function go(suffix='') {
        await p.goto('about:blank');
        await p.goto(base+'?demo=1&offline=1'+suffix);
        await p.evaluate(() => document.fonts.ready);
      }
      await go();
      assert.equal(await p.locator('#bootSplash').count(), 0);
      assert.equal(await p.locator('#clock').textContent(), 'FRI 14:00');
      for (const lang of ['en','zh','bi']) {
        await p.click('[data-l="'+lang+'"]');
        assert.ok(await p.evaluate(() => ['#sail','#browse','#bpStub','#statVer','#btnPrint'].every(sel => {
          const r = document.querySelector(sel).getBoundingClientRect();
          return r.width>0 && r.left>=-1 && r.right<=innerWidth+1;
        })), 'Controls fit '+lang+' '+width);
      }
      await p.click('.plan-options summary');
      await p.click('[data-bp-pax="4"]');
      assert.match(await p.innerText('.plan-options summary'), /4/);
      await p.click('#browse');
      await p.click('#statVer');
      assert.equal(await p.locator('[data-chk]').count(),15);
      assert.equal(await p.locator('.chk-raw li').count(),29);
      await p.locator('.check-evidence summary').first().click();
      await p.locator('[data-chk]').first().check();
      assert.equal(await p.innerText('.chkprog b'),'1');
      await go('#p=photos');
      assert.equal(await p.locator('.phc-open').count(),17);
      await p.locator('.phc-open[data-ph-open="P_daidai-island"]').first().click();
      await p.waitForSelector('#photoDialog[open]');
      await p.keyboard.press('ArrowRight');
      assert.equal(await p.innerText('.ph-dialog-count'), '2 / 2');
      await p.locator('.ph-dialog-img').evaluate(img => img.decode());
      await p.keyboard.press('Escape');
      await p.waitForSelector('#photoDialog', {state:'hidden'});
      await go('#s=S02&dock=full');
      await p.locator('.ph-frame[data-ph-open="S02"]').click();
      assert.match(await p.innerText('.ph-dialog-credit'), /NASA/);
      await p.click('[data-ph-close]');
      if (width === 1440 || width === 390) {
        await go();
        await p.click('#bpStub');
        await p.waitForSelector('body.cruising');
        const rect = await p.locator('#track').boundingBox();
        await p.mouse.move(rect.x+20,rect.y+10);
        await p.mouse.down();
        await p.mouse.move(rect.x+rect.width-6,rect.y+10,{steps:15});
        await p.mouse.up();
        await p.waitForSelector('body:not(.cruising)');
        assert.equal(await p.innerText('#clock'), 'SUN 14:00');
      }
      await go('#s=S13&dock=full');
      await p.click('[data-home-card]');
      await p.waitForFunction(() => document.querySelector('#pcCanvas')?.getContext('2d').getImageData(100,100,1,1).data[3]===255);
      assert.equal(await p.locator('#stampbar b').textContent(),'9/9');
      await go();
      await p.click('#bpStub');
      await p.waitForSelector('body.cruising');
      await p.keyboard.press('Home');
      await p.waitForSelector('#launch:not(.gone)');
      // Bare URL on Dec 18 must NOT skip the boarding-pass cover; explicit ?live=1 enters Live Trip-Day Mode.
      await p.goto('about:blank');
      await p.goto(base+'?offline=1');
      await p.waitForSelector('#launch:not(.gone)');
      assert.equal(await p.locator('#clock').textContent(),'FRI 14:00');
      await p.goto('about:blank');
      await p.goto(base+'?offline=1&live=1');
      assert.equal(await p.locator('#clock').textContent(),'FRI 15:30');
      // Malformed hash params must be safely rejected without crashing.
      await go('#tab=evil&preset=custom&route=FAKE1,FAKE2~~');
      assert.equal(await p.locator('#clock').textContent(),'FRI 14:00');
      assert.deepEqual(problems,[]);
      console.log('PASS',width,height,'offline, launch, party, checklist, gallery, postcard, cruise, demo reset, live, url-guard');
      await p.close();
    }
    // Verify Live Mode uses Beijing time (Asia/Shanghai) even when the user's device is in another timezone.
    const nyPage = await browser.newPage({viewport:{width:1280,height:720}, timezoneId:'America/New_York', offline:true, reducedMotion:'reduce'});
    const nyErrs = [];
    nyPage.on('pageerror', e => nyErrs.push(e.message));
    await nyPage.clock.setFixedTime(new Date('2026-12-18T15:30:00+08:00'));
    await nyPage.goto(base+'?offline=1&live=1');
    assert.equal(await nyPage.locator('#clock').textContent(), 'FRI 15:30');
    assert.deepEqual(nyErrs, []);
    await nyPage.close();
    console.log('PASS Beijing timezone live-mode check from America/New_York');
  } finally { await browser.close(); }
}
main().catch(err => {console.error(err);process.exitCode=1;});
