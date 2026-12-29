import { describe, expect, it } from 'vitest';
import { SORO_SKILLS, applyMove, digitMoves, fromRods, numberStages, ruleFor, toRods, divStages, mulStages } from '../src/core/soroban';
import { BOTS, Brain, benchmark, botSolve, fastGen, makeDuel, settleDuel, DUELS, botUntil } from '../src/core/bots';
import { Rng } from '../src/core/rng';
import { Q } from '../src/core/rational';
import { league, leaguePoints } from '../src/core/progress';
import type { Ev } from '../src/core/model';

describe('soroban', () => {
  it('toda suma y resta de una cifra da el resultado correcto con movimientos físicamente posibles', () => {
    for (let v = 0; v <= 99; v++)
      for (let d = 1; d <= 9; d++)
        for (const op of ['+', '-'] as const) {
          if (op === '-' && d > v) continue;
          const start = toRods(v, 4);
          const rods = [...start];
          const moves = digitMoves(rods, 0, d, op);
          const want = op === '+' ? v + d : v - d;
          expect(fromRods(rods), `${v}${op}${d}`).toBe(want);
          // Rejugar cada movimiento: applyMove lanza si exige cuentas inexistentes.
          expect(fromRods(moves.reduce(applyMove, start)), `${v}${op}${d} paso a paso`).toBe(want);
        }
  });
  it('clasifica las reglas como en el método japonés', () => {
    expect(ruleFor(1, 2, '+')).toBe('directa');
    expect(ruleFor(3, 5, '+')).toBe('directa');
    expect(ruleFor(3, 4, '+')).toBe('amigos5');
    expect(ruleFor(8, 7, '+')).toBe('amigos10');
    expect(ruleFor(6, 7, '+')).toBe('combinada');
    expect(ruleFor(6, 3, '-')).toBe('amigos5');
    expect(ruleFor(2, 8, '-')).toBe('amigos10');
    expect(ruleFor(3, 8, '-')).toBe('combinada');
    expect(ruleFor(2, 6, '-')).toBe('combinada');
  });
  it('acarreos en cascada: 999 + 1 y 1000 − 1', () => {
    expect(fromRods(numberStages(toRods(999, 5), 1, '+').at(-1)!.rods)).toBe(1000);
    expect(fromRods(numberStages(toRods(1000, 5), 1, '-').at(-1)!.rods)).toBe(999);
  });
  it.each(SORO_SKILLS.map((s) => [s.id, s] as const))('%s: los problemas ejercitan su regla y sus etapas cuadran', (_, s) => {
    const r = new Rng(s.id);
    for (const l of [1, 2, 3])
      for (let i = 0; i < 80; i++) {
        const p = s.gen(r, l);
        let rods = p.start;
        for (const st of p.stages) {
          rods = st.moves.reduce(applyMove, rods);
          expect(rods).toEqual(st.rods);
        }
        if (s.id === 'soro-div') expect(Number(rods.join(''))).toBe(p.answer * 10 ** (p.rods - String(p.answer).length));
        else expect(fromRods(rods)).toBe(p.answer);
        const rules = new Set(p.stages.flatMap((x) => x.moves.map((m) => m.rule)));
        if (s.id === 'soro-5s' || s.id === 'soro-5r') expect(rules.has('amigos5') && !rules.has('amigos10') && !rules.has('combinada')).toBe(true);
        if (s.id === 'soro-10s' || s.id === 'soro-10r') expect(rules.has('amigos10') && !rules.has('combinada')).toBe(true);
        if (s.id === 'soro-comb') expect(rules.has('combinada')).toBe(true);
        if (s.id === 'soro-suma' || s.id === 'soro-resta') expect([...rules]).toEqual(['directa']);
      }
  });
  it('multiplica y divide sobre las varillas', () => {
    expect(fromRods(mulStages(346, 7, 5).at(-1)!.rods)).toBe(2422);
    expect(divStages(96, 4, 2, 2).stages.at(-1)!.rods).toEqual([2, 4, 0, 0]);
  });
});

describe('bots', () => {
  it('sin deslices, el cálculo cifra por cifra es exacto', () => {
    const r = new Rng(1);
    const b = new Brain(0, r);
    for (let i = 0; i < 3000; i++) {
      const [x, y] = [BigInt(r.int(-9999, 9999)), BigInt(r.int(-9999, 9999))];
      expect(b.addInt(x, y)).toBe(x + y);
      expect(b.subInt(x, y)).toBe(x - y);
      expect(b.mulInt(x, y)).toBe(x * y);
      if (y) expect(b.divInt(x * y, y)).toBe(x);
    }
    expect(b.op('/', Q.of('7.5'), Q.of('0.25')).toString()).toBe('30');
  });
  it('sin deslices, todo bot acierta con cualquiera de los dos métodos', () => {
    const r = new Rng(5);
    for (const bot of BOTS) for (const cat of ['suma', 'resta', 'multiplicacion', 'division', 'porcentaje', 'fraccion', 'decimal', 'potencia', 'raiz', 'combinada'] as const)
      for (let l = 1; l <= 10; l++) for (let i = 0; i < 6; i++) {
        const e = fastGen(cat, l, r);
        expect(botSolve({ ...bot, slip: 0 }, e, r).ok, `${bot.id} ${cat} ${e.text ?? e.expr}`).toBe(true);
      }
  });
  it('los errores surgen del cálculo y la fuerza crece con el nivel', () => {
    const same = BOTS.map((b) => {
      const r = new Rng('igual');
      let ok = 0, ms = 0;
      for (let i = 0; i < 400; i++) {
        const a = botSolve(b, fastGen((['suma', 'resta', 'multiplicacion', 'division'] as const)[i % 4], 5, r), r);
        ok += +a.ok; ms += a.ms;
      }
      return { id: b.id, acc: ok / 400, s: ms / 400000 };
    });
    console.log(same.map((x) => `${x.id} ${(x.acc * 100).toFixed(0)}% ${x.s.toFixed(1)}s`).join(' | '), '|| banco:', BOTS.map((b) => { const m = benchmark(b); return `${b.id} ${(m.acc * 100).toFixed(0)}% ${(m.avgMs / 1000).toFixed(1)}s`; }).join(' | '));
    for (let i = 1; i < same.length; i++) expect(same[i].s).toBeLessThan(same[i - 1].s);
    expect(same[4].acc).toBeGreaterThan(same[0].acc);
    expect(same[0].acc).toBeLessThan(1);
  });
  it('un duelo es reproducible y su resultado depende del jugador', () => {
    for (const k of DUELS) {
      const d = makeDuel('intermedio', k.id, 42);
      expect(d.plan).toEqual(makeDuel('intermedio', k.id, 42).plan);
      const perfect = settleDuel(d, d.exercises.slice(0, k.secs ? 40 : k.n).map(() => ({ given: 'x', ms: 1500, ok: true })), 0);
      const awful = settleDuel(d, d.exercises.slice(0, k.secs ? 10 : k.n).map(() => ({ given: 'x', ms: 9000, ok: false })), 0);
      expect(perfect.result).toBe('gana');
      expect(awful.result).toBe('pierde');
      expect(perfect.lp).toBeGreaterThan(0);
      expect(awful.lp).toBeLessThan(0);
    }
    const d = makeDuel('maestro', 'contrarreloj', 1);
    expect(botUntil(d, 90000).reduce((a, x) => a + x.ms, 0)).toBeLessThanOrEqual(90000);
  });
});

describe('ligas', () => {
  const duel = (i: number, ok: number, result: 'gana' | 'pierde', bot = 'maestro'): Ev => ({ id: 'd' + i, ts: i, day: '2026-01-01', xp: 0, type: 'duelo', duel: { bot, kind: 'carrera10', me: { points: 0, ok, n: 10, avgMs: 1, totalMs: 10 }, foe: { points: 0, ok: 0, n: 10, avgMs: 1, totalMs: 10 }, result, lp: leaguePoints(result, ok / 10, 1, 4), div: 0, items: [] } });
  const tier = () => 4;
  it('ganar con mala precisión no asciende', () => {
    const L = league(Array.from({ length: 40 }, (_, i) => duel(i, 6, 'gana')), tier);
    expect(L.div).toBe(0);
    expect(L.lp).toBe(100);
    expect(L.hold).toMatch(/Precisión/);
  });
  it('ganar con precisión alta sí asciende', () => expect(league(Array.from({ length: 12 }, (_, i) => duel(i, 10, 'gana')), tier).div).toBeGreaterThan(2));
  it('perder desciende sin bajar de Bronce', () => {
    expect(league(Array.from({ length: 10 }, (_, i) => duel(i, 2, 'pierde')), tier)).toMatchObject({ div: 0, lp: 0 });
  });
});
