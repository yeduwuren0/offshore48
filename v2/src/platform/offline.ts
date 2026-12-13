declare const __OFFLINE_SINGLEFILE__: boolean;

export function isSingleFileBuild(): boolean {
  return typeof __OFFLINE_SINGLEFILE__ !== 'undefined' && __OFFLINE_SINGLEFILE__;
}

export function registerOfflineServiceWorker(onReady: () => void): void {
  if (isSingleFileBuild()) {
    onReady();
    return;
  }
  if (typeof navigator === 'undefined' || !('serviceWorker' in navigator)) return;
  if (location.protocol !== 'https:' && location.hostname !== 'localhost' && location.hostname !== '127.0.0.1') return;

  navigator.serviceWorker.addEventListener('message', (event) => {
    if (event.data && event.data.type === 'OFFLINE_READY') onReady();
  });

  const doRegister = () => {
    navigator.serviceWorker
      .register('./sw.js')
      .then((reg) => {
        if (reg.active && navigator.serviceWorker.controller) onReady();
      })
      .catch(() => {
        // SW registration optional when served from restricted origin
      });
  };
  if (document.readyState === 'complete') doRegister();
  else window.addEventListener('load', doRegister, { once: true });
}
