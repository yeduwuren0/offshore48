// Lint concatenated frontend bundle (catching real cross-file no-undef / dupe keys) and Node tooling scripts.
const fs = require('node:fs');
const path = require('node:path');
const { ESLint } = require('eslint');

const APP = path.resolve(__dirname, '..');
const JS_DIR = path.join(APP, 'src/js');

const BROWSER_GLOBALS = {
  window: 'readonly', document: 'readonly', navigator: 'readonly', location: 'readonly',
  history: 'readonly', performance: 'readonly', console: 'readonly',
  innerWidth: 'readonly', innerHeight: 'readonly', devicePixelRatio: 'readonly',
  setTimeout: 'readonly', clearTimeout: 'readonly', setInterval: 'readonly', clearInterval: 'readonly',
  requestAnimationFrame: 'readonly', cancelAnimationFrame: 'readonly',
  URL: 'readonly', URLSearchParams: 'readonly', Blob: 'readonly', Image: 'readonly',
  Path2D: 'readonly', ResizeObserver: 'readonly', IntersectionObserver: 'readonly',
  SpeechSynthesisUtterance: 'readonly', AudioContext: 'readonly',
  Intl: 'readonly', Uint8Array: 'readonly', Uint32Array: 'readonly', Float32Array: 'readonly',
  atob: 'readonly', btoa: 'readonly', getComputedStyle: 'readonly',
  HTMLElement: 'readonly', Event: 'readonly', CustomEvent: 'readonly',
};

const NODE_GLOBALS = {
  require: 'readonly', module: 'readonly', exports: 'readonly', __dirname: 'readonly', __filename: 'readonly',
  process: 'readonly', Buffer: 'readonly', console: 'readonly', URL: 'readonly', URLSearchParams: 'readonly',
  setTimeout: 'readonly', clearTimeout: 'readonly',
};

async function main() {
  const files = fs.readdirSync(JS_DIR).filter((f) => f.endsWith('.js')).sort();
  const lineMap = [];
  const chunks = ['(() => {', "'use strict';"];
  lineMap.push({ file: '<wrapper>', line: 1 }, { file: '<wrapper>', line: 2 });
  for (const f of files) {
    const content = fs.readFileSync(path.join(JS_DIR, f), 'utf8');
    const lines = content.split(/\r?\n/);
    for (let i = 0; i < lines.length; i++) lineMap.push({ file: `app/src/js/${f}`, line: i + 1 });
    chunks.push(content);
  }
  chunks.push('})();');
  lineMap.push({ file: '<wrapper>', line: 3 });
  const bundle = chunks.join('\n');

  const frontendLinter = new ESLint({
    overrideConfigFile: true,
    overrideConfig: [{
      languageOptions: { ecmaVersion: 2022, sourceType: 'script', globals: BROWSER_GLOBALS },
      rules: {
        'no-undef': 'error',
        'no-dupe-keys': 'error',
        'no-dupe-args': 'error',
        'no-unreachable': 'error',
        'no-redeclare': 'error',
        'no-self-assign': 'error',
        'no-loss-of-precision': 'error',
      },
    }],
  });

  const [bundleRes] = await frontendLinter.lintText(bundle, { filePath: 'app/src/js/_bundle.js' });
  let errorCount = 0;
  for (const m of bundleRes.messages) {
    if (m.severity === 2) errorCount++;
    const loc = lineMap[(m.line || 1) - 1] || { file: 'bundle', line: m.line };
    console.log(`${m.severity === 2 ? 'ERROR' : 'WARN'} ${loc.file}:${loc.line}:${m.column} [${m.ruleId}] ${m.message}`);
  }

  const nodeLinter = new ESLint({
    overrideConfigFile: true,
    overrideConfig: [{
      languageOptions: {
        ecmaVersion: 2022,
        sourceType: 'commonjs',
        globals: { ...NODE_GLOBALS, ...BROWSER_GLOBALS, appTest: 'readonly' },
      },
      rules: {
        'no-undef': 'error',
        'no-dupe-keys': 'error',
        'no-unreachable': 'error',
        'no-redeclare': 'error',
      },
    }],
  });

  const nodeTargets = [
    path.join(APP, 'build.js'),
    path.join(APP, 'tools/lib/browser.js'),
    path.join(APP, 'tools/check-release.js'),
    path.join(APP, 'tools/build-demo.js'),
    path.join(APP, 'tools/test-finals.js'),
    path.join(APP, 'tools/test-map-tiles.js'),
    path.join(APP, 'tools/test-route-editor.js'),
    path.join(APP, 'tools/test-film.js'),
    path.join(APP, 'tools/test-planner-unit.js'),
    path.join(APP, 'tools/run-e2e.js'),
  ].filter((p) => fs.existsSync(p));

  const nodeResults = await nodeLinter.lintFiles(nodeTargets);
  for (const r of nodeResults) {
    for (const m of r.messages) {
      if (m.severity === 2) errorCount++;
      console.log(`${m.severity === 2 ? 'ERROR' : 'WARN'} ${path.relative(path.resolve(APP, '..'), r.filePath)}:${m.line}:${m.column} [${m.ruleId}] ${m.message}`);
    }
  }

  if (errorCount > 0) {
    console.error(`Lint failed with ${errorCount} error(s).`);
    process.exit(1);
  }
  console.log(`PASS lint: ${files.length} frontend modules + ${nodeTargets.length} tooling files clean.`);
}

main().catch((err) => { console.error(err); process.exit(1); });
