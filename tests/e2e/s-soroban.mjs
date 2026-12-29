import assert from 'node:assert/strict';
import { WAIT, answer, devices, readDb, watch } from './lib.mjs';

/** iPhone: las tres etapas de una habilidad moviendo cuentas de verdad, más la evaluación de unidad. */
export default async function ({ browser, url, note, shot }) {
  const c = await browser.newContext({ ...devices['iPhone 14'], serviceWorkers: 'block' });
  const p = await c.newPage();
  p.setDefaultTimeout(WAIT);
  const err = watch(p);
  await p.clock.install();
  p.fast = true;

  // Lee el estado de React del ábaco: cifras actuales y meta del paso.
  const state = () =>
    p.evaluate(() => {
      const el = document.querySelector('.soro');
      let f = el?.[Object.keys(el).find((k) => k.startsWith('__reactFiber'))];
      let rods = null;
      while (f) {
        const q = f.memoizedProps;
        if (!rods && Array.isArray(q?.rods)) rods = q.rods;
        if (q?.p?.stages) return { rods, stages: q.p.stages.map((s) => s.rods), skill: q.p.skill, answer: q.p.answer, form: !!q.form, start: q.p.start };
        f = f.return;
      }
      return { rods };
    });
  /** Toca las cuentas necesarias para que una varilla (desde la derecha) muestre `to`. */
  const setRod = async (pos, from, to) => {
    const hits = p.locator(`[data-rod="${pos}"] .hit`);
    const [h, e, H, E] = [from >= 5, from % 5, to >= 5, to % 5];
    if (h !== H) await hits.nth(0).tap({ force: true });
    if (e !== E) await hits.nth(E > e ? E : E + 1).tap({ force: true });
  };
  const reach = async (now, goal) => {
    for (let i = 0; i < goal.length; i++) if (now[i] !== goal[i]) await setRod(goal.length - 1 - i, now[i], goal[i]);
  };
  const visual = async (skill, first) => {
    await p.goto(`${url}#/soroban/${skill}/visual`);
    for (let k = 0; k < 8; k++) {
      await p.waitForFunction((n) => document.querySelector('.play .top .num')?.textContent === n + '/8', k + 1);
      const s = await state();
      if (await p.locator('.pad').count()) await answer(p);
      else {
        const goals = s.form ? [s.stages[s.stages.length - 1]] : s.stages;
        let now = s.start;
        for (const g of goals) {
          if (k === 1 && first) {
            await p.getByRole('button', { name: 'Ver movimiento' }).tap();
            await p.locator('[data-help]').waitFor();
            await shot(p, 'ayuda');
          }
          await reach(now, g);
          now = g;
        }
      }
      if (k === 0) await shot(p, skill + '-visual');
      await p.locator('[data-next]').tap();
    }
    await p.waitForSelector('[data-summary]');
    return p.locator('h1').innerText();
  };
  await p.goto(url + '#/soroban/soro-valor');
  await shot(p, 'habilidad');
  assert.equal(await p.locator('a[href="#/soroban/soro-valor/mental"]').count(), 0, 'la etapa mental empieza cerrada');
  assert.match(await visual('soro-valor'), /Etapa aprobada/);

  // Con la unidad 1 aún cerrada en el mapa, el curso de soroban sigue disponible.
  assert.match(await visual('soro-10s', true), /Etapa aprobada/, 'un ejercicio con ayuda y siete limpios bastan');

  await p.goto(url + '#/soroban/soro-10s/transicion');
  for (let k = 0; k < 8; k++) {
    await p.waitForFunction((n) => document.querySelector('.play .top .num')?.textContent === n + '/8', k + 1);
    await p.locator('[data-next]').tap();
    if (k === 0) await shot(p, 'transicion');
    while (await p.locator('.pad').count()) {
      await answer(p);
      await p.waitForTimeout(20);
    }
    await p.locator('[data-next]').tap();
  }
  await p.waitForSelector('[data-summary]');
  assert.match(await p.locator('h1').innerText(), /Etapa aprobada/);

  await p.getByRole('link', { name: /Seguir: Mental/ }).tap();
  for (let k = 0; k < 8; k++) {
    await p.waitForFunction((n) => document.querySelector('.play .top .num')?.textContent === n + '/8', k + 1);
    while (!(await p.locator('.pad').count())) await p.clock.runFor(700);
    await answer(p, { wrong: k === 3 });
    await p.locator('[data-next]').tap();
  }
  await p.waitForSelector('[data-summary]');
  assert.match(await p.locator('h1').innerText(), /Etapa aprobada/);
  const db = await readDb(p);
  const nodes = db.events.filter((e) => e.type === 'nodo' && e.pass).map((e) => e.node);
  assert.deepEqual(nodes, ['soro:soro-valor:visual', 'soro:soro-10s:visual', 'soro:soro-10s:transicion', 'soro:soro-10s:mental']);
  note('etapas: ' + nodes.join(', '));

  // Dictado mental mixto.
  await p.goto(url + '#/sesion?mode=soroban&n=10');
  for (let k = 0; k < 10; k++) {
    while (!(await p.locator('.pad').count())) {
      if (await p.locator('[data-next]').count()) await p.locator('[data-next]').tap();
      await p.clock.runFor(700);
    }
    await answer(p);
    await p.waitForFunction((n) => document.querySelector('[data-summary]') || [...document.querySelectorAll('.play .top .num')].some((x) => x.textContent === n + '/10'), k + 2);
  }
  assert.match(await p.locator('main').innerText(), /nivel más alto/);

  // Juegos de memoria: los ocho arrancan, se muestran y califican.
  await p.goto(url + '#/memoria');
  const games = await p.locator('main a[href*="mode=memoria"]').evaluateAll((a) => a.map((x) => x.getAttribute('href')));
  assert.equal(games.length, 8);
  for (const g of games) {
    await p.goto(url + g.replace('n=10', 'n=2'));
    for (let k = 0; k < 2; k++) {
      while (!(await p.locator('.pad').count())) await p.clock.runFor(700);
      await answer(p);
      await p.waitForFunction((n) => document.querySelector('[data-summary]') || [...document.querySelectorAll('.play .top .num')].some((x) => x.textContent === n + '/2'), k + 2);
    }
    assert.match(await p.locator('main').innerText(), /2 de 2/, g);
  }
  note('ocho juegos de memoria completos');
  assert.deepEqual(err, []);
  await c.close();
}
