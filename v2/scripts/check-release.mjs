// Verify byte-for-byte release parity between v2/dist/ and docs/ (plus finals/v2-pwa/ if present).
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const V2 = path.resolve(__dirname, '..');
const ROOT = path.resolve(V2, '..');
const DIST = path.join(V2, 'dist');
const DOCS = path.join(ROOT, 'docs');
const FINALS_V2 = path.join(ROOT, 'finals/v2-pwa');
const FINALS_ZIP = path.join(ROOT, '离岸48小时-决赛预览包.zip');

function collectFiles(root, ignore = new Set()) {
  const out = [];
  const walk = (dir) => {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      if (ignore.has(entry.name)) continue;
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) walk(full);
      else if (!entry.name.endsWith('.map')) {
        out.push(path.relative(root, full).replace(/\\/g, '/'));
      }
    }
  };
  walk(root);
  out.sort();
  return out;
}

function compareTrees(label, src, dst, dstIgnore = new Set()) {
  if (!fs.existsSync(dst)) {
    throw new Error(`[check-release] Missing target directory: ${dst}`);
  }
  const srcFiles = collectFiles(src);
  const dstFiles = collectFiles(dst, dstIgnore);
  if (JSON.stringify(srcFiles) !== JSON.stringify(dstFiles)) {
    const missing = srcFiles.filter((f) => !dstFiles.includes(f));
    const extra = dstFiles.filter((f) => !srcFiles.includes(f));
    throw new Error(
      `[check-release] ${label} file list mismatch! missing=${JSON.stringify(missing)} extra=${JSON.stringify(extra)}. Run "npm run --prefix v2 release:sync".`
    );
  }
  for (const rel of srcFiles) {
    const a = fs.readFileSync(path.join(src, rel));
    const b = fs.readFileSync(path.join(dst, rel));
    if (!a.equals(b)) {
      throw new Error(`[check-release] ${label} file differs: ${rel}. Run "npm run --prefix v2 release:sync".`);
    }
  }
  console.log(`[check-release] PASS ${label} (${srcFiles.length} files match v2/dist byte-for-byte).`);
}

function main() {
  if (!fs.existsSync(path.join(DIST, 'index.html'))) {
    throw new Error('[check-release] v2/dist/index.html missing. Run "npm run --prefix v2 build" first.');
  }
  compareTrees('docs/', DIST, DOCS, new Set(['.nojekyll']));
  if (fs.existsSync(FINALS_V2)) {
    compareTrees('finals/v2-pwa/', DIST, FINALS_V2);
  }
  if (fs.existsSync(FINALS_ZIP)) {
    const pyCheck = `
import sys, zipfile
zf = zipfile.ZipFile(sys.argv[1])
dist_idx = open(sys.argv[2], 'rb').read()
dist_sw = open(sys.argv[3], 'rb').read()
z_idx = zf.read('离岸48小时/v2-pwa/index.html')
z_sw = zf.read('离岸48小时/v2-pwa/sw.js')
assert z_idx == dist_idx, 'ZIP v2-pwa/index.html differs from v2/dist'
assert z_sw == dist_sw, 'ZIP v2-pwa/sw.js differs from v2/dist'
print(len(zf.namelist()))
`;
    const count = execFileSync(
      'python',
      ['-c', pyCheck, FINALS_ZIP, path.join(DIST, 'index.html'), path.join(DIST, 'sw.js')],
      { encoding: 'utf8' }
    ).trim();
    console.log(`[check-release] PASS ${path.basename(FINALS_ZIP)} (${count} entries; v2-pwa/ matches v2/dist byte-for-byte).`);
  }
}

main();
