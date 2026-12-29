import assert from 'node:assert/strict';
import { WAIT, answer, ready, readDb, watch } from './lib.mjs';

/** Escritorio: examen general con saltos, reporte, repetición idéntica, comparación, velocidad e historial. */
export default async function ({ browser, url, note, shot }) {
  const c = await browser.newContext({ viewport: { width: 1280, height: 860 }, serviceWorkers: 'block' });
  const p = await c.newPage();
  p.setDefaultTimeout(WAIT);
  const err = watch(p);
  await p.goto(url + '#/examenes');
  await p.getByRole('radio', { name: 'Intermedio' }).click();
  await p.getByRole('link', { name: /Examen general/ }).click();
  await p.getByRole('button', { name: 'Comenzar examen' }).click();
  const at = (n) => p.waitForFunction((k) => document.querySelector('.play .link.num')?.textContent.startsWith(k + '/') || document.querySelector('dialog[open]'), n);
  for (let i = 0; i < 30; i++) {
    await at(i + 1);
    if (i === 4) await p.locator('[data-skip]').click();
    else await answer(p, { wrong: i === 10 || i === 20 });
  }
  // La pregunta saltada se avisa, se retoma y se responde.
  const dlg = p.locator('dialog[open]');
  assert.match(await dlg.innerText(), /1 pregunta en blanco/);
  await dlg.getByRole('button', { name: 'Seguir respondiendo' }).click();
  await p.waitForFunction(() => document.querySelector('.play .link.num')?.textContent === '5/30');
  if (await p.locator('.pad').count()) {
    // El aviso de cierre del diálogo llega tarde: no debe reiniciar la pregunta ni borrar lo escrito.
    await p.keyboard.press('7');
    await p.evaluate(() => document.querySelectorAll('dialog').forEach((d) => d.dispatchEvent(new Event('close'))));
    await p.waitForTimeout(60);
    assert.match(await p.locator('.given').innerText(), /7/, 'lo escrito se conserva');
    await p.keyboard.press('Backspace');
  }
  await answer(p);
  await p.locator('.play .link.num').click();
  await shot(p, 'paleta');
  assert.equal(await p.locator('.palette .done').count(), 30);
  // Cambiar una respuesta antes de entregar.
  await p.locator('.palette button').nth(10).click();
  await p.waitForFunction(() => document.querySelector('.play .link.num')?.textContent === '11/30');
  await p.waitForSelector('.pad, .opts');
  if (await p.locator('.pad').count()) for (let k = 0; k < 7; k++) await p.keyboard.press('Backspace');
  await answer(p);
  await p.locator('.play .link.num').click();
  await p.locator('dialog[open]').getByRole('button', { name: 'Entregar examen' }).click();
  await p.locator('dialog[open]').getByRole('button', { name: 'Entregar', exact: true }).click();
  await p.waitForSelector('[data-report]');
  await shot(p, 'reporte');
  let t = await p.locator('main').innerText();
  assert.match(t, /29 de 30/);
  assert.match(t, /Preguntas equivocadas: 1/);
  let db = await readDb(p);
  const r1 = db.events.find((e) => e.type === 'examen').report;
  assert.equal(r1.ok, 29);
  assert.equal(db.attempts.length, 30, 'cada respuesta se guarda una vez');
  assert.ok(r1.score >= 90 && r1.score < 100 && r1.pass);

  // Repetición con las mismas preguntas y comparación.
  await p.getByRole('link', { name: 'Repetir las mismas preguntas' }).click();
  await p.getByRole('button', { name: 'Comenzar examen' }).click();
  for (let i = 0; i < 30; i++) {
    await at(i + 1);
    await answer(p);
  }
  await p.locator('dialog[open]').getByRole('button', { name: 'Entregar', exact: true }).click();
  await p.waitForFunction(() => document.querySelector('[data-report]')?.textContent.includes('100'));
  t = await p.locator('main').innerText();
  assert.match(t, /contra el anterior/);
  assert.match(t, /Evolución en este examen/);
  assert.match(t, /No fallaste ninguna pregunta/);
  db = await readDb(p);
  const ex = db.events.filter((e) => e.type === 'examen').map((e) => e.report);
  assert.deepEqual(ex[1].paper.map((x) => x.key), ex[0].paper.map((x) => x.key));
  await shot(p, 'comparacion');
  note(`general: ${ex[0].score} → ${ex[1].score}`);

  // Velocidad de 1 minuto con reloj simulado.
  await p.clock.install();
  await p.goto(url + '#/examen/vel_1_1');
  await p.getByRole('button', { name: 'Comenzar examen' }).click();
  for (let i = 0; i < 12; i++) {
    await ready(p);
    await p.clock.runFor(900);
    await answer(p, { wrong: i === 5 });
    await p.clock.runFor(100);
  }
  await p.clock.runFor(60000);
  await p.waitForSelector('[data-report]');
  db = await readDb(p);
  const v = db.events.filter((e) => e.type === 'examen').map((e) => e.report).find((r) => r.kind === 'velocidad');
  assert.equal(v.ok, 11);
  assert.equal(v.n, 12);
  assert.equal(v.totalMs, 60000);
  note(`velocidad: ${v.ok}/${v.n}, calificación ${v.score}`);
  await p.goto(url + '#/examenes');
  assert.equal(await p.locator('a[href^="#/reporte/"]').count(), 3);
  await shot(p, 'hub');
  assert.deepEqual(err, []);
  await c.close();
}
