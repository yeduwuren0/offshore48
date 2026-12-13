// Pure Web Audio API coastal soundscape (Lingshui surf wash + brass ship bell + soft tick).
// Zero external audio files — works 100% offline in PWA mode.
let audioCtx: AudioContext | null = null;
let surfGain: GainNode | null = null;
let surfSource: AudioBufferSourceNode | null = null;
let lfoOsc: OscillatorNode | null = null;
let soundEnabled = false;

function ensureCtx(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  const Ctx = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctx) return null;
  if (!audioCtx) audioCtx = new Ctx();
  if (audioCtx.state === 'suspended') {
    audioCtx.resume().catch(() => {});
  }
  return audioCtx;
}

export function isSoundEnabled(): boolean {
  return soundEnabled;
}

export function toggleOceanSound(): boolean {
  soundEnabled = !soundEnabled;
  if (!soundEnabled) {
    if (surfGain && audioCtx) {
      surfGain.gain.setTargetAtTime(0.0001, audioCtx.currentTime, 0.2);
    }
    return false;
  }
  const ctx = ensureCtx();
  if (!ctx) {
    soundEnabled = false;
    return false;
  }
  if (!surfSource) {
    // Generate 4s stereo pink-ish noise buffer shaped as calm South China Sea lagoon surf
    const len = ctx.sampleRate * 4;
    const buf = ctx.createBuffer(2, len, ctx.sampleRate);
    for (let ch = 0; ch < 2; ch++) {
      const data = buf.getChannelData(ch);
      let b0 = 0, b1 = 0, b2 = 0;
      for (let i = 0; i < len; i++) {
        const white = Math.random() * 2 - 1;
        b0 = 0.997 * b0 + white * 0.029;
        b1 = 0.985 * b1 + white * 0.032;
        b2 = 0.95 * b2 + white * 0.048;
        data[i] = (b0 + b1 + b2 + white * 0.015) * 0.35;
      }
    }
    const src = ctx.createBufferSource();
    src.buffer = buf;
    src.loop = true;

    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 460;
    filter.Q.value = 0.7;

    const gain = ctx.createGain();
    gain.gain.value = 0.0001;

    // Slow 0.14 Hz LFO (~7s wave cycle) gently breathing the filter cutoff
    const lfo = ctx.createOscillator();
    const lfoGain = ctx.createGain();
    lfo.frequency.value = 0.14;
    lfoGain.gain.value = 180;
    lfo.connect(lfoGain);
    lfoGain.connect(filter.frequency);
    lfo.start();

    src.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);
    src.start();

    surfSource = src;
    surfGain = gain;
    lfoOsc = lfo;
  }
  if (surfGain) {
    surfGain.gain.setTargetAtTime(0.14, ctx.currentTime, 0.45);
  }
  playShipBell();
  return true;
}

export function playShipBell(): void {
  if (!soundEnabled) return;
  const ctx = ensureCtx();
  if (!ctx) return;
  const now = ctx.currentTime;
  const freqs = [660, 1320, 1986];
  freqs.forEach((f, idx) => {
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(f, now);
    const amp = idx === 0 ? 0.09 : idx === 1 ? 0.045 : 0.02;
    g.gain.setValueAtTime(amp, now);
    g.gain.exponentialRampToValueAtTime(0.0001, now + (idx === 0 ? 1.15 : 0.65));
    osc.connect(g);
    g.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 1.2);
  });
}

export function playSoftTick(): void {
  if (!soundEnabled) return;
  const ctx = ensureCtx();
  if (!ctx) return;
  const now = ctx.currentTime;
  const osc = ctx.createOscillator();
  const g = ctx.createGain();
  osc.type = 'triangle';
  osc.frequency.setValueAtTime(520, now);
  osc.frequency.exponentialRampToValueAtTime(280, now + 0.05);
  g.gain.setValueAtTime(0.06, now);
  g.gain.exponentialRampToValueAtTime(0.0001, now + 0.06);
  osc.connect(g);
  g.connect(ctx.destination);
  osc.start(now);
  osc.stop(now + 0.07);
}

export function disposeSound(): void {
  try {
    surfSource?.stop();
    lfoOsc?.stop();
    audioCtx?.close();
  } catch {
    // ignore
  }
  surfSource = null;
  lfoOsc = null;
  surfGain = null;
  audioCtx = null;
  soundEnabled = false;
}
