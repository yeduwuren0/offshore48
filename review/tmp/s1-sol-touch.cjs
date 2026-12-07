const { chromium } = require('../../app/node_modules/playwright-core');
const { pathToFileURL } = require('node:url');
const { resolve } = require('node:path');
(async ()=>{
 const browser=await chromium.launch({executablePath:'C:/Program Files/Google/Chrome/Application/chrome.exe'});
 const c=await browser.newContext({offline:true,hasTouch:true,isMobile:true,reducedMotion:'reduce',viewport:{width:390,height:844}});
 const p=await c.newPage(), s=await c.newCDPSession(p);
 const base=pathToFileURL(resolve('app/dist/index.html')).href;
 const show=(n,v)=>console.log(n,JSON.stringify(v));
 const swipe=async (a,b)=>{
  await s.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x:a[0],y:a[1]}]});
  for(let i=1;i<=8;i++){
   await s.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x:a[0]+(b[0]-a[0])*i/8,y:a[1]+(b[1]-a[1])*i/8}]});
   await p.waitForTimeout(20);
  }
  await s.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
  await p.waitForTimeout(150);
 };
 await p.goto(base);
 await p.evaluate(()=>document.fonts.ready);
 const xy=async (selector)=>{
  const box=await p.locator(selector).boundingBox();
  return [box.x+box.width/2,box.y+box.height/2];
 };
 const tap=async (selector)=>{const point=await xy(selector);await p.touchscreen.tap(...point);await p.waitForTimeout(80);};
 const state=()=>p.evaluate(()=>{
  const q=(x)=>document.querySelector(x);
  const sh=q('#sheet');
  const t=q('#track').getBoundingClientRect();
  return {clock:q('#clock').textContent, hidden:sh.hidden,scroll:sh.scrollTop,body:window.scrollY, sheetH:sh.scrollHeight,track:[t.x,t.y,t.width,t.height],viewport:[innerWidth,innerHeight],el:document.elementFromPoint(290,650)?.outerHTML.slice(0,120)};
 });
 await tap('#btnCheck');
 show('afterOpenCheck',await state());
 await swipe([290,650],[290,265]);
 show('afterSwipeCheck',await state());
 await p.locator('[data-go=L09]').scrollIntoViewIfNeeded({timeout:3000});
 await tap('[data-go=L09]');
 show('afterL09',[await state(),await p.locator('.st-head').textContent()]);
 let box=await p.locator('#track').boundingBox();
 const stop=await xy('.tl-stop[data-id=S05]');
 const from=[stop[0],stop[1]], to=[box.x+box.width-4,stop[1]];
 await swipe(from,to);
 show('touch-from-stop',await state());
 await swipe([box.x+20,box.y+32],[box.x+box.width-2,box.y+32]);
 show('touch-from-empty',await state());
 await p.goto(base+'#t=SUN-08:00');
 await p.reload();
 await p.locator('[data-tab=log]').click();
 const drawer=await p.locator('#drawer').boundingBox();
 await swipe([290,drawer.y+drawer.height-25],[290,drawer.y+65]);
 show('drawer-scroll',await p.locator('#drawer').evaluate(n=>n.scrollTop));
 await browser.close();
})().catch(e=>{console.error(e);process.exit(1);});
