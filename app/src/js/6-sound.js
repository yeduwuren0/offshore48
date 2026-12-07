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
        sndTick();
      }
    } else if (_ctx && _surfGain) {
      _surfGain.gain.setTargetAtTime(0, _ctx.currentTime, 0.18);
    }
  } catch (_) {}
}

function sndUpdate(it) {
  if (!state.sound || !_ctx || !_surfGain) return;
  try {
    const ferry = it && it.type === 'leg' && it.x.mode === 'ferry';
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

let _speakingKey = '';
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
  try {
    if (!window.speechSynthesis || typeof SpeechSynthesisUtterance === 'undefined') {
      if (typeof showMapToast === 'function') showMapToast(tx(['当前浏览器不支持本地语音合成', 'Local speech synthesis unavailable']));
      return;
    }
    const u = new SpeechSynthesisUtterance(text.slice(0, 260));
    u.lang = lang === 'en' ? 'en-US' : 'zh-CN';
    u.rate = 1.05;
    _speakingKey = key;
    u.onend = u.onerror = () => { _speakingKey = ''; const dr = $('#drawer'); if (dr) dr.querySelectorAll('.voice-btn.on').forEach((b) => b.classList.remove('on')); };
    window.speechSynthesis.speak(u);
    sndBell();
  } catch (_) {
    _speakingKey = '';
  }
}
