import './styles/app.css';
import './styles/polish.css';
import { render } from 'preact';
import { hydrateFromUrl, launched } from './application/state';
import { LaunchCard } from './ui/LaunchCard';

function showFatal(msg: string) {
  if ((window as unknown as Record<string, unknown>).__OFFSHORE_READY) return;
  document.querySelector<HTMLDialogElement>('#launch[open]')?.close();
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
  const root = document.getElementById('root')!;
  const initial = hydrateFromUrl();
  let startCruise: (() => void) | undefined;
  let pendingSail = false;
  // Keep the same dialog mounted while the WebGL bundle loads. An early
  // boarding click is consumed exactly once, when the controller is ready.
  const cover = () => <LaunchCard onSail={() => {
    if (startCruise) startCruise();
    else {
      pendingSail = true;
      launched.value = true;
    }
  }} />;
  if (!launched.value) {
    render(<>{cover()}{null}</>, root);
    await new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));
  }
  const { App } = await import('./ui/App');
  render(<>{cover()}<App boot={initial} onReady={(start) => {
    startCruise = start;
    if (pendingSail) start();
  }} /></>, root);
}

boot().catch((err) => showFatal(String(err)));