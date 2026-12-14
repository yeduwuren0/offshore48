const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');

const root = path.resolve(__dirname, '../..');
// When docs/ is published from v2 (Pure PWA with sw.js), delegate release verification to v2!
if (fs.existsSync(path.join(root, 'docs/sw.js')) && fs.existsSync(path.join(root, 'v2/scripts/check-release.mjs'))) {
  execFileSync(process.execPath, [path.join(root, 'v2/scripts/check-release.mjs')], { stdio: 'inherit' });
  process.exit(0);
}

const maxBytes = 6 * 1024 * 1024;
const built = fs.readFileSync(path.join(root, 'app/dist/index.html'));
if (built.length === 0 || built.length >= maxBytes) {
  throw new Error(`app/dist/index.html must be nonempty and smaller than 6 MiB (found ${built.length} bytes)`);
}

const published = fs.readFileSync(path.join(root, 'docs/index.html'));
if (!built.equals(published)) {
  throw new Error('docs/index.html differs from app/dist/index.html. Run node app/build.js --sync-docs to update the release.');
}

console.log(`Release files match (${built.length} bytes each, below 6 MiB).`);
