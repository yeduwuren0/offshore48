// Run after node app/build.js. Expose planner state only in a test page held in memory.
const {chromium}=require('playwright-core');
const fs=require('node:fs'), path=require('node:path'), assert=require('node:assert/strict');
const src=fs.readFileSync(path.resolve(__dirname,'../dist/index.html'),'utf8').replace(/\ninit\(\);\s*\}\)\(\);/,()=>
  '\nwindow.appTest={state,chain,setT,stopView,legInto,routeWindow,previewPreset,routePoints,selectPreset,getEditableDayLists,byId,applyDeparture,computeBudget,editCustomStop,planRoute,presetPlan,parsePoiHours,hhmm,setParty,setTransport,insertRoutePoint,undoRoute,openRouteEditor,START:()=>START,END:()=>END};init();})();');
async function main(){
  const browser=await chromium.launch({executablePath:process.env.CHROME_PATH||'C:/Program Files/Google/Chrome/Application/chrome.exe',headless:true});
  try {
    for(const [width,height] of [[1280,800],[390,844],[320,640]]) {
      const page=await browser.newPage({viewport:{width,height},reducedMotion:'reduce'});
      page.setDefaultTimeout(2800);
      const errors=[];
      page.on('pageerror',e=>{console.log(e.stack?.slice(0,430));errors.push(e.message)});
      await page.route('http://localhost/**',r=>r.fulfill({contentType:'text/html',body:src}));
      await page.goto('http://localhost/?demo=1&offline=1');
      const click=s=>page.locator(s).first().click();
      const summary=()=>page.evaluate(()=>{
        const a=appTest, ch=a.chain();
        return {preset:a.state.preset,days:a.getEditableDayLists(),price:a.computeBudget().lean.total,
          water:ch.filter(c=>['ferry','cable'].includes(c.x.mode)).map(c=>c.x.from+'-'+c.x.to),
          bad:ch.filter((c,i)=>c.a>c.b||c.a!==(i?ch[i-1].b:a.START())||c.type==='leg'&&(c.b-c.a!==c.x.planned_min||c.x.from!==ch[i-1].x.id||c.x.to!==ch[i+1].x.id)||i===ch.length-1&&c.b!==a.END()).map(c=>c.x.id),
          times:ch.filter(c=>c.x.kind==='stop').map(c=>c.x.id+' '+a.hhmm(c.x.visitStart??c.a)+'-'+a.hhmm(c.b))};
      });
      await click('#browse');
      const original=await summary();
      for(const [id,name] of [['prLight','lighthouse'],['mbBranch','windy'],['prClassic','classic']]){
        await click('#'+id);
        const s=await summary();
        if(width===1280)console.log(name,s.price,s.times.join(', '));
        assert.equal(s.preset,name);assert.deepEqual(s.bad,[]);
        if(name!=='classic') assert.deepEqual(s.water,[]);
        else assert.deepEqual(s,original);
      }
      if(process.env.ROUTE_SHOTS) await page.screenshot({path:'ops/tmp/final/entry'+width+'.png'});
      await click('#mbEdit');
      await click('[data-day-index="1"]');
      if(process.env.ROUTE_SHOTS)await page.screenshot({path:'ops/tmp/final/editor'+width+'.png'});
      await page.fill('#reQuery','吊罗山');
      await page.selectOption('#rePosition','S09');
      await click('[data-insert="P_diaoluoshan"]');
      assert(await page.locator('#reMessage.bad').isVisible());
      assert.deepEqual(await summary(),original);
      await page.selectOption('#rePosition','');
      await click('[data-change="S06:del"]');
      const removed=await summary();
      assert.deepEqual(removed.bad,[]);
      assert(!removed.days.flat().includes('S06'));assert(!removed.water.some(x=>x.includes('S06')));assert(removed.price<original.price);
      await click('#reUndo');assert.deepEqual(await summary(),original);
      await click('[data-change="S07:del"]');
      const transfers=await summary();
      assert.deepEqual(transfers.bad,[]);assert.equal(transfers.water.length,6);
      await click('#reUndo');
      await click('[data-day-index="0"]');
      await click('[data-change="S14:del"]');
      await page.selectOption('#rePosition','first');
      await click('[data-insert="S14"]');
      assert.equal((await summary()).days[0][0],'S14');
      await click('#reUndo');
      await click('[data-day-index="2"]');
      await page.fill('#reQuery','海归小镇');
      await click('[data-insert="S14"]');
      assert((await summary()).days[2].includes('S14'));
      await click('[data-day-index="0"]');
      await page.fill('#reQuery','海归小镇');
      await click('[data-insert="S14"]');
      assert((await summary()).days[0].includes('S14'));
      await click('[data-change="S14:del"]');
      await page.fill('#reQuery','灯塔');
      await click('[data-insert="P_qingshui-lighthouse"]');
      const custom=await summary();
      assert(custom.days[0].includes('P_qingshui-lighthouse'),await page.innerText('#reMessage'));
      assert.deepEqual(custom.bad,[]);assert.equal(custom.water.length,6);
      await click('#reDone');
      await page.waitForTimeout(450);
      await page.reload();
      assert.deepEqual(await summary(),custom);
      if(width===1280) {
        await page.evaluate(()=>appTest.selectPreset('classic'));
        await click('#drawer [data-go="S02"]');
        await click('[data-after="S02"]');
        assert.equal(await page.inputValue('#rePosition'),'S02');
        await click('#reDone');
        await click('#drawer [data-ed="S02:del"]');
        assert(!(await summary()).days[0].includes('S02'));
        await click('[data-route-undo]');
        assert.deepEqual(await summary(),original);
        const result=await page.evaluate(()=>{
          const a=appTest,failures=[];
          const checkPlan=(p,id)=>{
            if(p.error){failures.push([id,p.error]);return;}
            const chain=p.out||p.base;
            chain.forEach((c,i)=>{
              if(c.b<c.a || c.a!==(i?chain[i-1].b:a.START()) || c.type==='leg' && c.b-c.a!==c.x.planned_min) failures.push([id,c.x.id,'gap']);
              if(c.x.kind==='stop' && !a.routeWindow(c.x,Math.floor(c.a/1440)).some(([u,v])=>u<=(c.x.visitStart??c.a)%1440 && v>=c.b%1440)) failures.push([id,c.x.id,'closed']);
            });
          };
          for(const name of ['lighthouse','windy','classic']){
            a.selectPreset(name);
            a.state.tab='stop';
            for (const it of a.chain()) a.setT(it.a);
            for(const id of a.getEditableDayLists().flat()){
              const days=a.getEditableDayLists().map(row=>row.filter(s=>s!==id));
              checkPlan(a.planRoute(days),name+' minus '+id);
            }
          }
          a.editCustomStop('S07','del');a.editCustomStop('S09','del');a.state.tab='stop';
          for(const it of a.chain()) a.setT(it.a);
          a.selectPreset('classic');
          for(const tr of ['taxi','car','bus','ebike']){
            a.setTransport(tr,{silent:true});
            for(const [date,time] of [['2026-12-18','14:00'],['2026-12-20','09:00'],['2026-12-21','14:00'],['2026-12-18','19:00']]){
              a.applyDeparture(date,time,{silent:true});
              for(const name of ['classic','windy','lighthouse']){
                const p=a.presetPlan(name);
                checkPlan(p,[tr,date,time,name]);
              }
            }
          }
          return failures;
        });
        assert.deepEqual(result.slice(0,8),[]);
      }
      assert.deepEqual(errors,[]);
      console.log(width,'ok');
      await page.close();
    }
  } finally{await browser.close()}
}
main().catch(e=>{console.error(e.stack.slice(0,900));process.exitCode=1});
