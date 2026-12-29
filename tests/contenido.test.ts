import { describe, expect, it } from 'vitest';
import { TECHNIQUES, GROUPS } from '../src/content/techniques';
import { TECH_GEN } from '../src/core/gens';
import { evalExpr } from '../src/core/expr';
import { Q } from '../src/core/rational';

describe('biblioteca de técnicas', () => {
  it('cada técnica tiene generador y cada generador tiene ficha', () => {
    expect(TECHNIQUES.map((t) => t.id).sort()).toEqual(Object.keys(TECH_GEN).sort());
  });
  it.each(TECHNIQUES.map((t) => [t.id, t] as const))('%s: ficha completa y ejemplo verificado', (_, t) => {
    for (const k of ['name', 'short', 'idea', 'why', 'rule', 'trad', 'mental'] as const) expect(t[k].length, k).toBeGreaterThan(3);
    expect(t.when.length).toBeGreaterThan(0);
    expect(t.errors.length).toBeGreaterThan(0);
    expect(GROUPS.some((g) => g.id === t.group)).toBe(true);
    const e = t.ex();
    expect(e.tech).toBe(t.id);
    const last = [...e.steps].reverse().find((s) => s.a);
    if (e.ans.k === 'num' || e.ans.k === 'frac') expect(last!.a).toBe(Q.of(e.ans.v).toString());
  });
  it('afirmaciones numéricas citadas en las fichas', () => {
    const eq = (e: string, v: string) => expect(evalExpr(e).eq(Q.of(v)), `${e} = ${v}`).toBe(true);
    eq('4,987 × 21', '104727'); eq('324 × 23', '7452'); eq('97 × 96', '9312'); eq('103 × 98', '10094'); eq('43 × 26', '1118');
    eq('37% de 450', '166.5'); eq('((1 + 2%)² − 1) × 100', '4.04'); eq('1,160 × (1 − 16%)', '974.4'); eq('25% de 360 + 14 × 6', '174');
    eq('65²', '4225'); eq('71 × 79', '5609'); eq('98²', '9604'); eq('96²', '9216'); eq('47²', '2209'); eq('672 ÷ 24', '28'); eq('437 − 6 × 72', '5');
    eq('2.5% de 28,000', '700'); eq('37 × 25', '925'); eq('85 × 11', '935'); eq('12 ÷ 3 × 2', '8');
    expect(1.02 ** 12 - 1).toBeCloseTo(0.2682, 4);
    expect(Math.sqrt(55)).toBeCloseTo(7.416, 3);
  });
});
