const BASE = import.meta.env.BASE_URL;

/** Register the service worker that saves the app for offline use. Live builds only (not `npm run dev`). */
export function registerOffline() {
  if (!import.meta.env.PROD || !('serviceWorker' in navigator)) return;
  window.addEventListener('load', () => {
    navigator.serviceWorker.register(BASE + 'sw.js', { scope: BASE, updateViaCache: 'none' }).catch((e) => console.warn('Wayfarer: offline copy unavailable', e));
  });
}

export type OfflineState = 'ready' | 'installing' | 'none' | 'unsupported' | 'dev';

export async function offlineState(): Promise<OfflineState> {
  if (!import.meta.env.PROD) return 'dev';
  if (!('serviceWorker' in navigator) || typeof caches === 'undefined') return 'unsupported';
  const reg = await navigator.serviceWorker.getRegistration(BASE);
  if (!reg) return 'none';
  if (reg.installing || reg.waiting) return 'installing';
  const saved = (await caches.keys()).some((k) => k.startsWith('wayfarer-'));
  return reg.active && saved ? 'ready' : 'none';
}

export const offlineText: Record<OfflineState, string> = {
  ready: 'Offline copy: ready. Wayfarer opens on this device without a connection.',
  installing: 'Offline copy: saving it now. Stay online for a moment.',
  none: 'Offline copy: not saved yet. Open Wayfarer once while online and it saves itself.',
  unsupported: "Offline copy: this browser can't save the app for offline use.",
  dev: 'Offline copy: off in the development server.',
};

/** Forget the saved app files (never your data), then reload to fetch and save them fresh. */
export async function resetOfflineCopy() {
  const regs = await navigator.serviceWorker?.getRegistrations?.();
  await Promise.all((regs || []).map((r) => r.unregister()));
  for (const k of await caches.keys()) if (k.startsWith('wayfarer-')) await caches.delete(k);
  location.reload();
}
