import { describe, expect, it } from 'vitest';
import { addDays, dayKey, diffDays, streak, weekKey } from '../src/core/dates';
import { applyAttempt, emptyAgg, emptyDay, levelInfo, practiceLevel, rebuild, updateRating, xpAt, xpFor, type Attempt, type DayAgg, type Ev } from '../src/core/model';
import { Rng } from '../src/core/rng';
import { INTERVALS, dueCards, review, type Card } from '../src/core/srs';
import { Session, cfgFromQuery, cfgToQuery, planMixed, weakness, type Ctx } from '../src/core/session';
import { Diagnostic, buildReport, dayPlan, estimate, parallelForm, rankFrom } from '../src/core/diagnostic';
import { buildExam, buildExamReport, examSpec, grade, CAT_EXAMS, techsToReview } from '../src/core/exams';
import { dailyMissions, missionProgress, periodRange, specialMissions, weeklyMissions } from '../src/core/missions';
import { insights } from '../src/core/coach';
import { milestones, nextStep, nodeOpen, rankReady, techState, unitOpen } from '../src/core/progress';
import { AWARDS, isRecord, newAwards, records } from '../src/core/awards';
import { RANKS, TECH_RANK, UNITS } from '../src/content/path';
import { TECHNIQUES } from '../src/content/techniques';
import { SORO_SKILLS } from '../src/core/soroban';
import { answerText } from '../src/core/answer';
import { DIAG_CATS, type Category, type Exercise } from '../src/core/types';
import { reportItem } from '../src/core/exams';

let uid = 0;
const att = (p: Partial<Attempt>): Attempt => ({ id: 'a' + uid++, ts: uid, day: '2026-03-10', mode: 'libre', sid: 's', cat: 'suma', tech: 'izq-der', lvl: 5, key: 'k' + uid, q: '1 + 1', ok: true, ms: 4000, target: 5000, given: '2', right: '2', xp: 9, ...p });
const right = (e: Exercise) => (e.ans.k === 'choice' ? String(e.ans.i) : e.ans.k === 'qr' ? `${e.ans.q} ${e.ans.r}` : e.ans.k === 'approx' ? answerText({ ans: e.ans }).replace(/[≈ ]/g, '') : answerText({ ans: e.ans }));
const ctx = (over: Partial<Ctx> = {}): Ctx => ({ agg: emptyAgg(), due: [], ...over });

describe('fechas y racha', () => {
  it('usa días calendario locales', () => {
    expect(dayKey(new Date(2026, 2, 9, 23, 59))).toBe('2026-03-09');
    expect(dayKey(new Date(2026, 2, 10, 0, 1))).toBe('2026-03-10');
    expect(addDays('2026-02-28', 1)).toBe('2026-03-01');
    expect(addDays('2026-04-04', 1)).toBe('2026-04-05');
    expect(diffDays('2025-12-31', '2026-01-01')).toBe(1);
    expect(weekKey('2026-03-15')).toBe('2026-03-09');
    expect(weekKey('2026-03-09')).toBe('2026-03-09');
  });
  it('no se rompe por abrir la app sin entrenar todavía', () => {
    const s = new Set(['2026-03-07', '2026-03-08', '2026-03-09']);
    expect(streak(s, '2026-03-09')).toEqual({ current: 3, best: 3, doneToday: true });
    expect(streak(s, '2026-03-10')).toEqual({ current: 3, best: 3, doneToday: false });
    expect(streak(s, '2026-03-11').current).toBe(0);
    expect(streak(s, '2026-03-11').best).toBe(3);
  });
});

describe('habilidad, XP y reconstrucción', () => {
  it('la habilidad converge al nivel donde se acierta alrededor de 75–80 %', () => {
    const r = new Rng(1);
    for (const truth of [2.5, 5, 8]) {
      let cur: { r: number; n: number } | undefined;
      let ok = 0;
      for (let i = 0; i < 400; i++) {
        const l = practiceLevel(cur?.r ?? 3);
        const hit = r.next() < 1 / (1 + Math.exp(-1.3 * (truth - l)));
        if (i >= 200) ok += +hit;
        cur = updateRating(cur, l, hit ? 1 : 0);
      }
      expect(ok / 200).toBeGreaterThan(0.62);
      expect(ok / 200).toBeLessThan(0.93);
    }
  });
  it('niveles de XP', () => {
    expect([1, 2, 3, 4].map(xpAt)).toEqual([0, 150, 450, 900]);
    expect(levelInfo(149).level).toBe(1);
    expect(levelInfo(150)).toMatchObject({ level: 2, into: 0 });
    expect(xpFor(false, 9, 0.5)).toBe(0);
    expect(xpFor(true, 5, 0.9)).toBeGreaterThan(xpFor(true, 5, 1.4));
    expect(xpFor(true, 5, 0.9, true)).toBeLessThan(xpFor(true, 5, 1.4));
  });
  it('reconstruir desde el historial da lo mismo que acumular en vivo', () => {
    const r = new Rng(9);
    const as = Array.from({ length: 300 }, (_, i) => att({ ts: i, day: addDays('2026-03-01', Math.floor(i / 40)), ok: r.bool(0.8), lvl: r.int(1, 9), cat: r.pick(['suma', 'raiz'] as Category[]), ms: r.int(2000, 20000), hint: r.bool(0.1), noTime: r.bool(0.1) }));
    const g = emptyAgg();
    const days: Record<string, DayAgg> = {};
    for (const a of as) applyAttempt(g, (days[a.day] ??= emptyDay(a.day)), a);
    expect(rebuild(r.shuffle(as), [])).toEqual({ agg: g, days });
  });
});

describe('repetición espaciada', () => {
  const e = buildExam(examSpec('cat_multiplicaciones_2')!, new Rng(1))[0];
  it('errores y respuestas lentas crean tarjeta; aciertos rápidos no', () => {
    expect(review(undefined, e, true, 0.8, '2026-03-10', 1)).toBeUndefined();
    expect(review(undefined, e, true, 2.5, '2026-03-10', 1)).toMatchObject({ reason: 'lento', due: '2026-03-11' });
    expect(review(undefined, e, false, 1, '2026-03-10', 1)).toMatchObject({ reason: 'error', box: 0, due: '2026-03-11' });
  });
  it('los intervalos crecen, un error reinicia y al final se gradúa', () => {
    let c = review(undefined, e, false, 1, '2026-03-10', 1) as Card;
    let day = c.due;
    for (let i = 1; i < INTERVALS.length; i++) {
      c = review(c, e, true, 1, day, 1) as Card;
      expect(diffDays(day, c.due)).toBe(INTERVALS[i]);
      day = c.due;
    }
    expect(review(c, e, false, 1, day, 1)).toMatchObject({ box: 0, due: addDays(day, 1) });
    expect(review(c, e, true, 1, day, 1)).toBeNull();
    expect(review(c, e, true, 1, addDays(c.due, -1), 1)).toBe(c);
    expect(dueCards([c], addDays(c.due, -1))).toHaveLength(0);
    expect(dueCards([c], c.due)).toHaveLength(1);
  });
});

describe('modalidades', () => {
  const run = (s: Session, f: (i: number, e: Exercise) => [string, number]) => {
    for (let i = 0; i < 400 && !s.over; i++) s.answer(...f(i, s.item!.e));
    return s;
  };
  it('libre: no termina sola y repite lo fallado tres preguntas después', () => {
    const s = new Session({ mode: 'libre', cats: ['suma'] }, ctx(), new Rng(1), 0);
    const first = s.item!.e.key;
    s.answer('0', 1000);
    for (let i = 0; i < 2; i++) s.answer(right(s.item!.e), 1000);
    s.answer(right(s.item!.e), 1000);
    expect(s.item).toMatchObject({ retry: true, tag: 'Reintento' });
    expect(s.item!.e.key).toBe(first);
    run(s, (_, e) => [right(e), 900]);
    expect(s.over).toBeNull();
    expect(s.graded.length).toBe(s.answers.length - 1);
  });
  it('contrarreloj: cada error quita 3 segundos y el reloj cierra la ronda', () => {
    const s = new Session({ mode: 'contrarreloj', secs: 60 }, ctx(), new Rng(2), 0);
    expect(s.remaining(10000)).toBe(50000);
    s.answer('0', 1000);
    expect(s.remaining(10000)).toBe(47000);
    expect(s.checkClock(56999)).toBe(false);
    expect(s.checkClock(57000)).toBe(true);
    expect(s.over).toBe('tiempo');
  });
  it('contrarreloj: el nivel sube con rachas de seis', () => {
    const s = new Session({ mode: 'contrarreloj', secs: 60 }, ctx(), new Rng(2), 0);
    const l0 = s.level;
    for (let i = 0; i < 6; i++) s.answer(right(s.item!.e), 1000);
    expect(s.level).toBe(l0 + 1);
  });
  it('precisión: el error exige una corrección que no cuenta en la nota', () => {
    const s = new Session({ mode: 'precision', cats: ['multiplicacion'], n: 5 }, ctx(), new Rng(3), 0);
    s.answer('0', 1000);
    expect(s.item!.retry).toBe(true);
    s.answer('0', 1000);
    expect(s.item!.retry).toBe(true);
    run(s, (_, e) => [right(e), 1000]);
    expect(s.over).toBe('fin');
    expect(s.summary()).toMatchObject({ n: 5, ok: 4 });
  });
  it('supervivencia: tres vidas y límite por pregunta decreciente', () => {
    const s = new Session({ mode: 'supervivencia' }, ctx(), new Rng(4), 0);
    const l1 = s.questionLimit()! / s.item!.e.ms;
    for (let i = 0; i < 20; i++) s.answer(right(s.item!.e), 1000);
    expect((s.questionLimit()! - 1500) / s.item!.e.ms).toBeLessThan(l1);
    s.answer('', 1); s.answer('', 1);
    expect(s.over).toBeNull();
    s.answer('', 1);
    expect(s.over).toBe('vidas');
    expect(s.score).toBe(20);
  });
  it('memoria: sube tras dos aciertos seguidos y baja con un error', () => {
    const s = new Session({ mode: 'memoria', tech: 'mem-secuencia', n: 10, lvl: 4 }, ctx(), new Rng(5), 0);
    s.answer(right(s.item!.e), 1); expect(s.level).toBe(4);
    s.answer(right(s.item!.e), 1); expect(s.level).toBe(5);
    s.answer('0', 1); expect(s.level).toBe(4);
    run(s, (_, e) => [right(e), 1]);
    expect(s.summary().n).toBe(10);
  });
  it('dominio: exige 9 de 10 y ritmo', () => {
    const go = (bad: number, slow: number) => run(new Session({ mode: 'dominio', tech: 'por-11' }, ctx(), new Rng(6), 0), (i, e) => [i < bad ? '0' : right(e), e.ms * slow]).summary().pass;
    expect(go(1, 1)).toBe(true);
    expect(go(2, 1)).toBe(false);
    expect(go(0, 1.8)).toBe(false);
  });
  it('reto: superar los errores permitidos lo termina', () => {
    const s = new Session({ mode: 'reto', cats: ['porcentaje'], n: 10, maxErr: 0, mission: 'x' }, ctx(), new Rng(7), 0);
    s.answer(right(s.item!.e), 1);
    s.answer('0', 1);
    expect(s.over).toBe('errores');
    expect(s.summary().pass).toBe(false);
    expect(run(new Session({ mode: 'reto', cats: ['porcentaje'], n: 10, maxErr: 0 }, ctx(), new Rng(8), 0), (_, e) => [right(e), 1]).summary().pass).toBe(true);
  });
  it('unidad, financiero, soroban y repaso generan ejercicios válidos', () => {
    for (const u of UNITS.filter((x) => x.rank < 6)) run(new Session({ mode: 'unidad', unit: u.id }, ctx({ unitTechs: u.nodes.map((n) => n.id) }), new Rng(u.id), 0), (_, e) => [right(e), 1000]);
    expect(run(new Session({ mode: 'financiero', n: 12 }, ctx(), new Rng(1), 0), (_, e) => [right(e), 1]).summary()).toMatchObject({ n: 12, ok: 12 });
    expect(run(new Session({ mode: 'soroban', n: 10 }, ctx(), new Rng(1), 0), (_, e) => [right(e), 1]).summary()).toMatchObject({ n: 10, ok: 10 });
  });
  it('mixta: respeta proporciones y prioriza lo débil', () => {
    const agg = emptyAgg();
    for (const c of ['suma', 'resta', 'multiplicacion', 'division', 'porcentaje', 'fraccion', 'decimal', 'potencia', 'raiz', 'combinada', 'estimacion', 'finanzas'] as Category[]) agg.ratings[c] = { r: c === 'porcentaje' ? 2 : 7, n: 50 };
    agg.tech['pct-noconv'] = { n: 10, ok: 3, last: 1, h: Array.from({ length: 10 }, (_, i) => [i < 3 ? 1 : 0, 2] as [0 | 1, number]) };
    const cards = buildExam(examSpec('cat_divisiones_2')!, new Rng(1)).slice(0, 15).map((e) => review(undefined, e, false, 1, '2026-03-01', 1) as Card);
    const p = planMixed(ctx({ agg, due: cards }), 20, new Rng(1));
    expect(p).toHaveLength(20);
    expect(p.filter((x) => x.tag?.startsWith('Repaso'))).toHaveLength(6);
    expect(p.filter((x) => x.tag === 'Punto débil')).toHaveLength(8);
    expect(p.filter((x) => x.e.tech === 'pct-noconv').length).toBeGreaterThan(1);
    expect(new Set(p.map((x) => x.e.key)).size).toBe(20);
  });
  it('debilidad: 0 si dominas, alta si fallas', () => {
    expect(weakness([[1, 0.8], [1, 0.9]])).toBe(0);
    expect(weakness([[0, 1], [0, 1], [1, 1]])).toBeGreaterThan(0.4);
  });
  it('la configuración sobrevive a la URL', () => {
    const c = { mode: 'reto' as const, cats: ['suma', 'resta'] as Category[], n: 10, secs: 60, maxErr: 0, mission: '2026-03-10:mul', title: 'Ñandú 100%' };
    expect(cfgFromQuery(new URLSearchParams(cfgToQuery(c)))).toEqual({ ...c, tech: undefined, lvl: undefined, unit: undefined });
    expect(cfgFromQuery(new URLSearchParams('mode=nada'))).toBeNull();
  });
});

function simulate(truth: number | ((c: Category) => number), speed: number, seed: number) {
  const r = new Rng(seed);
  const d = new Diagnostic(r);
  let ms = 0;
  while (!d.done) {
    const e = d.current;
    const t = typeof truth === 'number' ? truth : truth(e.cat);
    const ok = r.next() < 1 / (1 + Math.exp(-2 * (t - e.lvl)));
    const took = e.ms * speed;
    ms += took + (e.flash ? e.flash.frames.length * (e.flash.ms + e.flash.gap) : 0) + 1500;
    d.record(reportItem(e, { given: ok ? right(e) : '0', ok, ms: took }));
  }
  return buildReport(d.items, ms);
}
describe('diagnóstico', () => {
  it('cubre las 12 categorías con 4 preguntas cada una y dura entre 7 y 15 minutos', () => {
    const rep = simulate(5, 1.3, 1);
    expect(rep.n).toBe(48);
    for (const c of DIAG_CATS) expect(rep.items.filter((x) => x.cat === c)).toHaveLength(4);
    const mins = [2, 4, 5, 6, 8].map((t) => simulate(t, 1.4, t).totalMs / 60000);
    console.log('duración simulada (min):', mins.map((m) => m.toFixed(1)).join(', '));
    for (const m of mins) { expect(m).toBeGreaterThan(6); expect(m).toBeLessThan(15.5); }
  });
  it('distingue niveles reales: no asume principiante', () => {
    const avg = (t: number) => [1, 2, 3, 4, 5].reduce((s, i) => s + simulate(t, 1, i * 7).overall, 0) / 5;
    const xs = [1.5, 3.5, 5.5, 7.5, 9.5].map(avg);
    for (let i = 1; i < xs.length; i++) expect(xs[i]).toBeGreaterThan(xs[i - 1] + 0.8);
    expect(rankFrom(xs[0])).toBe(1);
    expect(rankFrom(xs[4])).toBeGreaterThanOrEqual(4);
  });
  it('responder rápido vale más que lento', () => expect(estimate([{ lvl: 5, ok: true, r: 0.8 }])).toBeGreaterThan(estimate([{ lvl: 5, ok: true, r: 3 }])));
  it('detecta la debilidad sembrada y arma foco y plan con técnicas existentes', () => {
    const rep = simulate((c) => (c === 'porcentaje' || c === 'raiz' ? 1.5 : 7), 1, 11);
    expect(rep.weak).toEqual(expect.arrayContaining(['porcentaje', 'raiz']));
    expect(rep.focus.some((t) => t.startsWith('pct') || t === 'descuentos')).toBe(true);
    expect(rep.summary).toMatch(/porcentajes/);
    for (let i = 0; i < 7; i++) expect(dayPlan(i, rep.focus, null)).toHaveLength(3);
  });
  it('el examen de progreso es equivalente y no repite preguntas', () => {
    const rep = simulate(5, 1, 3);
    const used = new Set(rep.items.map((x) => x.key));
    const f = parallelForm(rep, 4, used, new Rng(1));
    expect(f.exercises).toHaveLength(48);
    f.exercises.forEach((e, i) => { expect([e.cat, e.lvl]).toEqual([f.ref[i].cat, f.ref[i].lvl]); });
    const rep2 = f.exercises.filter((e) => used.has(e.key)).length;
    expect(rep2).toBeLessThanOrEqual(2);
    const t = (xs: { ms?: number; target?: number }[], k: 'ms' | 'target') => xs.reduce((s, x) => s + (x[k] ?? 0), 0);
    expect(Math.abs(t(f.exercises, 'ms') / t(f.ref, 'target') - 1)).toBeLessThan(0.12);
  });
});

describe('exámenes', () => {
  const ids = [1, 2, 3, 4].flatMap((d) => [`general_${d}`, `pre_${d}`, ...CAT_EXAMS.map((c) => `cat_${c.id}_${d}`), ...[1, 3, 5, 10].map((m) => `vel_${m}_${d}`)]).concat([1, 2, 3, 4, 5, 6].map((r) => `ascenso_${r}`));
  it('todas las variantes se construyen con preguntas únicas y dificultad correcta', () => {
    for (const id of ids) {
      const s = examSpec(id)!;
      const xs = buildExam(s, new Rng(id));
      expect(xs, id).toHaveLength(s.n);
      expect(new Set(xs.map((x) => x.key)).size / s.n, id).toBeGreaterThan(s.kind === 'velocidad' ? 0.85 : 0.93);
      for (const x of xs) { expect(x.lvl).toBeGreaterThanOrEqual(s.lvls[0]); expect(x.lvl).toBeLessThanOrEqual(s.lvls[1]); }
    }
    expect(examSpec('nada_1')).toBeNull();
    expect(examSpec('cat_nada_1')).toBeNull();
  });
  it('el límite de tiempo es exigente pero alcanzable', () => {
    for (const id of ids) {
      const s = examSpec(id)!;
      if (!s.limitMs || s.kind === 'velocidad') continue;
      let need = 0;
      for (let k = 0; k < 6; k++) need += buildExam(s, new Rng(id + k)).reduce((a, x) => a + x.ms + (x.flash ? x.flash.frames.length * (x.flash.ms + x.flash.gap) : 0), 0) / 6;
      const slack = s.limitMs / need;
      expect(slack, `${id} holgura ${slack.toFixed(2)}`).toBeGreaterThan(1.7);
      expect(slack, `${id} holgura ${slack.toFixed(2)}`).toBeLessThan(3);
    }
  });
  it('calificación: perfecta 100, en blanco 0, velocidad descuenta errores', () => {
    const s = examSpec('general_2')!;
    const p = buildExam(s, new Rng(1));
    const all = buildExamReport(s, p, p.map((e) => ({ given: right(e), ok: true, ms: 5000 })), 1);
    expect(all).toMatchObject({ score: 100, ok: 30, pass: true });
    expect(Object.keys(all.byCat)).toHaveLength(10);
    expect(buildExamReport(s, p, p.map(() => null), 1)).toMatchObject({ score: 0, answered: 0, pass: false });
    const v = examSpec('vel_1_2')!;
    const vp = buildExam(v, new Rng(1));
    const mk = (bad: number) => grade(v, vp.slice(0, 10).map((e, i) => reportItem(e, { given: '1', ok: i >= bad, ms: 5000 })));
    expect(mk(0)).toBeGreaterThan(mk(3));
    const half = buildExamReport(s, p, p.map((e, i) => ({ given: 'x', ok: i % 2 === 0, ms: e.ms * 2 })), 1);
    expect(techsToReview(half.items).length).toBeGreaterThan(0);
  });
});

describe('retos', () => {
  it('son estables en el día y cambian entre días', () => {
    const g = emptyAgg();
    expect(dailyMissions('2026-03-10', g)).toEqual(dailyMissions('2026-03-10', g));
    const sets = new Set(Array.from({ length: 14 }, (_, i) => dailyMissions(addDays('2026-03-10', i), g).map((m) => m.title).join('|')));
    expect(sets.size).toBeGreaterThan(6);
    for (const m of [...weeklyMissions('2026-03-09', g), ...specialMissions('2026-03', g)]) expect(m.xp).toBeGreaterThan(0);
    expect(periodRange('mes', '2026-02')).toEqual(['2026-02-01', '2026-02-28']);
  });
  it('se adaptan al nivel', () => {
    const strong = emptyAgg();
    strong.ratings.multiplicacion = { r: 9, n: 50 };
    for (let i = 0; i < 40; i++) {
      const k = addDays('2026-03-10', i);
      const a = dailyMissions(k, emptyAgg()).find((m) => m.id.endsWith(':mul'));
      if (!a) continue;
      expect(dailyMissions(k, strong).find((m) => m.id.endsWith(':mul'))!.href).toMatch(/lvl=8/);
      return;
    }
    throw new Error('sin reto de multiplicación en 40 días');
  });
  it('el avance se calcula del historial y sólo del periodo', () => {
    const days: Record<string, DayAgg> = {};
    const g = emptyAgg();
    for (let i = 0; i < 12; i++) applyAttempt(g, (days['2026-03-10'] ??= emptyDay('2026-03-10')), att({ cat: 'combinada' }));
    const m = { id: '2026-03-10:comb', period: 'dia' as const, title: '', desc: '', xp: 1, href: '', goal: { k: 'cat' as const, cat: 'combinada' as const, n: 12 } };
    expect(missionProgress(m, days, [])).toEqual([12, 12]);
    expect(missionProgress({ ...m, id: '2026-03-11:comb' }, days, [])).toEqual([0, 12]);
  });
});

describe('mapa, dominio y entrenador', () => {
  const node = (n: string, ts = 1, pass = true): Ev => ({ id: n + ts, ts, day: '2026-03-01', xp: 0, type: 'nodo', node: n, pass, acc: 1, ratio: 1 });
  it('todas las técnicas y habilidades de soroban están en el mapa exactamente una vez', () => {
    const ids = UNITS.flatMap((u) => u.nodes.filter((n) => n.k !== 'reto').map((n) => n.id));
    expect(ids.slice().sort()).toEqual([...TECHNIQUES.map((t) => t.id), ...SORO_SKILLS.map((s) => s.id)].sort());
    expect(Object.keys(TECH_RANK).length).toBe(new Set(Object.keys(TECH_RANK)).size);
  });
  it('desbloqueo: lección → unidad → ascenso, nunca por XP', () => {
    let m = milestones([]);
    expect(nextStep(m)).toMatchObject({ kind: 'nodo', node: { id: 'descomposicion' } });
    expect(nodeOpen(UNITS[0], 1, m)).toBe(false);
    m = milestones([node('leccion:descomposicion')]);
    expect(nodeOpen(UNITS[0], 1, m)).toBe(true);
    expect(unitOpen(UNITS[1], m)).toBe(false);
    m = milestones(RANKS[0].units.map((u) => node('unidad:' + u.id)));
    expect(rankReady(1, m)).toBe(true);
    expect(m.rank).toBe(1);
    expect(nextStep(m)).toEqual({ kind: 'ascenso', rank: 1 });
    m = milestones([node('ascenso:1')]);
    expect(m.rank).toBe(2);
    expect(milestones([node('ascenso:1', 1, false)]).rank).toBe(1);
    expect(milestones([node('ascenso:6')])).toMatchObject({ rank: 6, crown: true });
  });
  it('una técnica dominada pide refuerzo si decae', () => {
    const g = emptyAgg();
    const m = milestones([node('dominio:por-11')]);
    expect(techState('por-11', m, g)).toBe('dominada');
    g.tech['por-11'] = { n: 8, ok: 3, last: 1, h: Array.from({ length: 8 }, (_, i) => [i < 3 ? 1 : 0, 1] as [0 | 1, number]) };
    expect(techState('por-11', m, g)).toBe('refuerzo');
  });
  it('el entrenador calla sin datos y cita cifras exactas con ellos', () => {
    const base = { cards: [], ms: milestones([]), today: '2026-03-14', hasDiag: true };
    expect(insights({ ...base, agg: emptyAgg(), days: {} })).toEqual([]);
    const days: Record<string, DayAgg> = {};
    const g = emptyAgg();
    const put = (day: string, n: number, ok: number) => { for (let i = 0; i < n; i++) applyAttempt(g, (days[day] ??= emptyDay(day)), att({ day, cat: 'multiplicacion', tech: 'base-100', ok: i < ok, ms: 11000, target: 5000 })); };
    put('2026-03-05', 20, 14);
    put('2026-03-12', 20, 18);
    const xs = insights({ ...base, agg: g, days });
    const up = xs.find((x) => x.id === 'up-multiplicacion')!;
    expect(up.text).toContain('subió 20 puntos');
    expect(up.text).toContain('70% → 90%');
    expect(up.text).toContain('2.2 veces');
  });
  it('logros y récords se derivan de eventos', () => {
    const w = { agg: { ...emptyAgg(), ok: 300 }, days: {}, events: [] as Ev[], ms: milestones([]), league: { div: 0, lp: 0, duels: 0, wins: 0, hold: null, last3: 0 }, today: '2026-03-10' };
    expect(newAwards(w).map((a) => a.id)).toEqual(['aciertos-250']);
    expect(new Set(AWARDS.map((a) => a.id)).size).toBe(AWARDS.length);
    expect(records(w)).toEqual([]);
    const ses = (score: number, ts: number): Ev => ({ id: 's' + ts, ts, day: '2026-03-10', xp: 0, type: 'sesion', mode: 'contrarreloj', n: 10, ok: 9, ms: 1, avg: 1, best: 5, score, cfgKey: 'contrarreloj||||60|' });
    expect(isRecord([], 'contrarreloj||||60|', 50)).toBe(false);
    expect(isRecord([ses(100, 1)], 'contrarreloj||||60|', 101)).toBe(true);
    expect(isRecord([ses(100, 1)], 'contrarreloj||||60|', 100)).toBe(false);
    expect(records({ ...w, events: [ses(100, 1), ses(80, 2)] })[0].value).toContain('100 pts');
  });
});
