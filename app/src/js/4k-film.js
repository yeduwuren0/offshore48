// Independent preview. Do not advance the travel clock, earn stamps or change the user's route.
const filmScenes = [
  ['nasa-lagoons','FRI 14:00','黎安潟湖','Li’an Lagoon','这周末，带室友去认识一座水上的村庄。','This weekend, I’m taking my roommate to a village on the water.'],
  ['suanfen-1','SAT 08:30','陵水酸粉','Lingshui sour noodles','“微辣，少放一点辣椒。”','“Just a little chilli, please.”'],
  ['xincun-rafts-close-2013','SAT 17:00','新村港','Xincun Harbour','“天黑了，还有船接我们回来吗？”','“Will a boat bring us back after dark?”'],
  [null,'SAT 18:08','渔排点灯','Lights on the lagoon','问妥回程船，我们才上渔排。','We only board once the ride back is confirmed.'],
  ['monkey-island-2','SUN 10:05','南湾缆车','Nanwan cable car','“昨晚，我们坐在那片灯火里。”','“Last night, we sat among those lights.”'],
  ['xincun-rafts-1','SUN 10:05','再看新村港','Xincun from above','“今天，我们从它的上空经过。”','“This morning, we’re passing right above them.”']
];
let filmOpen=false, filmPaused=false, filmIndex=-1;
function startFilm(startAt=0) {
  if (filmOpen) return;
  cruiseStop(); stopVoice(); stopTimeAnim();
  filmOpen=true; filmPaused=false; filmIndex=-1;
  const dialog=document.createElement('dialog');
  dialog.id='voyageFilm';
  dialog.setAttribute('aria-label','离岸48小时 · Offshore 48');
  const en=state.lang==='en';
  dialog.innerHTML=`<div class="vf-back"></div>
    <div class="vf-header"><b>LA / 48</b><span>陵水　LINGSHUI</span>
      <button data-film="sound"></button><button data-film="exit">${en?'Exit':'返回'}　×</button></div>
    <section class="vf-copy" aria-live="polite"></section>
    <div class="vf-controls"><button data-film="pause"></button><div class="vf-chapters">${filmScenes.map((s,i)=>`<button data-film="${i}" aria-label="${s[en?3:2]}"><i></i></button>`).join('')}</div>
    <span class="vf-time mono"></span></div><div class="vf-source"></div>`;
  document.body.appendChild(dialog); dialog.showModal();
  const q=s=>dialog.querySelector(s), back=q('.vf-back'), bar=[...dialog.querySelectorAll('.vf-chapters button')];
  const total=filmScenes.length*7000;
  let time=startAt*7000, last=performance.now(), raf=0, wasMuted=!state.sound, lastPaint=-1, lastSecond=-1, mapCam, surface, glow;
  function labels() {
    q('[data-film="pause"]').textContent=time>=total ? tx(['重播','Replay']) : filmPaused ? tx(['继续','Play']) : tx(['暂停','Pause']);
    const snd=q('[data-film="sound"]');
    snd.textContent=state.sound?tx(['关闭声音','Mute']):tx(['开启声音','Sound on']);
    snd.setAttribute('aria-pressed',state.sound);
    syncAmbience();
  }
  function setupMap(layer) {
    const w=dialog.clientWidth,h=dialog.clientHeight;
    const [cx,cy]=project(109.976,18.413);
    mapCam={cx,cy:cy+h*.08/(Math.min(w,h)/20),s:Math.min(w,h)/20};
    for(const cv of layer.children) {
      cv.width=w; cv.height=h;
    }
    surface=layer.firstChild;
    drawBaseScene(surface.getContext('2d'),paletteAt(2528),2528,{w,h,cam:mapCam,basemap:'sat',offlineOnly:true,fast:true});
    glow=layer.lastChild;
    lastPaint=-1;
  }
  function scene(idx) {
    filmIndex=idx;
    const [id,clock,zh,name,cn,english]=filmScenes[idx], ph=getPH().items[id];
    const layer=document.createElement('div');
    layer.className='vf-shot';
    if(ph) {
      const image=new Image();
      image.alt=en?ph.ce:ph.cz; image.src=ph.u; layer.appendChild(image);
    } else {
      layer.innerHTML='<canvas></canvas><canvas></canvas>'; setupMap(layer);
    }
    const prev=back.lastChild;
    back.appendChild(layer);
    if(prev) {
      if(!_reduceMotion) layer.animate([{opacity:0},{opacity:1}],{duration:810,easing:'ease-in-out'});
      setTimeout(()=>prev.remove(),_reduceMotion?0:850);
    }
    q('.vf-copy').innerHTML=`<div class="vf-clock mono">${clock}　/　0${idx+1}</div><h1>${en?name:zh}</h1>
      ${en?'':`<p>${cn}</p>`}<em>${english}</em>`;
    if(!_reduceMotion) q('.vf-copy').animate([{opacity:0,transform:'translateY(12px)'},{opacity:1,transform:'none'}],{duration:550});
    const note=idx===1?tx(['赤岭村实拍','Chiling Village']):idx===2?'2013':'';
    q('.vf-source').innerHTML=(ph?`${note}　${phCreditLine(ph)}`:tx(['新村港点灯模拟','Simulated lights'])+' · Bing Aerial / OpenStreetMap')+
      `<span>${idx===1?tx(['香港湾仔街市录音','Wan Chai audio']):tx(['深圳海浪录音','Shenzhen waves'])}</span>`;
    labels();
  }
  function paint() {
    const idx=Math.min(filmScenes.length-1,Math.floor(time/7000)), u=time/7000-idx;
    if(idx!==filmIndex) scene(idx);
    if(idx===3 && (lastPaint<0||Math.abs(lastPaint-time)>32)) {
      lastPaint=time;
      const c=glow.getContext('2d'), t=2528+u*27;
      c.clearRect(0,0,glow.width,glow.height);
      drawDynamicAtmosphere(c,paletteAt(t),t,glow.width,glow.height,time,time/1100,false,mapCam);
    }
    if(!_reduceMotion) back.lastChild.style.transform='scale('+(1+.065*(idx%2?1-u:u))+')';
    const second=Math.floor(time/1000);
    if(second!==lastSecond) {
      lastSecond=second;
      q('.vf-time').textContent='0:'+String(second).padStart(2,'0')+' / 0:42';
    }
    bar.forEach((button,i)=>button.firstChild.style.transform='scaleX('+(i<idx?1:i===idx?u:0)+')');
  }
  function tick(now) {
    time=Math.min(total,time+Math.max(0,now-last)); last=now; paint();
    if(time>=total) {filmPaused=true;labels();return;}
    raf=requestAnimationFrame(tick);
  }
  function seek(ms,pause) {
    cancelAnimationFrame(raf);
    time=clamp(ms,0,total); filmPaused=pause; last=performance.now();
    paint();labels();
    if(!pause) raf=requestAnimationFrame(tick);
  }
  function resizeFilm() {
    if(filmIndex===3) {setupMap(back.lastChild);paint();}
  }
  function onHidden(){if(document.hidden)seek(time,true);}
  function action(key) {
    if(key==='exit') {dialog.close();return;}
    if(key==='sound') {toggleSound();labels();return;}
    if(key==='pause') return seek(time>=total?0:time,!filmPaused);
    seek(+key*7000,false);
  }
  function keys(e) {
    if(!filmOpen)return;
    e.stopImmediatePropagation();
    if(e.key==='Escape'){e.preventDefault();action('exit');}
    if(e.key===' '){e.preventDefault();action('pause');}
    if(e.key==='ArrowRight'||e.key==='ArrowLeft'){e.preventDefault();action(String(clamp(filmIndex+(e.key==='ArrowRight'?1:-1),0,5)));}
  }
  dialog.onclick=e=>{const btn=e.target.closest('[data-film]');if(btn)action(btn.dataset.film);};
  dialog.onclose=()=>{
    cancelAnimationFrame(raf);filmOpen=false;filmPaused=false;filmIndex=-1;
    if(wasMuted===state.sound) toggleSound();
    syncAmbience();dialog.remove();
    window.removeEventListener('resize',resizeFilm);
    window.removeEventListener('keydown',keys,true);
    document.removeEventListener('visibilitychange',onHidden);
    markCvDirty();
  };
  window.addEventListener('keydown',keys,true);
  window.addEventListener('resize',resizeFilm);
  document.addEventListener('visibilitychange',onHidden);
  seek(time,false);
}

