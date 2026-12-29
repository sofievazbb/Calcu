import { Rng } from './rng';
import { gcd, mxn, Q } from './rational';
import { FIN, FIN_TECHS } from './finance';
import { MEM_GAMES } from './memory';
import { SORO_SKILLS, type SoroProblem } from './soroban';
import {
  add, addMany, build, cbrt, combo, cube, decAdd, decDiv, decMul, div, divRem, estimate, f, frac, mul, pct, pctSteps,
  power, S, simplify, sqrt, sqrtEst, square, sub, val,
} from './ops';
import type { Category, Exercise, Step } from './types';

export type Gen = (r: Rng, st: number) => Exercise;
const L = <T,>(st: number, a: T, b: T, c: T) => [a, b, c][st - 1];
const lv = (e: Exercise, lvl: number): Exercise => ({ ...e, lvl });
const dec = (r: Rng, a: number, b: number, p: number) => {
  const n = r.where(a, b, (x) => x % 10 !== 0);
  return (n / 10 ** p).toFixed(p);
};
const wordPct = (tech: string, lvl: number, text: string, expr: string, steps: Step[], unit: '$' | '%') => build({ cat: 'porcentaje', tech, lvl, text, expr, steps, unit });

/** Un generador por técnica. `st` = 1 guiado, 2 independiente, 3 dominio. */
export const TECH_GEN: Record<string, Gen> = {
  /* sumas y restas */
  descomposicion: (r, st) => (r.bool(0.7) ? add(r.int(...L<[number, number]>(st, [21, 69], [101, 699], [1001, 6999])), r.int(...L<[number, number]>(st, [12, 49], [21, 199], [112, 1999])), L(st, 3, 5, 8), 'descomposicion') : sub(r.int(...L<[number, number]>(st, [60, 99], [300, 999], [2000, 9999])), r.int(...L<[number, number]>(st, [12, 49], [21, 199], [112, 1999])), L(st, 3, 5, 8), 'descomposicion')),
  complementos: (r, st) => {
    const B = L(st, 100, 1000, r.pick([1000, 10000]));
    return sub(B, r.where(B / 10 + 1, B - 2, (x) => x % 10 !== 0), L(st, 2, 4, 6), 'complementos');
  },
  compensacion: (r, st) => {
    const near = L(st, r.int(2, 8) * 10 - r.int(1, 2), r.int(1, 9) * 100 - r.int(1, 5), r.int(2, 9) * 1000 - r.int(1, 12) * 1);
    const y = r.int(...L<[number, number]>(st, [13, 68], [124, 789], [1243, 5789]));
    if (st === 3) {
      const R = Math.ceil(near / 100) * 100;
      const k = R - near;
      return build({ cat: 'suma', tech: 'compensacion', lvl: 8, expr: `${f(near)} + ${f(y)}`, steps: [S(`¿Cuánto le falta a ${f(near)} para ${f(R)}?`, `${f(R)} − ${f(near)}`), S(`Pásale esa cantidad desde ${f(y)}`, `${f(y)} − ${k}`), S('Suma los números ya equilibrados', `${f(R)} + ${f(y - k)}`)] });
    }
    return add(near, y, L(st, 3, 5, 8), 'compensacion');
  },
  redondeo: (r, st) => {
    const n = () => L(st, r.int(2, 8) * 10 - r.int(1, 3), r.int(1, 8) * 100 - r.int(1, 9), r.int(2, 9) * 100 - r.int(2, 18));
    return add(n(), n(), L(st, 3, 5, 6), 'redondeo');
  },
  'izq-der': (r, st) => add(r.int(...L<[number, number]>(st, [21, 78], [123, 789], [1234, 7899])), r.int(...L<[number, number]>(st, [21, 78], [123, 789], [1234, 7899])), L(st, 3, 6, 8), 'izq-der'),
  agrupacion: (r, st) => {
    const pairs = L(st, 1, 2, 2);
    const xs: number[] = [];
    for (let i = 0; i < pairs; i++) {
      const t = r.int(...L<[number, number]>(st, [3, 9], [4, 15], [10, 30])) * 10;
      const a = r.where(11, t - 5, (x) => x % 10 !== 0);
      xs.push(a, t - a);
    }
    if (st !== 2) xs.push(r.int(11, 49));
    return addMany(r.shuffle(xs), L(st, 4, 6, 7));
  },
  'resta-complementos': (r, st) => {
    const a = L(st, r.int(5, 12) * 10 + r.int(1, 4), r.int(3, 9) * 100 + r.int(1, 39), r.int(2, 9) * 1000 + r.int(1, 99));
    const b = L(st, a - r.int(16, 38), a - r.int(38, 280), a - r.int(150, 1600));
    return sub(a, b % 10 === 0 ? b - 3 : b, L(st, 3, 5, 8), 'resta-complementos');
  },
  'dif-constantes': (r, st) => {
    const b = L(st, r.int(2, 6) * 10 - r.int(1, 3), r.int(1, 6) * 100 - r.int(1, 6), r.int(3, 9) * 100 - r.int(2, 12));
    return sub(b + r.int(...L<[number, number]>(st, [12, 45], [58, 380], [240, 2900])), b, L(st, 3, 5, 7), 'dif-constantes');
  },
  consecutivos: (r, st) => {
    const n = L(st, 5, r.int(5, 9), r.int(8, 20));
    const step = st === 3 ? r.pick([1, 2, 5]) : 1;
    const a = st === 1 ? r.int(1, 20) : r.int(2, 40);
    const z = a + (n - 1) * step;
    const xs = Array.from({ length: n }, (_, i) => a + i * step);
    const long = n > 7;
    const expr = `(${a} + ${z}) × ${n} ÷ 2`;
    return build({
      cat: 'suma', tech: 'consecutivos', lvl: L(st, 4, 6, 8), expr: long ? expr : xs.join(' + '),
      text: long ? `Suma: ${xs.slice(0, 3).join(' + ')} + … + ${z}  (${n} términos)` : undefined,
      steps: [S('Suma el primero y el último', `${a} + ${z}`), S(`Hay ${n} términos: multiplica`, `${a + z} × ${n}`), S('Cada pareja se contó dos veces', `${f((a + z) * n)} ÷ 2`)],
    });
  },
  /* multiplicación */
  'por-10-100': (r, st) => (st === 1 ? mul(r.int(12, 99), r.pick([10, 100]), 1, 'por-10-100') : (() => {
    const a = dec(r, 11, 999, st === 2 ? 1 : 2);
    const p = r.pick([10, 100, 1000]);
    const n = String(p).length - 1;
    return r.bool()
      ? build({ cat: 'decimal', tech: 'por-10-100', lvl: 3, expr: `${a} × ${f(p)}`, steps: [S(`Recorre el punto ${n === 1 ? 'un lugar' : `${n} lugares`} a la derecha`, `${a} × ${f(p)}`)] })
      : build({ cat: 'decimal', tech: 'por-10-100', lvl: 4, expr: `${a} ÷ ${f(p)}`, steps: [S(`Recorre el punto ${n === 1 ? 'un lugar' : `${n} lugares`} a la izquierda`, `${a} ÷ ${f(p)}`)] });
  })()),
  'por-5-50': (r, st) => mul(r.int(...L<[number, number]>(st, [12, 88], [25, 480], [111, 999])), L(st, 5, r.pick([5, 50]), 50), L(st, 3, 5, 6), 'por-5-50'),
  'por-25': (r, st) => mul(L(st, r.int(3, 22) * 4, r.int(13, 99), r.int(101, 499)), 25, L(st, 4, 6, 8), 'por-25'),
  'por-9': (r, st) => mul(r.int(...L<[number, number]>(st, [12, 49], [23, 99], [101, 399])), st === 1 ? 9 : r.pick([9, 99]), L(st, 4, 5, 7), 'por-9'),
  'por-11': (r, st) => mul(L(st, r.where(12, 81, (x) => (x % 10) + Math.floor(x / 10) < 10), r.int(38, 99), r.int(112, 899)), 11, L(st, 4, 5, 7), 'por-11'),
  'descomp-factores': (r, st) => mul(r.int(...L<[number, number]>(st, [13, 35], [23, 75], [105, 260])), r.pick(L(st, [12, 14, 15, 16], [15, 18, 24, 35], [12, 15, 18, 36])), L(st, 5, 7, 9), 'descomp-factores'),
  distributiva: (r, st) => mul(r.where(...(L<[number, number]>(st, [13, 49], [34, 98], [123, 789])), (x) => x % 10 !== 0), r.int(...L<[number, number]>(st, [3, 6], [6, 9], [4, 9])), L(st, 3, 4, 6), 'distributiva'),
  'compensacion-mul': (r, st) => mul(L(st, r.int(2, 9) * 10 - 1, r.int(2, 9) * 10 + r.pick([-2, -1, 1]), r.int(2, 6) * 100 - r.int(1, 2)), r.int(...L<[number, number]>(st, [3, 9], [12, 25], [4, 15])), L(st, 4, 7, 8), 'compensacion-mul'),
  'base-100': (r, st) => {
    const B = L(st, 100, 100, r.pick([100, 1000]));
    const d = () => (st === 1 ? -r.int(1, 9) : r.int(1, 12) * r.pick([-1, 1]));
    return mul(B + d(), B + d(), L(st, 6, 8, 10), 'base-100');
  },
  'dos-cifras': (r, st) => {
    const n = (a: number, b: number) => r.where(a, b, (x) => x % 10 > 0);
    return st === 1 ? mul(n(12, 24), n(12, 24), 6, 'dos-cifras') : st === 2 ? mul(n(21, 56), n(13, 48), 7, 'dos-cifras') : mul(n(34, 97), n(34, 97), 8, 'dos-cifras');
  },
  'tres-cifras': (r, st) => mul(r.int(...L<[number, number]>(st, [112, 320], [134, 640], [234, 890])), r.where(...(L<[number, number]>(st, [12, 25], [23, 68], [112, 389])), (x) => x % 10 > 0), L(st, 8, 9, 10), 'tres-cifras'),
  'cuad-5': (r, st) => {
    const t = r.int(1, L(st, 6, 9, 12));
    if (st === 1 || r.bool(0.4)) return square(t * 10 + 5, 5, 'cuad-5');
    const u = r.int(1, 4);
    return mul(t * 10 + u, t * 10 + 10 - u, L(st, 5, 6, 8), 'cuad-5');
  },
  duplicar: (r, st) => mul(r.pick(L(st, [4, 8, 12, 14], [16, 18, 24, 32], [16, 32, 48, 64])), r.pick(L(st, [15, 25, 35, 45], [35, 45, 55, 75], [125, 175, 225, 375])), L(st, 5, 6, 8), 'duplicar'),
  'dif-cuadrados': (r, st) => {
    const m = L(st, r.int(2, 5) * 10, r.int(3, 9) * 10, r.int(10, 20) * 10);
    const d = r.int(1, L(st, 4, 6, 8));
    return mul(m - d, m + d, L(st, 6, 7, 9), 'dif-cuadrados');
  },
  /* división */
  'div-descomp': (r, st) => {
    const d = r.int(3, 9);
    return div(d * r.where(...(L<[number, number]>(st, [12, 29], [31, 99], [112, 899])), (x) => x % 10 !== 0), d, L(st, 3, 5, 7), 'div-descomp');
  },
  'div-factores': (r, st) => {
    const d = r.pick(L(st, [12, 14, 15, 16], [18, 24, 28, 35], [36, 42, 48, 72]));
    return div(d * r.int(...L<[number, number]>(st, [5, 20], [12, 45], [14, 85])), d, L(st, 6, 7, 9), 'div-factores');
  },
  'div-5-25-50': (r, st) => {
    const d = r.pick(L(st, [5, 100], [5, 25, 50], [25, 50, 125]));
    const n = st === 1 ? r.int(12, 99) * 5 : r.int(23, 480) * (d === 125 ? 25 : 5);
    return div(n, d, L(st, 4, 5, 7), 'div-5-25-50');
  },
  divisibilidad: (r, st) => {
    const d = r.pick(L(st, [3, 4, 9], [4, 6, 8, 9], [7, 8, 9, 11, 12]));
    const [a, b] = L<[number, number]>(st, [101, 999], [1001, 9999], [10001, 99999]);
    const good = r.where(a, b, (x) => x % d === 0 && x % 10 !== 0);
    const bad = Array.from({ length: 3 }, () => r.where(a, b, (x) => x % d !== 0 && x % 10 !== 0 && Math.abs((x % d) - d / 2) <= d / 2));
    const opts = r.shuffle([good, ...new Set(bad)]);
    const ds = [...String(good)];
    const last = (n: number) => good % 10 ** n;
    const rule: Record<number, Step[]> = {
      3: [S('Suma las cifras', ds.join(' + ')), S('¿Es múltiplo de 3?', `${ds.reduce((x, y) => x + +y, 0)} ÷ 3`)],
      9: [S('Suma las cifras', ds.join(' + ')), S('¿Es múltiplo de 9?', `${ds.reduce((x, y) => x + +y, 0)} ÷ 9`)],
      4: [S('Sólo importan las dos últimas cifras', `${last(2)} ÷ 4`)],
      8: [S('Sólo importan las tres últimas cifras', `${last(3)} ÷ 8`)],
      6: [S('Debe ser par: divide entre 2', `${f(good)} ÷ 2`), S('Y sus cifras sumar un múltiplo de 3', `(${ds.join(' + ')}) ÷ 3`)],
      7: [S('Quita la última cifra, duplícala y réstala', `${f(Math.floor(good / 10))} − 2 × ${good % 10}`), S('Si eso es múltiplo de 7, el número también', `${Math.floor(good / 10) - 2 * (good % 10) < 0 ? `(${f(Math.floor(good / 10) - 2 * (good % 10))})` : f(Math.floor(good / 10) - 2 * (good % 10))} ÷ 7`)],
      11: [S('Suma y resta las cifras alternadas', ds.slice().reverse().map((c, i) => (i ? (i % 2 ? '− ' : '+ ') : '') + c).join(' ')), { t: 'Da 0 o un múltiplo de 11: es divisible.' }],
      12: [S('Divisible entre 4: mira las dos últimas', `${last(2)} ÷ 4`), S('Y entre 3: suma las cifras', `(${ds.join(' + ')}) ÷ 3`)],
    };
    return build({
      cat: 'division', tech: 'divisibilidad', lvl: L(st, 3, 5, 7), expr: `${f(good)} ÷ ${d}`, text: `¿Cuál de estos números es divisible entre ${d}?`,
      ans: { k: 'choice', options: opts.map((x) => f(x)), i: opts.indexOf(good) }, steps: rule[d],
    });
  },
  simplificar: (r, st) => {
    const b = r.int(...L<[number, number]>(st, [3, 9], [5, 13], [7, 17]));
    const a = r.where(1, b - 1, (x) => gcd(x, b) === 1);
    const k = r.pick(L(st, [2, 3, 5, 10], [4, 6, 12, 15], [12, 14, 18, 21, 24]));
    return simplify(a * k, b * k, L(st, 2, 5, 7));
  },
  residuos: (r, st) => {
    const d = r.int(...L<[number, number]>(st, [3, 9], [6, 9], [11, 19]));
    return divRem(d * r.int(...L<[number, number]>(st, [6, 18], [21, 89], [12, 68])) + r.int(1, d - 1), d, L(st, 4, 6, 8));
  },
  'div-decimal': (r, st) => {
    if (st === 1) {
      const d = r.pick([2, 4, 5]);
      return div(r.where(11, 79, (x) => x % d !== 0), d, 5, 'div-decimal');
    }
    if (st === 2 && r.bool()) return div(r.where(21, 199, (x) => x % 8 !== 0), 8, 7, 'div-decimal');
    const b = r.pick(st === 2 ? ['0.5', '0.2', '0.25'] : ['0.25', '0.4', '0.05', '1.5', '1.2']);
    const a = val(`${b} × ${r.int(6, st === 2 ? 48 : 85)}`);
    return decDiv(f(a).replace(/,/g, ''), b, L(st, 5, 7, 9));
  },
  /* porcentajes */
  'pct-base': (r, st) => pct(r.pick(L(st, [10, 50, 25, 20], [5, 15, 25, 30, 75], [1, 15, 30, 35, 40, 75])), r.int(...L<[number, number]>(st, [2, 24], [3, 48], [11, 99])) * L(st, 20, 20, 40), L(st, 2, 3, 5), 'pct-base'),
  'pct-noconv': (r, st) => pct(r.pick(L(st, [11, 12, 21, 9], [17, 23, 37, 68, 13, 19, 42], [17, 23, 37, 68, 27, 46, 83, 94])), L(st, r.int(1, 9) * 100, r.int(2, 24) * 50, r.int(12, 98) * 10), L(st, 5, 6, 7), 'pct-noconv'),
  'pct-conmuta': (r, st) => {
    const n = r.pick(L(st, [50, 25], [25, 50, 20], [25, 75, 15, 30]));
    const p = r.where(4, 88, (x) => (n === 25 || n === 75 ? x % 4 === 0 : x % 2 === 0) && x % 10 !== 0 && x !== n);
    return pct(p, n, L(st, 4, 5, 6), 'pct-conmuta');
  },
  'pct-sucesivos': (r, st) => {
    const b = r.int(1, L(st, 5, 20, 30)) * L(st, 200, 100, 100);
    const a = r.pick(L(st, [10, 20, 50], [10, 20, 25, 30], [5, 15, 20, 30]));
    const c = r.pick(L(st, [10, 20, 50], [10, 20, 5], [5, 10, 12]));
    if (st > 1 && r.bool(0.45)) {
      const up = val(`${a} + ${c} + ${a} × ${c} ÷ 100`);
      const down = val(`${a} + ${c} − ${a} × ${c} ÷ 100`);
      const inc = r.bool();
      return wordPct('pct-sucesivos', L(st, 6, 7, 9), inc ? `Un precio sube ${a}% y después ${c}%. ¿Cuál fue el aumento total?` : `Una tienda aplica ${a}% de descuento y luego otro ${c}%. ¿Cuál es el descuento total?`,
        inc ? `((1 + ${a}%) × (1 + ${c}%) − 1) × 100` : `(1 − (1 − ${a}%) × (1 − ${c}%)) × 100`,
        [S('Suma los porcentajes', `${a} + ${c}`), S('Efecto cruzado: su producto entre 100', `${a} × ${c} ÷ 100`), S(inc ? 'Al subir dos veces, se agrega' : 'Al bajar dos veces, se quita', `${a + c} ${inc ? '+' : '−'} ${f(inc ? up.sub(a + c) : new Q(BigInt(a + c)).sub(down))}`)], '%');
    }
    const m = val(`${b} × ${100 - a} ÷ 100`);
    return wordPct('pct-sucesivos', L(st, 5, 7, 8), `Un producto de ${mxn(b)} tiene ${a}% de descuento y, en caja, ${c}% adicional. ¿Cuánto pagas?`, `${f(b)} × (1 − ${a}%) × (1 − ${c}%)`,
      [S('Primer descuento', `${a}% de ${f(b)}`), S('Precio intermedio', `${f(b)} − ${f(val(`${a}% de ${b}`))}`), S('Segundo descuento, sobre el nuevo precio', `${c}% de ${f(m)}`), S('Precio final', `${f(m)} − ${f(m.mul(c).div(100))}`)], '$');
  },
  'pct-cambio': (r, st) => {
    const ctx = r.pick([['Un sueldo de', 'sube', 'baja', 10], ['Una renta de', 'aumenta', 'disminuye', 10], ['Unas ventas de', 'crecen', 'caen', 100], ['Un precio de', 'aumenta', 'disminuye', 1]] as const);
    const b = r.int(...L<[number, number]>(st, [2, 20], [3, 40], [11, 95])) * L(st, 100, 50, 20) * ctx[3];
    const p = r.pick(L(st, [10, 20, 25, 50], [5, 15, 30, 35], [8, 12, 18, 35, 45]));
    const up = r.bool();
    const d = val(`${p}% de ${b}`);
    return wordPct('pct-cambio', L(st, 4, 5, 7), `${ctx[0]} ${mxn(b)} ${ctx[up ? 1 : 2]} ${p}%. ¿En cuánto queda?`, `${f(b)} × (1 ${up ? '+' : '−'} ${p}%)`,
      [...pctSteps(p, b), S(up ? 'Súmalo al original' : 'Réstalo del original', `${f(b)} ${up ? '+' : '−'} ${f(d)}`)], '$');
  },
  'pct-variacion': (r, st) => {
    const a = r.pick(L(st, [50, 100, 200, 500], [40, 80, 160, 250, 400], [120, 150, 240, 320, 750]));
    const p = r.pick(L(st, [10, 20, 50], [15, 25, 30, 45], [7.5, 12.5, 35, 65]));
    const up = r.bool(0.6);
    const d = val(`${a} × ${p}%`);
    const b = up ? d.add(a) : Q.of(a).sub(d);
    return wordPct('pct-variacion', L(st, 5, 6, 8), `Un indicador pasó de ${a} a ${f(b)}. ¿Cuál fue la variación porcentual? (usa − si bajó)`, `(${f(b)} − ${a}) ÷ ${a} × 100`,
      [S('Cambio', `${f(b)} − ${a}`), S('1% del valor inicial', `${a} ÷ 100`), S('¿Cuántos 1% caben en el cambio?', `${up ? '' : '−'}${f(d)} ÷ ${f(Q.of(a).div(100))}`)], '%');
  },
  proporciones: (r, st) => {
    const [x, y] = r.pick(L(st, [[1, 2], [1, 3], [2, 3], [1, 4]], [[2, 3], [3, 5], [3, 4], [2, 7]], [[3, 7], [5, 7], [4, 9], [5, 8]]));
    const u = r.int(...L<[number, number]>(st, [2, 12], [6, 40], [12, 95])) * L(st, 100, 50, 20);
    const t = u * (x + y);
    const big = r.bool();
    return wordPct('proporciones', L(st, 4, 6, 7), `Dos socios reparten ${mxn(t)} en proporción ${x} a ${y}. ¿Cuánto recibe el que tiene la parte ${big ? 'mayor' : 'menor'}?`, `${f(t)} × ${big ? y : x} ÷ ${x + y}`,
      [S('Partes en total', `${x} + ${y}`), S('Valor de cada parte', `${f(t)} ÷ ${x + y}`), S('Multiplica por sus partes', `${f(u)} × ${big ? y : x}`)], '$');
  },
  descuentos: FIN.descuentos,
  impuestos: FIN.impuestos,
  'regla-3': FIN['regla-3'],
  ...Object.fromEntries(FIN_TECHS.map((t) => [t, FIN[t]])),
  /* potencias y raíces */
  cuadrados: (r, st) => square(r.where(...(L<[number, number]>(st, [13, 32], [22, 69], [41, 98])), (x) => x % 10 !== 0 && x % 10 !== 5), L(st, 4, 6, 8), 'cuadrados'),
  cubos: (r, st) => cube(r.pick(L(st, [3, 4, 5, 6, 7], [6, 7, 8, 13, 15], [13, 14, 15, 16, 18, 25])), L(st, 4, 6, 9)),
  potencias: (r, st) => {
    const [b, e] = r.pick(L<[number, number][]>(st, [[2, 4], [2, 5], [3, 3], [5, 3], [10, 4], [2, 6]], [[2, 7], [2, 8], [3, 4], [5, 4], [2, 9], [10, 6], [3, 5]], [[2, 10], [2, 12], [3, 6], [5, 5], [2, 11], [2, 13], [3, 7]]));
    return power(b, e, L(st, 3, 5, 7));
  },
  'pot-cerca-10': (r, st) => (st === 1 ? r.bool() ? square(r.pick([11, 12, 13]), 4, 'pot-cerca-10') : cube(r.pick([9, 11]), 5) : r.bool(0.75) ? square(r.where(...(L<[number, number]>(st, [90, 109], [91, 109], [88, 112])), (x) => x !== 100), L(st, 5, 7, 8), 'pot-cerca-10') : cube(r.pick([9, 11, 12]), 7)),
  'raices-exactas': (r, st) => sqrt(r.where(...(L<[number, number]>(st, [8, 20], [15, 45], [32, 99])), () => true), L(st, 3, 5, 8)),
  'raices-est': (r, st) => sqrtEst(r.where(...(L<[number, number]>(st, [5, 99], [60, 400], [300, 2500])), (x) => !Number.isInteger(Math.sqrt(x))), L(st, 6, 7, 9), L(st, 0.03, 0.015, 0.01)),
  'raices-cubicas': (r, st) => cbrt(r.where(...(L<[number, number]>(st, [2, 12], [11, 49], [21, 99])), (x) => x <= 10 || x % 10 !== 0), L(st, 4, 7, 9)),
  /* fracciones, decimales, combinadas */
  fracciones: (r, st) => {
    const fr = (lo: number, hi: number): [number, number] => {
      const b = r.int(lo, hi);
      return [r.where(1, b - 1, (x) => gcd(x, b) === 1), b];
    };
    const op = r.pick(L(st, ['+', '−', '×'] as const, ['+', '−', '×', '÷'] as const, ['+', '−', '×', '÷'] as const));
    let [a, b] = fr(2, L(st, 5, 8, 12));
    let [c, d] = fr(2, L(st, 5, 8, 12));
    if (st === 1 && op !== '×') d = b, (c = r.where(1, d - 1, (x) => gcd(x, d) === 1));
    if (op === '−') {
      if (a * d < c * b) [a, b, c, d] = [c, d, a, b];
      if (a * d === c * b) return frac(3, 4, '−', 1, st === 1 ? 4 : 3, L(st, 2, 6, 8));
    }
    return frac(a, b, op, c, d, op === '÷' ? L(st, 5, 7, 8) : L(st, 2, 5, 8));
  },
  decimales: (r, st) => {
    const k = r.int(0, 2);
    if (k === 0) return decAdd(dec(r, 12, 99, 1), '+', dec(r, st === 1 ? 11 : 110, st === 1 ? 79 : 990, st === 1 ? 1 : 2), L(st, 2, 5, 6));
    if (k === 1) {
      const a = dec(r, L(st, 51, 501, 2001), L(st, 99, 999, 9999), L(st, 1, 2, 2));
      return decAdd(a, '−', dec(r, 11, L(st, 49, 49, 199), 1), L(st, 3, 5, 7));
    }
    return decMul(dec(r, L(st, 2, 11, 12), L(st, 9, 35, 85), 1), dec(r, 2, L(st, 9, 9, 25), 1), L(st, 4, 7, 8));
  },
  jerarquia: (r, st) => {
    const [a, b, c, d] = [r.int(2, 9), r.int(3, 9), r.int(2, 9), r.int(2, 5)];
    const forms = L(st,
      [`${a * 5} + ${b} × ${c}`, `${b * c + a} − ${b} × ${c}`, `(${a} + ${b}) × ${c}`, `${b * c} ÷ ${c} + ${a}`],
      [`${a} × ${b} + ${c} × ${d}`, `${a} + ${b} × ${d}²`, `(${a + b} − ${a}) × ${c} + ${d}`, `${b * c} ÷ ${c} × ${a} + ${d}²`],
      [`${a} × (${b} + ${c})² ÷ ${a}`, `√${(b + c) ** 2} × ${d} + ${a}²`, `(${a}² + ${b}²) × ${d} − ${c} × ${b}`, `${d}³ + ${b} × (${c + a} − ${a})`],
    );
    return combo(r.pick(forms), L(st, 3, 5, 7), 'jerarquia');
  },
  combinadas: (r, st) => {
    const p = r.pick([10, 20, 25, 50]);
    const [a, b, c] = [r.int(12, 48), r.int(3, 9), r.int(12, 60)];
    const forms = L(st,
      [`${a} × ${b} + ${c}`, `${a * b} ÷ ${b} − ${Math.min(a - 1, r.int(3, 11))}`, `${r.int(100, 300)} − ${a} × ${r.int(2, 4)}`],
      [`${p}% de ${r.int(4, 24) * 20} + ${a}`, `(${a} + ${c}) × ${b} − ${c}`, `${a} × ${b} − ${r.int(11, 19)} × ${r.int(2, 5)}`, `√${r.int(6, 15) ** 2} × ${a} + ${c}`],
      [`${p}% de (${a * 20} + ${b * 20}) − ${b}²`, `(${a}² − ${b}²) ÷ (${a} − ${b})`, `${a} × ${r.int(12, 19)} + ${c} × ${b}`, `√${r.int(12, 25) ** 2} × ${b}² − ${r.int(2, 6)}³`],
    );
    return combo(r.pick(forms), L(st, 5, 7, 9), 'combinadas');
  },
  estimacion: (r, st) => estim(r, L(st, 3, 6, 9)),
};

function estim(r: Rng, lvl: number): Exercise {
  const tol = lvl <= 3 ? 0.1 : lvl <= 6 ? 0.07 : lvl <= 8 ? 0.05 : 0.04;
  const j = (n: number, w: number) => n + r.where(-w, w, (x) => x !== 0);
  for (let i = 0; i < 60; i++) {
    const k = lvl <= 2 ? 0 : r.int(0, 3);
    let e: Exercise;
    if (k === 0) {
      const m = lvl <= 4 ? 100 : 1000;
      const [a, b, c] = [r.int(2, 9) * m, r.int(2, 9) * m, r.int(2, 9) * m];
      const w = m * 0.12;
      const [x, y, z] = [j(a, w), j(b, w), j(c, w)];
      e = lvl <= 2 ? estimate(`${f(x)} + ${f(y)}`, `${f(a)} + ${f(b)}`, lvl, tol, 'Redondea cada número a su cifra principal') : estimate(`${f(x)} + ${f(y)} + ${f(z)}`, `${f(a)} + ${f(b)} + ${f(c)}`, lvl, tol, 'Redondea cada número a su cifra principal');
    } else if (k === 1) {
      const [a, b] = lvl <= 5 ? [r.int(2, 9) * 10, r.int(2, 9) * 10] : [r.int(2, 9) * 100, r.int(2, 9) * 10];
      e = estimate(`${f(j(a, a > 99 ? 14 : 1))} × ${f(j(b, 1))}`, `${f(a)} × ${f(b)}`, lvl, tol, 'Redondea uno hacia arriba y otro hacia abajo si puedes: los errores se cancelan');
    } else if (k === 2) {
      const [d, q] = [r.int(2, 9) * (lvl <= 5 ? 1 : 10), r.int(3, 9) * 10];
      e = estimate(`${f(j(d * q, Math.max(2, Math.floor(d * q * 0.03))))} ÷ ${f(d > 10 ? j(d, 1) : d)}`, `${f(d * q)} ÷ ${f(d)}`, lvl, tol, 'Busca números compatibles: que se dividan exacto');
    } else {
      const [p, n] = [r.pick([10, 20, 25, 30, 50, 75]), r.int(2, 9) * (lvl <= 5 ? 100 : 1000)];
      e = estimate(`${j(p, 1)}% de ${f(j(n, n * 0.02))}`, `${p}% de ${f(n)}`, lvl, tol, 'Acerca el porcentaje y la cantidad a valores conocidos');
    }
    // La estrategia sugerida siempre debe caer dentro del margen aceptado.
    const s = Q.of(e.steps[0].a!);
    const v = Q.of((e.ans as { v: string }).v);
    if (s.sub(v).abs().cmp(v.abs().mul(Q.of(tol * 0.9))) <= 0) return e;
  }
  return estimate('398 + 203', '400 + 200', lvl, tol, 'Redondea cada número a su cifra principal');
}

/* ───────────── generadores por categoría y nivel 1–10 ───────────── */
type LG = (r: Rng) => Exercise;
const T = (id: string, st: number): LG => (r) => TECH_GEN[id](r, st);
const one = (...gs: LG[]): LG => (r) => r.pick(gs)(r);
const noCarry = (r: Rng) => {
  const [a, b, c, d] = [r.int(1, 5), r.int(1, 5), r.int(1, 4), r.int(1, 4)];
  return [a * 10 + b, c * 10 + d];
};
const mix = (r: Rng, k: number, lo: number, hi: number) => Array.from({ length: k }, () => r.int(lo, hi));
const near0 = (r: Rng, a: number, b: number) => r.where(a, b, (x) => x % 10 !== 0);


export const LEVELS: Record<Category, LG[]> = {
  suma: [
    (r) => add(r.int(2, 9), r.int(2, 9), 1),
    one((r) => add(r.int(12, 89), r.int(3, 9), 2), (r) => add(...(noCarry(r) as [number, number]), 2)),
    one((r) => add(near0(r, 14, 49), near0(r, 13, 48), 3), T('compensacion', 1)),
    one((r) => add(near0(r, 26, 89), near0(r, 27, 98), 4), T('agrupacion', 1), T('redondeo', 1)),
    one((r) => add(r.int(112, 689), near0(r, 23, 98), 5), T('compensacion', 2), T('redondeo', 2)),
    one((r) => add(r.int(123, 789), r.int(123, 789), 6), T('agrupacion', 2), T('consecutivos', 2)),
    one((r) => addMany(mix(r, 3, 24, 98), 7), (r) => add(r.int(1100, 6900), r.int(120, 990), 7), T('agrupacion', 3)),
    one((r) => add(r.int(1234, 7899), r.int(1234, 7899), 8), T('consecutivos', 3), T('compensacion', 3)),
    one((r) => addMany(mix(r, 4, 34, 199), 9), (r) => addMany(mix(r, 3, 123, 899), 9)),
    one((r) => add(r.int(12345, 78999), r.int(2345, 38999), 10), (r) => addMany(mix(r, 4, 134, 899), 10), (r) => addMany(mix(r, 6, 27, 99), 10)),
  ],
  resta: [
    (r) => { const b = r.int(2, 9); return sub(b + r.int(1, 9), b, 1); },
    one((r) => sub(r.int(21, 98), r.int(3, 9), 2), (r) => { const [a, b] = noCarry(r); return sub(a + b, b, 2); }),
    one((r) => sub(near0(r, 45, 98), near0(r, 12, 39), 3), T('dif-constantes', 1), T('complementos', 1)),
    one((r) => sub(near0(r, 61, 99), near0(r, 23, 58), 4), T('resta-complementos', 1), T('complementos', 2)),
    one((r) => sub(r.int(212, 989), near0(r, 23, 98), 5), T('dif-constantes', 2), T('complementos', 2)),
    one((r) => sub(r.int(512, 989), r.int(123, 489), 6), T('resta-complementos', 2), T('complementos', 3)),
    one((r) => sub(r.int(1100, 6900), r.int(120, 990), 7), T('dif-constantes', 3)),
    one((r) => sub(r.int(5000, 9899), r.int(1234, 4899), 8), T('resta-complementos', 3)),
    one((r) => { const a = r.int(2000, 9000); const b = r.int(234, 899); return combo2(`${f(a)} − ${f(b)} − ${f(r.int(123, 899))}`, 9); }, (r) => sub(r.int(12000, 38000), r.int(1234, 9899), 9)),
    one((r) => sub(r.int(42345, 98999), r.int(12345, 39899), 10), (r) => combo2(`${f(r.int(5000, 9900))} − ${f(r.int(1123, 1899))} − ${f(r.int(1123, 1899))}`, 10)),
  ],
  multiplicacion: [
    (r) => mul(r.int(2, 6), r.int(2, 9), 1),
    one((r) => mul(r.int(6, 9), r.int(6, 9), 2), (r) => mul(r.int(11, 12), r.int(3, 9), 2), T('por-10-100', 1)),
    one((r) => mul(r.int(12, 29), r.int(3, 6), 3), T('distributiva', 1)),
    one(T('distributiva', 2), T('por-5-50', 1), T('por-9', 1), T('compensacion-mul', 1)),
    one(T('por-11', 1), T('por-25', 1), T('por-5-50', 2), T('cuad-5', 1), T('duplicar', 1)),
    one((r) => mul(near0(r, 12, 19), near0(r, 12, 19), 6), T('distributiva', 3), T('por-11', 2), T('por-25', 2), T('descomp-factores', 1), T('base-100', 1)),
    one(T('dos-cifras', 2), T('dif-cuadrados', 2), T('descomp-factores', 2), T('compensacion-mul', 2), T('cuad-5', 2)),
    one(T('dos-cifras', 3), T('base-100', 2), T('duplicar', 3), T('compensacion-mul', 3), T('por-25', 3)),
    one(T('tres-cifras', 1), T('tres-cifras', 2), T('dif-cuadrados', 3), T('descomp-factores', 3)),
    one(T('tres-cifras', 2), T('tres-cifras', 3), T('base-100', 3)),
  ],
  division: [
    (r) => { const d = r.int(2, 5); return div(d * r.int(2, 9), d, 1); },
    (r) => { const d = r.int(3, 9); return div(d * r.int(4, 12), d, 2); },
    one((r) => { const d = r.int(2, 6); return div(d * near0(r, 12, 24), d, 3); }, T('divisibilidad', 1)),
    one(T('div-descomp', 1), T('div-5-25-50', 1), T('residuos', 1)),
    one(T('div-descomp', 2), T('div-5-25-50', 2), T('div-decimal', 1), T('divisibilidad', 2)),
    one(T('div-factores', 1), T('residuos', 2), T('div-5-25-50', 2)),
    one(T('div-factores', 2), T('div-descomp', 3), T('div-decimal', 2), T('div-5-25-50', 3)),
    one(T('residuos', 3), T('div-factores', 2), (r) => { const d = r.pick([13, 17, 19, 23]); return div(d * r.int(12, 48), d, 8); }),
    one(T('div-factores', 3), T('div-decimal', 3)),
    one((r) => { const d = r.pick([37, 43, 53, 67]); return div(d * r.int(23, 98), d, 10); }, (r) => { const d = r.pick([16, 32, 40]); return div(r.where(100, 900, (x) => x % d !== 0), d, 10, 'div-decimal'); }),
  ],
  porcentaje: [
    (r) => pct(r.pick([10, 50]), r.int(2, 40) * 10, 1),
    T('pct-base', 1),
    one(T('pct-base', 2), T('regla-3', 1)),
    one((r) => pct(r.pick([2, 3, 4, 6, 9]), r.int(2, 9) * 100, 4), T('descuentos', 1), T('pct-cambio', 1), T('pct-conmuta', 1)),
    one(T('pct-base', 3), T('pct-cambio', 2), T('descuentos', 2), T('pct-variacion', 1), T('pct-noconv', 1)),
    one(T('pct-noconv', 2), T('impuestos', 2), T('pct-variacion', 2), T('proporciones', 2), T('pct-conmuta', 3)),
    one(T('pct-noconv', 3), T('pct-sucesivos', 2), T('pct-cambio', 3), T('regla-3', 3)),
    one(T('pct-variacion', 3), T('impuestos', 3), T('pct-sucesivos', 3)),
    one((r) => pct(r.pick([17, 23, 37, 68, 83, 94]), near0(r, 121, 989), 9), (r) => pct(r.pick([7.5, 12.5, 2.5, 17.5]), r.int(3, 48) * 40, 9, 'pct-noconv'), T('pct-sucesivos', 3)),
    one((r) => pct(r.pick([17, 23, 37, 68, 83, 94, 57]), r.int(1210, 9890), 10), (r) => pct(r.pick([13.5, 16.5, 8.25]), r.int(3, 48) * 80, 10, 'pct-noconv')),
  ],
  fraccion: [
    (r) => { const [a, b] = r.pick([[1, 2], [1, 3], [1, 4], [1, 5]]); return combo3(`${a}/${b} de ${b * r.int(3, 12)}`, 1); },
    one(T('simplificar', 1), T('fracciones', 1)),
    one((r) => { const [a, b] = r.pick([[2, 3], [3, 4], [2, 5], [3, 5], [5, 6]]); return combo3(`${a}/${b} de ${b * r.int(4, 25)}`, 3); }, T('fracciones', 1)),
    (r) => { const [b, k] = [r.int(2, 5), r.int(2, 3)]; const a = r.where(1, b - 1, (x) => gcd(x, b) === 1); return frac(a, b, '+', r.where(1, b * k - 1, (x) => gcd(x, b * k) === 1), b * k, 4); },
    one(T('fracciones', 2), T('simplificar', 2)),
    T('fracciones', 2),
    one(T('fracciones', 2), T('simplificar', 3)),
    T('fracciones', 3),
    one(T('fracciones', 3), (r) => fr3(r, 5, 9)),
    (r) => fr3(r, 8, 10),
  ],
  decimal: [
    (r) => decAdd(dec(r, 1, 9, 1), '+', dec(r, 1, 9, 1), 1),
    (r) => decAdd(dec(r, 11, 79, 1), '+', dec(r, 11, 79, 1), 2),
    one((r) => decAdd(dec(r, 51, 99, 1), '−', dec(r, 11, 49, 1), 3), T('por-10-100', 2)),
    one((r) => decMul(dec(r, 2, 9, 1), String(r.int(3, 9)), 4), T('por-10-100', 3)),
    one((r) => decAdd(dec(r, 121, 989, 2), '+', dec(r, 11, 98, 1), 5), (r) => decAdd(dec(r, 501, 989, 2), '−', dec(r, 11, 48, 1), 5)),
    one((r) => decMul(dec(r, 11, 98, 1), String(r.int(3, 9)), 6), (r) => decAdd(dec(r, 1201, 8999, 2), '+', dec(r, 1201, 8999, 2), 6)),
    one((r) => decMul(dec(r, 11, 25, 1), dec(r, 11, 19, 1), 7), T('div-decimal', 2)),
    one(T('decimales', 3), T('div-decimal', 3)),
    (r) => decMul(dec(r, 111, 899, 2), dec(r, 2, 19, 1), 9),
    (r) => decMul(dec(r, 111, 899, 2), dec(r, 21, 89, 1), 10),
  ],
  potencia: [
    (r) => square(r.int(2, 9), 1),
    one((r) => square(r.int(10, 12), 2), (r) => power(10, r.int(3, 6), 2), (r) => power(2, r.int(3, 5), 2)),
    one((r) => square(r.int(11, 15), 3), T('potencias', 1)),
    one((r) => square(r.int(13, 19), 4), (r) => cube(r.int(3, 6), 4)),
    one(T('cuad-5', 1), T('potencias', 2), T('pot-cerca-10', 1)),
    one(T('cuadrados', 2), T('cubos', 2)),
    one(T('pot-cerca-10', 2), T('potencias', 3)),
    one(T('cuadrados', 3), T('pot-cerca-10', 3)),
    one(T('cubos', 3), (r) => square(r.where(101, 129, (x) => x % 10 !== 0), 9, 'cuadrados')),
    one((r) => square(r.where(131, 299, (x) => x % 10 !== 0), 10, 'cuadrados'), (r) => cube(r.where(17, 29, (x) => x % 10 !== 0), 10)),
  ],
  raiz: [
    (r) => sqrt(r.int(2, 9), 1),
    (r) => sqrt(r.int(6, 12), 2),
    one((r) => sqrt(r.int(11, 15), 3), (r) => sqrt(r.int(2, 9) * 10, 3)),
    one((r) => sqrt(r.int(14, 25), 4), (r) => cbrt(r.int(2, 5), 4)),
    one((r) => sqrt(r.int(2, 9) * 10 + 5, 5), (r) => cbrt(r.int(4, 10), 5), T('raices-exactas', 2)),
    one((r) => sqrt(r.int(26, 50), 6), T('raices-est', 1)),
    one(T('raices-est', 2), T('raices-cubicas', 2)),
    T('raices-exactas', 3),
    one(T('raices-cubicas', 3), T('raices-est', 3)),
    one((r) => sqrt(r.where(101, 199, (x) => x % 10 !== 0), 10), (r) => sqrtEst(r.where(2500, 9900, (x) => !Number.isInteger(Math.sqrt(x))), 10, 0.005)),
  ],
  memoria: Array.from({ length: 10 }, (_, i) => (r) => r.pick(MEM_GAMES).gen(r, i + 1)),
  estimacion: Array.from({ length: 10 }, (_, i) => (r) => estim(r, i + 1)),
  combinada: [
    (r) => { const [a, b] = [r.int(3, 12), r.int(3, 12)]; return combo(`${a} + ${b} − ${r.int(2, a)}`, 1); },
    (r) => combo(`${r.int(2, 5)} × ${r.int(3, 9)} + ${r.int(2, 12)}`, 2),
    T('jerarquia', 1),
    (r) => combo(`(${r.int(4, 15)} + ${r.int(5, 15)}) × ${r.int(3, 6)}`, 4),
    one(T('jerarquia', 2), T('combinadas', 1)),
    (r) => combo(`(${r.int(12, 40)} − ${r.int(3, 11)}) × ${r.int(3, 9)} + ${r.int(11, 48)}`, 6),
    one(T('jerarquia', 3), T('combinadas', 2)),
    T('combinadas', 2),
    T('combinadas', 3),
    (r) => { const p = r.pick([15, 30, 35, 45]); return combo(r.pick([`${p}% de (${f(r.int(12, 60) * 20)} + ${r.int(4, 18) * 20}) + ${r.int(12, 19)}²`, `(${r.int(21, 48)} × ${r.int(12, 19)} − ${r.int(23, 87)}) × ${r.int(2, 4)}`, `√${r.int(21, 45) ** 2} × ${r.int(12, 25)} − ${r.int(5, 9)}³`]), 10, 'combinadas'); },
  ],
  finanzas: [
    T('comisiones', 1), T('comisiones', 1),
    one(T('interes-simple', 1), T('conversion-tasas', 1), T('comisiones', 1)),
    one(T('rendimientos', 1), T('tasas', 1), T('regla-72', 1), T('comparar', 1)),
    one(T('interes-simple', 2), T('comisiones', 2), T('conversion-tasas', 2), T('rendimientos', 2), T('interes-compuesto', 1)),
    one(T('interes-simple', 3), T('valor-presente', 1), T('tasas', 2), T('interes-compuesto', 2), T('regla-72', 3)),
    one(T('valor-presente', 2), T('comisiones', 3), T('rendimientos', 3), T('comparar', 2), T('tasas', 3)),
    one(T('interes-compuesto', 3), T('conversion-tasas', 3)),
    one(T('valor-presente', 3), T('comparar', 3)),
    one(T('valor-presente', 3), T('comparar', 3), T('interes-compuesto', 3)),
  ].map((g, i) => (r) => lv(g(r), i + 1)),
  soroban: Array.from({ length: 10 }, (_, i) => (r) => soroExercise(r, i + 1)),
};

/** Las fracciones «3/4 de 60» y restas encadenadas usan el reductor genérico con su propia categoría. */
function combo3(expr: string, lvl: number): Exercise {
  const [a, b] = expr.split(' de ')[0].split('/').map(Number);
  const n = +expr.split(' de ')[1];
  const steps = [S(`Divide entre ${b}`, `${n} ÷ ${b}`)];
  if (a > 1) steps.push(S(`Toma ${a} partes`, `${n / b} × ${a}`));
  return build({ cat: 'fraccion', tech: 'fracciones', lvl, expr, steps });
}
function combo2(expr: string, lvl: number): Exercise {
  const e = combo(expr, lvl);
  return { ...e, cat: 'resta', tech: 'descomposicion', key: 'resta|' + expr };
}
function fr3(r: Rng, max: number, lvl: number): Exercise {
  const d = r.sample([2, 3, 4, 5, 6, 8].filter((x) => x <= max), 3);
  const [a, b, c] = d.map((x) => r.where(1, x - 1, (y) => gcd(y, x) === 1));
  const m = d.reduce((x, y) => (x * y) / gcd(x, y));
  const e = `${a}/${d[0]} + ${b}/${d[1]} + ${c}/${d[2]}`;
  const ns = [a, b, c].map((x, i) => (x * m) / d[i]);
  const v = val(e);
  return build({
    cat: 'fraccion', tech: 'fracciones', lvl, expr: e,
    ans: v.isInt() ? { k: 'num', v: v.toString() } : { k: 'frac', v: v.toString() },
    steps: [S(`Denominador común ${m}: convierte la primera`, `${a} × ${m / d[0]}`), S('La segunda', `${b} × ${m / d[1]}`), S('La tercera', `${c} × ${m / d[2]}`), S('Suma numeradores', ns.join(' + ')), S('Escribe la fracción y simplifica', `${ns.reduce((x, y) => x + y)}/${m}`)],
  });
}

/** Un problema del curso de soroban como ejercicio de dictado mental. */
export function soroFrom(p: SoroProblem, lvl: number): Exercise {
  const steps: Step[] = p.stages.map((s) => ({ t: `${s.label} → el ábaco muestra ${f(Number(s.rods.join('')))}` }));
  const e = build({ cat: 'soroban', tech: p.skill, lvl, expr: p.expr, ask: p.dictation.length > 1 ? 'Resultado en tu ábaco mental' : 'Resuélvelo en tu ábaco mental', steps, keyExtra: 'm' });
  if (p.dictation.length > 1) return { ...e, flash: { frames: p.dictation, ms: Math.max(700, 2100 - lvl * 110), gap: 180 }, ms: 3200 };
  return { ...e, ms: 2500 + p.stages.length * 1800 };
}

/** Ejercicio de soroban: leer el ábaco, operar sobre él o seguir un dictado sin verlo. */
export function soroExercise(r: Rng, lvl: number, skill?: string): Exercise {
  if (skill === 'soro-valor' || (!skill && lvl <= 2)) {
    const d = Math.min(4, lvl <= 2 ? lvl + 1 : 1 + Math.ceil(lvl / 3));
    const n = r.int(10 ** (d - 1), 10 ** d - 1);
    return { ...build({ cat: 'soroban', tech: 'soro-valor', lvl, expr: f(n), ask: '¿Qué número muestra el soroban?', steps: [{ t: 'Lee cada varilla: cielo vale 5, cada cuenta de tierra vale 1.' }], keyExtra: 'v' }), soro: { value: n, rods: d + 1 }, ms: 1500 + d * 900 };
  }
  const byLvl: Record<number, [string, number][]> = {
    1: [['soro-suma', 1]], 2: [['soro-suma', 2]],
    3: [['soro-suma', 2], ['soro-resta', 2]], 4: [['soro-5s', 2], ['soro-5r', 2]], 5: [['soro-10s', 2], ['soro-10r', 2]],
    6: [['soro-comb', 2], ['soro-10s', 3], ['soro-10r', 3]], 7: [['soro-comb', 3], ['soro-mul', 1]], 8: [['soro-multi', 2], ['soro-div', 1]],
    9: [['soro-multi', 3], ['soro-mul', 2]], 10: [['soro-multi', 3], ['soro-mul', 3], ['soro-div', 2]],
  };
  const [id, l] = skill ? ([skill, Math.min(3, Math.max(1, Math.ceil(lvl / 3)))] as [string, number]) : r.pick(byLvl[lvl]);
  const p = SORO_SKILLS.find((s) => s.id === id)!.gen(r, l);
  return soroFrom(p, lvl);
}
/** Ejercicio de una categoría en un nivel (1–10). */
export function genCat(cat: Category, lvl: number, r: Rng): Exercise {
  const l = Math.min(10, Math.max(1, Math.round(lvl)));
  return { ...LEVELS[cat][l - 1](r), cat, lvl: l };
}
/** Ejercicio de una técnica en una etapa (1–3). */
export function genTech(id: string, st: number, r: Rng): Exercise {
  if (id.startsWith('soro-')) return soroExercise(r, st * 3, id);
  if (id.startsWith('mem-')) return MEM_GAMES.find((g) => g.id === id)!.gen(r, st * 3);
  return TECH_GEN[id](r, Math.min(3, Math.max(1, st)));
}
/** Repite el generador hasta obtener ejercicios sin claves repetidas. */
export function genUnique(n: number, make: (i: number) => Exercise, seen: Set<string> = new Set()): Exercise[] {
  const out: Exercise[] = [];
  for (let i = 0; i < n; i++) {
    let e = make(i);
    for (let t = 0; t < 40 && seen.has(e.key); t++) e = make(i);
    seen.add(e.key);
    out.push(e);
  }
  return out;
}
