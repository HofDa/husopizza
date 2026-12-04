import { registerSW } from 'virtual:pwa-register';

type Listener = () => void;

let updateAvailable = false;
let applyUpdateFn: ((reloadPage?: boolean) => Promise<void>) | null = null;
const listeners = new Set<Listener>();

const UPDATE_CHECK_INTERVAL_MS = 60 * 60 * 1000;
const MIN_CHECK_GAP_MS = 10 * 60 * 1000;

/**
 * Registers the service worker in "prompt" mode: a new version is downloaded in the
 * background, but only activated when the user taps "Aktualisieren". This way a running
 * Backplan is never interrupted by a surprise reload.
 */
export function initPwa(): void {
  applyUpdateFn = registerSW({
    immediate: true,
    onNeedRefresh() {
      updateAvailable = true;
      listeners.forEach((l) => l());
    },
    onRegisteredSW(_swUrl, registration) {
      if (!registration) return;
      let lastCheck = Date.now();
      const check = () => {
        if (!navigator.onLine || Date.now() - lastCheck < MIN_CHECK_GAP_MS) return;
        lastCheck = Date.now();
        registration.update().catch(() => {});
      };
      // Installed PWAs can stay open for days – look for updates regularly and on resume
      window.setInterval(check, UPDATE_CHECK_INTERVAL_MS);
      document.addEventListener('visibilitychange', () => {
        if (document.visibilityState === 'visible') check();
      });
    },
  });
}

export function onUpdateAvailable(listener: Listener): () => void {
  listeners.add(listener);
  if (updateAvailable) listener();
  return () => {
    listeners.delete(listener);
  };
}

export function applyUpdate(): void {
  if (applyUpdateFn) void applyUpdateFn(true);
  else window.location.reload();
}

export function isIos(): boolean {
  const ua = navigator.userAgent;
  // iPadOS reports itself as Mac – detect it via touch support
  return /iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1);
}

export function isStandalone(): boolean {
  return (
    window.matchMedia?.('(display-mode: standalone)').matches ||
    (navigator as Navigator & { standalone?: boolean }).standalone === true
  );
}
