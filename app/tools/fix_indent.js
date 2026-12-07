// Repair stray Python statement indentation: compile with python, on IndentationError
// re-indent the offending line to match the previous statement (+4 after a colon).
const fs = require('fs'); const { spawnSync } = require('child_process');
const path = process.argv[2];
for (let attempt = 0; attempt < 300; attempt++) {
const r = spawnSync('python', ['-B', '-c', 'import sys;compile(open(sys.argv[1],encoding="utf-8").read(),sys.argv[1],"exec")', path], { encoding: 'utf8' });
if (r.status === 0) { console.log('ok after', attempt, 'fixes'); break; }
const all = [...r.stderr.matchAll(/line (\d+)/g)]; const m = all[all.length - 1]; if (!m) { console.log(r.stderr); break; }
const lines = fs.readFileSync(path, 'utf8').split('\n'); const i = +m[1] - 1;
let j = i - 1; while (j >= 0 && !lines[j].trim()) j--;
const p = lines[j]; const base = p.length - p.trimStart().length;
const want = p.trimEnd().endsWith(':') ? base + 4 : base;
const cur = lines[i].length - lines[i].trimStart().length;
console.log('fix', i + 1, cur, '->', want, '|', lines[i].trim().slice(0, 50));
if (cur === want) { console.log('cannot fix:', r.stderr.split('\n').slice(-3).join(' ')); break; }
lines[i] = ' '.repeat(want) + lines[i].trimStart(); fs.writeFileSync(path, lines.join('\n'));
}
