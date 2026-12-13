// Cross-platform full test runner (works on PowerShell 5.1, bash, and CI without && shell quirks).
const path = require('node:path');
const { execFileSync } = require('node:child_process');

const ROOT = path.resolve(__dirname, '../..');
const includeFilm = process.argv.includes('--with-film');

const steps = [
  ['python', ['-B', '-X', 'utf8', 'data/validate_route.py']],
  ['node', ['app/tools/lint-app.js']],
  ['node', ['app/build.js']],
  ['python', ['-B', '-X', 'utf8', 'ops/tools/check_doc_consistency.py']],
  ['node', ['app/tools/test-planner-unit.js']],
  ['node', ['app/tools/test-map-tiles.js']],
  ['node', ['app/tools/test-route-editor.js']],
  ['node', ['app/tools/test-finals.js']],
];
if (includeFilm) steps.push(['node', ['app/tools/test-film.js']]);

for (const [cmd, args] of steps) {
  console.log(`\n==> ${cmd} ${args.join(' ')}`);
  execFileSync(cmd, args, { cwd: ROOT, stdio: 'inherit' });
}
console.log('\nALL E2E CHECKS PASSED.');
