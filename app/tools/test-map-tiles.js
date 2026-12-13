// Run after build. No network required. Optional argv[2] is a real no-tile PNG sample.
const {chromium} = require('playwright-core');
const assert = require('node:assert/strict');
const path = require('node:path');
const fs = require('node:fs');

async function test() {
  const browser = await chromium.launch({executablePath: process.env.CHROME_PATH || 'C:/Program Files/Google/Chrome/Application/chrome.exe'});
  try {
    const p = await browser.newPage({viewport:{width:1250,height:800},deviceScaleFactor:1.25,reducedMotion:'reduce'});
    p.setDefaultTimeout(8000);
    const errors = [], seen = new Set();
    p.on('pageerror', e => errors.push(e.message));
    const html = fs.readFileSync(path.join(__dirname,'../dist/index.html'),'utf8')
      .replace(/\ninit\(\);\s*\}\)\(\);/, '\nwindow.testMap={project,setCam,_tileCache,_cvState};init();})();');
    assert.ok(html.includes('window.testMap='));
    const sample = async missing => Buffer.from(await p.evaluate(missing => {
      const cv = document.createElement('canvas');
      cv.width = cv.height = 256;
      const c = cv.getContext('2d');
      c.fillStyle = missing ? '#f4f1ed' : '#476f3b';
      c.fillRect(0,0,256,256);
      if (missing) {
        c.strokeStyle='#dedbd7'; c.lineWidth=6;
        c.arc(128,128,34,0,Math.PI*2); c.stroke();
        c.fillStyle='#dedbd7'; c.fillRect(104,116,48,24);
      }
      return cv.toDataURL().split(',')[1];
    },missing),'base64');
    const empty = process.argv[2] ? fs.readFileSync(process.argv[2]) : await sample(true);
    const valid = await sample(false);
    let calls = 0, repeated = 0;
    await p.route('**/*', async r => {
      const url = r.request().url();
      if (r.request().isNavigationRequest()) return r.fulfill({contentType:'text/html',body:html});
      const match = /\/tiles\/a(\d+)\.jpeg/.exec(url);
      if (!match) return r.abort();
      calls++;
      const missing = match[1].length >= 16;
      if (missing && seen.has(url)) repeated++;
      if (missing) seen.add(url);
      return r.fulfill({status:200, contentType:'image/png',headers:{'access-control-allow-origin':'*'},body:missing ? empty : valid});
    });
    await p.goto('http://localhost/?demo=1');
    await p.click('#browse');
    const move = async (x,y) => {
      await p.evaluate(([x,y])=>{
        const {project,setCam}=window.testMap;
        const [cx,cy]=project(x,y);
        setCam({cx,cy,s:32});
      },[x,y]);
      await p.waitForFunction(()=>!window.testMap._cvState.moving && !document.querySelector('#map').style.transform);
    };
    await p.waitForFunction(()=>document.querySelector('#attrib').textContent.includes('在线高清'));
    await move(110.22,18.385);
    const offshore = calls;
    assert.match(await p.innerText('#attrib'),/^外海示意/);
    await move(110.29,18.31);
    assert.equal(calls,offshore,'Open sea requires no additional downloads');
    await move(110.0,18.527);
    await p.waitForFunction(()=>document.querySelector('#attrib').textContent.includes('分级影像'));
    const stats = await p.evaluate(()=>{
      const { _cvState, _tileCache } = window.testMap;
      const items=[..._tileCache.values()];
      const cv=_cvState.baseSlot.cv;
      const ctx=cv.getContext('2d');
      const pixels=ctx.getImageData(cv.width/2-100,cv.height/2-100,200,200).data;
      let parentPixels=0;
      for(let i=0;i<pixels.length;i+=4) {
        if (pixels[i]===71 && pixels[i+1]===111 && pixels[i+2]===59) parentPixels++;
      }
      return {missing:items.filter(t=>t.z>=16 && t.state==='missing' && !t.img).length,
        bad:items.filter(t=>t.z>=16 && t.state==='ok').length,parentPixels};
    });
    assert.ok(stats.missing>0 && !stats.bad && stats.parentPixels>10000,JSON.stringify(stats));
    await move(110.22,18.385);
    await move(110.0,18.527);
    assert.equal(repeated,0);
    assert.deepEqual(errors,[]);
    console.log('Open sea, no-tile rejection, parent image, negative cache passed',stats);
  } finally {await browser.close();}
}
test().catch(e=>{console.error(e.message.slice(0,600));process.exitCode=1;});
