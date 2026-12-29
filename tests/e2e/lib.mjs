import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { extname, join, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';
const pw = createRequire(import.meta.url)('playwright');
export const { chromium, devices } = pw;
/** NAVEGADOR=webkit ejecuta las pruebas en el motor de Safari, el que usa el iPhone. */
export const engine = pw[process.env.NAVEGADOR ?? 'chromium'];
/** Espera máxima por acción; los servidores de integración son más lentos que una computadora normal. */
export const WAIT = process.env.CI ? 30000 : 10000;

const DIST = fileURLToPath(new URL('../../dist/', import.meta.url));
const TYPE = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png', '.woff2': 'font/woff2', '.webmanifest': 'application/manifest+json' };
/** Servidor estático que imita GitHub Pages: la app vive en /Calcu/ y lo desconocido responde 404. */
export function serve(base = '/Calcu/') {
  const hits = [];
  const s = createServer(async (q, r) => {
    const path = decodeURIComponent(new URL(q.url, 'http://x').pathname);
    hits.push(path);
    if (!path.startsWith(base)) return r.writeHead(404).end();
    const f = normalize(join(DIST, path.slice(base.length) || 'index.html'));
    if (!f.startsWith(normalize(DIST))) return r.writeHead(403).end();
    try {
      const b = await readFile(f);
      r.writeHead(200, { 'content-type': TYPE[extname(f)] ?? 'application/octet-stream', 'cache-control': 'max-age=600' }).end(b);
    } catch {
      r.writeHead(404).end();
    }
  });
  return new Promise((ok) => s.listen(0, '127.0.0.1', () => ok({ url: `http://127.0.0.1:${s.address().port}${base}`, hits, close: () => new Promise((done) => { s.closeAllConnections(); s.close(done); }) })));
}

/** Ejercicio que la pantalla está mostrando, leído de las propiedades de React (sin ganchos de prueba en la app). */
export const current = (page) =>
  page.evaluate(() => {
    const el = document.querySelector('.stage');
    if (!el) return null;
    let f = el[Object.keys(el).find((k) => k.startsWith('__reactFiber'))];
    while (f) {
      const p = f.memoizedProps;
      if (p?.onAnswer && p?.e?.ans) return p.e;
      f = f.return;
    }
    return null;
  });
/** Lo que una persona teclearía para responder bien. */
export function right(e) {
  const a = e.ans;
  if (a.k === 'choice') return a.i;
  if (a.k === 'qr') return `${a.q}r${a.r}`;
  if (a.k === 'seq') return a.v;
  if (a.k === 'frac') return a.v;
  if (String(a.v).includes('.')) return String(Number(Number(a.v).toFixed(2)));
  const [n, d = '1'] = String(a.v).split('/').map(BigInt).map(String);
  const neg = n.startsWith('-');
  const N = BigInt(n.replace('-', ''));
  const D = BigInt(d);
  const places = a.k === 'approx' ? 2 : (a.dec ?? 8);
  const x = (N * 10n ** BigInt(places) * 2n + D) / (2n * D);
  let s = String(x).padStart(places + 1, '0');
  s = places ? s.slice(0, -places) + '.' + s.slice(-places) : s;
  s = s.replace(/\.?0+$/, (m) => (m.startsWith('.') ? '' : s.includes('.') ? '' : m));
  return (neg ? '-' : '') + s;
}
export async function ready(page, timeout = 30000) {
  // Con reloj simulado, las secuencias de memoria se adelantan en vez de esperarse.
  if (page.fast) while (await page.locator('[data-flash]').count()) await page.clock.runFor(700);
  await page.waitForFunction(() => document.querySelector('.pad, .opts, [data-summary], [data-next], [data-report], [data-duel], [data-diag-result]'), null, { timeout });
}
/** Responde la pregunta actual con el teclado en pantalla (tap) o con el físico. */
export async function answer(page, { wrong = false, tap = false } = {}) {
  await page.waitForSelector('.pad, .opts');
  const e = await current(page);
  let v = right(e);
  if (e.ans.k === 'choice') {
    const i = wrong ? (v + 1) % e.ans.options.length : v;
    await page.locator('.opts button').nth(i).click();
    return e;
  }
  if (wrong) v = e.ans.k === 'qr' ? '1r1' : '987654';
  if (tap) {
    for (const c of v) {
      const name = { '.': 'Punto decimal', '/': 'Diagonal de fracción', '-': 'Cambiar signo', r: 'Residuo' }[c];
      await (name ? page.getByRole('button', { name, exact: true }) : page.locator('.pad').getByRole('button', { name: c, exact: true })).click();
    }
    await page.locator('.pad .go').click();
  } else {
    for (const c of v) await page.keyboard.press(c);
    await page.keyboard.press('Enter');
  }
  return e;
}
export function watch(page) {
  const errors = [];
  page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
  page.on('console', (m) => m.type() === 'error' && errors.push('console: ' + m.text()));
  return errors;
}
export const readDb = (page) =>
  page.evaluate(
    () =>
      new Promise((ok, no) => {
        const q = indexedDB.open('numa');
        q.onerror = () => no(q.error);
        q.onsuccess = () => {
          const db = q.result;
          const tx = db.transaction(['attempts', 'events', 'cards', 'days']);
          const out = {};
          for (const s of ['attempts', 'events', 'cards', 'days']) tx.objectStore(s).getAll().onsuccess = (e) => (out[s] = e.target.result);
          tx.oncomplete = () => (db.close(), ok(out));
        };
      }),
  );
