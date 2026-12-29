import { evalNode, parse, type Node } from './expr';
import { Q } from './rational';
import type { Step } from './types';

/**
 * Costo cognitivo: cuántas micro-operaciones de una cifra exige una expresión.
 * De aquí salen los tiempos objetivo y la velocidad de los bots.
 */
const digitsOf = (x: Q) => {
  // Se ignoran punto decimal y ceros finales: 40 × 2 cuesta lo mismo que 4 × 2.
  let n = x.n < 0n ? -x.n : x.n;
  const p = x.decimals();
  if (p === null) return String(n).length + String(x.d).length;
  n = n * (10n ** BigInt(p)) / x.d;
  return Math.max(1, [...String(n)].filter((c) => c !== '0').length);
};
const isPow10 = (x: Q) => /^10*$/.test(String(x.abs().n)) && /^10*$/.test(String(x.d));

function overlap(a: Q, b: Q, op: '+' | '-'): number {
  const p = Math.max(a.decimals() ?? 0, b.decimals() ?? 0);
  const s = 10n ** BigInt(p);
  const x = String(a.abs().mul(s).n).split('').reverse();
  const y = String(b.abs().mul(s).n).split('').reverse();
  let n = 0;
  let carry = 0;
  for (let i = 0; i < Math.max(x.length, y.length); i++) {
    const dx = +(x[i] ?? 0);
    const dy = +(y[i] ?? 0);
    if (dx && dy) n++;
    const c = op === '+' ? (dx + dy + carry >= 10 ? 1 : 0) : dx - dy - carry < 0 ? 1 : 0;
    if (c) n += 0.5;
    carry = c;
  }
  return Math.max(0.5, n);
}

export function nodeCost(n: Node): number {
  switch (n.t) {
    case 'num':
      return 0;
    case 'neg':
      return nodeCost(n.a);
    case 'pct':
      return nodeCost(n.a) + 0.2;
    case 'pow': {
      const b = evalNode(n.a);
      if (isPow10(b)) return nodeCost(n.a) + 0.3;
      // Potencias de una cifra: se evocan o se encadenan rápido.
      if (b.isInt() && b.abs().cmp(10) < 0) return nodeCost(n.a) + 0.65 * (n.e - 1) + 0.2;
      let cost = 0;
      let acc = b;
      for (let i = 1; i < n.e; i++) {
        cost += Math.max(0.8, digitsOf(acc) * digitsOf(b) * 0.9);
        acc = acc.mul(b);
      }
      return nodeCost(n.a) + cost;
    }
    case 'root':
      return nodeCost(n.a) + 1 + digitsOf(evalNodeSafe(n.a)) * 0.6;
    case 'bin': {
      const sub = nodeCost(n.a) + nodeCost(n.b);
      const a = evalNodeSafe(n.a);
      const b = evalNodeSafe(n.b);
      if (n.op === '+' || n.op === '-') {
        if (a.decimals() === null || b.decimals() === null) return sub + (a.d === b.d ? 1 : 3.5);
        return sub + (op2(a, b, n.op) ? overlap(a, b, n.op) : overlap(b, a, n.op));
      }
      if (isPow10(b) || (n.op === '*' && isPow10(a))) return sub + 0.3;
      if (a.decimals() === null || b.decimals() === null) return sub + 2;
      if (n.op === '*') return sub + digitsOf(a) * digitsOf(b);
      const res = a.div(b);
      return sub + Math.max(1, Math.min(4, digitsOf(res))) * Math.max(1, digitsOf(b) * 0.9);
    }
  }
}
/** En una resta, el minuendo debe ser el mayor en magnitud para contar los «préstamos». */
const op2 = (a: Q, b: Q, op: string) => op === '+' || a.abs().cmp(b.abs()) >= 0;
function evalNodeSafe(n: Node): Q {
  try {
    return evalNode(n);
  } catch {
    return new Q(1n);
  }
}

export const exprCost = (e: string) => nodeCost(parse(e));

export function stepsCost(steps: Step[]): number {
  let c = 0;
  for (const s of steps) if (s.q) c += s.ap ? 1.2 : exprCost(s.q);
  return c;
}

/** Tiempo objetivo: leer + calcular con la técnica + teclear. */
export function targetMs(steps: Step[], answerChars: number, textLen: number): number {
  const ms = 1500 + 950 * stepsCost(steps) + 280 * Math.max(1, answerChars) + 32 * textLen;
  return Math.round(ms / 100) * 100;
}
