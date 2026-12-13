import 'maplibre-gl/dist/maplibre-gl.css';
import './generated/fonts.css';
import './styles/app.css';
import { render } from 'preact';
import { App } from './ui/App';

function showFatal(msg: string) {
  if ((window as unknown as Record<string, unknown>).__OFFSHORE_READY) return;
  document.getElementById('bootSplash')?.remove();
  const box = document.getElementById('errFallback');
  const sum = document.getElementById('errSummary');
  if (box && sum) {
    sum.textContent = String(msg || 'Unknown initialization error').slice(0, 260);
    box.hidden = false;
    box.style.display = 'flex';
  }
}

window.addEventListener('error', (e) => {
  if (e.target !== window) return;
  if (String(e.message || '').includes('ResizeObserver')) return;
  showFatal(e.message || e.error?.message);
});
window.addEventListener('unhandledrejection', (e) => {
  const r = e.reason as { message?: string } | string | undefined;
  showFatal((typeof r === 'object' && r?.message) || String(r || 'Unhandled promise rejection'));
});

async function boot() {
  // Preload embedded CJK font so MapLibre 5.24 native local-font symbol rendering has crisp Chinese glyphs on frame 1
  if (typeof document !== 'undefined' && document.fonts?.load) {
    try {
      await Promise.race([
        document.fonts.load('400 20px OffshoreSC', '陵水离岸新村黎安分界洲'),
        new Promise((r) => setTimeout(r, 800)),
      ]);
    } catch {
      // continue even if font API rejects
    }
  }
  const root = document.getElementById('root');
  if (root) render(<App />, root);
}

boot();
