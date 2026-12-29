import assert from 'node:assert/strict';
import { WAIT, answer, current, devices, readDb, watch } from './lib.mjs';

/** iPhone: duelo ganado, duelo perdido, liga, contrarreloj, supervivencia, precisión y retos. */
export default async function ({ browser, url, note, shot }) {
  const c = await browser.newContext({ ...devices['iPhone 14'], serviceWorkers: 'block' });
  const p = await c.newPage();
  p.setDefaultTimeout(WAIT);
  const err = watch(p);
  await p.clock.install();
  await p.goto(url + '#/competir');
  await shot(p, 'hub');
  const match = async (bot, tipo, n, { wrong = () => false, think = 1500 } = {}) => {
    await p.goto(`${url}#/duelo?bot=${bot}&tipo=${tipo}`);
    for (let k = 0; k < 3; k++) await p.clock.runFor(800);
    let i = 0;
    for (; i < n; i++) {
      await p.clock.runFor(think);
      if (await p.locator('[data-duel]').count()) break;
      if (i === 4 && bot === 'principiante') await shot(p, 'duelo');
      const e = await answer(p, { wrong: wrong(i) });
      await p.waitForFunction((x) => !document.querySelector('.pad') || document.querySelector('[data-last]')?.textContent !== x, '');
      void e;
    }
    await p.waitForSelector('[data-duel]');
    return p.locator('[data-duel]').getAttribute('data-duel');
  };
  assert.equal(await match('principiante', 'carrera10', 10), 'gana');
  await shot(p, 'victoria');
  let db = await readDb(p);
  const d1 = db.events.find((e) => e.type === 'duelo').duel;
  assert.equal(d1.me.ok, 10);
  assert.equal(d1.foe.n, 10, 'el bot respondió las diez');
  assert.ok(d1.lp > 0);
  assert.equal(await match('maestro', 'precision', 15, { wrong: (i) => i % 2 === 0, think: 200 }), 'pierde');
  await shot(p, 'derrota');
  assert.match(await p.locator('main').innerText(), /Operaciones equivocadas: 8/);
  db = await readDb(p);
  const d2 = db.events.filter((e) => e.type === 'duelo')[1].duel;
  assert.ok(d2.lp < 0);
  note(`duelos: ${d1.me.points}–${d1.foe.points} y ${d2.me.points}–${d2.foe.points}`);

  // Contrarreloj de un minuto, dos veces: la segunda supera el récord.
  const run = async (n) => {
    await p.goto(url + '#/entrenar/contrarreloj');
    await p.getByRole('link', { name: 'Comenzar' }).tap();
    await p.getByRole('button', { name: 'Comenzar' }).tap();
    for (let i = 0; i < n; i++) {
      await p.clock.runFor(700);
      await answer(p);
    }
    await p.clock.runFor(61000);
    await p.waitForSelector('[data-summary]');
    return p.locator('h1').innerText();
  };
  assert.match(await run(5), /Se acabó el tiempo/);
  assert.match(await run(9), /Nuevo récord/);
  await shot(p, 'record');

  // Supervivencia: tres errores terminan la partida; el tiempo agotado también cuesta una vida.
  await p.goto(url + '#/sesion?mode=supervivencia');
  await p.getByRole('button', { name: 'Comenzar' }).tap();
  await answer(p);
  await answer(p, { wrong: true });
  await p.waitForSelector('[aria-label="2 vidas"]');
  await p.clock.runFor(60000);
  await p.waitForSelector('[aria-label="1 vida"], [data-summary]');
  if (!(await p.locator('[data-summary]').count())) await answer(p, { wrong: true });
  await p.waitForSelector('[data-summary]');
  assert.match(await p.locator('h1').innerText(), /Fin de la partida/);

  // Precisión: un error muestra el método y obliga a corregir con otro ejercicio.
  await p.goto(url + '#/sesion?mode=precision&n=3&cats=suma');
  await answer(p, { wrong: true });
  await p.waitForSelector('.sheet.no');
  await shot(p, 'metodo');
  await p.locator('[data-next]').tap();
  await p.getByText('Corrección').waitFor();
  for (let i = 0; i < 3; i++) await answer(p);
  await p.waitForSelector('[data-summary]');
  assert.match(await p.locator('main').innerText(), /2 de 3/);

  // Reto del día con sesión propia.
  await p.goto(url + '#/retos');
  assert.ok((await p.locator('[data-mission]').count()) >= 8);
  await shot(p, 'retos');
  const reto = p.locator('[data-mission=open] a[href*="mode=reto"]').first();
  if (await reto.count()) {
    await reto.tap();
    await p.getByRole('button', { name: 'Comenzar' }).tap();
    for (let i = 0; i < 40 && !(await p.locator('[data-summary]').count()); i++) {
      if (!(await current(p))) break;
      await answer(p);
    }
    await p.waitForSelector('[data-summary]');
    assert.match(await p.locator('h1').innerText(), /Reto superado/);
    db = await readDb(p);
    assert.ok(db.events.some((e) => e.type === 'mision'), 'el reto se cobra');
    note('reto diario superado y cobrado');
  }
  assert.deepEqual(err, []);
  await c.close();
}
