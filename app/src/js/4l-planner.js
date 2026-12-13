// Plan in isolation. Only a successful edit replaces the map, timeline and budget.
const routeHistory = [], routeLegCache = new Map();
const routePoints = new Map([...stops, ...altStops, ...nights].map(x => [x.id, x]));
const routeStay = new Map([..._ORIG_TIMING.stops, ..._ORIG_TIMING.altStops].map(x => [x.id, x.depart - x.arrive]));
const offshoreOnly = new Set(['P_shuangfan-shi','P_daidai-island','P_danjia-yuyue','P_sea-salted-fish-cafe']);
const poiKey = id => id === 'xincun-night-market' ? 'S08b' : 'P_' + id;
for (const p of POIS) {
  if (poiKey(p.id) === 'S08b') continue;
  const s = ensurePoiStop(p, null, true);
  s.minStay = p.visit_minutes?.min || 45;
  routeStay.set(s.id, Math.min(p.visit_minutes?.max || 90, Math.round(s.minStay * 1.3)));
  routePoints.set(s.id, s);
}
const routeName = s => state.lang === 'en' ? s.name_en : s.name_zh;
const routeCopy = days => days.map(list => list.slice());
const routeError = (d, id, msg) => ({ error: 'D' + (d+1) + ' · ' + routeName(routePoints.get(id)) + ' · ' + tx(msg), d, id });
function routeLeg(a,b,t,num) {
  const key = [a.id,b.id,state.transport,state.party].join('/');
  let l = routeLegCache.get(key);
  if (l) {
    // True LRU promotion on hit
    routeLegCache.delete(key);
    routeLegCache.set(key, l);
  } else {
    // Shore transfers use the existing surveyed ferry track, including after a neighbour is removed.
    l = makeRoadLeg('', routePoints.get(a.link || a.id), routePoints.get(b.link || b.id), 0);
    if (routeLegCache.size >= 400) {
      const oldest = routeLegCache.keys().next().value;
      if (oldest) routeLegCache.delete(oldest);
    }
    routeLegCache.set(key, l);
  }
  return {...l, cost: l.cost ? {...l.cost} : l.cost, id:'CL_'+num, from:a.id, to:b.id, depart:t, arrive:t+l.planned_min};
}
function routeWindow(s,d) {
  const h = s.hours;
  if (h?.closed_weekdays?.includes(M.weekday_by_day[d])) return [];
  let spans = h?.intervals || [[0,1440]];
  const wd = M.weekday_by_day[d] >= 6;
  if (s.id === 'P_hainan-ocean-paradise') spans = [spans[wd ? 1 : 0] || spans[0]];
  if (s.id === 'P_dongdongyuan-studio') spans = [spans[wd ? 0 : 1] || spans[0]];
  if (s.id === 'P_diaoluoshan') spans = [spans[0]];
  if (s.id === 'P_xincun-mangrove-wetland-park') spans = [[420,1080]];
  if (['P_xiangshui-bay','P_longtouling','P_qingshui-bay','P_tufu-bay','P_gangmenling-park'].includes(s.id)) spans=[[390,sunSetOn(d)+35]];
  if (s.id === 'S10') spans = [[300,660]];
  return spans;
}
function routeSequence(ids) {
  const seq = [];
  function landing(link, id) {
    seq.push({...routePoints.get(link), link, id, kind:'gate', name_zh:'新村港岸上接驳',name_en:'Xincun shore transfer',
      card_title_zh:'岸上接驳',card_title_en:'Shore transfer',hours:parsePoiHours(null), themes:['transit'],one_liner_zh:'换乘时间为估算，请提前与船家确认。',one_liner_en:'Allow time for a transfer. Confirm with the boat operator.', costs:[], no:''});
  }
  ids.forEach((id,i) => {
    if (id === 'S08' && ids[i-1] !== 'S07') landing('S07','GX1');
    if (id === 'S06' || id === 'S11') seq.push(routePoints.get(id === 'S06' ? 'G1' : 'G3'));
    seq.push(routePoints.get(id));
    if (id === 'S06' || id === 'S11') seq.push(routePoints.get(id === 'S06' ? 'G2' : 'G4'));
    if (id === 'S08' && ids[i+1] !== 'S09') landing('S09','GX2');
  });
  return seq;
}
function planRoute(days) {
  const ids = days.flat();
  if (days.length !== 3 || new Set(ids).size !== ids.length || ids.some(id => routePoints.get(id)?.kind !== 'stop'))
    return {error:tx(['景点重复或不存在','Duplicate or unknown stop'])};
  if (ids.some(id=>offshoreOnly.has(id))) return {error:tx(['该点需另约船，建议改选有往返接驳的疍家渔排或分界洲岛','Boat transfer unconfirmed. Try Tanka rafts or Fenjiezhou instead.'])};
  const origin = {...routePoints.get('S00'),arrive:START,depart:START};
  const starts = [START,1930,3290];
  if (!days[1].includes('S06') && (days[1].includes('P_qingshui-lighthouse') || days[1].includes('P_laowen-goose'))) starts[1]+=65;
  if (days[2].includes('P_xincun-mangrove-wetland-park') && !days[2].includes('S11')) starts[2]+=55;
  const out = [{type:'stop',x:origin,a:START,b:START}];
  let travel = 0, idle = 0, no = 0;
  for (let d=0; d<3; d++) {
    const seq = routeSequence(days[d]);
    const finish = routePoints.get(['N1','N2','S13'][d]);
    const base = d*1440, limit = d===2 ? END : base+1380;
    const begin = starts[d];
    function dayPlan(compact) {
      let t = begin, prev = out[out.length-1].x, cost = 0, wait = 0, number = no;
      const items = [];
      for (const ref of [...seq,finish]) {
        const l = routeLeg(prev,ref,t,out.length+items.length);
        items.push({type:'leg',x:l,a:t,b:l.arrive});
        cost += l.planned_min;
        t = l.arrive;
        if (ref === finish) break;
        const s = {...ref}, gate = s.kind === 'gate', id = s.id;
        const normal = ({S07:days[d].includes('P_laowen-goose')?100:0, S08a:days[d].includes('P_laowen-goose')?150:0, 'P_qingshui-lighthouse':60,'P_jianjian-cafe':80,'P_qingshui-bay':150})[id] || routeStay.get(id) || 5;
        const minimum = gate ? normal : s.minStay || Math.max(25, Math.round(normal * 0.65));
        const stay = Math.round(normal - (normal-minimum)*compact);
        const windows = routeWindow(s,d);
        const prefer = ({'P_qingshui-lighthouse':sunSetOn(d)-43,S02:sunSetOn(d)-65,S08:960,S08b:1080,'P_laowen-goose':660})[id] || 0;
        const window = windows.find(([a,b]) => {
          const start = Math.max(t-base,a,Math.round(prefer*(1-compact)));
          return start+stay <= b && start <= (s.hours?.last_entry ?? 1440);
        });
        if (!window) return routeError(d,id,windows.length ? ['赶不上开放时段，试试提前或换一天','Outside visiting hours. Move earlier or change days.'] : ['当日闭馆，换一天试试','Closed that day']);
        s.arrive = t;
        s.visitStart = Math.max(t,base+window[0],base+Math.round(prefer*(1-compact)));
        wait += s.visitStart-t;
        s.depart = s.visitStart+stay;
        if (!gate) s.no = pad(++number);
        items.push({type:gate?'gate':'stop',x:s,a:t,b:s.depart});
        t = s.depart;
        prev = s;
      }
      if (t>limit) return routeError(d,days[d].at(-1)||finish.id,[`超出${hhmm(limit)}约 ${t-limit} 分钟，试试换一天`,`Over by ${t-limit} min. Try another day.`]);
      if (d<2) {
        const end = starts[d+1];
        items.push({type:'night',x:{...finish,start:t,end},a:t,b:end});
      } else items.push({type:'stop',x:{...finish,arrive:t,depart:END},a:t,b:END});
      return {items,number,cost,wait,compact};
    }
    let day;
    for (const k of [0,.25,.5,.75,1]) { day=dayPlan(k); if (!day.error) break; }
    if (day.error) return day;
    out.push(...day.items);
    no=day.number; travel+=day.cost; idle+=day.wait+day.compact*80;
  }
  return {out,days,travel,score:travel+idle*.45};
}

function restoreRoutePoints() {
  for (const [id,s] of routePoints) {
    if (id.startsWith('P_') && !mkEls[id]) continue;
    byId[id] = s;
    if (mkEls[id]) mkEls[id].s = s;
  }
  for (let i=customLegs.length-1;i>=0;i--) {
    const id = customLegs[i].id;
    if (!id.startsWith('CL_')) continue;
    customLegs.splice(i,1);
    legEls[id]?.g.remove(); delete legEls[id]; delete byId[id];
  }
  delete byId.GX1; delete byId.GX2;
}
function installRoute(plan,name,branch) {
  restoreRoutePoints();
  state.customChain = plan.out || null;
  state.preset = name;
  state.branch = branch || (plan.days?.flat().includes('S08a') && !plan.days.flat().includes('S08') ? 'alt':'main');
  state.selectedPoi=null; state.skipped.clear();
  for (const it of plan.out || []) {
    const s=it.x;
    byId[s.id]=s;
    if (it.type==='leg') { customLegs.push(s); buildOneLeg(s); }
    else if (it.type!=='night' && s.kind!=='end') {
      P[s.id] ||= project(...ll(s));
      if (!mkEls[s.id]) buildOneMarker(s);
      mkEls[s.id].s=s;
    }
  }
  for (const id of state.stamped) if (!chain().some(c=>c.x.id===id)) state.stamped.delete(id);
  posCache=null; _settledPos=null; camKeyPrev=''; _settledKey='';
  lastDrawerKey=''; _lastStoryBarKey=''; _lastForkKey=''; _lastUiKey='';
  SEGS=segsOf(); UTOT=SEGS.reduce((s,g)=>s+g.w,0);
}
function refreshRoute(t) {
  clearPreview(); drawTimeline(); renderTop(); renderMapbar(); renderStampBar(); renderLaunchDock();
  setT(t);
  if (state.sheet) openSheetRefresh();
}
function presetPlan(name,branch='main') {
  if (name==='classic' && state.transport==='taxi' && M.weekday_by_day[1]!==1 && START===_BASE_START && M.weekday_by_day[0]!==1) return {base:chains[branch],branch};
  const days = routeCopy(name==='windy'? FOOD_DAY_STOPS : name==='lighthouse'? LIGHTHOUSE_DAY_STOPS :
    [0,1,2].map(d=>chains[branch].filter(c=>c.x.kind==='stop' && dayOf(c.a)===d).map(c=>c.x.id)));
  const omitted=[];
  // An unusually late departure or a weekly closure can invalidate a preset.
  for (;;) {
    const p=planRoute(days);
    if (!p.error) return {...p,omitted};
    if (!days[p.d]?.includes(p.id)) return p;
    omitted.push(routeName(routePoints.get(p.id)));
    days[p.d].splice(days[p.d].indexOf(p.id),1);
  }
}
function routeSnapshot() {
  return {days:getEditableDayLists(),preset:state.preset,branch:state.branch,stamps:new Set(state.stamped),t:state.t};
}
function commitRoute(p,name='custom',t=state.t,record=true) {
  if (p.error) { routeNotice(p.error,true); return false; }
  cruiseStop(); stopTimeAnim(); touch();
  if (record) {
    routeHistory.push(routeSnapshot());
    if (routeHistory.length>30) routeHistory.shift();
  }
  state.tab='log'; state.follow=false;
  installRoute(p,name,p.branch);
  refreshRoute(t);
  if (!$('#routeEditor')?.open) tweenCam(fitAll(),500);
  return true;
}
function selectPreset(name) {
  const p=presetPlan(name);
  if (!commitRoute(p,name,START)) return;
  const B=computeBudget(), label=tx(({classic:UI.routeClassic,windy:UI.routeWindy,lighthouse:UI.routeLight})[name]);
  showMapToast(label+' · '+getEditableDayLists().flat().length+' '+tx(UI.stops)+' · '+tx(['人均','per person'])+' ¥'+money(B.lean.total)+'–'+money(B.comfort.total)
    +(p.omitted?.length? tx([' · 时段不合已略过 ',' · Skipped due to hours '])+p.omitted.join('、'):''));
}
function undoRoute() {
  const r=routeHistory.at(-1);
  if (!r) return;
  const p=r.preset==='custom'?planRoute(r.days):presetPlan(r.preset,r.branch);
  if (p.error) return routeNotice(p.error,true);
  routeHistory.pop(); state.stamped=r.stamps;
  commitRoute(p,r.preset,r.t,false);
  routeNotice(tx(['已撤销上一步','Last change undone']));
}
function previewPreset(name) {
  clearPreview();
  if (mobile() || name===state.preset || CRUISE.on) return;
  const p=presetPlan(name), ch=p.out||p.base;
  if (!ch) return;
  for (const it of ch) if (it.type==='leg') {
    const d='M'+it.x.coords.map(pt=>screen(project(...pt)).map(v=>v.toFixed(1)).join(' ')).join('L');
    el('path',{class:'ghost-line',d},gGhost);
  }
  const card=$('#ghostcard'), B=computeBudget(ch);
  if (card) {
    card.hidden=false;
    const label=tx(({classic:UI.routeClassic,windy:UI.routeWindy,lighthouse:UI.routeLight})[name]);
    card.textContent=label+' · '+ch.filter(c=>c.x.kind==='stop').length+' '+tx(UI.stops)+' · ¥'+money(B.lean.total)+'–'+money(B.comfort.total);
  }
}
function insertRoutePoint(id,d=null,after='',replace='',move=false) {
  const days=getEditableDayLists();
  if (move) {
    const source=days.find(row=>row.includes(id));
    if (!source || source===days[d]) return;
    source.splice(source.indexOf(id),1);
  }
  if (days.flat().includes(id)) return routeNotice(tx(['该景点已在行程中','Already included']),true);
  let best=null,reason='';
  days.forEach((list,k)=>{
    if (d!==null && k!==d) return;
    for (let i=0;i<=list.length;i++) {
      if (replace && list[i]!==replace) continue;
      if (after && (after==='first'?i!==0:list[i-1]!==after)) continue;
      const trial=routeCopy(days);
      trial[k].splice(i,replace?1:0,id);
      const p=planRoute(trial);
      if (p.error) { if (!reason || p.id===id) reason=p.error;continue; }
      if (!best || p.score<best.score) best=p;
    }
  });
  if (!best) return routeNotice(reason||tx(['调整插入位置后再试','Choose another position']),true);
  const stop=best.out.find(c=>c.x.id===id).x;
  if (commitRoute(best,'custom',stop.visitStart)) {
    if (!$('#routeEditor')?.open) goStop(id,true);
    routeNotice(tx(['已加入','Added'])+' D'+(dayOf(stop.arrive)+1)+' · '+hhmm(stop.visitStart)+' '+routeName(stop));
    $('#routeEditor[open] [data-stop-row="'+id+'"]')?.scrollIntoView({block:'nearest'});
  }
}
function addPoiToRoute(id,replace) { insertRoutePoint(poiKey(id),null,'',replace); }
function editCustomStop(id,op) {
  const days=getEditableDayLists(), d=days.findIndex(list=>list.includes(id));
  if (d<0) return;
  const list=days[d], i=list.indexOf(id), j=i+(op==='up'?-1:1);
  if (op==='del') list.splice(i,1);
  else if (j>=0 && j<list.length) [list[i],list[j]]=[list[j],list[i]];
  else return;
  const p=planRoute(days);
  if (commitRoute(p)) {
    routeNotice((op==='del'?tx(['已移除 ','Removed ']):tx(['已移动 ','Moved ']))+routeName(routePoints.get(id)));
    $('#routeEditor[open] [data-stop-row="'+id+'"]')?.scrollIntoView({block:'nearest'});
  }
}
function optimizeCustomRoute() {
  let best=planRoute(getEditableDayLists());
  if (best.error) return routeNotice(best.error,true);
  const before=best.travel;
  for (let d=0;d<3;d++) {
    const days=best.days, list=days[d];
    for (let i=0;i<list.length;i++) for (let j=i+1;j<list.length;j++) {
      const trial=routeCopy(days);
      trial[d].splice(i,j-i+1,...list.slice(i,j+1).reverse());
      const p=planRoute(trial);
      if (!p.error && p.travel<best.travel && p.score<best.score) best=p;
    }
  }
  if (best.travel===before) return routeNotice(tx(['在开放时段内暂未找到更短路线','No shorter route within opening hours']));
  if (commitRoute(best)) routeNotice(tx(['预计节省路程 ','Estimated travel savings '])+(before-best.travel)+' min');
}
const MAX_ROUTE_HASH_LEN = 480, MAX_STOPS_PER_DAY = 12, MAX_ROUTE_STOPS = 24;
function restoreRouteHash(h) {
  const name=h.get('preset');
  if (!['custom','windy','lighthouse'].includes(name)) return;
  if (name === 'custom') {
    const raw = h.get('route') || '';
    if (!raw || raw.length > MAX_ROUTE_HASH_LEN) return;
    const parts = raw.split('~');
    if (parts.length !== 3) return;
    const days = parts.map(x => x ? x.split(',').filter(Boolean) : []);
    if (days.some(d => d.length > MAX_STOPS_PER_DAY)) return;
    const flat = days.flat();
    if (flat.length > MAX_ROUTE_STOPS || new Set(flat).size !== flat.length) return;
    if (flat.some(id => routePoints.get(id)?.kind !== 'stop' || offshoreOnly.has(id))) return;
    const p = planRoute(days);
    if (!p.error) installRoute(p, name);
    return;
  }
  const p = presetPlan(name);
  if (!p.error) installRoute(p, name);
}