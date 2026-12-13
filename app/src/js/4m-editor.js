let editDay=0, editAfter='';
function routeNotice(msg,bad=false) {
  const dlg=$('#routeEditor');
  if (!dlg?.open) { showMapToast(msg); return; }
  if (!bad) {
    const oldScroll=$('#reList').scrollTop;
    editAfter=''; $('#reQuery').value=''; paintRouteEditor();
    $('#reList').scrollTop=oldScroll;
  }
  const notice=$('#reMessage');
  notice.classList.toggle('bad',bad);
  notice.textContent=msg;
}
function openRouteEditor(day=dayOf(state.t),after='') {
  cruiseStop(); stopTimeAnim(); touch();
  editDay=day; editAfter=after;
  let dlg=$('#routeEditor');
  if (!dlg) {
    dlg=document.createElement('dialog');
    dlg.id='routeEditor';
    dlg.setAttribute('aria-labelledby','reTitle');
    document.body.append(dlg);
    dlg.onkeydown=e=>e.stopPropagation();
    dlg.onclose=()=>{
      state.tab='log';state.selectedPoi=null;state.scrollDay=editDay;
      lastDrawerKey='';setT(state.t);
      tweenCam(fitAll(),450);
      if (mobile() && state.dock==='peek') setDock('half');
      const row=$('#drawer [data-day="'+editDay+'"]');
      if (row) row.scrollIntoView({block:'nearest'});
    };
    dlg.onclick=e=>{
      const btn=e.target.closest('button');
      if (!btn) return;
      const ds=btn.dataset;
      if (ds.dayIndex!=null) {
        editDay=+ds.dayIndex; editAfter='';
        $('#reMessage').textContent=''; paintRouteEditor();
      } else if (ds.insert) insertRoutePoint(ds.insert,editDay,editAfter,'',ds.move==='1');
      else if (ds.change) editCustomStop(...ds.change.split(':'));
      else if (btn.id==='reUndo') undoRoute();
      else if (btn.id==='reDone') dlg.close();
    };
  }
  dlg.innerHTML=`<div class="re-head"><div><h2 id="reTitle">${tx(['编辑行程','Edit trip'])}</h2><div id="reStats"></div></div>
    <button id="reUndo">↶ ${tx(['撤销','Undo'])}</button><button id="reDone">${tx(['完成','Done'])}</button></div>
    <div id="reDays"></div><div id="reMessage" role="status"></div>
    <div class="re-body"><div class="re-left"><h3 id="reHeading"></h3><div id="reList"></div></div>
    <div class="re-right"><h3>＋ ${tx(['添加景点','Add stops'])}</h3><select id="rePosition" aria-label="${tx(['插入位置','Insert position'])}"></select>
    <input type="search" id="reQuery" autocomplete="off" placeholder="${tx(['搜索景点、美食、海湾…','Search places…'])}" aria-label="${tx(['搜索景点','Search stops'])}"><div id="reResults"></div></div></div>`;
  $('#reQuery').oninput=paintRouteResults;
  $('#rePosition').onchange=e=>editAfter=e.target.value;
  paintRouteEditor();
  dlg.showModal();
  if (after) $('#reQuery').focus();
}
function paintRouteEditor() {
  const days=getEditableDayLists(), list=days[editDay], B=computeBudget();
  const end=chain().at(-1).a;
  $('#reStats').textContent=days.flat().length+' '+tx(['站','stops'])+' · '+tx(['人均','pp'])+' ¥'+money(B.lean.total)+'–'+money(B.comfort.total)+' · '+hhmm(end)+' '+tx(['返校','return']);
  $('#reUndo').disabled=!routeHistory.length;
  $('#reDays').innerHTML=days.map((ids,i)=>`<button data-day-index="${i}" aria-pressed="${i===editDay}">D${i+1} · ${DATES[i]} <b>${ids.length}</b></button>`).join('');
  $('#reHeading').textContent=tx(['当天行程','Schedule'])+' · '+DAYS[editDay];
  $('#reList').innerHTML=list.map((id,i)=>{
    const s=byId[id];
    const info=[hhmm(s.visitStart??s.arrive)+'–'+hhmm(s.depart)];
    if (s.visitStart>s.arrive) info.push(tx(['自由活动 ','Free time '])+(s.visitStart-s.arrive)+' min');
    if (['S06','S08','S11'].includes(id)) info.push(id==='S11'?tx(['含索道往返','Cable both ways']):tx(['含船程往返','Boat both ways']));
    return `<div class="re-row" data-stop-row="${id}"><div><strong>${esc(routeName(s))}</strong><small>${info.join(' · ')}</small></div>
      <button data-change="${id}:up" aria-label="${tx(['上移','Up'])}" ${i?'':'disabled'}>↑</button><button data-change="${id}:dn" aria-label="${tx(['下移','Down'])}" ${i===list.length-1?'disabled':''}>↓</button>
      <button class="re-del" data-change="${id}:del">${tx(['移除','Remove'])}</button></div>`;
  }).join('')||`<p>${tx(['这一天还没安排景点','No stops yet'])}</p>`;
  $('#rePosition').innerHTML=`<option value="">${tx(['自动选顺路位置','Find a convenient slot'])}</option><option value="first">${tx(['作为第一站','First stop'])}</option>`+
    list.map(id=>`<option value="${id}">${tx(['接在 ','After '])}${esc(routeName(byId[id]))}${tx([' 之后',''])}</option>`).join('');
  $('#rePosition').value=editAfter;
  $('#reList').scrollTop=0;
  paintRouteResults();
}
function paintRouteResults() {
  const query=$('#reQuery').value.trim().toLowerCase();
  const days=getEditableDayLists();
  const pts=[...routePoints.values()].filter(s=>s.kind==='stop' && (s.name_zh+' '+s.name_en+' '+s.id).toLowerCase().includes(query));
  const dayFor=s=>days.findIndex(row=>row.includes(s.id));
  const rank=s=>dayFor(s)>=0?2:offshoreOnly.has(s.id)?1:0;
  pts.sort((a,b)=>rank(a)-rank(b));
  const results=$('#reResults');
  results.innerHTML=pts.map(s=>{
    const d=dayFor(s), boat=offshoreOnly.has(s.id);
    const caption=d===editDay?tx(['已加入','Added']):d>=0?tx(['从 D'+(d+1)+' 移入','Move from D'+(d+1)]):boat?tx(['需约船','Boat only']):tx(['＋ 加入','＋ Add']);
    const hours=s.hours.confidence==='estimate' && !s.id.startsWith('S') && !s.hours.display_zh.includes(':')?tx(['时间待核','Check hours']):zh_en(s.hours,'display');
    return `<div class="re-row"><div><strong>${esc(routeName(s))}</strong><small>${s.minStay||routeStay.get(s.id)} min · ${esc(hours)}</small></div><button data-insert="${s.id}" data-move="${d>=0?1:0}" ${d===editDay||boat?'disabled':''}>${caption}</button></div>`;
  }).join('')||`<p>${tx(['没有匹配景点，试试更短的关键词','No matches. Try a shorter name.'])}</p>`;
  results.scrollTop=0;
}