// Evaluate an expression inside the page's own scope by injecting a debug hook into a copy of dist/index.html.
// Usage: node tools/probe.js "<hash>" "<js expr>" [w h]
const { chromium } = require('playwright-core');
const path = require('path'), fs = require('fs'), os = require('os');
(async () => {
  const [hash, expr, w, h] = process.argv.slice(2);
  let html = fs.readFileSync(path.join(__dirname, '../dist/index.html'), 'utf8');
  html = html.replace(/\ninit\(\);\n\}\)\(\);/, '\ninit();\nwindow.__dbg = (e) => eval(e);\n})();');
  const tmp = path.join(os.tmpdir(), 'probe-index.html');
  fs.writeFileSync(tmp, html);
  const b = await chromium.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe' });
  const p = await b.newPage({ viewport: { width: +(w || 1440), height: +(h || 900) } });
  p.on('pageerror', (e) => console.log('ERR', e.message));
  await p.goto('file:///' + tmp.split(path.sep).join('/') + (hash || ''));
  await p.waitForTimeout(1200);
  console.log(await p.evaluate((e) => JSON.stringify(window.__dbg(e)), expr));
  await b.close();
})();
