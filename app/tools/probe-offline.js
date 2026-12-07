const { chromium, webkit, firefox } = require('playwright-core');
const path = require('path');
const APP = path.resolve(__dirname, '..');
const FILE = 'file:///' + path.join(APP, 'dist/index.html').replace(/\\/g, '/');
const CHROME = 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const E = [['chrome', async () => chromium.launch({ executablePath: CHROME, headless: true })],
           ['webkit', async () => webkit.launch({ headless: true })],
           ['firefox', async () => firefox.launch({ headless: true })]];
(async () => {
  const res = {};
  for (const [name, launch] of E) {
    const b = await launch();
    const c = await b.newContext({ viewport: { width: 1440, height: 900 }, offline: true });
    const p = await c.newPage();
    const violations = [];
    await p.addInitScript(() => {
      window.__csp = [];
      document.addEventListener('securitypolicyviolation', (e) => window.__csp.push([e.violatedDirective, e.blockedURI]));
    });
    await p.goto(FILE);
    await p.evaluate(() => document.fonts.ready);
    await p.waitForTimeout(800);
    res[name] = await p.evaluate(() => ({
      cspMeta: document.querySelector('meta[http-equiv="Content-Security-Policy"]')?.content || null,
      externalRefs: [...document.querySelectorAll('link[href],script[src],img[src],iframe[src],object[data],embed[src],source[src],video[src],audio[src]')].map((e) => e.outerHTML.slice(0, 120)),
      anchors: [...document.querySelectorAll('a[href]')].map((a) => a.getAttribute('href')).slice(0, 30),
      resourceEntries: performance.getEntriesByType('resource').length,
      cspViolations: window.__csp,
      inlineStyleSheets: document.styleSheets.length,
      inlineScripts: [...document.scripts].filter((s) => !s.src).length,
      fontFaces: [...document.fonts].length,
      online: navigator.onLine,
    }));
    await c.close(); await b.close();
  }
  console.log(JSON.stringify(res, null, 2));
})();
