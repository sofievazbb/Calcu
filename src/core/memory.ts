import { Rng } from './rng';
import { build, f, reduceSteps } from './ops';
import { evalExpr } from './expr';
import { mxn } from './rational';
import type { Exercise, Flash, Step } from './types';

export interface MemGame {
  id: string;
  name: string;
  desc: string;
  tip: string;
  gen: (r: Rng, lvl: number) => Exercise;
}
const clamp = (x: number, a: number, b: number) => Math.min(b, Math.max(a, x));
const at = (lvl: number, xs: number[]) => xs[clamp(Math.round(lvl), 1, xs.length) - 1];
const digitStr = (r: Rng, n: number) => {
  let s = String(r.int(1, 9));
  while (s.length < n) {
    const d = String(r.int(0, 9));
    if (d !== s[s.length - 1]) s += d;
  }
  return s;
};
function mem(tech: string, lvl: number, o: { expr: string; ask: string; flash: Flash; steps: Step[]; seq?: string; think?: number }): Exercise {
  const e = build({
    cat: 'memoria', tech, lvl, expr: o.expr, ask: o.ask, steps: o.steps,
    ans: o.seq !== undefined ? { k: 'seq', v: o.seq } : { k: 'num', v: evalExpr(o.expr).toString() },
    keyExtra: '|' + o.ask,
  });
  const chars = o.seq?.length ?? evalExpr(o.expr).toString().length;
  return { ...e, flash: o.flash, ms: 1800 + 450 * chars + (o.think ?? 0) };
}
const tip = (t: string): Step[] => [{ t }];

export const MEM_GAMES: MemGame[] = [
  {
    id: 'mem-secuencia', name: 'Secuencias', desc: 'Repite las cifras en el orden en que aparecieron.', tip: 'Agrupa de tres en tres, como un teléfono: 472-918 pesa menos que 4-7-2-9-1-8.',
    gen: (r, l) => {
      const s = digitStr(r, at(l, [4, 5, 5, 6, 7, 7, 8, 9, 10, 11]));
      return mem('mem-secuencia', l, { expr: s, seq: s, ask: 'Escribe la secuencia', flash: { frames: [...s], ms: at(l, [900, 850, 800, 800, 750, 700, 700, 650, 600, 550]), gap: 160 }, steps: tip('Agrupa las cifras en bloques de tres.') });
    },
  },
  {
    id: 'mem-inversa', name: 'Secuencia inversa', desc: 'Escribe las cifras de la última a la primera.', tip: 'Imagina el número escrito y léelo de derecha a izquierda; no lo recites completo cada vez.',
    gen: (r, l) => {
      const s = digitStr(r, at(l, [3, 3, 4, 4, 5, 5, 6, 7, 8, 9]));
      return mem('mem-inversa', l, { expr: s, seq: [...s].reverse().join(''), ask: 'Escríbela al revés', flash: { frames: [...s], ms: at(l, [1000, 900, 900, 850, 850, 800, 750, 700, 700, 650]), gap: 160 }, steps: tip('Visualiza el número completo y léelo desde el final.'), think: 1200 });
    },
  },
  {
    id: 'mem-cantidades', name: 'Cantidades', desc: 'Retén varios importes y responde sobre ellos.', tip: 'Asocia cada cantidad con su concepto en una imagen concreta.',
    gen: (r, l) => {
      const n = at(l, [2, 2, 3, 3, 3, 4, 4, 5, 5, 6]);
      const names = r.sample(['Renta', 'Luz', 'Agua', 'Internet', 'Súper', 'Gasolina', 'Seguro', 'Colegiatura', 'Ahorro'], n);
      const step = at(l, [100, 50, 50, 50, 10, 10, 10, 10, 5, 5]);
      const hi = at(l, [9, 19, 19, 40, 95, 99, 150, 250, 500, 900]);
      const vs = names.map(() => r.int(2, hi) * step);
      const i = r.int(0, n - 1);
      const flash = { frames: names.map((x, k) => `${x}\n${mxn(vs[k])}`), ms: at(l, [1800, 1700, 1700, 1600, 1500, 1500, 1400, 1300, 1200, 1100]), gap: 200 };
      if (l >= 4 && r.bool(0.6)) {
        const j = r.where(0, n - 1, (x) => x !== i);
        return mem('mem-cantidades', l, { expr: `${f(vs[i])} + ${f(vs[j])}`, ask: `¿Cuánto suman ${names[i]} y ${names[j]}?`, flash, steps: reduceSteps(`${f(vs[i])} + ${f(vs[j])}`), think: 2500 });
      }
      return mem('mem-cantidades', l, { expr: f(vs[i]), ask: `¿Cuánto era ${names[i]}?`, flash, steps: tip(`${names[i]}: ${mxn(vs[i])}`), think: 600 });
    },
  },
  {
    id: 'mem-flash', name: 'Suma relámpago', desc: 'Suma números que aparecen y desaparecen.', tip: 'Guarda sólo el acumulado. En cuanto sumas un número, suéltalo.',
    gen: (r, l) => {
      const n = at(l, [3, 3, 4, 4, 5, 5, 5, 6, 7, 8]);
      const [a, b] = l <= 3 ? [1, 9] : l <= 5 ? [2, 20] : l <= 8 ? [10, 99] : [20, 150];
      const xs = Array.from({ length: n }, () => r.int(a, b));
      const expr = xs.join(' + ');
      return mem('mem-flash', l, { expr, ask: '¿Cuánto suman?', flash: { frames: xs.map(String), ms: at(l, [1300, 1100, 1100, 950, 1300, 1100, 1300, 1200, 1100, 1000]), gap: 150 }, steps: reduceSteps(expr) });
    },
  },
  {
    id: 'mem-parciales', name: 'Resultados parciales', desc: 'Resuelve A, guárdalo, resuelve B y combínalos.', tip: 'Di en voz baja «A veintitrés» y sigue: ponerle nombre al dato lo fija.',
    gen: (r, l) => {
      const m = (): string => (l <= 3 ? `${r.int(3, 19)} + ${r.int(3, 19)}` : l <= 6 ? r.pick([`${r.int(3, 9)} × ${r.int(3, 9)}`, `${r.int(12, 60)} + ${r.int(12, 39)}`]) : r.pick([`${r.int(12, 29)} × ${r.int(3, 8)}`, `${r.int(100, 300)} − ${r.int(12, 95)}`]));
      const n = l >= 6 ? 3 : 2;
      const ex = Array.from({ length: n }, m);
      const vals = ex.map((x) => evalExpr(x));
      const minus = n === 2 && vals[0].cmp(vals[1]) > 0 && r.bool(0.4);
      const expr = ex.map((x) => `(${x})`).join(minus ? ' − ' : ' + ');
      const L = ['A', 'B', 'C'];
      return mem('mem-parciales', l, { expr, ask: `¿Cuánto es ${L.slice(0, n).join(minus ? ' − ' : ' + ')}?`, flash: { frames: ex.map((x, i) => `${L[i]}\n${x}`), ms: at(l, [3200, 3000, 2800, 3200, 3000, 3200, 4200, 4000, 3800, 3500]), gap: 250 }, steps: reduceSteps(expr), think: 2500 });
    },
  },
  {
    id: 'mem-series', name: 'Series', desc: 'Continúa progresiones y ordena cifras de memoria.', tip: 'Encuentra primero el salto entre dos términos; después sólo aplica el salto.',
    gen: (r, l) => {
      if (l % 2 === 0) {
        const s = digitStr(r, at(l, [4, 4, 4, 5, 5, 6, 6, 7, 8, 8]));
        const up = r.bool();
        const v = [...s].sort((a, b) => (up ? +a - +b : +b - +a)).join('');
        return mem('mem-series', l, { expr: s, seq: v, ask: `Escribe las cifras de ${up ? 'menor a mayor' : 'mayor a menor'}`, flash: { frames: [...s], ms: at(l, [1000, 950, 900, 900, 850, 800, 800, 750, 700, 700]), gap: 160 }, steps: tip(`Ordenadas: ${v}`), think: 1500 });
      }
      const d = r.int(2, l <= 3 ? 9 : l <= 6 ? 19 : 47) * (r.bool() ? 1 : -1);
      const start = d < 0 ? r.int(-d * 6, -d * 6 + 60) : r.int(3, 60);
      const xs = [0, 1, 2, 3].map((i) => start + d * i);
      const expr = `${xs[3]} ${d < 0 ? '−' : '+'} ${Math.abs(d)}`;
      return mem('mem-series', l, { expr, ask: '¿Qué número sigue?', flash: { frames: xs.map(String), ms: at(l, [1400, 1300, 1200, 1100, 1000, 1000, 900, 850, 800, 750]), gap: 150 }, steps: reduceSteps(expr), think: 1200 });
    },
  },
  {
    id: 'mem-cadena', name: 'Cadena de operaciones', desc: 'Sigue un cálculo de varios pasos sin verlo completo.', tip: 'Actualiza el resultado en cada paso; no guardes la operación, sólo el número.',
    gen: (r, l) => {
      const n = at(l, [2, 3, 3, 4, 4, 5, 5, 6, 7, 8]);
      let v = r.int(3, 12);
      const frames = [`Empieza en\n${v}`];
      let expr = String(v);
      for (let i = 0; i < n; i++) {
        const big = l >= 6 ? 25 : 12;
        const ops: [string, number][] = [['+', r.int(3, big)]];
        if (v > 8) ops.push(['−', r.int(2, Math.min(v - 1, big))]);
        if (v <= (l >= 5 ? 30 : 12)) ops.push(['×', r.int(2, l >= 5 ? 6 : 4)]);
        for (const p of [2, 3, 4, 5]) if (v % p === 0 && v / p > 1) ops.push(['÷', p]);
        const [o, k] = r.pick(ops);
        expr = `${i ? `(${expr})` : expr} ${o} ${k}`;
        v = o === '+' ? v + k : o === '−' ? v - k : o === '×' ? v * k : v / k;
        frames.push(`${o} ${k}`);
      }
      return mem('mem-cadena', l, { expr, ask: '¿Resultado final?', flash: { frames, ms: at(l, [2000, 1900, 1700, 1600, 1600, 1500, 1400, 1300, 1200, 1100]), gap: 180 }, steps: reduceSteps(expr) });
    },
  },
  {
    id: 'mem-visual', name: 'Visualización', desc: 'Manipula un número que ya no está en pantalla.', tip: 'Dibuja el número en una pizarra imaginaria y cambia las cifras ahí.',
    gen: (r, l) => {
      const s = digitStr(r, at(l, [3, 3, 4, 4, 4, 5, 5, 6, 6, 7]));
      const flash = { frames: [s], ms: at(l, [1800, 1500, 1800, 1600, 1400, 1700, 1500, 1700, 1500, 1500]), gap: 200 };
      const go = (ask: string, v: string) => mem('mem-visual', l, { expr: s, seq: v, ask, flash, steps: tip(`${s} → ${v}`), think: 2200 });
      const k = r.int(0, l >= 3 ? 3 : 1);
      if (k === 0) {
        const i = r.int(0, Math.min(s.length, 5) - 1);
        return go(`¿Qué cifra estaba en las ${['unidades', 'decenas', 'centenas', 'unidades de millar', 'decenas de millar'][i]}?`, s[s.length - 1 - i]);
      }
      if (k === 1) return go('Intercambia la primera y la última cifra', s[s.length - 1] + s.slice(1, -1) + s[0]);
      if (k === 2) return go('Suma 1 a cada cifra (9 pasa a 0)', [...s].map((c) => (+c + 1) % 10).join(''));
      return go('Escribe sólo las cifras pares, en orden (0 cuenta; si no hay, escribe 0)', [...s].filter((c) => +c % 2 === 0).join('') || '0');
    },
  },
];
export const MEM_BY_ID = Object.fromEntries(MEM_GAMES.map((g) => [g.id, g])) as Record<string, MemGame>;
