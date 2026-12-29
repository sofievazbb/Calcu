import { describe, expect, it } from 'vitest';
import { RANKS, RETO_BY_ID, UNITS } from '../src/content/path';
import { answerText } from '../src/core/answer';
import { buildReport, Diagnostic } from '../src/core/diagnostic';
import { reportItem } from '../src/core/exams';
import { genTech, soroFrom } from '../src/core/gens';
import { emptyAgg, type Ev, type EvOf } from '../src/core/model';
import { focusOf, makePlan, nodeHref, nodeName, stepLink, taskDone, unitHref } from '../src/core/plan';
import { milestones, nextStep, nodeOpen, rankProgress } from '../src/core/progress';
import { Rng } from '../src/core/rng';
import { Session, UNIT_TEST, cfgFromQuery } from '../src/core/session';
import { SORO_SKILLS } from '../src/core/soroban';
import type { Exercise } from '../src/core/types';

const right = (e: Exercise) => (e.ans.k === 'choice' ? String(e.ans.i) : e.ans.k === 'qr' ? `${e.ans.q} ${e.ans.r}` : answerText({ ans: e.ans }).replace(/[≈ ]/g, ''));
const node = (n: string, ts = 1, day = '2026-03-01'): Ev => ({ id: n + ts, ts, day, xp: 0, type: 'nodo', node: n, pass: true, acc: 1, ratio: 1 });
const diag = (): EvOf<'diagnostico'> => {
  const d = new Diagnostic(new Rng(7));
  for (let i = 0; !d.done; i++) d.record(reportItem(d.current, { given: i % 2 ? right(d.current) : '0', ok: i % 2 === 1, ms: 3000 }));
  return { id: 'd', ts: 1, day: '2026-03-10', xp: 50, type: 'diagnostico', report: buildReport(d.items, 600000) };
};

describe('evaluaciones de unidad', () => {
  it('las seis categorías generan y califican su evaluación completa', () => {
    for (const u of UNITS) {
      if (u.nodes.every((n) => n.k === 'soro')) continue;
      const cfg = cfgFromQuery(new URLSearchParams(unitHref(u.id).split('?')[1]))!;
      const s = new Session(cfg, { agg: emptyAgg(), due: [], unitTechs: u.nodes.map((n) => n.id) }, new Rng(5), 0);
      const seen = new Set<string>();
      for (let i = 0; i < UNIT_TEST.n; i++) {
        const e = s.item!.e;
        seen.add(e.cat);
        expect(s.answer(right(e), 1500).ok, `${u.id}: ${e.expr}`).toBe(true);
      }
      expect(s.over, u.id).toBe('fin');
      if (u.rank === 6) for (const n of u.nodes) expect(seen.has(RETO_BY_ID[n.id].cat), `${u.id} cubre ${n.id}`).toBe(true);
    }
  });
  it('aprobar la evaluación libera las lecciones saltadas y acredita el avance', () => {
    const u = RANKS[0].units[0];
    const m0 = milestones([]);
    const m = milestones([node('unidad:' + u.id)]);
    expect(rankProgress(m0).done).toBe(0);
    expect(rankProgress(m).done).toBe(u.nodes.length + 1);
    UNITS[0].nodes.forEach((_, i) => expect(nodeOpen(UNITS[0], i, m)).toBe(true));
    const all = milestones(RANKS[0].units.map((x) => node('unidad:' + x.id)));
    expect(rankProgress(all)).toMatchObject({ done: rankProgress(all).total - 1 });
  });
  it('cada parada del mapa tiene nombre y destino', () => {
    for (const u of UNITS) for (const n of u.nodes) {
      expect(nodeName(n), n.id).toBeTruthy();
      expect(nodeHref(n)).toMatch(/^#\/(leccion|soroban|sesion)/);
    }
  });
});

describe('soroban como ejercicio', () => {
  it('leer números siempre muestra un ábaco', () => {
    for (let i = 0; i < 60; i++) {
      const e = genTech('soro-valor', 1 + (i % 3), new Rng(i));
      expect(e.soro).toBeDefined();
      expect(Number(answerText(e).replace(/,/g, ''))).toBe(e.soro!.value);
    }
  });
  it('la respuesta del dictado coincide con el ábaco final', () => {
    for (const sk of SORO_SKILLS.filter((s) => s.id !== 'soro-valor')) for (let i = 0; i < 40; i++) {
      const p = sk.gen(new Rng(i * 31), 1 + (i % 3));
      const v = Number(answerText(soroFrom(p, 5)).replace(/,/g, ''));
      expect(v, sk.id + ' ' + p.expr).toBe(p.answer);
    }
  });
});

describe('plan del día', () => {
  const d = diag();
  it('propone foco, mixto y una actividad que rota', () => {
    const p = makePlan(d, d.day, emptyAgg(), milestones([]));
    expect(p.tasks.map((t) => t.id)).toEqual(['foco', 'mixto', 'extra']);
    const extras = new Set(Array.from({ length: 7 }, (_, i) => makePlan(d, `2026-03-${10 + i}`, emptyAgg(), milestones([])).tasks[2].href));
    expect(extras.size).toBeGreaterThan(3);
  });
  it('marca la lección al terminarla, y sólo ese día', () => {
    const t = { id: 'foco', title: '', why: '', mins: 8, href: '#/leccion/pct-base' };
    expect(taskDone(t, '2026-03-10', [])).toBe(false);
    expect(taskDone(t, '2026-03-10', [node('leccion:pct-base', 2, '2026-03-10')])).toBe(true);
    expect(taskDone(t, '2026-03-11', [node('leccion:pct-base', 2, '2026-03-10')])).toBe(false);
  });
  it('tras la lección pide la prueba de dominio, y dominada sale del foco', () => {
    const id = focusOf(emptyAgg(), milestones([]), d.report.focus).find((x) => !x.startsWith('mem-'))!;
    const only = { ...d, report: { ...d.report, focus: [id] } };
    expect(makePlan(only, d.day, emptyAgg(), milestones([node('leccion:' + id)])).tasks[0].href).toContain('mode=dominio');
    const m = milestones([node('leccion:' + id), node('dominio:' + id, 2)]);
    expect(focusOf(emptyAgg(), m, [id])).toEqual([]);
    expect(makePlan(only, d.day, emptyAgg(), m).tasks[0].href).toBe(stepLink(nextStep(m)).href);
  });
});
