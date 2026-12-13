// Shared Playwright Chromium launcher: respects CHROME_PATH, checks common local Chrome/Edge installs,
// and falls back to Playwright's bundled browser when none is explicitly configured.
const fs = require('node:fs');
const { chromium } = require('playwright-core');

function resolveBrowserExecutable() {
  if (process.env.CHROME_PATH) return process.env.CHROME_PATH;
  const candidates = process.platform === 'win32'
    ? [
        'C:/Program Files/Google/Chrome/Application/chrome.exe',
        'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe',
        'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
        'C:/Program Files/Microsoft/Edge/Application/msedge.exe',
      ]
    : process.platform === 'darwin'
      ? [
          '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
          '/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge',
        ]
      : [
          '/usr/bin/google-chrome',
          '/usr/bin/chromium',
          '/usr/bin/chromium-browser',
        ];
  for (const p of candidates) {
    if (fs.existsSync(p)) return p;
  }
  return undefined;
}

async function launchBrowser(extraOptions = {}) {
  const executablePath = resolveBrowserExecutable();
  const opts = { headless: true, ...extraOptions };
  if (executablePath) opts.executablePath = executablePath;
  return chromium.launch(opts);
}

module.exports = { launchBrowser, resolveBrowserExecutable };
