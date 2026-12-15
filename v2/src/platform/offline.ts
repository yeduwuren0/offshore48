export function registerOfflineServiceWorker(onReady: () => void): void {
  if (typeof navigator === 'undefined' || !('serviceWorker' in navigator)) return;
  if (location.protocol !== 'https:' && location.hostname !== 'localhost' && location.hostname !== '127.0.0.1') return;

  navigator.serviceWorker.addEventListener('message', (event) => {
    if (event.data && event.data.type === 'OFFLINE_READY') onReady();
  });

  const resume = () => navigator.serviceWorker.controller?.postMessage({ type: 'WARM_MEDIA' });
  // Warm optional media in a separate message so slow downloads cannot
  // hold the worker in "activating" and block a reload of the app shell.
  navigator.serviceWorker.addEventListener('controllerchange', resume);
  window.addEventListener('online', resume);
  const doRegister = () => {
    navigator.serviceWorker
      .register('./sw.js')
      .then((reg) => {
        if (reg.active) resume();
      })
      .catch(() => {
        // SW registration optional when served from restricted origin
      });
  };
  if (document.readyState === 'complete') doRegister();
  else window.addEventListener('load', doRegister, { once: true });
}
