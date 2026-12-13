// Both the online-first demo and the backup open the ticket even on the trip weekend.
// The interactive version in docs/ retains normal online and trip-day behavior.
const fs = require('node:fs');
const path = require('node:path');
const root = path.resolve(__dirname,'../..');
const release = path.join(root,'finals');
const input = fs.readFileSync(path.join(root,'app/dist/index.html'),'utf8');
let out = input;
for (const [from,to] of [
  ['<html lang="zh-CN">','<html lang="zh-CN" data-portable-demo>'],
  ["img-src data: blob: https:;", "img-src data: blob:;"],
]) {
  if (out.split(from).length !== 2) throw new Error('Check the demo setting in the current build: '+from);
  out = out.replace(from,to);
}
fs.mkdirSync(release,{recursive:true});
fs.writeFileSync(path.join(release,'离岸48小时.html'),input.replace('<html lang="zh-CN">','<html lang="zh-CN" data-demo>'));
fs.writeFileSync(path.join(release,'离岸48小时-离线备用.html'),out);
console.log('Created online-first demo and offline backup');
