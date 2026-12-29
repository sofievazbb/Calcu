import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { WAIT, answer, readDb, watch } from './lib.mjs';

/** Instalación, uso sin conexión, persistencia, respaldo entre dos dispositivos y borrado. */
export default async function ({ browser, url, srv, note, shot }) {
  const c = await browser.newContext({ viewport: { width: 1100, height: 820 }, colorScheme: 'dark', acceptDownloads: true });
  let p = await c.newPage();
  p.setDefaultTimeout(WAIT);
  let err = watch(p);
  const alien = [];
  c.on('request', (r) => !r.url().startsWith(url) && !r.url().startsWith('blob:') && !r.url().startsWith('data:') && alien.push(r.url()));
  await p.goto(url);
  const man = await p.evaluate(async () => {
    const m = await (await fetch(document.querySelector('link[rel=manifest]').href)).json();
    const base = document.querySelector('link[rel=manifest]').href;
    const icons = await Promise.all(m.icons.map(async (i) => (await fetch(new URL(i.src, base))).status));
    const apple = (await fetch(document.querySelector('link[rel=apple-touch-icon]').href)).status;
    return { m, icons, apple };
  });
  assert.equal(man.m.display, 'standalone');
  assert.deepEqual(man.icons, [200, 200, 200]);
  assert.equal(man.apple, 200);
  await p.evaluate(() => navigator.serviceWorker.ready);
  await p.waitForFunction(async () => (await caches.keys()).length > 0);
  await p.waitForTimeout(600);

  // Sin servidor y sin red: se cierra la pestaña y se vuelve a abrir.
  await srv.close();
  await assert.rejects(fetch(url), 'el servidor está apagado');
  // En WebKit, setOffline() rompe la navegación aunque haya service worker («internal error»): ahí basta el servidor apagado.
  if (browser.browserType().name() !== 'webkit') await c.setOffline(true);
  await p.close();
  p = await c.newPage();
  p.setDefaultTimeout(WAIT);
  err = watch(p);
  await p.goto(url);
  await p.waitForSelector('[data-rank]');
  assert.ok(await p.evaluate(async () => (await document.fonts.load('700 20px "Archivo Variable"', 'Numa')).every((f) => f.status === 'loaded') && [...document.fonts].some((f) => f.status === 'loaded')), 'la tipografía funciona sin conexión');
  await p.goto(url + '#/sesion?mode=mixto&n=20');
  for (let i = 0; i < 20; i++) {
    if (await p.locator('[data-next]').count()) await p.locator('[data-next]').click();
    await answer(p, { wrong: i === 3 });
    if (i === 3) await shot(p, 'metodo');
    await p.waitForTimeout(15);
  }
  for (let i = 0; i < 6 && !(await p.locator('[data-summary]').count()); i++) {
    if (await p.locator('[data-next]').count()) await p.locator('[data-next]').click();
    else await answer(p);
    await p.waitForTimeout(30);
  }
  await p.waitForSelector('[data-summary]');
  // También un duelo completo sin conexión.
  await p.goto(url + '#/duelo?bot=intermedio&tipo=carrera10');
  await p.waitForSelector('.pad');
  for (let i = 0; i < 10; i++) {
    await answer(p);
    await p.waitForTimeout(15);
  }
  await p.waitForSelector('[data-duel]');
  note('sin conexión: sesión mixta y duelo completos');

  // Persistencia tras cerrar y reabrir.
  const before = await readDb(p);
  await p.goto(url + '#/');
  const xp = await p.locator('[data-xp]').getAttribute('data-xp');
  await shot(p, 'inicio-oscuro');
  await p.close();
  p = await c.newPage();
  p.setDefaultTimeout(WAIT);
  err = watch(p);
  await p.goto(url);
  await p.waitForSelector('[data-xp]');
  assert.equal(await p.locator('[data-xp]').getAttribute('data-xp'), xp);
  assert.ok(Number(xp) > 0);
  assert.equal((await readDb(p)).attempts.length, before.attempts.length);

  // Respaldo: exportar y llevar a otro «dispositivo».
  await p.goto(url + '#/ajustes');
  await shot(p, 'ajustes');
  const [dl] = await Promise.all([p.waitForEvent('download'), p.getByRole('button', { name: 'Exportar' }).click()]);
  assert.match(dl.suggestedFilename(), /^numa-respaldo-\d{4}-\d\d-\d\d\.json$/);
  const text = await readFile(await dl.path(), 'utf8');
  assert.equal(JSON.parse(text).attempts.length, before.attempts.length);

  const { serve } = await import('./lib.mjs');
  const s2 = await serve();
  const c2 = await browser.newContext({ serviceWorkers: 'block' });
  const q = await c2.newPage();
  q.setDefaultTimeout(WAIT);
  const err2 = watch(q);
  await q.goto(s2.url + '#/sesion?mode=libre&cats=suma&lvl=3');
  for (let i = 0; i < 3; i++) await answer(q);
  await q.getByRole('button', { name: 'Terminar sesión' }).click();
  await q.waitForSelector('[data-summary]');
  await q.goto(s2.url + '#/ajustes');
  const put = async (t) => q.locator('[data-import]').setInputFiles({ name: 'r.json', mimeType: 'application/json', buffer: Buffer.from(t) });
  await put('{"hola":1}');
  await q.getByText('Este archivo no es un respaldo de Numa.').waitFor();
  await put(text);
  await q.getByRole('button', { name: 'Fusionar con mi progreso' }).click();
  await q.getByText('Respaldo importado').waitFor();
  assert.equal((await readDb(q)).attempts.length, before.attempts.length + 3, 'fusionar suma ambos historiales');
  await put(text);
  await q.getByRole('button', { name: 'Fusionar con mi progreso' }).click();
  await q.waitForFunction(() => !document.querySelector('dialog[open]'));
  assert.equal((await readDb(q)).attempts.length, before.attempts.length + 3, 'importar dos veces no duplica');
  await put(text);
  await q.getByRole('button', { name: 'Reemplazar mi progreso' }).click();
  await q.waitForFunction(() => !document.querySelector('dialog[open]'));
  assert.equal((await readDb(q)).attempts.length, before.attempts.length);
  await q.goto(s2.url + '#/');
  assert.equal(await q.locator('[data-xp]').getAttribute('data-xp'), xp, 'mismo XP en el segundo dispositivo');
  note(`respaldo de ${before.attempts.length} respuestas exportado, fusionado y reemplazado`);

  // Tema, teclado y borrado total.
  await q.goto(s2.url + '#/ajustes');
  await q.getByRole('radio', { name: 'Oscuro' }).click();
  assert.equal(await q.evaluate(() => document.documentElement.dataset.theme), 'dark');
  await q.getByRole('radio', { name: '7-8-9 arriba' }).click();
  await q.goto(s2.url + '#/sesion?mode=libre&cats=suma');
  await q.waitForSelector('.pad');
  assert.equal(await q.locator('.pad button').first().innerText(), '7');
  await q.goto(s2.url + '#/ajustes');
  await q.getByRole('button', { name: 'Borrar todo mi progreso' }).click();
  await q.locator('dialog[open]').getByRole('button', { name: 'Borrar todo' }).click();
  await q.getByText('Progreso borrado').waitFor();
  assert.equal((await readDb(q)).attempts.length, 0);
  await s2.close();

  assert.deepEqual(alien, [], 'ninguna petición sale del sitio');
  assert.deepEqual(err.filter((x) => !/Failed to load resource|sw\.js|ERR_/.test(x)), []);
  assert.deepEqual(err2, []);
  await c.close();
  await c2.close();
}
