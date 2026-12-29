import { describe, expect, it } from 'vitest';
import { Q, fmt, mxn } from '../src/core/rational';
import { evalExpr, parse, approx } from '../src/core/expr';
import { answerText, check, classifyError, parseAnswer } from '../src/core/answer';
import { Rng } from '../src/core/rng';
import { LEVELS, TECH_GEN, genCat, genTech, genUnique } from '../src/core/gens';
import { MEM_GAMES } from '../src/core/memory';
import { SORO_SKILLS } from '../src/core/soroban';
import { CATS, type Exercise } from '../src/core/types';

/** Evaluador independiente en coma flotante: sirve de segunda opinión frente al motor exacto. */
function jsEval(src: string): number {
  const SUP = '⁰¹²³⁴⁵⁶⁷⁸⁹';
  const s = src
    .replace(/,/g, '')
    .replace(/(\d+)\/(\d+)/g, '($1/$2)')
    .replace(/[⁰¹²³⁴⁵⁶⁷⁸⁹]+/g, (m) => '**' + [...m].map((c) => SUP.indexOf(c)).join(''))
    .replace(/√(\d+)/g, 'Math.sqrt($1)')
    .replace(/∛(\d+)/g, 'Math.cbrt($1)')
    .replace(/%/g, '*0.01')
    .replace(/ de /g, '*')
    .replace(/×/g, '*')
    .replace(/÷/g, '/')
    .replace(/−/g, '-');
  return Function(`"use strict";return (${s.replace(/(?<![\d.])0+(\d)/g, '$1')})`)();
}

function audit(e: Exercise) {
  const id = `${e.tech} n${e.lvl}: ${e.text ?? ''} [${e.expr}]`;
  expect(e.ms, id).toBeGreaterThan(1200);
  expect(e.ms, id).toBeLessThan(120000);
  expect(JSON.stringify(e), id).not.toMatch(/\d\.\d{7,}|NaN|undefined|Infinity/);
  for (const s of e.steps) {
    if (s.q && !s.ap) expect(evalExpr(s.q).toString(), `${id} paso «${s.q}»`).toBe(s.a);
    if (s.q) expect(Math.abs(approx(parse(s.q)) - jsEval(s.q)), `${id} paso «${s.q}»`).toBeLessThan(1e-6 * Math.max(1, Math.abs(jsEval(s.q))));
  }
  const a = e.ans;
  if (a.k === 'num' || a.k === 'frac') {
    const v = Q.of(a.v);
    expect(evalExpr(e.expr).eq(v), id).toBe(true);
    if (!e.expr.startsWith('0')) expect(Math.abs(jsEval(e.expr) - v.toNumber()), id).toBeLessThan(1e-6 * Math.max(1, Math.abs(v.toNumber())));
    const last = [...e.steps].reverse().find((s) => s.q);
    if (last && !e.tech.startsWith('mem-cantidades')) expect(last.a, `${id} último paso`).toBe(a.v);
    expect(check(a, answerText({ ans: a, unit: '' })).ok, `${id} → ${answerText(e)}`).toBe(true);
    expect(check(a, fmt(v.add(1), { frac: a.k === 'frac' })).ok, id).toBe(false);
    if (a.k === 'num' && a.dec === undefined) expect(v.decimals(), `${id} debe tener decimales finitos: ${a.v}`).not.toBeNull();
    if (a.k === 'num') expect(v.decimals() ?? 0, `${id} demasiados decimales: ${v.toNumber()}`).toBeLessThanOrEqual(5);
  }
  if (a.k === 'approx') {
    const last = [...e.steps].reverse().find((s) => s.a)!;
    expect(check(a, fmt(last.a!, { dec: 4 })).ok, `${id} la estrategia cae fuera del margen: ${last.a} vs ${a.v}`).toBe(true);
    expect(check(a, String(Q.of(a.v).toNumber() * (1 + a.tol * 1.2))).ok, id).toBe(false);
  }
  if (a.k === 'qr') {
    const [n, d] = e.expr.replace(/,/g, '').split(' ÷ ').map(Number);
    expect([+a.q, +a.r]).toEqual([Math.floor(n / d), n % d]);
    expect(check(a, `${a.q} r ${a.r}`).ok).toBe(true);
    expect(check(a, `${a.q} ${+a.r + 1}`).ok).toBe(false);
  }
  if (a.k === 'choice') {
    expect(new Set(a.options).size, id).toBe(a.options.length);
    expect(check(a, String(a.i)).ok).toBe(true);
  }
  if (a.k === 'seq') expect(check(a, a.v).ok).toBe(true);
  if (e.flash) expect(e.flash.frames.length).toBeGreaterThan(0);
}

describe('aritmética exacta', () => {
  it('no arrastra errores de coma flotante', () => {
    expect(Q.of('0.1').add('0.2').eq('0.3')).toBe(true);
    expect(evalExpr('0.1 + 0.2').toString()).toBe('3/10');
    expect(evalExpr('1/3 × 3').toString()).toBe('1');
    expect(evalExpr('1.005 × 1,000').toString()).toBe('1005');
  });
  it('respeta jerarquía, porcentajes, potencias y raíces', () => {
    expect(evalExpr('6 + 4 × 3²').toString()).toBe('42');
    expect(evalExpr('15% de 240').toString()).toBe('36');
    expect(evalExpr('1/2 ÷ 3/4').toString()).toBe('2/3');
    expect(evalExpr('√1,764 + ∛21,952').toString()).toBe('70');
    expect(evalExpr('10,000 × (1 + 10%)²').toString()).toBe('12100');
    expect(evalExpr('−5 + 3').toString()).toBe('-2');
  });
  it('formatea números y pesos', () => {
    expect(fmt('1234567.5')).toBe('1,234,567.5');
    expect(fmt('-0.05')).toBe('−0.05');
    expect(fmt('2/3')).toBe('2/3');
    expect(mxn('1250.5')).toBe('$1,250.50');
    expect(Q.of('2.345').round(2).toString()).toBe(Q.of('2.35').toString());
  });
});

describe('lectura de respuestas', () => {
  it.each([
    ['1,250', '1250'], ['0.50', '1/2'], ['.5', '1/2'], ['0,5', '1/2'], ['3/4', '3/4'], ['1 1/2', '3/2'], ['−12', '-12'], ['-12.5', '-25/2'], ['$1,200.00', '1200'], ['15%', '15'],
  ])('«%s»', (raw, v) => expect(parseAnswer(raw)!.v.toString()).toBe(v));
  it('rechaza basura', () => {
    for (const x of ['', '.', '1/0', 'abc', '1..2', '1/2/3', '--4']) expect(parseAnswer(x), x).toBeNull();
  });
  it('exige fracciones simplificadas y lo explica', () => {
    expect(check({ k: 'frac', v: '2/3' }, '4/6')).toEqual({ ok: false, note: 'El valor es equivalente, pero falta simplificar.' });
    expect(check({ k: 'frac', v: '2/3' }, '2/3').ok).toBe(true);
    expect(check({ k: 'frac', v: '3/2' }, '1 1/2').ok).toBe(true);
    expect(check({ k: 'num', v: '3/4' }, '3/4').ok).toBe(true);
  });
  it('clasifica errores', () => {
    const n = (v: string) => ({ k: 'num', v }) as const;
    expect(classifyError(n('85'), '75')).toBe('acarreo');
    expect(classifyError(n('85'), '850')).toBe('decimal');
    expect(classifyError(n('85'), '58')).toBe('transposicion');
    expect(classifyError(n('85'), '86')).toBe('unidad');
    expect(classifyError(n('-12'), '12')).toBe('signo');
    expect(classifyError(n('85'), '')).toBe('omision');
    expect(classifyError(n('85'), '41')).toBe('otro');
  });
});

describe('generadores: cada ejercicio se verifica con dos evaluadores', () => {
  const N = 250;
  for (const id of Object.keys(TECH_GEN)) {
    it(`técnica ${id}`, () => {
      for (const st of [1, 2, 3]) {
        const r = new Rng(`${id}-${st}`);
        for (let i = 0; i < N; i++) {
          const e = genTech(id, st, r);
          expect(e.tech).toBe(id);
          audit(e);
        }
      }
    });
  }
  for (const c of CATS) {
    it(`categoría ${c}, niveles 1–10`, () => {
      expect(LEVELS[c]).toHaveLength(10);
      for (let l = 1; l <= 10; l++) {
        const r = new Rng(`${c}-${l}`);
        for (let i = 0; i < N; i++) {
          const e = genCat(c, l, r);
          expect([e.cat, e.lvl]).toEqual([c, l]);
          audit(e);
        }
      }
    });
  }
  it('memoria y soroban por habilidad', () => {
    const r = new Rng(7);
    for (const g of [...MEM_GAMES, ...SORO_SKILLS]) for (const st of [1, 2, 3]) for (let i = 0; i < 60; i++) audit(genTech(g.id, st, r));
  });
  it('el tiempo objetivo crece con el nivel', () => {
    for (const c of CATS.filter((x) => !['memoria', 'soroban'].includes(x))) {
      const avg = (l: number) => {
        const r = new Rng(l);
        let s = 0;
        for (let i = 0; i < 200; i++) s += genCat(c, l, r).ms;
        return s / 200;
      };
      expect(avg(9), c).toBeGreaterThan(avg(2));
    }
  });
  it('genUnique no repite ejercicios', () => {
    const r = new Rng(3);
    const xs = genUnique(30, () => genCat('multiplicacion', 7, r));
    expect(new Set(xs.map((x) => x.key)).size).toBe(30);
  });
});
