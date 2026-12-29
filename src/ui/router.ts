import { useSyncExternalStore } from 'react';

/** Rutas en el hash: GitHub Pages no necesita reglas de reescritura y todo funciona sin conexión. */
export interface Route {
  path: string[];
  query: URLSearchParams;
  raw: string;
}
let cache: Route | null = null;
export function current(): Route {
  const raw = location.hash.replace(/^#\/?/, '');
  if (cache?.raw === raw) return cache;
  const [p, q = ''] = raw.split('?');
  cache = { raw, path: p.split('/').filter(Boolean).map(decodeURIComponent), query: new URLSearchParams(q) };
  return cache;
}
const sub = (f: () => void) => {
  window.addEventListener('hashchange', f);
  return () => window.removeEventListener('hashchange', f);
};
export const useRoute = () => useSyncExternalStore(sub, current);
export const go = (href: string) => {
  location.hash = href.replace(/^#/, '');
};
export const replace = (href: string) => {
  history.replaceState(null, '', href);
  window.dispatchEvent(new HashChangeEvent('hashchange'));
};
/** Regresa si hay historial dentro de la app; si no, va al destino indicado. */
export const back = (fallback: string) => (history.length > 1 && document.referrer !== location.href ? history.back() : go(fallback));
