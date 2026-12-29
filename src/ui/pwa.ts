import { useSyncExternalStore } from 'react';
import { toast } from '../store/store';

/** Evento no estándar de Chrome y Edge para ofrecer la instalación. */
interface InstallEvent extends Event {
  prompt(): Promise<void>;
}
let deferred: InstallEvent | null = null;
let offline = false;
const subs = new Set<() => void>();
const ping = () => subs.forEach((f) => f());
const sub = (f: () => void) => {
  subs.add(f);
  return () => void subs.delete(f);
};

export const standalone = () => matchMedia('(display-mode: standalone)').matches || (navigator as { standalone?: boolean }).standalone === true;
export const isIOS = () => /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);

export function initPwa() {
  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    deferred = e as InstallEvent;
    ping();
  });
  window.addEventListener('appinstalled', () => {
    deferred = null;
    ping();
  });
  if (!import.meta.env.PROD || !('serviceWorker' in navigator)) return;
  void import('workbox-window').then(({ Workbox }) => {
    const wb = new Workbox('./sw.js', { scope: './' });
    wb.addEventListener('waiting', () =>
      toast({ kind: 'aviso', title: 'Hay una versión nueva', body: 'Se aplica al reiniciar. Tus datos no cambian.', action: { label: 'Actualizar', run: () => {
        wb.addEventListener('controlling', () => location.reload());
        wb.messageSkipWaiting();
      } } }, 0),
    );
    wb.addEventListener('activated', (e) => {
      if (!e.isUpdate) toast({ kind: 'aviso', title: 'Lista para usarse sin conexión' });
      offline = true;
      ping();
    });
    void wb.register().catch((e: unknown) => console.warn('Sin modo offline', e));
    if (navigator.serviceWorker.controller) offline = true;
    // La app instalada puede quedar abierta días: busca versiones nuevas al volver a ella.
    let last = Date.now();
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible' && navigator.onLine && Date.now() - last > 3600000) {
        last = Date.now();
        void wb.update().catch(() => undefined);
      }
    });
  });
}
export const useInstall = () => useSyncExternalStore(sub, () => deferred);
export const useOffline = () => useSyncExternalStore(sub, () => offline);
export async function install() {
  const d = deferred;
  deferred = null;
  await d?.prompt();
  ping();
}
