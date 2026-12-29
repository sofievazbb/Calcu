// Pruebas de extremo a extremo sobre la compilación de producción, servida en /Calcu/ como en GitHub Pages.
// Uso: npm run build && npm run e2e [suite…]
import { readdirSync, mkdirSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { chromium, serve } from './lib.mjs';

const dir = new URL('./', import.meta.url);
const all = readdirSync(dir).filter((f) => f.startsWith('s-')).map((f) => f.slice(2, -4));
const want = process.argv.slice(2).length ? process.argv.slice(2) : all;
const shots = process.env.SHOTS;
if (shots) mkdirSync(shots, { recursive: true });
const browser = await chromium.launch();
let bad = 0;
await Promise.all(
  want.map(async (name) => {
    const srv = await serve();
    const t0 = Date.now();
    const log = [];
    try {
      const m = await import(new URL(`s-${name}.mjs`, pathToFileURL(dir.pathname + 'x')).href);
      await m.default({ browser, url: srv.url, srv, note: (x) => log.push(x), shot: async (p, id) => shots && p.screenshot({ path: `${shots}/${name}-${id}.png` }) });
      console.log(`✓ ${name} (${((Date.now() - t0) / 1000).toFixed(0)} s)\n${log.map((l) => '    ' + l).join('\n')}`);
    } catch (e) {
      bad++;
      console.log(`✗ ${name} (${((Date.now() - t0) / 1000).toFixed(0)} s)\n${log.map((l) => '    ' + l).join('\n')}\n  ${e.stack}`);
    } finally {
      await srv.close();
    }
  }),
);
await browser.close();
process.exit(bad ? 1 : 0);
