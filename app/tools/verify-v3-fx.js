// v4 comprehensive interactive & navigation verification + showcase screenshots
const { chromium } = require('playwright-core');
const path = require('path');
const FILE = 'file:///' + path.join(__dirname, '../dist/index.html').replace(/\\/g, '/');
const CHROME = 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const SHOTS = path.join(__dirname, '../shots');

(async () => {
  const b = await chromium.launch({ executablePath: CHROME, headless: true });
  const errs = [];
  const report = {};

  const open = async (hash = '', w = 1440, h = 900) => {
    const p = await b.newPage({ viewport: { width: w, height: h } });
    p.on('pageerror', (e) => errs.push('PAGEERROR ' + e.message));
    p.on('console', (m) => { if (m.type() === 'error') errs.push('CONSOLE ' + m.text()); });
    await p.goto(FILE + hash);
    await p.waitForTimeout(900);
    return p;
  };

  // 1. Real FPS Benchmark (idle + active pan drag) + 2.5D Lab tool + cableway arch
  {
    const p = await open('#t=SUN-09:15&s=S11');
    const idleFps = await p.evaluate(() => new Promise((res) => {
      const dts = []; let last = performance.now();
      function tick(now) {
        dts.push(now - last); last = now;
        if (dts.length >= 30) {
          const avg = dts.reduce((a, b) => a + b, 0) / dts.length;
          res({ avgMs: +avg.toFixed(1), fps: +(1000 / avg).toFixed(1) });
        } else requestAnimationFrame(tick);
      }
      requestAnimationFrame(tick);
    }));
    const beforePan = await p.evaluate(() => document.querySelector('#mk0, .mk') && document.querySelector('#mk0, .mk').getAttribute('transform'));
    await p.evaluate(() => {
      window._dFps = []; let last = performance.now();
      function tick(now) { window._dFps.push(now - last); last = now; if (!window._stopD) requestAnimationFrame(tick); }
      requestAnimationFrame(tick);
    });
    await p.mouse.move(700, 400);
    await p.mouse.down();
    for (let i = 1; i <= 15; i++) {
      await p.mouse.move(700 + i * 22, 400 + i * 14);
      await p.waitForTimeout(16);
    }
    await p.mouse.up();
    const dragFps = await p.evaluate(() => {
      window._stopD = true;
      const d = window._dFps;
      const avg = d.reduce((a, b) => a + b, 0) / d.length;
      return { frames: d.length, avgMs: +avg.toFixed(1), maxMs: +Math.max(...d).toFixed(1), fps: +(1000 / avg).toFixed(1) };
    });
    await p.waitForTimeout(200);
    const afterPan = await p.evaluate(() => document.querySelector('#mk0, .mk') && document.querySelector('#mk0, .mk').getAttribute('transform'));
    await p.close();

    const p2 = await open('#t=SUN-09:15&s=S11');
    await p2.click('#labToggle');
    await p2.waitForTimeout(150);
    await p2.click('#mbTilt');
    await p2.waitForTimeout(700);
    report.tilt = await p2.evaluate(() => ({
      bodyTilt: document.body.classList.contains('tilt-on'),
      cableArchCount: document.querySelectorAll('.cable-arch').length,
      cableLbl: (document.querySelector('.cable-lbl') || {}).textContent || null,
      explorePois: document.querySelectorAll('.epoi').length,
      canvasSize: [document.querySelector('#mapcv').width, document.querySelector('#mapcv').height],
      svgWorldChildren: document.querySelector('#world').childElementCount,
    }));
    report.panChanged = beforePan !== afterPan;
    report.fps = { idle: idleFps, drag: dragFps };
    await p2.screenshot({ path: path.join(SHOTS, 'v3-25d.png') });
    await p2.close();
  }

  // 2. Hover Ghost-Route preview + Lighthouse Coast Preset (Route 2) routed on real OSM roads
  {
    const p = await open('');
    await p.click('#browse');
    await p.waitForTimeout(400);
    await p.hover('#prLight');
    await p.waitForTimeout(250);
    const ghostLines = await p.locator('.ghost-line').count();
    const ghostText = await p.locator('#ghostcard').innerText();
    await p.click('#prLight');
    await p.waitForTimeout(700);
    report.lighthouse = await p.evaluate(({ gl, gt }) => ({
      ghostLines: gl,
      ghostText: gt,
      cost: document.querySelector('#statCost b').innerText,
      stopsCount: document.querySelector('#stats .stat b').innerText,
      legPaths: document.querySelectorAll('#overlay .legg .leg.base').length,
    }), { gl: ghostLines, gt: ghostText });
    await p.screenshot({ path: path.join(SHOTS, 'v4-lighthouse.png') });
    await p.close();
  }

  // 3. Follow-cam real-time navigation playback mid-leg + bold puck + floating pill
  {
    const p = await open('');
    await p.click('#sail');
    await p.waitForTimeout(1600);
    const cam1 = await p.evaluate(() => document.querySelector('.mk') && document.querySelector('.mk').getAttribute('transform'));
    await p.waitForTimeout(1500);
    const cam2 = await p.evaluate(() => document.querySelector('.mk') && document.querySelector('.mk').getAttribute('transform'));
    report.followNav = await p.evaluate(() => ({
      clock: document.querySelector('#clock').textContent,
      hudVisible: !document.querySelector('#cruisehud').hidden,
      hudText: document.querySelector('#cruisehud').innerText.replace(/\s+/g, ' '),
      puckCount: document.querySelectorAll('.vessel .nav-puck').length,
      pillText: (document.querySelector('.nav-pill-txt') || {}).textContent || null,
      tailCount: document.querySelectorAll('.nav-tail').length,
      boatHtml: (document.querySelector('g.boat') || {}).innerHTML.slice(0, 300),
    }));
    report.followNav.camChangedDuringPlayback = cam1 !== cam2;
    await p.screenshot({ path: path.join(SHOTS, 'v4-follow-nav.png') });
    await p.close();
  }

  // 4. Explore POI click + Add to custom route + Smart optimize + Reorder in Log
  {
    const p = await open('');
    await p.click('#browse');
    await p.waitForTimeout(600);
    const poi = p.locator('.epoi .ep-bg').first();
    await poi.click();
    await p.waitForTimeout(500);
    const poiTitle = await p.locator('#drawer h2').innerText();
    await p.click('[data-poi-add]');
    await p.waitForTimeout(600);
    const customCost = await p.locator('#statCost b').innerText();
    const customStops = await p.locator('#stats .stat b').first().innerText();
    await p.click('[data-tab="log"]');
    await p.waitForTimeout(300);
    await p.click('[data-opt-route]');
    await p.waitForTimeout(400);
    const moveUp = p.locator('.li-ops button[data-ed$=":up"]').nth(1);
    await moveUp.click();
    await p.waitForTimeout(400);
    report.customPoi = {
      poiTitle,
      customCost,
      customStops,
      customTagVisible: await p.locator('.mb-tag').count(),
      toastText: await p.locator('#maptoast').innerText(),
    };
    await p.screenshot({ path: path.join(SHOTS, 'v4-custom-poi.png') });
    await p.close();
  }

  // 5. Lab tools: Delay sandbox (+90m), Notes + Windy branch, Ruler, Sound
  {
    const p = await open('#t=FRI-16:00&s=S01');
    await p.click('#labToggle');
    await p.waitForTimeout(150);
    await p.click('#mbDelay');
    await p.waitForTimeout(250);
    await p.click('[data-dp-val="90"]');
    await p.waitForTimeout(450);
    report.delay = {
      btnText: await p.locator('#mbDelay').innerText(),
      impacts: await p.locator('#delaypop .dp-list li').count(),
    };
    await p.screenshot({ path: path.join(SHOTS, 'v3-delay.png') });
    await p.close();
  }

  {
    const p = await open('#t=SAT-17:30&cam=fit');
    await p.click('#mbBranch');
    await p.waitForTimeout(450);
    await p.click('#labToggle');
    await p.waitForTimeout(150);
    await p.click('#mbNotes');
    await p.waitForTimeout(450);
    report.branchAndNotes = {
      cost: await p.locator('#statCost b').innerText(),
      noteCount: await p.locator('#notelayer .rnote').count(),
    };
    await p.screenshot({ path: path.join(SHOTS, 'v3-notes-alt.png') });
    await p.close();
  }

  {
    const p = await open('');
    await p.click('#browse');
    await p.waitForTimeout(400);
    await p.click('#labToggle');
    await p.waitForTimeout(150);
    await p.click('#mbRuler');
    await p.waitForTimeout(200);
    const mb = await p.locator('#mapwrap').boundingBox();
    await p.mouse.move(mb.x + mb.width * 0.35, mb.y + mb.height * 0.45);
    await p.mouse.down();
    await p.mouse.move(mb.x + mb.width * 0.65, mb.y + mb.height * 0.25, { steps: 10 });
    await p.mouse.up();
    await p.waitForTimeout(250);
    report.ruler = await p.evaluate(() => (document.querySelector('.ruler-t1') || {}).textContent || null);
    await p.screenshot({ path: path.join(SHOTS, 'v3-ruler.png') });
    await p.click('#mbSound');
    await p.waitForTimeout(150);
    report.soundOn = await p.locator('#mbSound').getAttribute('aria-pressed');
    await p.close();
  }

  // 6. v6/v7 Split Curtain, Night & Culture Portal, 5-Chapter Storyboard, Sonar, Stamps & Postcard
  {
    const p = await open('#t=SAT-16:00&s=S08');
    await p.click('#mbLens');
    await p.waitForTimeout(350);
    // Drag full-screen brass curtain divider from 0.52 to 0.36
    const mb = await p.locator('#mapwrap').boundingBox();
    const cx0 = mb.x + Math.round(mb.width * 0.52), cy0 = mb.y + Math.round(mb.height * 0.46);
    await p.mouse.move(cx0, cy0);
    await p.mouse.down();
    await p.mouse.move(mb.x + Math.round(mb.width * 0.36), cy0, { steps: 6 });
    await p.mouse.up();
    await p.waitForTimeout(300);
    await p.screenshot({ path: path.join(SHOTS, 'v6-curtain.png') });

    await p.click('[data-lmode="night"]');
    await p.waitForTimeout(350);
    await p.screenshot({ path: path.join(SHOTS, 'v5-lens-night.png') });

    await p.click('[data-lmode="culture"]');
    await p.waitForTimeout(350);
    const sx = mb.x + mb.width * 0.50, sy = mb.y + mb.height * 0.50;
    await p.mouse.move(sx, sy);
    await p.mouse.down();
    await p.mouse.move(sx + 28, sy - 22, { steps: 6 });
    await p.mouse.up();
    await p.waitForTimeout(350);
    await p.screenshot({ path: path.join(SHOTS, 'v5-lens-culture.png') });

    // Close portal -> test 5-chapter storyboard bar (Chapter V 2.5D Cableway)
    await p.click('[data-lclose]');
    await p.waitForTimeout(250);
    await p.click('[data-story="ch5"]');
    await p.waitForTimeout(800);
    const ch5Tilt = await p.evaluate(() => document.body.classList.contains('tilt-on'));
    await p.screenshot({ path: path.join(SHOTS, 'v7-chapter5-25d.png') });

    // Stamp current stop & inspect stamp bar
    await p.click('[data-stamp]');
    await p.waitForTimeout(300);
    const stampText = await p.locator('#stampbar').innerText();

    // Open Live Postcard Modal and verify 1200x1500 rendered PNG
    await p.click('#mbSnap');
    await p.waitForTimeout(450);
    await p.click('[data-pc-stamp-all]');
    await p.waitForTimeout(350);
    const pcInfo = await p.evaluate(() => {
      const c = document.getElementById('pcCanvas');
      return c ? { w: c.width, h: c.height, dataLen: c.toDataURL('image/png').length } : null;
    });
    await p.screenshot({ path: path.join(SHOTS, 'v5-postcard.png') });
    report.v7 = { ch5Tilt, stampText, pcInfo };
    await p.close();
  }

  // 7. Wheel min/max zoom drift guard + 3-day StoryFork coverage
  {
    const p = await open('#t=FRI-14:00&s=S03');
    const day0Fork = await p.locator('#storyfork .sf-h').innerText();
    await p.mouse.move(560, 390);
    for (let i = 0; i < 22; i++) await p.mouse.wheel(0, -120);
    await p.waitForTimeout(80);
    const maxA = await p.evaluate(() => document.querySelector('#world').getAttribute('transform'));
    for (let i = 0; i < 6; i++) await p.mouse.wheel(0, -120);
    await p.waitForTimeout(80);
    const maxB = await p.evaluate(() => document.querySelector('#world').getAttribute('transform'));

    for (let i = 0; i < 26; i++) await p.mouse.wheel(0, 120);
    await p.waitForTimeout(80);
    const minA = await p.evaluate(() => document.querySelector('#world').getAttribute('transform'));
    for (let i = 0; i < 6; i++) await p.mouse.wheel(0, 120);
    await p.waitForTimeout(80);
    const minB = await p.evaluate(() => document.querySelector('#world').getAttribute('transform'));

    await p.click('[data-story="ch3"]');
    await p.waitForTimeout(600);
    const day1Fork = await p.locator('#storyfork .sf-h').innerText();
    await p.click('[data-story="ch5"]');
    await p.waitForTimeout(600);
    const day2Fork = await p.locator('#storyfork .sf-h').innerText();

    report.v7.zoomLock = { maxLocked: maxA === maxB, minLocked: minA === minB };
    report.v7.threeDayForks = { day0Fork, day1Fork, day2Fork };
    await p.close();
  }

  // 8. v11 Multi-Tier Real-Map Cartography, Full Bounds, Zoom LOD & Basemap Switching
  {
    const p = await open('#t=SAT-16:00&s=S08&cam=fit');
    const defaultBm = await p.evaluate(() => document.body.dataset.bm);
    const insetCount = await p.locator('#inset').count();
    await p.screenshot({ path: path.join(SHOTS, 'v8-satellite-full.png') });
    await p.click('[data-story="ch4"]'); // zoom into Xincun lagoon + boat rafts + coastal sandbars
    await p.waitForTimeout(750);
    await p.screenshot({ path: path.join(SHOTS, 'v8-satellite-lagoon.png') });
    await p.mouse.move(560, 380);
    for (let i = 0; i < 6; i++) await p.mouse.wheel(0, -120);
    await p.waitForTimeout(250);
    await p.screenshot({ path: path.join(SHOTS, 'v11-sat-street.png') });

    await p.click('[data-bm="topo"]');
    await p.waitForTimeout(450);
    await p.screenshot({ path: path.join(SHOTS, 'v8-topo.png') });

    await p.click('[data-bm="chart"]');
    await p.waitForTimeout(250);
    await p.mouse.move(560, 380);
    for (let i = 0; i < 12; i++) await p.mouse.wheel(0, 500);
    await p.waitForTimeout(300);
    await p.screenshot({ path: path.join(SHOTS, 'v11-chart-overview.png') });
    await p.screenshot({ path: path.join(SHOTS, 'v10-expanded-chart.png') });

    await p.click('[data-story="ch2"]'); // Lingshui town night market & streets
    await p.waitForTimeout(700);
    await p.mouse.move(560, 380);
    for (let i = 0; i < 7; i++) await p.mouse.wheel(0, -120);
    await p.waitForTimeout(300);
    await p.screenshot({ path: path.join(SHOTS, 'v11-chart-street.png') });

    report.v8 = {
      defaultBm,
      insetCount,
      basemapBtn: await p.locator('#mbBasemap .mb.on').innerText(),
      navLinks: await p.locator('#drawer .navlink').count(),
    };
    await p.close();
  }

  // 9. v9/v10 First-Paint, Hash Refresh, Editorial Boarding Pass, Ferry Flipboard + OTA Replay, 18:02 Raft Nightfall, Dec Tides & Student ID Flip
  {
    const p = await open('');
    const bpText = await p.locator('#launch').innerText();
    const hasStub = await p.locator('#bpStub').count();
    await p.screenshot({ path: path.join(SHOTS, 'v10-first-paint.png') });
    await p.screenshot({ path: path.join(SHOTS, 'v9-boarding-pass.png') });
    await p.click('#mbFerry');
    await p.waitForTimeout(250);
    await p.click('#otaReplayBtn');
    await p.waitForTimeout(3600);
    const ferryRowsGone = await p.locator('#ferrydock .fd-row.gone').count();
    const otaReceipt = await p.locator('#ferrydock .fd-receipt').innerText();
    await p.screenshot({ path: path.join(SHOTS, 'v9-ferry-ota.png') });

    await p.click('[data-bm="sat"]');
    await p.waitForTimeout(250);
    await p.click('#nightfallBtn');
    await p.waitForTimeout(4100);
    await p.screenshot({ path: path.join(SHOTS, 'v9-night-rafts-sat.png') });

    await p.click('#mbTide');
    await p.waitForTimeout(350);
    await p.click('[data-tide-d="12-09"]');
    await p.waitForTimeout(150);
    const tideDec09 = await p.locator('#sheet .td-hero').innerText();
    await p.screenshot({ path: path.join(SHOTS, 'v9-tide-sheet.png') });
    await p.click('#stuCard');
    await p.waitForTimeout(200);
    const stuFlip1 = await p.locator('#stuCard .stu-stamp').innerText();
    await p.click('#stuCard');
    await p.waitForTimeout(200);
    const stuFlip2 = await p.locator('#stuCard .stu-stamp').innerText();
    await p.screenshot({ path: path.join(SHOTS, 'v9-student-id.png') });
    await p.click('#sheet [data-close]');
    await p.waitForTimeout(200);
    await p.click('#drawer [data-tab="stop"]');
    await p.waitForTimeout(200);

    const voiceBtns = await p.locator('#drawer .voice-btn').count();
    const poisCnt = await p.evaluate(() => (window.POIS || []).length);
    await p.close();

    // Refresh with #t=FRI-14:00 (exact F5 tab experience)
    const pRef = await open('#t=FRI-14:00');
    const refFerryVisible = await pRef.evaluate(() => !document.getElementById('ferrydock').hidden);
    const refMissionVisible = await pRef.locator('#drawer .dm-strip').count();
    await pRef.screenshot({ path: path.join(SHOTS, 'v10-refresh-hash.png') });
    await pRef.close();

    report.v9 = {
      hasStub,
      bpHasRoute: /LI'AN/.test(bpText) && /OFFSHORE/.test(bpText),
      ferryRowsGone,
      otaReceiptOk: /\+3h 30m/.test(otaReceipt) && /60–90/.test(otaReceipt),
      tideDec09: tideDec09.replace(/\s+/g, ' '),
      stuCycle: [stuFlip1, stuFlip2],
      voiceBtns,
      explorePoisCount: poisCnt,
      refFerryVisible,
      refMissionVisible,
    };
  }

  report.errors = errs;
  console.log(JSON.stringify(report, null, 2));
  await b.close();
  if (errs.length) process.exitCode = 1;
})();
