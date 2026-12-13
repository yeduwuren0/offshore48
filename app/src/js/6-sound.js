// ---------------------------------------------------------------- zero-asset procedural Web Audio maritime soundscape (default muted)
let _ctx = null, _surfGain = null, _surfFilter = null, _lastTick = 0, _lastBell = 0;

function ensureAudio() {
  if (_ctx) return _ctx;
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return null;
  try {
    _ctx = new AC();
    // 3-second looping soft coastal brown-noise buffer
    const sr = _ctx.sampleRate, len = sr * 3, buf = _ctx.createBuffer(1, len, sr), d = buf.getChannelData(0);
    let last = 0;
    for (let i = 0; i < len; i++) {
      const w = Math.random() * 2 - 1;
      last = (last + 0.02 * w) / 1.02;
      d[i] = last * 2.8;
    }
    const src = _ctx.createBufferSource();
    src.buffer = buf; src.loop = true;
    _surfFilter = _ctx.createBiquadFilter();
    _surfFilter.type = 'lowpass'; _surfFilter.frequency.value = 380;
    _surfGain = _ctx.createGain();
    _surfGain.gain.value = 0;
    // slow wave swell LFO (~0.12 Hz) modulating filter cutoff
    const lfo = _ctx.createOscillator(), lfoG = _ctx.createGain();
    lfo.frequency.value = 0.12; lfoG.gain.value = 140;
    lfo.connect(lfoG); lfoG.connect(_surfFilter.frequency);
    src.connect(_surfFilter); _surfFilter.connect(_surfGain); _surfGain.connect(_ctx.destination);
    src.start(); lfo.start();
    loadAmbience(_ctx);
    document.addEventListener('visibilitychange', () => {
      if (!_ctx) return;
      if (document.hidden) _ctx.suspend().catch(() => {});
      else if (state.sound) _ctx.resume().catch(() => {});
    });
  } catch (_) { _ctx = null; }
  return _ctx;
}

function toggleSound() {
  state.sound = !state.sound;
  try {
    if (state.sound) {
      const c = ensureAudio();
      if (c) {
        if (c.state === 'suspended') c.resume().catch(() => {});
        _surfGain.gain.setTargetAtTime(0.024, c.currentTime, 0.25);
        syncAmbience();
        sndTick();
      }
    } else if (_ctx && _surfGain) {
      _surfGain.gain.setTargetAtTime(0, _ctx.currentTime, 0.18);
      syncAmbience();
    }
  } catch (_) {}
}

function sndUpdate(it) {
  if (!state.sound || !_ctx || !_surfGain) return;
  try {
    const ferry = it && it.type === 'leg' && it.x.mode === 'ferry';
    if (_lastFerrySound === ferry) return;
    _lastFerrySound = ferry;
    _surfGain.gain.setTargetAtTime(ferry ? 0.048 : 0.024, _ctx.currentTime, 0.35);
    if (_surfFilter) _surfFilter.frequency.setTargetAtTime(ferry ? 560 : 380, _ctx.currentTime, 0.35);
  } catch (_) {}
}

function sndTick() {
  if (!state.sound || !_ctx) return;
  const now = performance.now();
  if (now - _lastTick < 48) return;
  _lastTick = now;
  try {
    const t = _ctx.currentTime, o = _ctx.createOscillator(), g = _ctx.createGain();
    o.type = 'triangle'; o.frequency.setValueAtTime(1650, t); o.frequency.exponentialRampToValueAtTime(720, t + 0.014);
    g.gain.setValueAtTime(0.035, t); g.gain.exponentialRampToValueAtTime(0.0005, t + 0.016);
    o.connect(g); g.connect(_ctx.destination);
    o.start(t); o.stop(t + 0.02);
  } catch (_) {}
}

function sndBell() {
  if (!state.sound || !_ctx) return;
  const now = performance.now();
  if (now - _lastBell < 2000) return;
  _lastBell = now;
  try {
    const t = _ctx.currentTime;
    for (const [freq, amp] of [[528, 0.045], [1056, 0.02]]) {
      const o = _ctx.createOscillator(), g = _ctx.createGain();
      o.type = 'sine'; o.frequency.setValueAtTime(freq, t);
      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(amp, t + 0.015);
      g.gain.exponentialRampToValueAtTime(0.0002, t + 0.9);
      o.connect(g); g.connect(_ctx.destination);
      o.start(t); o.stop(t + 0.95);
    }
  } catch (_) {}
}

let _speakingKey = '', _speechVoices = [];
function _refreshSpeechVoices() {
  try {
    if (window.speechSynthesis && typeof window.speechSynthesis.getVoices === 'function') {
      _speechVoices = window.speechSynthesis.getVoices() || [];
    }
  } catch (_) { _speechVoices = []; }
  return _speechVoices;
}
if (typeof window !== 'undefined' && window.speechSynthesis) {
  _refreshSpeechVoices();
  if ('onvoiceschanged' in window.speechSynthesis) {
    window.speechSynthesis.addEventListener('voiceschanged', _refreshSpeechVoices);
  }
}
function pickSpeechVoice(lang) {
  if (!window.speechSynthesis || typeof SpeechSynthesisUtterance === 'undefined') {
    return { ok: false, reason: 'unsupported', voice: null };
  }
  const voices = _refreshSpeechVoices();
  if (!voices.length) return { ok: true, voice: null };
  const target = (lang || 'zh-CN').toLowerCase();
  const prefix = target.split('-')[0];
  const norm = (v) => String(v.lang || '').toLowerCase().replace('_', '-');
  const exact = voices.find((v) => norm(v) === target);
  if (exact) return { ok: true, voice: exact };
  const match = voices.find((v) => norm(v).startsWith(prefix));
  if (match) return { ok: true, voice: match };
  return { ok: false, reason: 'no-voice', voice: null };
}
function stopVoice() {
  _speakingKey = '';
  try {
    if (window.speechSynthesis && window.speechSynthesis.speaking) window.speechSynthesis.cancel();
  } catch (_) {}
}
function speakStop(id, lang) {
  const key = id + ':' + lang;
  const s = byId[id];
  if (!s) return;
  if (_speakingKey === key) { stopVoice(); return; }
  stopVoice();
  const text = lang === 'en'
    ? (s.one_liner_en || s.guide_en || s.name_en || '')
    : ((s.name_zh || '') + '。' + (s.one_liner_zh || '') + (s.guide_zh || ''));
  if (!text) return;
  const targetLang = lang === 'en' ? 'en-US' : 'zh-CN';
  const picked = pickSpeechVoice(targetLang);
  if (!picked.ok) {
    if (typeof showMapToast === 'function') {
      showMapToast(picked.reason === 'no-voice'
        ? (lang === 'en'
          ? tx(['当前设备未安装英文系统语音包，请直接阅读文字', 'No English system voice installed on this device'])
          : tx(['当前设备未安装中文系统语音包，请直接阅读文字或放大递卡', 'No Chinese system voice installed on this device']))
        : tx(['当前浏览器不支持本地语音合成', 'Local speech synthesis unavailable']));
    }
    return;
  }
  try {
    const u = new SpeechSynthesisUtterance(text.slice(0, 260));
    u.lang = targetLang;
    if (picked.voice) u.voice = picked.voice;
    u.rate = 1.05;
    _speakingKey = key;
    u.onend = u.onerror = () => { _speakingKey = ''; const dr = $('#drawer'); if (dr) dr.querySelectorAll('.voice-btn.on').forEach((b) => b.classList.remove('on')); };
    window.speechSynthesis.speak(u);
    sndBell();
  } catch (_) {
    _speakingKey = '';
  }
}


// Field recordings from Shenzhen and Wan Chai, CC0. Keep the synthesised bed
// available on browsers which cannot decode MP3. No network or autoplay.
const fieldTracks = [];
let lastAmbience = -2, _lastFerrySound = null;
async function loadAmbience(ac) {
  await Promise.all((window.FIELD_AUDIO || []).map(async (raw,i) => {
    try {
      const audio = await ac.decodeAudioData(Uint8Array.from(atob(raw), c=>c.charCodeAt(0)).buffer);
      const n = ac.createBufferSource(), g = ac.createGain();
      g.gain.value = 0; n.buffer = audio; n.loop = true;
      n.connect(g); g.connect(ac.destination); n.start();
      fieldTracks[i] = g;
    } catch { /* The procedural track can play alone. */ }
  }));
  lastAmbience = -2;
  syncAmbience();
}
function syncAmbience() {
  if (!_ctx) return;
  const at = filmOpen ? '' : focusItem().id;
  const market = filmOpen ? filmIndex === 1 : ['S03','S04','S05','S09','S10','S12','S08b'].includes(at);
  const high = filmOpen ? filmIndex===4 : at==='S11' || at==='G3' || at==='G4';
  const active = !state.sound || (filmOpen && filmPaused) ? -1 : market ? 1 : high ? 2 : 0;
  if (lastAmbience === active) return;
  lastAmbience = active;
  fieldTracks.forEach((g,i) => {
    g.gain.cancelScheduledValues(_ctx.currentTime);
    g.gain.setTargetAtTime(i === active ? (i ? .19 : 1.05) : active===2 && !i ? .35 : 0, _ctx.currentTime, .14);
  });
  _surfFilter.frequency.setTargetAtTime(high ? 940 : 380, _ctx.currentTime,.3);
  _surfGain.gain.setTargetAtTime(active < 0 ? 0 : high ? .15 : .024, _ctx.currentTime,.15);
}
