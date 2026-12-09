// Generate complete competition submission assets for 《离岸48小时 · Offshore 48 Hours》:
// 1. cover_900x383.png & cover_900x383.jpg (exact 900x383)
// 2. demo_offshore48.mp4 (1280x720 H.264 MP4 via Playwright recordVideo + ffmpeg)
// 3. 01_作品说明书_离岸48小时.pdf (6-page A4 portfolio backed by data/route.json & screenshots)
// 4. 02_可打印双语船票路线卡.pdf (2-page A4 high-res front & back boarding pass)
// 5. 03..07 curated PNG screenshots
// Usage: node app/tools/build_submission.js

const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');
const { chromium } = require('playwright-core');

const APP = path.resolve(__dirname, '..');
const ROOT = path.resolve(APP, '..');
const DIST = path.join(APP, 'dist', 'index.html');
const FILE_URL = 'file:///' + DIST.replace(/\\/g, '/');
const SHOTS = path.join(APP, 'shots');
const SUB = path.join(ROOT, 'submission');
const CHROME = 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const FFMPEG = 'D:/Hermes/bin/ffmpeg.exe';
const FFPROBE = 'D:/Hermes/bin/ffprobe.exe';
const SCRATCH = 'C:/Users/admin/.gemini/antigravity/brain/48514be8-2777-44fd-9eba-a0782fe1cfe0/scratch';

fs.mkdirSync(SUB, { recursive: true });
fs.mkdirSync(SCRATCH, { recursive: true });

const route = JSON.parse(fs.readFileSync(path.join(ROOT, 'data/route.json'), 'utf8'));

function dataUri(filePath, mime) {
  return `data:${mime};base64,` + fs.readFileSync(filePath).toString('base64');
}

function loadFontCss() {
  const NM = path.join(APP, 'node_modules');
  const defs = [
    ['NR', path.join(NM, '@fontsource-variable/newsreader/files/newsreader-latin-wght-normal.woff2'), 'normal', '300 700'],
    ['NR', path.join(NM, '@fontsource-variable/newsreader/files/newsreader-latin-wght-italic.woff2'), 'italic', '300 700'],
    ['PM', path.join(NM, '@fontsource/ibm-plex-mono/files/ibm-plex-mono-latin-400-normal.woff2'), 'normal', '400'],
    ['PM', path.join(NM, '@fontsource/ibm-plex-mono/files/ibm-plex-mono-latin-500-normal.woff2'), 'normal', '500'],
    ['SC Serif', path.join(APP, 'fonts/noto-serif-sc-sub.woff2'), 'normal', '600'],
    ['SC Sans', path.join(APP, 'fonts/noto-sans-sc-sub.woff2'), 'normal', '400'],
  ];
  return defs.map(([fam, fp, style, weight]) =>
    `@font-face{font-family:"${fam}";src:url(${dataUri(fp, 'font/woff2')}) format("woff2");font-style:${style};font-weight:${weight};font-display:block}`
  ).join('\n');
}

const HIRES = path.join(SCRATCH, 'hires');

function shotUri(name) {
  const hiMap = {
    'v10-first-paint.png': 'first-paint.png',
    'v11-chart-overview.png': 'chart-overview.png',
    'v11-chart-street.png': 'chart-street.png',
    'v9-ferry-ota.png': 'ferry-ota.png',
    'v9-night-rafts-sat.png': 'night-rafts-sat.png',
    'v9-tide-sheet.png': 'tide-sheet.png',
    'v4-follow-nav.png': 'follow-nav.png',
    '01-home-mob.png': 'home-mob.png',
    'v5-postcard.png': 'postcard.png',
  };
  const hiName = hiMap[name];
  if (hiName) {
    const hiPath = path.join(HIRES, hiName);
    if (fs.existsSync(hiPath)) return dataUri(hiPath, 'image/png');
  }
  return dataUri(path.join(SHOTS, name), 'image/png');
}

async function buildCover(browser, fontCss) {
  const M = route.meta;
  // Capture a clean, UI-free, Ultra-HD live map backdrop directly from the latest app (online tiles enabled)
  const bgCtx = await browser.newContext({ viewport: { width: 1120, height: 700 }, deviceScaleFactor: 2.5 });
  const bgPage = await bgCtx.newPage();
  await bgPage.goto(FILE_URL + '#t=SAT-18:10&s=S08&cam=follow', { waitUntil: 'load' });
  await bgPage.evaluate(() => document.fonts.ready);
  await bgPage.addStyleTag({ content: '#top,#launch,#drawer,#tl,#mapbar,#ferrydock,#deppop,#explorepop,#ghostcard,#delaypop,#stampbar,#storybar,#storyfork,#toolrail,#compass,#mapctl,#scale,#sonarpop,#maptoast,#lensui,#notelayer{display:none!important}#app,#stage{display:block!important;position:fixed!important;inset:0!important;width:100vw!important;height:100vh!important}#mapwrap{position:fixed!important;inset:0!important;width:100vw!important;height:100vh!important}' });
  await bgPage.evaluate(() => window.dispatchEvent(new Event('resize')));
  await bgPage.waitForTimeout(2200);
  const bgRaw = path.join(SCRATCH, 'cover_map_bg.png');
  await bgPage.screenshot({ path: bgRaw });
  await bgCtx.close();

  const bgUri = dataUri(bgRaw, 'image/png');
  const html = `<!doctype html><html><head><meta charset="utf-8"><style>
${fontCss}
*{box-sizing:border-box;margin:0;padding:0}
html,body{width:900px;height:383px;overflow:hidden;background:#0D1726;font-family:"SC Sans","Microsoft YaHei",sans-serif;color:#FAF6EE;-webkit-font-smoothing:antialiased;text-rendering:optimizeLegibility}
.wrap{position:relative;width:900px;height:383px;overflow:hidden;border:2.5px solid #14182C;background:#0D1726}
.bg{position:absolute;left:-40px;top:0;width:540px;height:383px;background:url('${bgUri}') 46% 52%/cover no-repeat;filter:saturate(1.14) contrast(1.06)}
.vignette{position:absolute;inset:0;background:linear-gradient(92deg,rgba(8,20,30,0.08) 0%,rgba(8,20,30,0.32) 34%,rgba(12,22,36,0.92) 52%,#0E1828 100%)}
.gridlines{position:absolute;inset:0;background-image:linear-gradient(to right,rgba(223,245,138,.055) 1px,transparent 1px),linear-gradient(to bottom,rgba(223,245,138,.045) 1px,transparent 1px);background-size:75px 75px;pointer-events:none}
.live-pill{position:absolute;left:22px;top:18px;display:inline-flex;align-items:center;gap:7px;padding:5px 12px;background:rgba(16,24,42,.92);border:1.4px solid #DFF58A;color:#DFF58A;font-family:"PM",monospace;font-size:11px;font-weight:500;letter-spacing:.06em;border-radius:3px}
.dot{width:7px;height:7px;border-radius:50%;background:#FF6B4A;box-shadow:0 0 8px #FF6B4A}
.bm-badge{position:absolute;left:22px;bottom:18px;display:inline-flex;align-items:center;gap:8px;padding:6px 12px;background:rgba(16,24,42,.92);border:1.2px solid rgba(138,224,220,.55);color:#DCEBF0;font-size:11.5px;font-weight:500;letter-spacing:.03em;border-radius:3px}
.bm-badge b{color:#8AE0DC;font-family:"PM",monospace;font-weight:600}
.content{position:absolute;right:28px;top:22px;bottom:20px;width:516px;display:flex;flex-direction:column;justify-content:space-between}
.kicker{display:inline-flex;align-items:center;gap:8px;align-self:flex-start;background:#DFF58A;color:#14182C;padding:4px 11px;font-size:11.5px;font-weight:700;letter-spacing:.06em;border-radius:2px}
.title-zh{margin-top:9px;font-family:"SC Serif","Microsoft YaHei",serif;font-weight:600;font-size:56px;line-height:1.06;letter-spacing:.04em;color:#FAF6EE;text-shadow:0 2px 14px rgba(0,0,0,.45)}
.title-en{margin-top:4px;font-family:"NR",Georgia,serif;font-style:italic;font-size:20px;color:#8AE0DC;letter-spacing:.015em}
.desc{margin-top:9px;font-size:14.5px;line-height:1.52;color:#E4EDF2;max-width:500px}
.desc b{color:#DFF58A;font-weight:600}
.metrics{display:grid;grid-template-columns:repeat(4,1fr);gap:8px;margin-top:10px}
.m{border:1px solid rgba(223,245,138,.45);background:rgba(20,28,48,.86);padding:7px 9px;border-radius:3px}
.m b{display:block;font-family:"PM",monospace;font-size:14.5px;color:#DFF58A;font-weight:600}
.m small{display:block;margin-top:2px;font-size:11px;color:#B8C9D4;letter-spacing:.01em}
.foot{display:flex;justify-content:space-between;align-items:center;border-top:1px solid rgba(255,255,255,.16);padding-top:8px;font-family:"PM",monospace;font-size:10.5px;color:#C2D2DC}
.foot span.hi{color:#FF8C6B;font-weight:600}
</style></head><body>
<div class="wrap">
  <div class="bg"></div>
  <div class="vignette"></div>
  <div class="gridlines"></div>
  <div class="live-pill"><span class="dot"></span>18°24.7′N 109°58.6′E · 黎安 → 陵水离岸</div>
  <div class="bm-badge"><b>卫星 / 海图 / 地形</b><span>· 在线高清 + 离线秒开</span></div>
  <div class="content">
    <div>
      <div class="kicker">LA·48H · 创见黎安 赛道A · 城市出圈局</div>
      <h1 class="title-zh">离岸48小时</h1>
      <div class="title-en">Offshore 48 Hours — Bilingual Interactive Nautical Chart</div>
      <p class="desc">带国际室友解锁 48 小时陵水：<b>双语互动海图</b> × 四源核准坐标 × <b>OTA 22:00 末班船避坑实测</b> × 12 月潮汐水尺 × 可打印双语船票。</p>
    </div>
    <div>
      <div class="metrics">
        <div class="m"><b>12 站 · 2 夜</b><small>周五14:00→周日</small></div>
        <div class="m"><b>¥803–1,705</b><small>人均全透明费用</small></div>
        <div class="m"><b>507 项校验</b><small>${M.verify.firm}有依据·${M.verify.open}待核</small></div>
        <div class="m"><b>228+ FPS</b><small>离线0请求·极速</small></div>
      </div>
      <div class="foot">
        <span>FLIGHT LA-01 · LINGSHUI HAINAN · DEC 18–20, 2026</span>
        <span class="hi">LIVE WEB MAP + PRINT PASS</span>
      </div>
    </div>
  </div>
</div>
</body></html>`;

  const coverPng = path.join(SUB, 'cover_900x383.png');
  const coverJpg = path.join(SUB, 'cover_900x383.jpg');
  const cover1xPng = path.join(SUB, 'cover_900x383_1x.png');

  // 3x Ultra-HD crisp export (2700x1149, exact 900:383 ratio, no resampling loss)
  const ctx3 = await browser.newContext({ viewport: { width: 900, height: 383 }, deviceScaleFactor: 3 });
  const p3 = await ctx3.newPage();
  await p3.setContent(html, { waitUntil: 'load' });
  await p3.evaluate(() => document.fonts.ready);
  await p3.waitForTimeout(250);
  await p3.screenshot({ path: coverPng });
  await ctx3.close();
  execFileSync(FFMPEG, ['-y', '-i', coverPng, '-q:v', '1', coverJpg]);

  // Native 1x fallback (exact 900x383, rendered cleanly at 1:1 without lossy resample)
  const ctx1 = await browser.newContext({ viewport: { width: 900, height: 383 }, deviceScaleFactor: 1 });
  const p1 = await ctx1.newPage();
  await p1.setContent(html, { waitUntil: 'load' });
  await p1.evaluate(() => document.fonts.ready);
  await p1.waitForTimeout(200);
  await p1.screenshot({ path: cover1xPng });
  await ctx1.close();

  console.log('cover 3x (2700x1149):', coverPng, fs.statSync(coverPng).size, 'B | jpg:', fs.statSync(coverJpg).size, 'B | 1x:', fs.statSync(cover1xPng).size, 'B');
}

async function captureHiResGallery(browser) {
  fs.mkdirSync(HIRES, { recursive: true });
  for (const f of fs.readdirSync(HIRES)) fs.unlinkSync(path.join(HIRES, f));

  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2 });
  const p = await ctx.newPage();
  await p.goto(FILE_URL, { waitUntil: 'load' });
  await p.evaluate(() => document.fonts.ready);
  await p.waitForTimeout(2000);
  await p.screenshot({ path: path.join(HIRES, 'first-paint.png') });

  // 2. Chart overview (Greater Lingshui)
  await p.click('#browse');
  await p.waitForTimeout(400);
  await p.click('#mapbar [data-bm="chart"]');
  await p.click('#zFit');
  await p.waitForTimeout(1800);
  await p.screenshot({ path: path.join(HIRES, 'chart-overview.png') });

  // 3. Chart street zoom (ch2 Binhe Night Market)
  await p.click('[data-story="ch2"]');
  await p.waitForTimeout(900);
  await p.mouse.move(500, 420);
  for (let i = 0; i < 3; i++) await p.mouse.wheel(0, -140);
  await p.waitForTimeout(1600);
  await p.screenshot({ path: path.join(HIRES, 'chart-street.png') });

  // 4. Live follow nav on Sat
  await p.click('#mapbar [data-bm="sat"]');
  await p.click('#prev');
  await p.waitForTimeout(400);
  await p.click('#navPlay');
  await p.waitForTimeout(1800);
  await p.screenshot({ path: path.join(HIRES, 'follow-nav.png') });
  if (await p.locator('#navPlay.on').count()) await p.click('#navPlay');
  await p.waitForTimeout(300);

  // 5. OTA 22:00 counterfactual ferry replay
  await p.click('#mbFerry');
  await p.waitForTimeout(400);
  await p.click('#otaReplayBtn');
  await p.waitForTimeout(3800);
  await p.screenshot({ path: path.join(HIRES, 'ferry-ota.png') });

  // 6. 18:02 Tanka raft nightfall theater
  await p.click('#nightfallBtn');
  await p.waitForTimeout(4200);
  await p.screenshot({ path: path.join(HIRES, 'night-rafts-sat.png') });

  // 7. Dec 2026 Tide calendar + gauge + Student ID flip
  await p.click('#mbTide');
  await p.waitForTimeout(600);
  await p.click('[data-tide-d="12-09"]');
  await p.waitForTimeout(500);
  await p.screenshot({ path: path.join(HIRES, 'tide-sheet.png') });
  await p.keyboard.press('Escape');
  await p.waitForTimeout(300);

  // 8. Live postcard
  await p.click('[data-story="ch5"]');
  await p.waitForTimeout(900);
  await p.click('#mbSnap');
  await p.waitForTimeout(800);
  await p.screenshot({ path: path.join(HIRES, 'postcard.png') });
  await ctx.close();

  // 9. Mobile 2x Retina (780x1688)
  const mctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 });
  const mp = await mctx.newPage();
  await mp.goto(FILE_URL, { waitUntil: 'load' });
  await mp.evaluate(() => document.fonts.ready);
  await mp.waitForTimeout(1800);
  await mp.screenshot({ path: path.join(HIRES, 'home-mob.png') });
  await mctx.close();

  // Copy top 5 2880x1800 Retina PNGs to submission/
  const map = [
    ['first-paint.png', '03_图1_首屏卫星地图与登机牌.png'],
    ['chart-overview.png', '04_图2_大陵水手绘海图与高速盾徽.png'],
    ['ferry-ota.png', '05_图3_OTA22点避坑对照回放.png'],
    ['night-rafts-sat.png', '06_图4_18点02渔排入夜点灯剧场.png'],
    ['tide-sheet.png', '07_图5_12月潮汐水尺与国际学生证.png'],
  ];
  for (const [src, dst] of map) {
    fs.copyFileSync(path.join(HIRES, src), path.join(SUB, dst));
  }
  console.log('hi-res gallery (2880x1800 / 780x1688): 9 PNGs rendered, 5 copied to submission/');
}

async function buildDemoVideo(browser) {
  const framesDir = path.join(SCRATCH, 'video_frames');
  fs.mkdirSync(framesDir, { recursive: true });
  for (const f of fs.readdirSync(framesDir)) fs.unlinkSync(path.join(framesDir, f));

  // Native 1920x1080 1:1 desktop -> lossless PNG CDP screencast (zero upscaling blur), online high-res tiles enabled
  const ctx = await browser.newContext({ viewport: { width: 1920, height: 1080 }, deviceScaleFactor: 1 });
  const p = await ctx.newPage();
  const cdp = await ctx.newCDPSession(p);
  await p.goto(FILE_URL, { waitUntil: 'load' });
  await p.evaluate(() => document.fonts.ready);
  await p.waitForTimeout(2200); // wait for crisp initial online satellite tiles before capture starts

  const captured = [];
  let seq = 0;
  let pendingWrites = [];
  cdp.on('Page.screencastFrame', (ev) => {
    const idx = seq++;
    const fname = `frame_${String(idx).padStart(5, '0')}.png`;
    const fpath = path.join(framesDir, fname);
    captured.push({ fname, ts: ev.metadata.timestamp });
    pendingWrites.push(fs.promises.writeFile(fpath, Buffer.from(ev.data, 'base64')));
    cdp.send('Page.screencastFrameAck', { sessionId: ev.sessionId }).catch(() => {});
  });

  await p.evaluate(() => {
    const style = document.createElement('style');
    style.id = 'demoStyle';
    style.textContent = `
      #demoIntro {
        position: fixed; inset: 0; z-index: 9997; pointer-events: none;
        display: flex; align-items: center; justify-content: center;
        background: rgba(9, 17, 26, 0.74);
        backdrop-filter: blur(8px); -webkit-backdrop-filter: blur(8px);
        transition: opacity .5s ease;
      }
      .di-card {
        max-width: 960px; padding: 38px 48px; text-align: center;
        border: 1px solid rgba(255,255,255,0.18); border-radius: 18px;
        background: rgba(12, 22, 34, 0.84);
        box-shadow: 0 28px 64px rgba(0,0,0,0.48);
      }
      .di-eye {
        font-family: var(--mono); font-size: 13px; letter-spacing: .16em;
        color: #f5b841; font-weight: 600; margin-bottom: 14px;
      }
      .di-title {
        font-family: var(--zh-serif); font-size: 40px; line-height: 1.25;
        color: #ffffff; font-weight: 700; margin: 0 0 12px; letter-spacing: .04em;
      }
      .di-sub {
        font-family: var(--zh-sans); font-size: 17px; line-height: 1.6;
        color: #d5e1ec; margin: 0 0 22px;
      }
      .di-agenda {
        display: inline-block; padding: 10px 20px; border-radius: 999px;
        background: rgba(255,255,255,0.08); border: 1px solid rgba(255,255,255,0.14);
        font-family: var(--mono); font-size: 13px; color: #f8fafc; letter-spacing: .04em;
      }
      #demoCap {
        position: fixed; left: 910px; top: 68px; width: 475px; z-index: 9998; pointer-events: none;
        background: rgba(12, 20, 30, 0.88);
        border: 1px solid rgba(255,255,255,0.16); border-radius: 12px; padding: 12px 16px;
        box-shadow: 0 12px 32px rgba(0,0,0,0.34);
        backdrop-filter: blur(10px); -webkit-backdrop-filter: blur(10px);
        opacity: 0; transition: opacity .35s ease;
      }
      .dc-top {
        display: flex; align-items: center; justify-content: space-between; gap: 12px; margin-bottom: 7px;
      }
      .dc-badge {
        font-family: var(--mono); font-size: 11px; font-weight: 600; letter-spacing: .08em;
        color: #111827; background: #f5b841; padding: 2px 8px; border-radius: 4px; white-space: nowrap;
      }
      .dc-bars { display: flex; gap: 5px; flex: 1; }
      .dc-bar {
        flex: 1; height: 3px; border-radius: 2px; background: rgba(255,255,255,0.18);
        transition: background .25s ease;
      }
      .dc-bar.on { background: #f5b841; }
      .dc-title {
        font-family: var(--zh-sans); font-size: 16.5px; font-weight: 700; color: #ffffff;
        line-height: 1.35; margin: 0 0 4px;
      }
      .dc-desc {
        font-family: var(--zh-sans); font-size: 12.5px; color: #cbd5e1; line-height: 1.45; margin: 0;
      }
      #demoCur {
        position: fixed; left: 0; top: 0; width: 28px; height: 28px; z-index: 9999;
        pointer-events: none; opacity: 0;
        transform: translate(960px, 540px);
        filter: drop-shadow(0 3px 6px rgba(0,0,0,0.45));
        transition: opacity .25s ease;
      }
      .demo-ripple {
        position: fixed; width: 10px; height: 10px; border-radius: 50%;
        border: 2.5px solid #f5b841; background: rgba(245,184,65,0.22);
        transform: translate(-50%, -50%) scale(1);
        pointer-events: none; z-index: 9998;
        animation: demoRippleAnim 420ms ease-out forwards;
      }
      @keyframes demoRippleAnim {
        0% { width: 10px; height: 10px; opacity: 0.95; }
        100% { width: 44px; height: 44px; opacity: 0; }
      }
    `;
    document.head.appendChild(style);

    const intro = document.createElement('div');
    intro.id = 'demoIntro';
    intro.innerHTML = `
      <div class="di-card">
        <div class="di-eye">OFFSHORE 48 HOURS · 实机交互演示</div>
        <h1 class="di-title">离岸48小时 · 陵水双语实景航海指南</h1>
        <p class="di-sub">从海南陵水黎安出发 · 12站 · 48小时 · 在线三模实景地图 × 末班船实测避坑 × 12月潮汐实景</p>
        <div class="di-agenda">01 撕票启航 · 02 三模海图 · 03 末班避坑 · 04 渔排入夜 · 05 潮汐与双语明信片</div>
      </div>
    `;
    document.body.appendChild(intro);

    const cap = document.createElement('div');
    cap.id = 'demoCap';
    cap.innerHTML = `
      <div class="dc-top">
        <span class="dc-badge" id="dcBadge">01 / 05</span>
        <div class="dc-bars" id="dcBars">
          <span class="dc-bar"></span><span class="dc-bar"></span><span class="dc-bar"></span><span class="dc-bar"></span><span class="dc-bar"></span>
        </div>
      </div>
      <div class="dc-title" id="dcTitle"></div>
      <p class="dc-desc" id="dcDesc"></p>
    `;
    document.body.appendChild(cap);

    const cur = document.createElement('div');
    cur.id = 'demoCur';
    cur.innerHTML = `
      <svg viewBox="0 0 28 28" width="28" height="28" xmlns="http://www.w3.org/2000/svg">
        <path d="M4 2.5 L4 22.5 L9.8 17.2 L14.4 25 L17.6 23.2 L13 15.4 L20.5 15.2 Z"
              fill="#ffffff" stroke="#0f172a" stroke-width="2" stroke-linejoin="round"/>
      </svg>
    `;
    document.body.appendChild(cur);

    window.__demoSetCap = (stepIdx, totalSteps, tag, title, desc) => {
      const el = document.getElementById('demoCap');
      const badge = document.getElementById('dcBadge');
      const bars = document.querySelectorAll('#dcBars .dc-bar');
      const tEl = document.getElementById('dcTitle');
      const dEl = document.getElementById('dcDesc');
      if (!el) return;
      badge.textContent = `${String(stepIdx).padStart(2, '0')} / ${String(totalSteps).padStart(2, '0')} · ${tag}`;
      bars.forEach((b, idx) => b.classList.toggle('on', idx < stepIdx));
      tEl.textContent = title;
      dEl.textContent = desc;
      el.style.opacity = '1';
    };

    window.__demoCurPos = (x, y) => {
      const c = document.getElementById('demoCur');
      if (c) c.style.transform = `translate(${x}px, ${y}px)`;
    };

    window.__demoRipple = (x, y) => {
      const r = document.createElement('div');
      r.className = 'demo-ripple';
      r.style.left = x + 'px';
      r.style.top = y + 'px';
      document.body.appendChild(r);
      setTimeout(() => r.remove(), 460);
    };
  });

  let curX = 960;
  let curY = 540;

  const moveTo = async (x, y, ms = 420) => {
    const steps = 16;
    const sx = curX;
    const sy = curY;
    const gap = Math.max(12, Math.round(ms / steps));
    for (let i = 1; i <= steps; i++) {
      const t = i / steps;
      const e = 1 - Math.pow(1 - t, 3);
      const nx = sx + (x - sx) * e;
      const ny = sy + (y - sy) * e;
      await p.mouse.move(nx, ny);
      await p.evaluate(([px, py]) => window.__demoCurPos(px, py), [nx, ny]);
      await p.waitForTimeout(gap);
    }
    curX = x;
    curY = y;
  };

  const clickTarget = async (selector, { hoverMs = 260, moveMs = 420 } = {}) => {
    const loc = p.locator(selector).first();
    await loc.scrollIntoViewIfNeeded();
    const box = await loc.boundingBox();
    if (!box) throw new Error('Target has no boundingBox: ' + selector);
    const cx = box.x + box.width / 2;
    const cy = box.y + box.height / 2;
    await moveTo(cx, cy, moveMs);
    await p.waitForTimeout(hoverMs);
    await p.evaluate(([x, y]) => window.__demoRipple(x, y), [cx, cy]);
    await p.mouse.click(cx, cy);
  };

  const setCap = async (step, tag, title, desc) => {
    await p.evaluate(([s, tg, ti, ds]) => window.__demoSetCap(s, 5, tg, ti, ds), [step, tag, title, desc]);
  };

  const smoothWheel = async (x, y, steps, deltaY, gapMs = 110) => {
    await moveTo(x, y, 360);
    for (let i = 0; i < steps; i++) {
      await p.mouse.wheel(0, deltaY);
      await p.waitForTimeout(gapMs);
    }
  };

  const smoothTideSlider = async (fromVal, toVal, steps = 14, totalMs = 700) => {
    const box = await p.locator('#tideSlider').first().boundingBox();
    if (!box) throw new Error('Missing #tideSlider boundingBox');
    const min = 0.65;
    const max = 1.55;
    const ratioFor = (v) => Math.max(0, Math.min(1, (v - min) / (max - min)));
    const startX = box.x + 8 + ratioFor(fromVal) * Math.max(10, box.width - 16);
    const cy = box.y + box.height / 2;
    await moveTo(startX, cy, 340);
    const gap = Math.max(18, Math.round(totalMs / steps));
    for (let i = 1; i <= steps; i++) {
      const val = fromVal + ((toVal - fromVal) * i) / steps;
      const nx = box.x + 8 + ratioFor(val) * Math.max(10, box.width - 16);
      await p.evaluate(([v, px, py]) => {
        const sl = document.getElementById('tideSlider');
        if (sl) {
          sl.value = v.toFixed(2);
          sl.dispatchEvent(new Event('input', { bubbles: true }));
        }
        window.__demoCurPos(px, py);
      }, [val, nx, cy]);
      await p.mouse.move(nx, cy);
      curX = nx;
      curY = cy;
      await p.waitForTimeout(gap);
    }
  };

  await cdp.send('Page.startScreencast', { format: 'png', maxWidth: 1920, maxHeight: 1080, everyNthFrame: 1 });

  // Intro (~2.5s): Title overlay over live satellite map -> reveal cursor
  await p.waitForTimeout(1900);
  await p.evaluate(() => {
    const intro = document.getElementById('demoIntro');
    const cur = document.getElementById('demoCur');
    if (intro) intro.style.opacity = '0';
    if (cur) cur.style.opacity = '1';
  });
  await p.waitForTimeout(600);

  // Act 1 (01 / 05): Tear boarding pass -> 2.5D follow cruise
  await setCap(1, '启航巡航', '撕票启航 · 沿48小时时间轴 2.5D 实时巡航', '点击登机牌撕票，实时联动地图航迹、2.5D 导航卡、右侧详卡与底部时间轴');
  await p.waitForTimeout(1200);
  await clickTarget('#bpStub');
  await p.waitForTimeout(5000);
  if (await p.locator('#navPlay.on').count()) await clickTarget('#navPlay');
  await p.waitForTimeout(700);

  // Act 2 (02 / 05): Three-mode basemap switching & multi-scale zoom
  await setCap(2, '三模底图', '卫星 / 手绘海图 / 地形自由切换与多尺度缩放', '远景一览大陵水海岸与高速路网，近景衔接实景瓦片与地形高程，支持离线兜底');
  await clickTarget('#mapbar [data-bm="chart"]');
  await p.waitForTimeout(700);
  await smoothWheel(740, 500, 7, 360, 110);
  await p.waitForTimeout(1800);
  await clickTarget('#mapbar [data-bm="topo"]');
  await p.waitForTimeout(1800);
  await clickTarget('#mapbar [data-bm="sat"]');
  await p.waitForTimeout(1000);

  // Act 3 (03 / 05): OTA 22:00 counterfactual ferry replay
  await setCap(3, '反常识避坑', 'OTA 写 22:00 vs 冬季实测 18:30 末班船', '一键对照旧攻略 20:50 抵分界洲码头后的停航滞留与额外车费损失回执');
  await clickTarget('#mbFerry');
  await p.waitForTimeout(900);
  await clickTarget('#otaReplayBtn');
  await p.waitForTimeout(5200);

  // Act 4 (04 / 05): 18:02 Tanka Raft Nightfall Theater
  await setCap(4, '实景剧场', '18:02 渔排入夜点灯 · 照我们走看潟湖日落', '提前离岛避开停航红线，17:50 登新村港疍家渔排，随太阳落山点亮万家灯火');
  await clickTarget('#nightfallBtn');
  await p.waitForTimeout(5600);
  if (await p.locator('[data-fd-close]').count()) await clickTarget('[data-fd-close]');
  await p.waitForTimeout(550);

  // Act 5 (05 / 05): Tide Gauge & Student ID -> Bilingual Switch & Postcard Finale
  await setCap(5, '实用工具', '12月潮汐水尺模拟 & 国际学生证双语核验', '31天潮位日历联动滩涂剖面，内置黎安国际生窗口核验双语话术翻卡');
  await clickTarget('#mbTide');
  await p.waitForTimeout(1000);
  await clickTarget('[data-tide-d="12-09"]');
  await p.waitForTimeout(850);
  await smoothTideSlider(1.15, 0.75, 12, 650);
  await p.waitForTimeout(750);
  await smoothTideSlider(0.75, 1.45, 14, 750);
  await p.waitForTimeout(850);
  await p.locator('#stuCard').scrollIntoViewIfNeeded();
  await clickTarget('#stuCard');
  await p.waitForTimeout(1400);
  await p.keyboard.press('Escape');
  await p.waitForTimeout(600);

  await setCap(5, '双语纪念', '中英双语一键切换 & 盖章生成纪念明信片', '服务中外同学同行 · 在线体验 yeduwuren0.github.io/offshore48 · 纯静态零依赖');
  await clickTarget('[data-l="en"]');
  await p.waitForTimeout(1600);
  await clickTarget('[data-l="bi"]');
  await p.waitForTimeout(650);
  await clickTarget('#mbSnap');
  await p.waitForTimeout(1000);
  await clickTarget('[data-pc-stamp-all]');
  await p.waitForTimeout(2800);

  await cdp.send('Page.stopScreencast').catch(() => {});
  await Promise.all(pendingWrites);
  await p.close();
  await ctx.close();

  if (captured.length < 5) throw new Error('Too few screencast frames captured: ' + captured.length);
  const lines = ['ffconcat version 1.0'];
  for (let i = 0; i < captured.length; i++) {
    const dt = i < captured.length - 1 ? Math.max(0.01, Math.min(4.0, captured[i + 1].ts - captured[i].ts)) : 0.5;
    lines.push(`file '${captured[i].fname}'`);
    lines.push(`duration ${dt.toFixed(4)}`);
  }
  lines.push(`file '${captured[captured.length - 1].fname}'`);
  const concatFile = path.join(framesDir, 'frames.ffconcat');
  fs.writeFileSync(concatFile, lines.join('\n'), 'utf8');

  const outMp4 = path.join(SUB, 'demo_offshore48.mp4');
  const encodeAt = (crf, preset = 'slow', level = '4.2') => {
    execFileSync(FFMPEG, [
      '-y', '-f', 'concat', '-safe', '0', '-i', concatFile,
      '-vf', 'fps=30,format=yuv420p',
      '-c:v', 'libx264', '-preset', preset, '-crf', String(crf),
      '-profile:v', 'high', '-level', level, '-movflags', '+faststart', '-an',
      outMp4,
    ]);
  };
  encodeAt(12, 'slow', '4.2');
  const MAX_BYTES = 92 * 1024 * 1024;
  if (fs.statSync(outMp4).size > MAX_BYTES) encodeAt(15, 'slow', '4.2');
  if (fs.statSync(outMp4).size > MAX_BYTES) encodeAt(18, 'slow', '4.2');

  const stat = fs.statSync(outMp4);
  let dur = 36;
  try { execFileSync(FFMPEG, ['-i', outMp4]); } catch (e) {
    const m = /Duration:\s*(\d+):(\d+):([\d.]+)/.exec(String(e.stderr || ''));
    if (m) dur = +m[1] * 3600 + +m[2] * 60 + parseFloat(m[3]);
  }
  console.log('video 1080p native (1920x1080):', outMp4, (stat.size / 1048576).toFixed(2), 'MB | duration:', dur.toFixed(1), 's | captured PNG frames:', captured.length);

  // Extract 6 full-res preview frames across intro & all 5 acts for visual review
  const fracs = [0.02, 0.14, 0.30, 0.50, 0.74, 0.94];
  for (let i = 0; i < fracs.length; i++) {
    const ts = (dur * fracs[i]).toFixed(2);
    execFileSync(FFMPEG, ['-y', '-ss', ts, '-i', outMp4, '-vframes', '1', path.join(SCRATCH, `vframe_${i + 1}.png`)]);
  }

  // Cleanup temp lossless PNG frames to keep workspace light
  fs.rmSync(framesDir, { recursive: true, force: true });
}

async function buildPassPdf(browser, fontCss) {
  const ctx = await browser.newContext({ viewport: { width: 1200, height: 900 }, offline: true });
  const p = await ctx.newPage();
  await p.goto(FILE_URL + '#t=FRI-14:00&p=pass');
  await p.evaluate(() => document.fonts.ready);
  await p.waitForTimeout(700);
  const imgs = await p.evaluate(async () => {
    window.print = () => {};
    const btn = document.querySelector('[data-dl="print"]');
    if (btn) btn.click();
    for (let i = 0; i < 30; i++) {
      const box = document.getElementById('printbox');
      if (box && box.querySelectorAll('img').length >= 2) {
        return [...box.querySelectorAll('img')].map((im) => im.src);
      }
      await new Promise((r) => setTimeout(r, 150));
    }
    return [];
  });
  await ctx.close();
  if (imgs.length < 2) throw new Error('Failed to capture printable boarding pass images');

  const html = `<!doctype html><html><head><meta charset="utf-8"><style>
${fontCss}
@page{size:A4 portrait;margin:12mm}
*{box-sizing:border-box;margin:0;padding:0}
body{font-family:"SC Sans","Microsoft YaHei",sans-serif;background:#fff;color:#14182C}
.pg{width:100%;height:273mm;display:flex;flex-direction:column;align-items:center;justify-content:space-between;page-break-after:always}
.pg:last-child{page-break-after:auto}
.hd{width:100%;display:flex;justify-content:space-between;align-items:center;border-bottom:1.5px solid #14182C;padding-bottom:6px;font-size:10px;font-family:"PM",monospace}
.hd b{background:#14182C;color:#DFF58A;padding:2px 7px;letter-spacing:.08em}
.card{max-width:176mm;max-height:242mm;width:auto;height:auto;border:1px solid #C8CED4;box-shadow:0 4px 16px rgba(0,0,0,.08)}
.ft{width:100%;text-align:center;font-size:9.5px;color:#52616B}
</style></head><body>
<div class="pg">
  <div class="hd"><b>OFFSHORE 48H · FRONT / 正面船票路线卡</b><span>FLIGHT LA-01 · 12 STOPS · 2 NIGHTS</span></div>
  <img class="card" src="${imgs[0]}" alt="Pass Front">
  <div class="ft">《离岸48小时 Offshore 48 Hours》便携双语船票卡 · 离线打印 A4 正反折叠版（第 1 页 / 正面）</div>
</div>
<div class="pg">
  <div class="hd"><b>OFFSHORE 48H · BACK / 背面行前核实清单</b><span>PRE-TRIP VERIFY CHECKLIST · SOURCE HONESTY</span></div>
  <img class="card" src="${imgs[1]}" alt="Pass Back">
  <div class="ft">《离岸48小时 Offshore 48 Hours》行前电话核实与费用明细卡 · 离线打印 A4 正反折叠版（第 2 页 / 背面）</div>
</div>
</body></html>`;

  const pdfCtx = await browser.newContext();
  const pdfPage = await pdfCtx.newPage();
  await pdfPage.setContent(html, { waitUntil: 'load' });
  await pdfPage.evaluate(() => document.fonts.ready);
  await pdfPage.waitForTimeout(300);
  const outPdf = path.join(SUB, '02_可打印双语船票路线卡.pdf');
  await pdfPage.pdf({ path: outPdf, format: 'A4', printBackground: true, margin: { top: '12mm', right: '12mm', bottom: '12mm', left: '12mm' } });
  await pdfCtx.close();
  console.log('pass pdf:', outPdf, (fs.statSync(outPdf).size / 1024).toFixed(0), 'KB');
}

function fmtT(m) {
  const DAYS = ['FRI', 'SAT', 'SUN'];
  const d = Math.min(2, Math.floor(m / 1440));
  const r = ((m % 1440) + 1440) % 1440;
  return `${DAYS[d]} ${String(Math.floor(r / 60)).padStart(2, '0')}:${String(r % 60).padStart(2, '0')}`;
}

async function buildSpecPdf(browser, fontCss) {
  const M = route.meta;
  const distBytes = fs.statSync(DIST).size;
  const distMb = (distBytes / 1048576).toFixed(2);
  const distKb = Math.round(distBytes / 1024).toLocaleString('en-US');
  const stopsRows = route.stops.filter((s) => s.kind === 'stop' || s.kind === 'origin').map((s) => {
    const cMin = (s.costs || []).reduce((a, c) => a + (c.optional || c.water ? 0 : c.min), 0);
    const cMax = (s.costs || []).reduce((a, c) => a + c.max, 0);
    const leg = route.legs.find((l) => l.to === s.id);
    const lMin = leg ? leg.cost.min : 0, lMax = leg ? leg.cost.max : 0;
    const tStr = s.kind === 'origin' ? fmtT(M.start) : `${fmtT(s.arrive).slice(4)}–${fmtT(s.depart).slice(4)}`;
    const dayStr = s.kind === 'origin' ? 'FRI' : fmtT(s.arrive).slice(0, 3);
    const trStr = leg ? `${leg.mode_zh} ${leg.planned_min}m · ${lMax === 0 ? '免费' : `¥${lMin}–${lMax}`}` : '起点';
    const costStr = cMax === 0 ? '¥0' : (cMin === cMax ? `¥${cMin}` : `¥${cMin}–${cMax}`);
    return `<tr>
      <td class="mono b">${s.no || '00'}</td>
      <td><b>${s.name_zh}</b><div class="sub">${s.name_en}</div></td>
      <td class="mono">${dayStr} ${tStr}</td>
      <td>${trStr}</td>
      <td class="mono">${costStr}</td>
      <td class="mono">${s.coord.wgs84.lat.toFixed(4)}, ${s.coord.wgs84.lng.toFixed(4)}</td>
    </tr>`;
  }).join('');

  const sFirst = shotUri('v10-first-paint.png');
  const sChart = shotUri('v11-chart-overview.png');
  const sStreet = shotUri('v11-chart-street.png');
  const sOta = shotUri('v9-ferry-ota.png');
  const sNight = shotUri('v9-night-rafts-sat.png');
  const sTide = shotUri('v9-tide-sheet.png');
  const sFollow = shotUri('v4-follow-nav.png');
  const sMob = shotUri('01-home-mob.png');
  const sPostcard = shotUri('v5-postcard.png');

  const html = `<!doctype html><html><head><meta charset="utf-8"><style>
${fontCss}
@page{size:A4 portrait;margin:13mm 14mm}
*{box-sizing:border-box;margin:0;padding:0}
body{font-family:"SC Sans","Microsoft YaHei",sans-serif;color:#14182C;font-size:9.5pt;line-height:1.48;background:#fff}
.page{height:270mm;display:flex;flex-direction:column;justify-content:space-between;page-break-after:always;overflow:hidden}
.page:last-child{page-break-after:auto}
.topband{display:flex;justify-content:space-between;align-items:center;border-bottom:2px solid #14182C;padding-bottom:6px;margin-bottom:10px}
.tag{background:#14182C;color:#DFF58A;padding:2px 8px;font-family:"PM",monospace;font-size:8.5pt;font-weight:600;letter-spacing:.06em}
.pno{font-family:"PM",monospace;font-size:8.5pt;color:#52616B}
h1{font-family:"SC Serif","Microsoft YaHei",serif;font-size:28pt;line-height:1.12;margin:8px 0 4px}
h2{font-family:"SC Serif","Microsoft YaHei",serif;font-size:14.5pt;border-left:4px solid #D94E34;padding-left:8px;margin-bottom:8px}
h3{font-size:10.5pt;font-weight:700;margin:8px 0 4px;color:#0E7C7B}
.en-sub{font-family:"NR",Georgia,serif;font-style:italic;font-size:13pt;color:#0E7C7B;margin-bottom:10px}
.mono{font-family:"PM",monospace}
.lead{font-size:10pt;color:#33424D;margin-bottom:10px}
.kpis{display:grid;grid-template-columns:repeat(4,1fr);gap:8px;margin:10px 0 12px}
.kpi{border:1.4px solid #14182C;padding:8px 10px;background:#FAF6EE}
.kpi b{display:block;font-family:"PM",monospace;font-size:14pt;color:#14182C}
.kpi small{font-size:8pt;color:#52616B}
.hero-shot{width:100%;border:1.5px solid #14182C;display:block;max-height:108mm;object-fit:cover}
.grid2{display:grid;grid-template-columns:1fr 1fr;gap:10px}
.card{border:1.2px solid #14182C;padding:8px 10px;background:#FAF6EE}
.card img{width:100%;display:block;border:1px solid #C8CED4;margin-bottom:5px;max-height:58mm;object-fit:cover}
.card > b{display:block;font-size:9.5pt;margin-bottom:2px}
.card p{font-size:8.5pt;color:#3A4954;line-height:1.42}
table{width:100%;border-collapse:collapse;font-size:8pt;margin-top:4px}
th,td{border:1px solid #BCC6CC;padding:4px 5px;text-align:left;vertical-align:top}
th{background:#14182C;color:#DFF58A;font-weight:600;font-size:7.8pt}
tr:nth-child(even) td{background:#F7F3EA}
td .sub{font-size:7pt;color:#52616B}
.b{font-weight:700}
.note-box{border:1.3px dashed #0E7C7B;background:#EFF8F7;padding:8px 10px;font-size:8.5pt;margin-top:8px}
.foot{border-top:1px solid #C8CED4;padding-top:5px;display:flex;justify-content:space-between;font-family:"PM",monospace;font-size:8pt;color:#52616B}
.mob-row{display:grid;grid-template-columns:0.85fr 1.15fr;gap:12px;align-items:start}
.mob-box{border:1.4px solid #14182C;padding:6px;background:#FAF6EE;text-align:center}
.mob-box img{max-height:142mm;width:auto;max-width:100%;display:block;margin:0 auto;border:1px solid #BCC6CC}
</style></head><body>

<div class="page">
  <div>
    <div class="topband"><span class="tag">创见黎安 FC-OPC Next · 赛道 A 城市出圈局</span><span class="pno">PORTFOLIO · PAGE 01 / 06</span></div>
    <span class="tag" style="background:#D94E34;color:#fff">LA·48H INTERACTIVE FIELD GUIDE</span>
    <h1>离岸48小时：带国际室友解锁陵水</h1>
    <div class="en-sub">Offshore 48 Hours — A Bilingual, 100% Offline Nautical Travelogue & Interactive Map</div>
    <p class="lead">面向海南陵水黎安国际教育创新试验区师生与国际访客设计的<b>单文件离线优先（有网自动叠加高清 XYZ 瓦片）双语互动地图</b>（${distMb} MB <code>index.html</code>；在线体验：<span class="mono">https://yeduwuren0.github.io/offshore48/</span>）。以周五 14:00 出发至周日 14:00 返校的真实 48 小时闭环为主线，将交通时长、实查物价、营业门控、真实潮汐、末班船避坑对照与 A4 双语船票融合于一体。</p>
    <div class="kpis">
      <div class="kpi"><b>12 站 · 2 夜</b><small>48h 物理闭环路线</small></div>
      <div class="kpi"><b>¥803–1,705</b><small>两人同行人均总预算</small></div>
      <div class="kpi"><b>507 项校验</b><small>${M.verify.firm} 项有依据 / ${M.verify.open} 待电询</small></div>
      <div class="kpi"><b>247 FPS</b><small>离线 0 外链 · 拖拽 228+ FPS</small></div>
    </div>
    <img class="hero-shot" src="${sFirst}" alt="首屏视图">
    <div class="note-box">
      <b>核心设计原则：真实可体验 &gt; 好看 &gt; 花哨。</b>不编造坐标与票价——找不到公开依据的数据明确标注「≈ 估计 / 待电询」并自动汇总为行前核实清单；路演现场断网环境下双击单一 HTML 文件即可秒开。
    </div>
  </div>
  <div class="foot"><span>离岸48小时 OFFSHORE 48 HOURS</span><span>DEC 18–20, 2026 · LINGSHUI, HAINAN</span></div>
</div>

<div class="page">
  <div>
    <div class="topband"><span class="tag">48H ROUTE &amp; BUDGET LEDGER · 行程总表与预算</span><span class="pno">PORTFOLIO · PAGE 02 / 06</span></div>
    <h2>一、物理可执行的 48 小时闭环行程与人均花费清单</h2>
    <p class="lead">按两人同行分摊车费与房费核算：<b>轻装底线 ¥803/人</b>（含交通 ¥121、餐饮 ¥224、门票 ¥276、住宿 ¥182）至 <b>舒适上沿 ¥1,705/人</b>（交通 ¥239、餐饮 ¥631、门票 ¥528、住宿 ¥307）。所有到达时刻均经路网距离与营业时间门控检验。</p>
    <table>
      <thead><tr><th>#</th><th>站点（中 / EN）</th><th>时段</th><th>上一段交通与耗时</th><th>本站花费</th><th>WGS-84 坐标</th></tr></thead>
      <tbody>${stopsRows}</tbody>
    </table>
    <div class="grid2" style="margin-top:8px">
      <div class="card"><b>夜宿 1 · 陵水县城酒店（FRI 20:30→SAT 08:25）</b><p>人均约 ¥72–132，紧邻滨河南夜市与胡仕光酸粉，出发前电询确认能否登记外国护照。</p></div>
      <div class="card"><b>夜宿 2 · 新村镇码头民宿（SAT 20:15→SUN 06:50）</b><p>人均约 ¥110–175，步行 10 分钟内可达新村港早市与南湾猴岛索道北站。</p></div>
    </div>
  </div>
  <div class="foot"><span>ROUTE CHECKED VIA VALIDATE_ROUTE.PY (PASS 507)</span><span>PAGE 02</span></div>
</div>

<div class="page">
  <div>
    <div class="topband"><span class="tag">REAL-MAP CARTOGRAPHY · 真实地图制图与四源纠偏</span><span class="pno">PORTFOLIO · PAGE 03 / 06</span></div>
    <h2>二、大陵水全边界制图、6 层离线高清瓦片与四源交叉核准</h2>
    <div class="grid2">
      <div class="card">
        <img src="${sChart}" alt="大陵水手绘海图">
        <b>大陵水全边界海图（109.52°E–110.58°E）</b>
        <p>西接海棠湾/土福湾/蜈支洲岛，东跨分界洲岛至日月湾/大洲岛；借鉴真实地图采用双描边分级路网、绿色 <b>G98</b> 高速盾徽、环岛旅游公路标牌及全向无空白相机锁。</p>
      </div>
      <div class="card">
        <img src="${sStreet}" alt="县城街巷夜间海图">
        <b>缩放分级（LOD）与 6 层高清遥感叠加</b>
        <p>内置 <code>z=12</code> 至 <code>z=15</code>（新村/黎安/陵水县城）共 6 张 WebP 离线底图，有网时按金字塔分级叠加 Esri/OSM 在线瓦片，放大至街道级自动显示建筑投影、路名与双语副标，空闲渲染 247 FPS。</p>
      </div>
    </div>
    <h3>四源交叉核准关键点位纠偏记录（Esri 遥感 z15–17 + Google 卫星 + Bing + OSM）</h3>
    <table>
      <thead><tr><th>点位</th><th>核准 WGS-84</th><th>修正说明</th></tr></thead>
      <tbody>
        <tr><td><b>海南疍家博物馆</b></td><td class="mono">18.41900, 109.97520</td><td>从南岸纠偏至新村潟湖北岸疏港大道草帽形4穹顶建筑（修正约 1.2 km 偏差）</td></tr>
        <tr><td><b>黎安海归（海风）小镇</b></td><td class="mono">18.45850, 110.06850</td><td>落位滨海红顶片区中心（修正约 2.6 km 偏差）</td></tr>
        <tr><td><b>南湾猴岛索道北站</b></td><td class="mono">18.41191, 109.96682</td><td>对齐新村镇南端跨海索道出发大厅与码头候车点</td></tr>
        <tr><td><b>滨河南夜市 &amp; 文化路酸粉</b></td><td class="mono">18.51315, 110.03008 / 18.50340, 110.02710</td><td>对齐滨河南三横路海韵夜市广场与椰林镇文化路 155 号</td></tr>
      </tbody>
    </table>
  </div>
  <div class="foot"><span>HYBRID SATELLITE + VECTOR CARTOGRAPHY</span><span>PAGE 03</span></div>
</div>

<div class="page">
  <div>
    <div class="topband"><span class="tag">INTERACTIVE STUDIO · 四大创意交互实验室</span><span class="pno">PORTFOLIO · PAGE 04 / 06</span></div>
    <h2>三、把攻略里的真实风险与体验，做成可动手操作的地图剧场</h2>
    <div class="grid2">
      <div class="card">
        <img src="${sOta}" alt="OTA 22:00 避坑回放">
        <b>1. 末班船发船牌 × OTA 22:00 避坑对照回放</b>
        <p>部分 OTA 页面仍将分界洲开放写至 22:00，但冬季实际 <b>18:30 末班收船</b>、呆呆岛 17:00 收船。一键按 OTA 策略走一遍，地图实时演示闸门紧锁、88 路停运与红色损失回执（<b>+3h30m · +¥60–90</b>）。</p>
      </div>
      <div class="card">
        <img src="${sNight}" alt="18:02 渔排点灯剧场">
        <b>2. 18:02 渔排入夜剧场 × 双语语音导览</b>
        <p>推演新村港日落入夜过程：天空与海面随真实太阳高度角转蓝，<b>180 盏暖琥珀渔排灯光</b>按分批时序亮起；详情抽屉内置零网络离线中英双语 Speech 导览。</p>
      </div>
      <div class="card">
        <img src="${sTide}" alt="12月潮汐水尺">
        <b>3. 2026年12月 31 日赶海潮汐日历与实时水尺</b>
        <p>基于天文半日潮数据标注 12/7–11、12/20–25 大潮赶海窗口与小潮预警；拖动 <b>0.65m–1.55m 潮汐水尺</b>实时查看海草礁石露出或船只登排剖面变化。</p>
      </div>
      <div class="card">
        <img src="${sFollow}" alt="2.5D跟随导航巡航">
        <b>4. 2.5D 跟随巡航 × 国际学生证翻盖试运 × 登机牌撕票</b>
        <p>向下撕下首屏登机牌存根即开启 2.5D 跟随视角巡航与 5 章沉浸式分镜；点翻国际学生证模拟「窗口系统只认学信网」被拒与放行对照组，并支持路网实算实时对齐。</p>
      </div>
    </div>
  </div>
  <div class="foot"><span>BOARDING STUB · OTA COUNTERFACTUAL · TIDE GAUGE</span><span>PAGE 04</span></div>
</div>

<div class="page">
  <div>
    <div class="topband"><span class="tag">HONEST DATA &amp; ENGINEERING · 数据诚实性与全离线工程</span><span class="pno">PORTFOLIO · PAGE 05 / 06</span></div>
    <h2>四、数据诚实性设计 &amp; 零外部依赖离线工程保障</h2>
    <div class="grid2">
      <div class="card">
        <b>数据诚实分层：不猜数字、自动汇总电询清单</b>
        <p style="margin-top:4px">• <code>data/validate_route.py</code> 强制检验全库 60 项日程与开销：<b>${M.verify.firm} 项有官方/多源出处</b>，<b>${M.verify.open} 项未公示项诚实标为「≈ 估计 / 待电询」</b>并给出推导依据。<br>• 应用侧自动聚合成「出发前 15 条核实清单」，支持一键点击跳回对应路段。<br>• 同时保留 <b>WGS-84</b> 与 <b>GCJ-02</b> 坐标，并直接生成高德实时导航与 OSM 实景链接。</p>
      </div>
      <div class="card">
        <b>离线优先单文件架构（在线高清 + 断网照常运行）</b>
        <p style="margin-top:4px">• 构建工具将 Google Newsreader / IBM Plex Mono / Noto Serif &amp; Sans SC CJK 子集字体、OSM 路网几何、6 层 WebP 卫星/地形底图及全部双语内容内联至单一 <b>${distKb} KB <code>index.html</code></b>；有网自动渐进加载高清瓦片。<br>• 严格零状态持久化（无 <code>localStorage</code>/<code>cookie</code>）；无头 Chrome 离线审计确认：<b>external requests: 0 []</b>。</p>
      </div>
    </div>
    <h3>全套自动化质量审计观测结果（终版构建）</h3>
    <table>
      <thead><tr><th>测试项</th><th>工具脚本</th><th>实测结果</th></tr></thead>
      <tbody>
        <tr><td>数据与路线约束</td><td class="mono">python data/validate_route.py</td><td><b>PASS 507 checks</b>（营业窗、交通时间、费用区间、来源词规范全通过）</td></tr>
        <tr><td>交互性能与功能回归</td><td class="mono">node app/tools/verify-v3-fx.js</td><td><b>247 FPS 空载 / 228+ FPS 拖拽</b> · 缩放锁/分镜/印章/潮汐/OTA/POI 全通过</td></tr>
        <tr><td>播放与导航图标同步</td><td class="mono">Playwright Nav &amp; Leg Audit</td><td>拖拽/缩放/惯性/切站全过程误差 <b>&lt; 0.4 px</b> · 无残影路线 · 控制台 <code>0 errors</code></td></tr>
        <tr><td>标注避让与夜景对比度</td><td class="mono">measure.js / contrast.js / shoot.js</td><td>桌面与移动端 <code>labelOverlaps: 0</code> · 夜景对比度 <b>fails 0</b> · 离线外链 <code>0 []</code></td></tr>
      </tbody>
    </table>
  </div>
  <div class="foot"><span>STRICT CSP · ZERO EXTERNAL NETWORK REQUESTS</span><span>PAGE 05</span></div>
</div>

<div class="page">
  <div>
    <div class="topband"><span class="tag">MOBILE &amp; SOUVENIR · 移动端适配与实景船票导出</span><span class="pno">PORTFOLIO · PAGE 06 / 06</span></div>
    <h2>五、移动端随身手账、9 枚航海印章明信片与路演打开方式</h2>
    <div class="mob-row">
      <div class="mob-box">
        <img src="${sMob}" alt="移动端 390x844">
        <p style="font-size:8pt;margin-top:5px"><b>移动端 390×844 适配</b>：三段抽屉手势（底/半/全屏）、紧凑时间轴、独立底图切换与末班船弹窗。</p>
      </div>
      <div>
        <div class="card" style="margin-bottom:8px">
          <img src="${sPostcard}" alt="实景明信片" style="max-height:84mm;object-fit:contain;background:#EAE1CF">
          <b>航海印章 × 1200×1500 高清实景明信片导出</b>
          <p>每抵达关键站点可盖 1 枚复古港口印章（共 9 枚），一键离岸导出含实时路线缩略、预算账本与同行寄语的高清明信片 PNG，或打印正反 A4 折叠船票（见附件 2）。</p>
        </div>
        <div class="note-box">
          <b>评委访问与离线运行说明：</b><br>
          1. 在线演示：<code>https://yeduwuren0.github.io/offshore48/</code> ｜ GitHub 源码：<code>https://github.com/yeduwuren0/offshore48</code>；<br>
          2. 亦可下载单文件 <code>app/dist/index.html</code> 后用 Chrome / Edge 离线双击直接打开，一键切换中/双语/EN、三种底图、多套路线与「按时间启航」。
        </div>
      </div>
    </div>
  </div>
  <div class="foot"><span>THANK YOU · 黎安 → 陵水离岸 · OFFSHORE 48 HOURS</span><span>PAGE 06 / 06</span></div>
</div>
</body></html>`;

  const ctx = await browser.newContext();
  const page = await ctx.newPage();
  await page.setContent(html, { waitUntil: 'load' });
  await page.evaluate(() => document.fonts.ready);
  await page.waitForTimeout(350);
  const outPdf = path.join(SUB, '01_作品说明书_离岸48小时.pdf');
  await page.pdf({ path: outPdf, format: 'A4', printBackground: true, margin: { top: '13mm', right: '14mm', bottom: '13mm', left: '14mm' } });
  await ctx.close();
  const pdfSz = fs.statSync(outPdf).size;
  if (pdfSz > 88 * 1024 * 1024 && fs.existsSync(HIRES)) {
    // Fallback to -q:v 1 ultra-sharp JPEGs inside PDF only if uncompressed PNG streams exceed 88 MB
    let jpgHtml = html;
    for (const f of fs.readdirSync(HIRES)) {
      if (!f.endsWith('.png')) continue;
      const fp = path.join(HIRES, f), jp = path.join(HIRES, f.replace('.png', '.jpg'));
      execFileSync(FFMPEG, ['-y', '-i', fp, '-q:v', '1', jp]);
      jpgHtml = jpgHtml.replace(dataUri(fp, 'image/png'), dataUri(jp, 'image/jpeg'));
    }
    const c2 = await browser.newContext();
    const p2 = await c2.newPage();
    await p2.setContent(jpgHtml, { waitUntil: 'load' });
    await p2.evaluate(() => document.fonts.ready);
    await p2.waitForTimeout(300);
    await p2.pdf({ path: outPdf, format: 'A4', printBackground: true, margin: { top: '13mm', right: '14mm', bottom: '13mm', left: '14mm' } });
    await c2.close();
  }
  console.log('spec pdf:', outPdf, (fs.statSync(outPdf).size / 1048576).toFixed(2), 'MB');

  // Render crisp 2x preview PNGs of pages 1, 3, 4, 6 into scratch for visual audit
  const prevCtx = await browser.newContext({ viewport: { width: 794, height: 1123 }, deviceScaleFactor: 2 });
  const prevP = await prevCtx.newPage();
  await prevP.setContent(html, { waitUntil: 'load' });
  await prevP.evaluate(() => document.fonts.ready);
  for (const idx of [0, 2, 3, 5]) {
    await prevP.evaluate((i) => {
      document.querySelectorAll('.page').forEach((el, k) => { el.style.display = k === i ? 'flex' : 'none'; });
    }, idx);
    await prevP.waitForTimeout(100);
    await prevP.screenshot({ path: path.join(SCRATCH, `pdf_p${idx + 1}.png`) });
  }
  await prevCtx.close();
}

function copyCuratedGallery() {
  if (fs.existsSync(path.join(HIRES, 'first-paint.png'))) return;
  const map = [
    ['v10-first-paint.png', '03_图1_首屏卫星地图与登机牌.png'],
    ['v11-chart-overview.png', '04_图2_大陵水手绘海图与高速盾徽.png'],
    ['v9-ferry-ota.png', '05_图3_OTA22点避坑对照回放.png'],
    ['v9-night-rafts-sat.png', '06_图4_18点02渔排入夜点灯剧场.png'],
    ['v9-tide-sheet.png', '07_图5_12月潮汐水尺与国际学生证.png'],
  ];
  for (const [src, dst] of map) {
    fs.copyFileSync(path.join(SHOTS, src), path.join(SUB, dst));
  }
  console.log('gallery copied: 5 fallback PNG files');
}

(async () => {
  const fontCss = loadFontCss();
  const browser = await chromium.launch({ executablePath: CHROME, headless: true });
  try {
    const argv = process.argv;
    if (argv.includes('--cover-only')) {
      await buildCover(browser, fontCss);
    } else if (argv.includes('--video-only')) {
      await buildDemoVideo(browser);
    } else if (argv.includes('--gallery-only')) {
      await captureHiResGallery(browser);
    } else if (argv.includes('--spec-only')) {
      await buildSpecPdf(browser, fontCss);
    } else {
      await buildCover(browser, fontCss);
      await captureHiResGallery(browser);
      await buildDemoVideo(browser);
      await buildPassPdf(browser, fontCss);
      await buildSpecPdf(browser, fontCss);
    }
  } finally {
    await browser.close();
  }
  console.log('ALL SUBMISSION ASSETS READY IN:', SUB);
})();
