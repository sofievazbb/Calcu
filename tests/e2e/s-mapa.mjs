import assert from 'node:assert/strict';
import { WAIT, answer, readDb, ready, watch } from './lib.mjs';

/** Avance por dominio: cuatro evaluaciones de unidad (una sobre el ábaco) y examen de ascenso. */
export default async function ({ browser, url, note, shot }) {
  const c = await browser.newContext({ viewport: { width: 1280, height: 860 }, serviceWorkers: 'block' });
  const p = await c.newPage();
  p.setDefaultTimeout(WAIT);
  const err = watch(p);
  await p.clock.install();
  p.fast = true;
  const unit = async (id, wrong = () => false) => {
    await p.goto(`${url}#/sesion?mode=unidad&unit=${id}`);
    await p.getByRole('button', { name: /Comenzar|Intentar de nuevo/ }).click();
    for (let i = 0; i < 12; i++) {
      await ready(p);
      await answer(p, { wrong: wrong(i) });
      await p.waitForFunction((n) => document.querySelector('[data-summary]') || document.querySelector('.play .top .num')?.textContent.startsWith(n + '/'), i + 2);
    }
    await p.waitForSelector('[data-summary]');
    return p.locator('h1').innerText();
  };
  await p.goto(url + '#/examen/ascenso_1');
  assert.match(await p.locator('main').innerText(), /se habilita al aprobar/, 'el ascenso empieza cerrado');
  assert.match(await unit('u1-1', (i) => i < 4), /Todavía no/, 'con 8 de 12 no se aprueba');
  await p.goto(url + '#/aprender');
  assert.equal(await p.locator('.tag.ok').count(), 0);
  assert.match(await unit('u1-1'), /Unidad aprobada/);
  assert.match(await unit('u1-2'), /Unidad aprobada/);
  await p.goto(url + '#/aprender');
  assert.equal(await p.locator('section[aria-label="Pensar en bloques"] .locked').count(), 0, 'aprobar la unidad libera sus lecciones');
  await shot(p, 'mapa');

  await p.goto(url + '#/soroban/unidad/u1-3');
  await p.getByRole('button', { name: 'Comenzar' }).click();
  for (let k = 0; k < 10; k++) {
    await p.waitForFunction((n) => document.querySelector('.play .top .num')?.textContent === n + '/10', k + 1);
    const goal = await p.locator('[data-target]').getAttribute('data-target');
    // Con teclado: cada varilla es un control ajustable con las flechas.
    for (let i = 0; i < goal.length; i++) {
      const rod = p.locator(`[data-rod="${goal.length - 1 - i}"]`);
      const now = Number(await rod.getAttribute('aria-valuenow'));
      const d = Number(goal[i]) - now;
      if (d) await rod.focus();
      for (let j = 0; j < Math.abs(d); j++) await p.keyboard.press(d > 0 ? 'ArrowUp' : 'ArrowDown');
    }
    if (k === 2) await shot(p, 'soroban');
    await p.locator('[data-check]').click();
    await p.locator('[data-next]').click();
  }
  await p.waitForSelector('[data-summary]');
  assert.match(await p.locator('h1').innerText(), /Unidad aprobada/);
  assert.match(await unit('u1-4'), /Unidad aprobada/);

  await p.goto(url + '#/aprender');
  await p.getByRole('link', { name: 'Presentar examen' }).click();
  await p.getByRole('button', { name: 'Comenzar examen' }).click();
  for (let i = 0; i < 20; i++) {
    await ready(p);
    await answer(p);
    await p.waitForTimeout(12);
  }
  if (await p.locator('dialog[open]').count()) await p.locator('dialog[open]').getByRole('button', { name: 'Entregar', exact: true }).click();
  await p.waitForSelector('[data-report]');
  assert.match(await p.locator('h1').innerText(), /Ahora eres Aprendiz numérico/);
  await shot(p, 'ascenso');
  await p.goto(url + '#/');
  assert.equal(await p.locator('[data-rank]').innerText(), 'Aprendiz numérico');
  const db = await readDb(p);
  note('hitos: ' + db.events.filter((e) => e.type === 'nodo').map((e) => `${e.node}${e.pass ? '' : ' ✗'}`).join(', '));

  // Las unidades de Maestro generan ejercicios de sus categorías.
  await p.goto(url + '#/sesion?mode=unidad&unit=u6-1');
  await p.getByRole('button', { name: 'Comenzar' }).click();
  for (let i = 0; i < 5; i++) await answer(p);
  await p.goto(url + '#/sesion?mode=reto&tech=m-fin&cats=finanzas&lvl=9&n=12&maxErr=2&title=Finanzas+maestras');
  await p.getByRole('button', { name: 'Comenzar' }).click();
  for (let i = 0; i < 12; i++) {
    await answer(p);
    await p.waitForTimeout(12);
  }
  await p.waitForSelector('[data-summary]');
  assert.match(await p.locator('h1').innerText(), /Reto superado/);
  await p.goto(url + '#/entrenar/financiero');
  await p.getByRole('link', { name: 'Comenzar' }).click();
  // Ocho ejercicios; el fallado vuelve tres turnos después sin contar en la nota.
  let n = 0;
  for (; n < 12 && !(await p.locator('[data-summary]').count()); n++) {
    await answer(p, { wrong: n === 2 });
    if (n === 2) {
      await p.locator('[data-next]').waitFor();
      assert.match(await p.locator('.play .top').innerText(), /3\/8/, 'el contador no se adelanta mientras lees la solución');
      await shot(p, 'financiero');
      await p.locator('[data-next]').click();
    }
    await p.waitForTimeout(12);
  }
  assert.equal(n, 9);
  assert.match(await p.locator('main').innerText(), /7 de 8/);
  // Teléfono acostado: ejercicio y teclado completos, sin encimarse.
  await p.setViewportSize({ width: 844, height: 390 });
  await p.goto(url + '#/sesion?mode=libre&cats=multiplicacion&lvl=6');
  await p.waitForSelector('.pad');
  const [q, k] = [await p.locator('.given').boundingBox(), await p.locator('.pad').boundingBox()];
  assert.ok(q.y > 50 && q.y + q.height <= 390 && k.y >= 0 && k.y + k.height <= 390 && q.x + q.width <= k.x, 'horizontal sin cortes');
  await p.goto(url + '#/soroban/soro-valor/visual');
  await p.waitForSelector('.soro');
  assert.ok(await p.evaluate(() => { const s = document.querySelector('.stage'); return s.scrollHeight <= s.clientHeight + 1; }), 'el ábaco cabe completo acostado');
  assert.deepEqual(err, []);
  await c.close();
}
