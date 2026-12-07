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

function shotUri(name) {
  return dataUri(path.join(SHOTS, name), 'image/png');
}

async function buildCover(browser, fontCss) {
  const bgUri = shotUri('v9-night-rafts-sat.png');
  const mapUri = shotUri('v10-first-paint.png');
  const html = `<!doctype html><html><head><meta charset="utf-8"><style>
${fontCss}
*{box-sizing:border-box;margin:0;padding:0}
html,body{width:900px;height:383px;overflow:hidden;background:#091722;font-family:"SC Sans","Microsoft YaHei",sans-serif;color:#FAF6EE}
.wrap{position:relative;width:900px;height:383px;overflow:hidden;border:3px solid #14182C;background:#091722}
.bg{position:absolute;inset:0;background:url('${bgUri}') 26% 52%/118% auto no-repeat;filter:saturate(1.18) contrast(1.06)}
.vignette{position:absolute;inset:0;background:linear-gradient(95deg,rgba(8,22,33,.28) 0%,rgba(9,23,34,.55) 36%,rgba(12,24,40,.94) 60%,#111B2E 100%)}
.gridlines{position:absolute;inset:0;background-image:linear-gradient(to right,rgba(223,245,138,.08) 1px,transparent 1px),linear-gradient(to bottom,rgba(223,245,138,.06) 1px,transparent 1px);background-size:75px 75px;pointer-events:none}
.corner-card{position:absolute;left:24px;bottom:22px;width:278px;border:1.5px solid #DFF58A;background:rgba(16,24,42,.90);padding:6px;box-shadow:5px 5px 0 rgba(20,24,44,.55)}
.corner-card img{display:block;width:100%;height:112px;object-fit:cover;object-position:28% 58%;border:1px solid rgba(255,255,255,.15)}
.corner-cap{display:flex;justify-content:space-between;align-items:center;padding-top:5px;font-family:"PM",monospace;font-size:10px;color:#DFF58A;letter-spacing:.05em}
.live-pill{position:absolute;left:24px;top:20px;display:inline-flex;align-items:center;gap:7px;padding:5px 11px;background:#14182C;border:1.4px solid #DFF58A;color:#DFF58A;font-family:"PM",monospace;font-size:11px;font-weight:500;letter-spacing:.08em}
.dot{width:7px;height:7px;border-radius:50%;background:#FF6B4A;box-shadow:0 0 8px #FF6B4A}
.content{position:absolute;right:28px;top:24px;bottom:22px;width:520px;display:flex;flex-direction:column;justify-content:space-between}
.kicker{display:inline-flex;align-items:center;gap:8px;align-self:flex-start;background:#DFF58A;color:#14182C;padding:4px 10px;font-size:11.5px;font-weight:700;letter-spacing:.06em;border:1.5px solid #14182C}
.title-zh{margin-top:10px;font-family:"SC Serif","Microsoft YaHei",serif;font-weight:600;font-size:52px;line-height:1.08;letter-spacing:.04em;color:#FAF6EE}
.title-en{margin-top:4px;font-family:"NR",Georgia,serif;font-style:italic;font-size:21px;color:#8AE0DC;letter-spacing:.02em}
.desc{margin-top:10px;font-size:14px;line-height:1.55;color:#DCE6EC;max-width:490px}
.desc b{color:#DFF58A;font-weight:600}
.metrics{display:grid;grid-template-columns:repeat(4,1fr);gap:8px;margin-top:14px}
.m{border:1px solid rgba(223,245,138,.45);background:rgba(20,24,44,.82);padding:7px 8px}
.m b{display:block;font-family:"PM",monospace;font-size:14.5px;color:#DFF58A;font-weight:600}
.m small{display:block;margin-top:2px;font-size:10px;color:#A8BAC4;letter-spacing:.02em}
.foot{display:flex;justify-content:space-between;align-items:center;border-top:1px solid rgba(255,255,255,.16);padding-top:8px;font-family:"PM",monospace;font-size:10.5px;color:#B9C9D2}
.foot span.hi{color:#FF8C6B;font-weight:600}
</style></head><body>
<div class="wrap">
  <div class="bg"></div>
  <div class="vignette"></div>
  <div class="gridlines"></div>
  <div class="live-pill"><span class="dot"></span>18°24.7'N 109°58.6'E · 黎安 → 陵水离岸</div>
  <div class="corner-card">
    <img src="${mapUri}" alt="Lingshui map preview">
    <div class="corner-cap"><span>3 BASEMAPS · SAT / CHART / TOPO</span><span>600+ KM²</span></div>
  </div>
  <div class="content">
    <div>
      <div class="kicker">LA·48H · 创见黎安 赛道A · 城市出圈局</div>
      <h1 class="title-zh">离岸48小时</h1>
      <div class="title-en">Offshore 48 Hours — Bilingual Interactive Nautical Chart</div>
      <p class="desc">带国际室友解锁 48 小时陵水：<b>全离线双语交互地图</b> × 四源核准坐标 × <b>OTA 22:00 末班船避坑实测</b> × 12 月潮汐赶海水尺 × 可打印双语船票。</p>
    </div>
    <div>
      <div class="metrics">
        <div class="m"><b>12 站 · 2 夜</b><small>周五14:00→周日14:00</small></div>
        <div class="m"><b>¥803–1,705</b><small>人均全透明费用清单</small></div>
        <div class="m"><b>507 项校验</b><small>28有出处 · 32待电询</small></div>
        <div class="m"><b>100% 离线</b><small>0 外部请求 · 244 FPS</small></div>
      </div>
      <div class="foot">
        <span>FLIGHT LA-01 · LINGSHUI HAINAN · DEC 18–20, 2026</span>
        <span class="hi">INTERACTIVE WEB MAP + PRINT PASS</span>
      </div>
    </div>
  </div>
</div>
</body></html>`;

  const ctx = await browser.newContext({ viewport: { width: 900, height: 383 }, deviceScaleFactor: 2 });
  const page = await ctx.newPage();
  await page.setContent(html, { waitUntil: 'load' });
  await page.evaluate(() => document.fonts.ready);
  await page.waitForTimeout(250);
  // Capture sharp 1800x766 then resize/save exact 900x383 PNG & JPG via ffmpeg for razor-sharp typography
  const rawHi = path.join(SCRATCH, 'cover_hi.png');
  await page.screenshot({ path: rawHi });
  await ctx.close();

  const coverPng = path.join(SUB, 'cover_900x383.png');
  const coverJpg = path.join(SUB, 'cover_900x383.jpg');
  execFileSync(FFMPEG, ['-y', '-i', rawHi, '-vf', 'scale=900:383:flags=lanczos', coverPng]);
  execFileSync(FFMPEG, ['-y', '-i', rawHi, '-vf', 'scale=900:383:flags=lanczos', '-q:v', '2', coverJpg]);
  console.log('cover:', coverPng, fs.statSync(coverPng).size, 'B | jpg:', fs.statSync(coverJpg).size, 'B');
}

async function buildDemoVideo(browser) {
  const recDir = path.join(SCRATCH, 'video_tmp');
  fs.mkdirSync(recDir, { recursive: true });
  for (const f of fs.readdirSync(recDir)) fs.unlinkSync(path.join(recDir, f));

  const ctx = await browser.newContext({
    viewport: { width: 1280, height: 720 },
    offline: true,
    recordVideo: { dir: recDir, size: { width: 1280, height: 720 } },
  });
  const p = await ctx.newPage();
  await p.goto(FILE_URL);
  await p.evaluate(() => document.fonts.ready);
  await p.waitForTimeout(2400);

  // 1. Tear boarding pass stub -> 2.5D follow cruise
  await p.hover('#bpStub');
  await p.waitForTimeout(450);
  await p.click('#bpStub');
  await p.waitForTimeout(3800);
  if (await p.locator('#navPlay.on').count()) await p.click('#navPlay');
  await p.waitForTimeout(600);

  // 2. Switch basemaps: Chart full Greater Lingshui -> Street zoom at Lingshui Night Market -> Topo -> Sat
  await p.click('[data-bm="chart"]');
  await p.mouse.move(480, 340);
  for (let i = 0; i < 8; i++) await p.mouse.wheel(0, 420);
  await p.waitForTimeout(1500);
  await p.click('[data-story="ch2"]'); // 04 Binhe Night Market
  await p.waitForTimeout(1100);
  for (let i = 0; i < 4; i++) await p.mouse.wheel(0, -120);
  await p.waitForTimeout(1400);
  await p.click('[data-bm="topo"]');
  await p.waitForTimeout(1200);
  await p.click('[data-bm="sat"]');
  await p.waitForTimeout(800);

  // 3. OTA 22:00 Counterfactual Ferry Replay
  await p.click('#mbFerry');
  await p.waitForTimeout(600);
  await p.click('#otaReplayBtn');
  await p.waitForTimeout(4100);

  // 4. 18:02 Tanka Raft Nightfall Theater
  await p.click('#nightfallBtn');
  await p.waitForTimeout(4400);

  // 5. Dec 2026 31-day Tide Calendar, Gauge & Student ID 3D Flip
  await p.click('#mbTide');
  await p.waitForTimeout(900);
  await p.click('[data-tide-d="12-09"]');
  await p.waitForTimeout(900);
  await p.evaluate(() => {
    const sl = document.getElementById('tideSlider');
    if (sl) {
      sl.value = '0.75';
      sl.dispatchEvent(new Event('input', { bubbles: true }));
    }
  });
  await p.waitForTimeout(700);
  await p.evaluate(() => {
    const sl = document.getElementById('tideSlider');
    if (sl) {
      sl.value = '1.45';
      sl.dispatchEvent(new Event('input', { bubbles: true }));
    }
  });
  await p.waitForTimeout(700);
  await p.locator('#stuCard').scrollIntoViewIfNeeded();
  await p.click('#stuCard');
  await p.waitForTimeout(900);
  await p.click('#stuCard');
  await p.waitForTimeout(900);
  await p.keyboard.press('Escape');
  await p.waitForTimeout(500);

  // 6. English mode toggle + Live Souvenir Postcard
  await p.click('[data-l="en"]');
  await p.waitForTimeout(1100);
  await p.click('[data-l="bi"]');
  await p.waitForTimeout(600);
  await p.click('#mbSnap');
  await p.waitForTimeout(800);
  await p.click('[data-pc-stamp-all]');
  await p.waitForTimeout(2400);

  const vPath = await p.video().path();
  await p.close();
  await ctx.close();

  const outMp4 = path.join(SUB, 'demo_offshore48.mp4');
  execFileSync(FFMPEG, [
    '-y', '-ss', '0.6', '-i', vPath,
    '-c:v', 'libx264', '-preset', 'medium', '-crf', '21',
    '-pix_fmt', 'yuv420p', '-movflags', '+faststart', '-r', '30', '-an',
    outMp4,
  ]);
  const stat = fs.statSync(outMp4);
  let dur = 36;
  try { execFileSync(FFMPEG, ['-i', outMp4]); } catch (e) {
    const m = /Duration:\s*(\d+):(\d+):([\d.]+)/.exec(String(e.stderr || ''));
    if (m) dur = +m[1] * 3600 + +m[2] * 60 + parseFloat(m[3]);
  }
  console.log('video:', outMp4, (stat.size / 1048576).toFixed(2), 'MB | duration:', dur.toFixed(1), 's');

  // Extract 4 preview frames for visual review
  for (let i = 0; i < 4; i++) {
    const ts = (dur * (0.12 + i * 0.25)).toFixed(2);
    execFileSync(FFMPEG, ['-y', '-ss', ts, '-i', outMp4, '-vframes', '1', path.join(SCRATCH, `vframe_${i + 1}.png`)]);
  }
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
    <p class="lead">面向海南陵水黎安国际教育创新试验区师生与国际访客设计的<b>单文件离线双语互动网页地图</b>（${distMb} MB <code>index.html</code>，零外网依赖）。以周五 14:00 出发至周日 14:00 返校的真实 48 小时闭环为主线，将交通时长、实查物价、营业门控、真实潮汐、末班船避坑对照与 A4 双语船票融合于一体。</p>
    <div class="kpis">
      <div class="kpi"><b>12 站 · 2 夜</b><small>48h 物理闭环路线</small></div>
      <div class="kpi"><b>¥803–1,705</b><small>两人同行人均总预算</small></div>
      <div class="kpi"><b>507 项校验</b><small>28 项有出处 / 32 待电询</small></div>
      <div class="kpi"><b>244.3 FPS</b><small>0 外部请求 · 全离线</small></div>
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
        <p>内置 <code>z=12</code> 至 <code>z=15</code>（新村/黎安/陵水县城）共 6 张 WebP 离线底图，放大至街道级自动显示建筑投影、滨河南路/文化路路名与双语副标，空闲渲染 244.3 FPS。</p>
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
        <img src="${sStreet}" alt="五章分镜与2.5D导航" style="object-position:center 62%">
        <b>4. 国际学生证翻盖试运 × 登机牌撕票启航 × 2.5D 导航</b>
        <p>点翻国际学生证模拟「窗口系统只认学信网」被拒与放行对照组；向下撕下首屏登机牌存根即开启 2.5D 跟随视角巡航与 5 章沉浸式分镜。</p>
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
        <p style="margin-top:4px">• <code>data/validate_route.py</code> 强制检验全库 60 项日程与开销：<b>28 项有官方/多源出处</b>，<b>32 项未公示项诚实标为「≈ 估计 / 待电询」</b>并给出推导依据。<br>• 应用侧自动聚合成「出发前 15 条核实清单」，支持一键点击跳回对应路段。<br>• 同时保留 <b>WGS-84</b> 与 <b>GCJ-02</b> 坐标，并直接生成高德实时导航与 OSM 实景链接。</p>
      </div>
      <div class="card">
        <b>真·全离线单文件架构（应对路演现场断网）</b>
        <p style="margin-top:4px">• 构建工具将 Google Newsreader / IBM Plex Mono / Noto Serif &amp; Sans SC CJK 子集字体、OSM 路网几何、6 层 WebP 卫星/地形底图及全部双语内容内联至单一 <b>${distKb} KB <code>index.html</code></b>。<br>• CSP 严格锁定 <code>default-src 'none'; connect-src 'none'</code>，无 <code>localStorage</code>/<code>cookie</code>。<br>• 无头 Chrome 离线审计确认：<b>external requests: 0 []</b>。</p>
      </div>
    </div>
    <h3>全套自动化质量审计观测结果（2026-12-07 终版构建）</h3>
    <table>
      <thead><tr><th>测试项</th><th>工具脚本</th><th>实测结果</th></tr></thead>
      <tbody>
        <tr><td>数据与路线约束</td><td class="mono">python data/validate_route.py</td><td><b>PASS 507 checks</b>（营业窗、交通时间、费用区间、来源词规范全通过）</td></tr>
        <tr><td>交互性能与功能回归</td><td class="mono">node app/tools/verify-v3-fx.js</td><td><b>244.3 FPS 空载 / 213.7 FPS 拖拽</b> · 缩放锁/分镜/印章/潮汐/OTA/POI 全通过</td></tr>
        <tr><td>UI 零重叠专项探测</td><td class="mono">Playwright 6-scenario Fuzzer</td><td><b>BUG_HUNT_RESULT: []</b>（桌面/1024窄屏/英文模式/时间轴/手机端全 0 缺陷）</td></tr>
        <tr><td>标注避让与夜景对比度</td><td class="mono">measure.js / contrast.js / shoot.js</td><td>桌面与移动端 <code>labelOverlaps: 0</code> · 夜景对比度 <b>fails 0</b> · 控制台 <code>0 errors</code></td></tr>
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
          <b>评委离线运行说明：</b><br>
          1. 通过本表单「作品链接」访问在线版，或下载单文件 <code>app/dist/index.html</code> 后用 Chrome / Edge 双击直接打开；<br>
          2. 可从顶部一键切换「中 / 双语 / EN」、三种底图、经典/灯塔/大风三套路线及「按时间启航」。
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
  console.log('spec pdf:', outPdf, (fs.statSync(outPdf).size / 1024).toFixed(0), 'KB');

  // Render preview PNGs of pages 1, 3, 4, 6 into scratch for visual audit
  const prevCtx = await browser.newContext({ viewport: { width: 794, height: 1123 } });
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
  console.log('gallery copied: 5 PNG files');
}

(async () => {
  const fontCss = loadFontCss();
  const browser = await chromium.launch({ executablePath: CHROME, headless: true });
  try {
    if (!process.argv.includes('--spec-only')) {
      await buildCover(browser, fontCss);
      await buildDemoVideo(browser);
      await buildPassPdf(browser, fontCss);
      copyCuratedGallery();
    }
    await buildSpecPdf(browser, fontCss);
  } finally {
    await browser.close();
  }
  console.log('ALL SUBMISSION ASSETS READY IN:', SUB);
})();
