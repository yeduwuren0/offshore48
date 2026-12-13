// Offline regression for the final single-file entry points and the anonymised trial form.
const {chromium}=require('playwright-core');
const path=require('node:path'),assert=require('node:assert/strict');
const {pathToFileURL}=require('node:url');
const url=file=>pathToFileURL(path.resolve(__dirname,'../../finals',file)).href;
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROME_PATH||'C:/Program Files/Google/Chrome/Application/chrome.exe'});
 try {
  const problems=[];
  for(const width of [1440,390,320]){
   const page=await browser.newPage({viewport:{width,height:width===1440?900:width===320?640:844},offline:true});
   page.setDefaultTimeout(5400);
   page.on('pageerror',e=>problems.push(e.message));
   page.on('request',r=>{if(/^https?:/.test(r.url()))problems.push(r.url());});
   const go=async hash=>{await page.goto('about:blank');await page.goto(url('离岸48小时-离线备用.html')+hash);await page.evaluate(()=>document.fonts.ready);};
   await page.addInitScript(()=>{
    window.decoded=[];
    const original=AudioContext.prototype.decodeAudioData;
    AudioContext.prototype.decodeAudioData=async function(...args){
     const audio=await original.apply(this,args);window.decoded.push(audio.duration);return audio;
    };
   });
   await go('');
   if(width===320)await page.click('[data-l="en"]');
   await page.click('#cinemaStart');
   await page.click('[data-film="sound"]');
   await page.waitForFunction(()=>window.decoded.length===2);
   await page.click('[data-film="3"]');
   await page.waitForSelector('.vf-shot canvas');
   await page.keyboard.press('Space');
   const pause=await page.innerText('.vf-time');
   await page.waitForTimeout(1120);assert.equal(await page.innerText('.vf-time'),pause);
   await page.keyboard.press('ArrowRight');assert.match(await page.innerText('.vf-copy'),/10:05/);
   await page.keyboard.press('Escape');
   await page.waitForSelector('#voyageFilm',{state:'detached'});
   await page.click('#browse');
   await page.click('#mbFilm');await page.click('[data-film="exit"]');
   await page.waitForSelector('#voyageFilm',{state:'detached'});
   await page.click('#labToggle');await page.waitForSelector('#mbTide');
   await go('#s=S02&dock=full');
   await page.click('.coast-note summary');
   await page.click('[data-look]');await page.click('[data-back-place]');
   await page.waitForSelector('.coast-note');
   await go('#s=S07&dock=full');
   await page.click('[data-reply]');
   assert.equal(await page.inputValue('#pcPlace'),'S07');
   const image=()=>page.evaluate(()=>document.querySelector('#pcCanvas').toDataURL().length);
   const before=await image();
   await page.fill('#pcText','Let’s go back to the harbour.');
   assert.notEqual(await image(),before);
   if(width<761){
    await page.click('[data-pc-dl]');
    await page.waitForFunction(()=>document.querySelector('#imgSavePop img')?.naturalWidth===1200);
   }
   const download=page.waitForEvent('download');
   await page.click(width<761?'.isp-dl':'[data-pc-dl]');const file=await download;assert.match(file.suggestedFilename(),/png$/);
   await file.delete();
   assert.ok(await page.evaluate(()=>document.querySelector('#sheet').scrollWidth<=document.querySelector('#sheet').clientWidth+1));
   await page.close();console.log('PASS',width,'film, sound, chapter, tools, nearby, postcard download');
  }
  const page=await browser.newPage({offline:true});
  await page.goto(url('04_资料与试用/试用汇总.html'));
  const fixture=(permission,text)=>({name:'fixture.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify({schema:'offshore48-participant-feedback-v1',consent:true,anonymous_quote_permission:permission,feedback:text,tasks:['ordering','ferry','passport'].map(id=>({id,elapsed_ms:5300,outcome:'independent'}))}))});
  await page.locator('input').setInputFiles([fixture(true,'ok'),fixture(false,'private'),fixture(false,'private')]);
  await page.waitForSelector('tbody tr',{timeout:2500});
  assert.match(await page.innerText('#count'),/有效试用 2 次.*重复 1/);
  assert.equal(await page.innerText('section'),'ok');
  await page.click('#clear');assert.equal(await page.locator('tbody tr').count(),0);
  assert.deepEqual(problems,[]);console.log('PASS consent, duplicates, clear');
 }finally{await browser.close();}
})().catch(e=>{console.error(e.message.slice(0,650));process.exitCode=1;});
