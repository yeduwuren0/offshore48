import type { Lang } from '../core/types';
import { tx } from '../i18n/dict';

let cachedVoices: SpeechSynthesisVoice[] = [];
let speakingKey = '';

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

export function pickSpeechVoice(targetLang: 'zh-CN' | 'en-US'): { ok: boolean; reason?: string; voice: SpeechSynthesisVoice | null } {
  if (typeof window === 'undefined' || !window.speechSynthesis || typeof SpeechSynthesisUtterance === 'undefined') {
    return { ok: false, reason: 'unsupported', voice: null };
  }
  const voices = refreshVoices();
  if (!voices.length) return { ok: true, voice: null };
  const target = targetLang.toLowerCase();
  const prefix = target.split('-')[0];
  const norm = (v: SpeechSynthesisVoice) => String(v.lang || '').toLowerCase().replace('_', '-');
  const exact = voices.find((v) => norm(v) === target);
  if (exact) return { ok: true, voice: exact };
  const match = voices.find((v) => norm(v).startsWith(prefix));
  if (match) return { ok: true, voice: match };
  return { ok: false, reason: 'no-voice', voice: null };
}

export function stopSpeech(): void {
  speakingKey = '';
  try {
    if (typeof window !== 'undefined' && window.speechSynthesis?.speaking) {
      window.speechSynthesis.cancel();
    }
  } catch {
    // ignore
  }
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
  try {
    const u = new SpeechSynthesisUtterance(text.slice(0, 260));
    u.lang = targetLang;
    if (picked.voice) u.voice = picked.voice;
    u.rate = targetLang === 'zh-CN' ? 0.94 : 1.02;
    speakingKey = key;
    u.onend = u.onerror = () => {
      speakingKey = '';
    };
    window.speechSynthesis.speak(u);
  } catch {
    speakingKey = '';
  }
}
