import { signal } from '@preact/signals';
import type { Lang } from '../core/types';
import { tx } from '../i18n/dict';

let cachedVoices: SpeechSynthesisVoice[] = [];
let speakingKey = '';
let speakSessionId = 0;
let pauseTimer: number | null = null;

/** Reactive signal exposing which key is currently being narrated (for live waveform UI). */
export const activeSpeechKey = signal<string | null>(null);

function refreshVoices(): SpeechSynthesisVoice[] {
  try {
    if (typeof window !== 'undefined' && window.speechSynthesis?.getVoices) {
      cachedVoices = window.speechSynthesis.getVoices() || [];
    }
  } catch {
    cachedVoices = [];
  }
  return cachedVoices;
}

if (typeof window !== 'undefined' && window.speechSynthesis) {
  refreshVoices();
  window.speechSynthesis.addEventListener?.('voiceschanged', refreshVoices);
}

/**
 * Score available system/browser voices so warm Neural / Natural voices
 * (e.g., Microsoft Xiaoxiao Online Natural, Yunxi, Aria, Jenny, Tingting, Samantha)
 * are always preferred over legacy robotic SAPI5 voices (Huihui, Kangkang, David).
 */
function scoreVoice(v: SpeechSynthesisVoice, targetLang: 'zh-CN' | 'en-US'): number {
  const normLang = String(v.lang || '').toLowerCase().replace('_', '-');
  const name = String(v.name || '').toLowerCase();
  const prefix = targetLang.split('-')[0].toLowerCase();

  if (!normLang.startsWith(prefix)) return -1;

  let score = normLang === targetLang.toLowerCase() ? 40 : 20;

  // Strongly prefer modern Neural / Natural / Online cloud voices
  if (/natural|neural|online/.test(name)) score += 90;
  if (/enhanced|premium|siri/.test(name)) score += 60;
  if (/google/.test(name)) score += 48;

  if (prefix === 'zh') {
    if (/xiaoxiao|yunxi|xiaoyi|yunjian|xiaochen|xiaohan|xiaomeng/.test(name)) score += 65;
    if (/tingting|meijia|sinji|yu-shu|lili/.test(name)) score += 35;
    // Penalize legacy robotic desktop SAPI5 voices
    if (/huihui|kangkang|yaoyao|desktop/.test(name)) score -= 45;
  } else {
    if (/aria|jenny|guy|emma|ava|andrew|brian|sonia|libby/.test(name)) score += 65;
    if (/samantha|daniel|karen|moira|serena|alex/.test(name)) score += 35;
    if (/david|zira|mark|desktop/.test(name)) score -= 45;
  }

  return score;
}

export function pickSpeechVoice(targetLang: 'zh-CN' | 'en-US'): { ok: boolean; reason?: string; voice: SpeechSynthesisVoice | null } {
  if (typeof window === 'undefined' || !window.speechSynthesis || typeof SpeechSynthesisUtterance === 'undefined') {
    return { ok: false, reason: 'unsupported', voice: null };
  }
  const voices = refreshVoices();
  if (!voices.length) return { ok: true, voice: null };

  let best: SpeechSynthesisVoice | null = null;
  let bestScore = -1;
  for (const v of voices) {
    const s = scoreVoice(v, targetLang);
    if (s > bestScore) {
      bestScore = s;
      best = v;
    }
  }
  if (best) return { ok: true, voice: best };
  return { ok: false, reason: 'no-voice', voice: null };
}

export function stopSpeech(): void {
  speakSessionId++;
  speakingKey = '';
  activeSpeechKey.value = null;
  if (pauseTimer != null) {
    window.clearTimeout(pauseTimer);
    pauseTimer = null;
  }
  try {
    if (typeof window !== 'undefined' && window.speechSynthesis) {
      window.speechSynthesis.cancel();
    }
  } catch {
    // ignore
  }
}

/** Clean punctuation & split long text into natural narrator breath chunks. */
function splitNarratorChunks(raw: string): string[] {
  const cleaned = raw
    .replace(/https?:\/\/\S+/g, '')
    .replace(/[·•|丨★✦⚓📍]+/g, '，')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 360);
  if (!cleaned) return [];
  const parts = cleaned
    .split(/(?<=[。！？；.!?\n])/)
    .map((s) => s.trim())
    .filter((s) => s.length > 1);
  return parts.length ? parts : [cleaned];
}

export function speakText(
  key: string,
  text: string,
  targetLang: 'zh-CN' | 'en-US',
  uiLang: Lang,
  onWarn: (msg: string) => void
): void {
  if (!text) return;
  if (speakingKey === key) {
    stopSpeech();
    return;
  }
  stopSpeech();
  const picked = pickSpeechVoice(targetLang);
  if (!picked.ok) {
    onWarn(
      picked.reason === 'no-voice'
        ? targetLang === 'en-US'
          ? tx(uiLang, ['当前设备未安装英文系统语音包，请直接阅读文字', 'No English system voice installed on this device'])
          : tx(uiLang, ['当前设备未安装中文系统语音包，可直接点击「放大递卡」展示', 'No Chinese voice installed — show the Driver Card directly'])
        : tx(uiLang, ['当前浏览器不支持本地语音合成', 'Local speech synthesis unavailable'])
    );
    return;
  }

  const chunks = splitNarratorChunks(text);
  if (!chunks.length) return;

  const session = ++speakSessionId;
  speakingKey = key;
  activeSpeechKey.value = key;
  const isNeural = Boolean(picked.voice && /natural|neural|online|google/i.test(picked.voice.name));

  const speakNext = (idx: number) => {
    if (session !== speakSessionId) return;
    if (idx >= chunks.length) {
      speakingKey = '';
      activeSpeechKey.value = null;
      return;
    }
    try {
      const u = new SpeechSynthesisUtterance(chunks[idx]);
      u.lang = targetLang;
      if (picked.voice) u.voice = picked.voice;
      // Gentle warm travel-narrator cadence
      u.rate = targetLang === 'zh-CN' ? (isNeural ? 0.98 : 0.93) : isNeural ? 0.97 : 0.94;
      u.pitch = isNeural ? 1.0 : 1.04;
      u.volume = 0.96;
      u.onend = () => {
        if (session !== speakSessionId) return;
        pauseTimer = window.setTimeout(() => {
          pauseTimer = null;
          speakNext(idx + 1);
        }, 210);
      };
      u.onerror = () => {
        if (session !== speakSessionId) return;
        speakingKey = '';
        activeSpeechKey.value = null;
      };
      window.speechSynthesis.speak(u);
    } catch {
      speakingKey = '';
      activeSpeechKey.value = null;
    }
  };

  speakNext(0);
}
