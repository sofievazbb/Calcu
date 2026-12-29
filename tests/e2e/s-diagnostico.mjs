import assert from 'node:assert/strict';
import { WAIT, answer, current, devices, readDb, ready, right, watch } from './lib.mjs';

/** iPhone: diagnóstico completo → perfil → plan → lección guiada → prueba de dominio. */
export default async function ({ browser, url, note, shot }) {
  const c = await browser.newContext({ ...devices['iPhone 14'], serviceWorkers: 'block' });
  const p = await c.newPage();
  p.setDefaultTimeout(WAIT);
  const err = watch(p);
  await p.clock.install();
  p.fast = true;
  await p.goto(url);
  await p.getByRole('link', { name: /Hacer el diagnóstico/ }).tap();
  await p.getByRole('button', { name: 'Comenzar' }).tap();
  const seen = new Set();
  let tapped = 0;
  for (let i = 0; i < 48; i++) {
    await ready(p);
    const e = await current(p);
    seen.add(e.cat);
    if (i === 2) await shot(p, 'pregunta');
    // Persona simulada: domina hasta nivel 5, pero falla porcentajes y divisiones a partir del 3.
    const top = ['porcentaje', 'division'].includes(e.cat) ? 2 : 5;
    if (e.lvl > top && i % 3 === 0) await p.locator('[data-skip]').tap();
    else {
      const tap = tapped < 6 && e.ans.k !== 'choice';
      if (tap) tapped++;
      await answer(p, { wrong: e.lvl > top, tap });
    }
    await p.waitForFunction((n) => document.querySelector('[data-diag-result]') || document.querySelector('.play .top .num')?.textContent.startsWith(n + '/'), i + 2);
  }
  assert.equal(seen.size, 12, 'cubre las 12 categorías');
  await p.waitForSelector('[data-diag-result]');
  const txt = await p.locator('main').innerText();
  assert.match(txt, /porcentajes/i);
  assert.match(txt, /Tu principal oportunidad/);
  await shot(p, 'perfil');
  let db = await readDb(p);
  const rep = db.events.find((e) => e.type === 'diagnostico').report;
  assert.equal(rep.n, 48);
  assert.equal(db.attempts.length, 48);
  assert.ok(rep.weak.includes('porcentaje') || rep.weak.includes('division'), 'detecta la debilidad simulada: ' + rep.weak);
  note(`diagnóstico: categoría ${rep.rank}, débiles ${rep.weak.join(', ')}, ${rep.ok}/48`);

  await p.getByRole('link', { name: 'Ir al inicio' }).tap();
  await p.waitForSelector('[data-task]');
  assert.equal(await p.locator('[data-task]').count(), 3, 'plan de tres tareas');
  await shot(p, 'inicio');

  // Lección guiada completa.
  const lesson = await p.locator('[data-task]').first().getAttribute('href');
  assert.match(lesson, /leccion/);
  await p.locator('[data-task]').first().tap();
  for (let k = 0; k < 9 && (await p.getByRole('button', { name: /Ver el primer paso|Siguiente paso/ }).count()); k++) await p.getByRole('button', { name: /Ver el primer paso|Siguiente paso/ }).tap();
  await p.getByRole('button', { name: 'Practicar con guía' }).tap();
  let guard = 0;
  while (!(await p.locator('[data-summary]').count()) && guard++ < 70) {
    await ready(p);
    if (await p.locator('[data-next]').count()) {
      await p.locator('[data-next]').tap();
      await p.waitForTimeout(30);
      continue;
    }
    if (guard === 3) await shot(p, 'guia');
    const before = await p.locator('main').innerHTML();
    await answer(p);
    await p.waitForFunction((b) => document.querySelector('main').innerHTML !== b, before);
  }
  assert.match(await p.locator('h1').innerText(), /Lección aprendida/);
  note(`lección ${lesson.split('/').pop()} aprobada`);

  // Prueba de dominio.
  await p.getByRole('link', { name: 'Prueba de dominio' }).tap();
  await p.getByRole('button', { name: 'Comenzar' }).tap();
  for (let i = 0; i < 10; i++) {
    await ready(p);
    await answer(p, { wrong: i === 4 });
    await p.waitForFunction((n) => document.querySelector('[data-summary]') || document.querySelector('.play .top .num')?.textContent.startsWith(n + '/'), i + 2);
  }
  assert.match(await p.locator('h1').innerText(), /Técnica dominada/);
  await shot(p, 'dominio');
  await p.goto(url + '#/');
  await p.waitForSelector('[data-task]');
  assert.equal(await p.locator('[data-task=true]').count(), 1, 'la tarea de la lección queda marcada');
  assert.equal(await p.locator('[data-streak]').getAttribute('data-streak'), '1');

  // Nada se desborda a lo ancho en las pantallas principales.
  for (const h of ['', 'aprender', 'biblioteca', 'soroban', 'entrenar', 'entrenar/libre', 'entrenar/financiero', 'memoria', 'competir', 'retos', 'examenes', 'progreso', 'progreso/tecnicas', 'progreso/logros', 'progreso/historial', 'ajustes', 'tecnica/pct-sucesivos', 'soroban/soro-10s', 'soroban/libre', 'diagnostico/resultado']) {
    await p.goto(`${url}#/${h}`);
    await p.waitForSelector('main');
    const [w, v] = await p.evaluate(() => [document.documentElement.scrollWidth, innerWidth]);
    assert.ok(w <= v, `${h || 'inicio'} se desborda: ${w} > ${v}`);
    const small = await p.evaluate(() => [...document.querySelectorAll('main button, main a, nav a')].filter((x) => x.offsetParent && !x.closest('p') && x.getBoundingClientRect().height < 39.5).map((x) => x.textContent.slice(0, 30)));
    assert.deepEqual(small, [], `${h}: controles táctiles pequeños`);
  }
  assert.ok(right({ ans: { k: 'num', v: '7/2' } }) === '3.5');
  assert.deepEqual(err, []);
  await c.close();
}
