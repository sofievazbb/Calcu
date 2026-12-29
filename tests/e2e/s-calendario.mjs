import assert from 'node:assert/strict';
import { WAIT, answer, readDb, ready, watch } from './lib.mjs';

/** Cambio de fecha: racha, retos, plan, repasos y exámenes de progreso, con reloj simulado. */
export default async function ({ browser, url, note, shot }) {
  const c = await browser.newContext({ viewport: { width: 1280, height: 900 }, serviceWorkers: 'block', timezoneId: 'America/Mexico_City' });
  const p = await c.newPage();
  p.setDefaultTimeout(WAIT);
  const err = watch(p);
  // 23:40 en Ciudad de México: en UTC ya es el día siguiente.
  await p.clock.install({ time: new Date('2027-03-10T23:40:00-06:00') });
  p.fast = true;
  const train = async (n, { wrong = 0, q = 'mode=libre&cats=suma&lvl=3' } = {}) => {
    await p.goto(url + '#/');
    await p.goto(`${url}#/sesion?${q}`);
    for (let i = 0; i < n; i++) {
      if (await p.locator('[data-next]').count()) await p.locator('[data-next]').click();
      await answer(p, { wrong: i < wrong });
      await p.waitForTimeout(12);
    }
    if (await p.locator('[data-next]').count()) await p.locator('[data-next]').click();
    if (!(await p.locator('[data-summary]').count())) await p.getByRole('button', { name: 'Terminar sesión' }).click();
    await p.waitForSelector('[data-summary]');
  };
  const streak = async () => {
    await p.goto(url + '#/');
    return Number(await p.locator('[data-streak]').getAttribute('data-streak'));
  };
  const missions = async () => {
    await p.goto(url + '#/retos');
    return p.locator('[data-mission] strong').allInnerTexts();
  };
  const next = async (h) => {
    await p.clock.fastForward(h * 3600000);
    await p.reload();
    await p.waitForSelector('main');
  };

  await p.goto(url);
  assert.equal(await streak(), 0);
  await train(9);
  assert.equal(await streak(), 0, 'nueve aciertos no bastan');
  await train(4, { wrong: 2 });
  assert.equal(await streak(), 1);
  const m1 = await missions();

  // La app queda abierta y pasa la medianoche: la fecha cambia sola, sin recargar.
  await p.goto(url + '#/');
  await p.clock.runFor(25 * 60000);
  assert.equal(await p.locator('[data-streak]').getAttribute('data-streak'), '1', 'la racha sigue viva hoy');
  assert.equal(await p.locator('.week li[data-today=true]').count(), 1);
  const m2 = await missions();
  assert.notDeepEqual(m1.slice(0, 3), m2.slice(0, 3), 'los retos del día cambian a medianoche');
  await p.reload();
  assert.deepEqual(await missions(), m2, 'recargar no cambia los retos');
  await train(10);
  assert.equal(await streak(), 2);
  await next(24);
  assert.equal(await streak(), 2, 'todavía no entrena hoy, pero no se pierde');
  await train(10);
  assert.equal(await streak(), 3);

  // Los dos errores del primer día ya toca repasarlos.
  await p.goto(url + '#/entrenar');
  assert.match(await p.locator('main').innerText(), /2 hoy/);
  await train(2, { q: 'mode=repaso' });
  await p.goto(url + '#/entrenar');
  assert.match(await p.locator('main').innerText(), /Nada pendiente hoy/);

  // Diagnóstico y, siete días después, examen de progreso equivalente.
  await p.goto(url + '#/diagnostico');
  await p.getByRole('button', { name: 'Comenzar' }).click();
  for (let i = 0; i < 48; i++) {
    await ready(p);
    await answer(p, { wrong: i % 3 === 0 });
    await p.waitForFunction((n) => document.querySelector('[data-diag-result]') || document.querySelector('.play .top .num')?.textContent.startsWith(n + '/'), i + 2);
  }
  await p.goto(url + '#/');
  const plan1 = await p.locator('[data-task]').allInnerTexts();
  await next(48);
  assert.equal(await streak(), 0, 'dos días sin entrenar reinician la racha');
  assert.match(await p.locator('.hero').innerText(), /Mejor: 3/);
  assert.notDeepEqual(await p.locator('[data-task]').allInnerTexts(), plan1, 'el plan avanza con los días');
  await next(24 * 5);
  await p.goto(url + '#/examenes');
  assert.match(await p.locator('main').innerText(), /Ya te toca/);
  await p.getByRole('link', { name: /Semanal/ }).click();
  await p.getByRole('button', { name: 'Comenzar examen' }).click();
  for (let i = 0; i < 12; i++) {
    await ready(p);
    await answer(p);
    await p.waitForFunction((n) => document.querySelector('[data-report]') || [...document.querySelectorAll('.play .top .num')].some((x) => x.textContent.startsWith(n + '/')), i + 2);
  }
  await p.waitForSelector('[data-report]');
  assert.match(await p.locator('main').innerText(), /Contra tu diagnóstico/);
  await shot(p, 'progreso');
  const db = await readDb(p);
  const d = db.events.find((e) => e.type === 'diagnostico').report;
  const r = db.events.find((e) => e.type === 'examen').report;
  const old = new Set(d.items.map((x) => x.key));
  assert.ok(r.items.every((x) => !old.has(x.key)), 'ninguna pregunta se repite');
  for (const x of r.items) assert.ok(d.items.some((y) => y.cat === x.cat && y.lvl === x.lvl), 'misma categoría y nivel que en el diagnóstico');
  note(`examen de progreso: ${r.ok}/${r.n} con preguntas nuevas del mismo nivel`);

  // Varias semanas de historial para ver las gráficas.
  for (const [cats, wrong] of [['multiplicacion', 6], ['multiplicacion', 3], ['porcentaje', 5], ['multiplicacion', 0]]) {
    await next(24 * 3);
    await train(18, { wrong, q: `mode=libre&cats=${cats}&lvl=4` });
  }
  await p.goto(url + '#/progreso');
  await p.waitForSelector('.chart svg');
  await p.locator('.chart svg').first().hover();
  await p.waitForSelector('.tip');
  await shot(p, 'graficas');
  await p.getByRole('radio', { name: 'Semanal' }).click();
  await p.locator('select').selectOption('multiplicacion');
  await p.waitForSelector('.chart svg');
  await shot(p, 'graficas-semana');
  await p.goto(url + '#/progreso/logros');
  await shot(p, 'logros');
  await p.goto(url + '#/progreso/historial');
  await p.waitForSelector('.list');
  assert.deepEqual(err, []);
  await c.close();
}
