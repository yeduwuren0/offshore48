const fs = require('fs');
const path = require('path');

const maxBytes = 6 * 1024 * 1024;
const root = path.resolve(__dirname, '../..');
const built = fs.readFileSync(path.join(root, 'app/dist/index.html'));
if (built.length === 0 || built.length >= maxBytes) {
  throw new Error(`app/dist/index.html must be nonempty and smaller than 6 MiB (found ${built.length} bytes)`);
}

const published = fs.readFileSync(path.join(root, 'docs/index.html'));
if (!built.equals(published)) {
  throw new Error('docs/index.html differs from app/dist/index.html. Run node app/build.js --sync-docs to update the release.');
}

console.log(`Release files match (${built.length} bytes each, below 6 MiB).`);
