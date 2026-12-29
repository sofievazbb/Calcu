import { Q, fmt, gcd } from './rational';
import { evalExpr, evalNode, parse, sup, type Node } from './expr';
import { hash } from './rng';
import { targetMs } from './cost';
import { answerText } from './answer';
import type { Answer, Category, Exercise, Step } from './types';

export const f = (n: Q | number | string) => fmt(Q.of(n));
export const val = (e: string) => evalExpr(e);

/** Paso exacto: el resultado se calcula, nunca se escribe a mano. */
export const S = (t: string, q?: string): Step => (q ? { t, q, a: evalExpr(q).toString() } : { t });
/** Paso aproximado, con el valor redondeado que usarías mentalmente. */
export const SA = (t: string, q: string, a: string | number | Q): Step => ({ t, q, a: Q.of(a).toString(), ap: true });

export interface Build {
  cat: Category;
  tech: string;
  lvl: number;
  expr: string;
  steps: Step[];
  text?: string;
  ask?: string;
  ans?: Answer;
  unit?: '%' | '$' | '';
  dec?: number;
  keyExtra?: string;
}
export function build(b: Build): Exercise {
  let ans = b.ans;
  if (!ans) {
    const v = evalExpr(b.expr);
    ans = b.dec !== undefined ? { k: 'num', v: v.toString(), dec: b.dec } : { k: 'num', v: v.toString() };
  }
  const chars = ans.k === 'choice' ? 1 : answerText({ ans, unit: '' }).replace(/[^\d.\/−]/g, '').length;
  return {
    key: `${b.cat}|${b.expr}${b.text ? '|' + hash(b.text).toString(36) : ''}${b.keyExtra ?? ''}`,
    cat: b.cat,
    tech: b.tech,
    lvl: b.lvl,
    expr: b.expr,
    text: b.text,
    ask: b.ask,
    ans,
    unit: b.unit,
    steps: b.steps,
    ms: targetMs(b.steps, chars, b.text?.length ?? 0),
  };
}

const pl = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;
const times = (n: number) => (n === 1 ? 'una vez' : `${n} veces`);

/* ───────────── utilidades de descomposición ───────────── */
const PLACE = ['unidades', 'decenas', 'centenas', 'millares', 'decenas de millar', 'centenas de millar'];
/** 347 → [300, 40, 7] */
export function parts(n: number): number[] {
  const s = String(n);
  return [...s].map((c, i) => +c * 10 ** (s.length - 1 - i)).filter(Boolean);
}
export const digits = (n: number) => [...String(n)].map(Number);
const roundUp = (n: number) => {
  const u = n >= 100 && n % 100 >= 80 ? 100 : 10;
  return Math.ceil(n / u) * u;
};

/* ───────────── sumas ───────────── */
export function sAdd(tech: string, a: number, b: number): Step[] {
  switch (tech) {
    case 'izq-der': {
      const n = Math.max(String(a).length, String(b).length);
      const out: Step[] = [];
      let acc = 0;
      for (let i = n - 1; i >= 0; i--) {
        const p = 10 ** i;
        const da = (Math.floor(a / p) % 10) * p;
        const db = (Math.floor(b / p) % 10) * p;
        if (!da && !db) continue;
        const sum = da + db;
        if (da && db) out.push(S(`Suma las ${PLACE[i]}`, `${f(da)} + ${f(db)}`));
        if (acc) out.push(S(da && db ? 'Acumula' : `Agrega las ${PLACE[i]}`, `${f(acc)} + ${f(sum)}`));
        acc += sum;
      }
      return out;
    }
    case 'compensacion': {
      const [x, y] = roundUp(a) - a <= roundUp(b) - b && roundUp(a) !== a ? [a, b] : [b, a];
      const r = roundUp(x);
      return [
        S(`¿Cuánto le falta a ${f(x)} para ${f(r)}?`, `${f(r)} − ${f(x)}`),
        S(`Pásale esa cantidad desde ${f(y)}`, `${f(y)} − ${f(r - x)}`),
        S('Suma los números ya equilibrados', `${f(r)} + ${f(y - (r - x))}`),
      ];
    }
    case 'redondeo': {
      const ra = roundUp(a);
      const rb = roundUp(b);
      const extra = ra - a + (rb - b);
      return [
        S(`Redondea hacia arriba: ${f(ra)} y ${f(rb)}. Súmalos`, `${f(ra)} + ${f(rb)}`),
        S('¿Cuánto agregaste en total?', `${f(ra - a)} + ${f(rb - b)}`),
        S('Quita lo que agregaste', `${f(ra + rb)} − ${f(extra)}`),
      ];
    }
    default: {
      const out: Step[] = [];
      let acc = a;
      if (parts(b).length === 1) return [S('Suma directo sobre la posición que cambia', `${f(a)} + ${f(b)}`)];
      for (const p of parts(b)) {
        out.push(S(out.length ? `Ahora suma ${f(p)}` : `Separa ${f(b)} en ${parts(b).map(f).join(' + ')}. Suma ${f(p)}`, `${f(acc)} + ${f(p)}`));
        acc += p;
      }
      return out;
    }
  }
}
export function pickAdd(a: number, b: number): string {
  if (a < 10 || b < 10) return (a % 10) + (b % 10) >= 10 ? 'complementos' : 'descomposicion';
  const up = (n: number) => roundUp(n) - n;
  const near = (n: number) => up(n) > 0 && up(n) <= Math.max(2, n > 300 ? 5 : 2);
  if (near(a) && near(b)) return 'redondeo';
  if (near(a) || near(b)) return 'compensacion';
  return a >= 100 && b >= 100 ? 'izq-der' : 'descomposicion';
}
export function add(a: number, b: number, lvl: number, tech = pickAdd(a, b)): Exercise {
  let steps: Step[];
  if (tech === 'complementos') {
    const [x, y] = a >= b ? [a, b] : [b, a];
    const r = Math.ceil(x / 10) * 10;
    steps =
      r - x > 0 && y > r - x
        ? [
            S(`¿Cuánto le falta a ${f(x)} para ${f(r)}?`, `${f(r)} − ${f(x)}`),
            S(`Quítaselo a ${f(y)}`, `${f(y)} − ${f(r - x)}`),
            S('Súmalo a la decena completa', `${f(r)} + ${f(y - (r - x))}`),
          ]
        : [S('Suma directa', `${f(x)} + ${f(y)}`)];
  } else steps = sAdd(tech, a, b);
  return build({ cat: 'suma', tech, lvl, expr: `${f(a)} + ${f(b)}`, steps });
}
export function addMany(ns: number[], lvl: number): Exercise {
  // Busca parejas que cierren en decena; el resto se acumula.
  const left = [...ns];
  const steps: Step[] = [];
  const subtotals: number[] = [];
  for (let i = 0; i < left.length; i++) {
    const j = left.findIndex((y, k) => k > i && (left[i] + y) % 10 === 0);
    if (j > 0) {
      steps.push(S('Esta pareja cierra en decena', `${f(left[i])} + ${f(left[j])}`));
      subtotals.push(left[i] + left[j]);
      left.splice(j, 1);
      left.splice(i, 1);
      i--;
    }
  }
  subtotals.push(...left);
  let acc = subtotals[0];
  for (const s of subtotals.slice(1)) {
    steps.push(S(steps.length ? 'Agrega el siguiente' : 'Suma los dos primeros', `${f(acc)} + ${f(s)}`));
    acc += s;
  }
  return build({ cat: 'suma', tech: 'agrupacion', lvl, expr: ns.map(f).join(' + '), steps });
}

/* ───────────── restas ───────────── */
export function sSub(tech: string, a: number, b: number): Step[] {
  switch (tech) {
    case 'complementos': {
      // a es potencia de 10
      const ds = digits(b);
      while (ds.length < String(a).length - 1) ds.unshift(0);
      let last = ds.length - 1;
      while (ds[last] === 0) last--;
      const out: Step[] = [];
      const res = ds.map((d, i) => (i > last ? 0 : i === last ? 10 - d : 9 - d));
      ds.forEach((d, i) => {
        const nm = PLACE[ds.length - 1 - i];
        if (i < last) out.push(S(`Las ${nm}, a 9`, `9 − ${d}`));
        else if (i === last) out.push(S(`Las ${nm}, a 10`, `10 − ${d}`));
      });
      if (ds.length > 1) {
        const terms = res.map((d, i) => d * 10 ** (ds.length - 1 - i)).filter(Boolean);
        out.push(S('Lee las cifras juntas', terms.map(f).join(' + ')));
      }
      return out;
    }
    case 'resta-complementos': {
      const stops: number[] = [];
      let cur = b;
      const jumps: number[] = [];
      for (const p of [10, 100, 1000, 10000]) {
        if (p > a) break;
        const nx = Math.ceil(cur / p) * p;
        if (nx > cur && nx <= a) {
          stops.push(nx);
          jumps.push(nx - cur);
          cur = nx;
        }
      }
      if (a > cur) {
        stops.push(a);
        jumps.push(a - cur);
      }
      const out: Step[] = [];
      cur = b;
      stops.forEach((s) => {
        out.push(S(`Salta de ${f(cur)} a ${f(s)}`, `${f(s)} − ${f(cur)}`));
        cur = s;
      });
      if (jumps.length > 1) out.push(S('Suma los saltos', jumps.map(f).join(' + ')));
      return out;
    }
    case 'dif-constantes': {
      const r = roundUp(b);
      const k = r - b;
      if (!k) return sSub('descomposicion', a, b);
      return [
        S(`¿Cuánto le falta a ${f(b)} para ${f(r)}?`, `${f(r)} − ${f(b)}`),
        S(`Súmale lo mismo a ${f(a)}: la distancia no cambia`, `${f(a)} + ${f(k)}`),
        S('Resta el número redondo', `${f(a + k)} − ${f(r)}`),
      ];
    }
    default: {
      const out: Step[] = [];
      let acc = a;
      if (parts(b).length === 1) return [S('Quita directo de la posición que cambia', `${f(a)} − ${f(b)}`)];
      for (const p of parts(b)) {
        out.push(S(out.length ? `Quita ${f(p)}` : `Separa ${f(b)} en ${parts(b).map(f).join(' + ')}. Quita ${f(p)}`, `${f(acc)} − ${f(p)}`));
        acc -= p;
      }
      return out;
    }
  }
}
export function pickSub(a: number, b: number): string {
  if (/^10+$/.test(String(a)) && a > 10) return 'complementos';
  const k = roundUp(b) - b;
  if (k > 0 && k <= (b > 100 ? 5 : 3)) return 'dif-constantes';
  if (b >= 20 && a - b < a * 0.5 && a % 10 < b % 10) return 'resta-complementos';
  return 'descomposicion';
}
export function sub(a: number, b: number, lvl: number, tech = pickSub(a, b)): Exercise {
  return build({ cat: 'resta', tech, lvl, expr: `${f(a)} − ${f(b)}`, steps: sSub(tech, a, b) });
}

/* ───────────── multiplicaciones ───────────── */
/** Factores fáciles para multiplicar en cadena. */
function easyFactors(n: number): [number, number] | null {
  for (const p of [2, 3, 5, 4, 6, 7, 8, 9]) if (n % p === 0 && n / p > 1 && n / p < 10 && n > 10) return [Math.max(p, n / p), Math.min(p, n / p)];
  return null;
}
export function sMul(tech: string, a: number, b: number): Step[] {
  const has = (n: number) => (b === n ? a : a === n ? b : 0);
  switch (tech) {
    case 'por-10-100': {
      const [p, x] = /^10+$/.test(String(b)) ? [b, a] : [a, b];
      return [S(`Agrega ${pl(String(p).length - 1, 'cero', 'ceros')}: cada cifra vale ${f(p)} veces más`, `${f(x)} × ${f(p)}`)];
    }
    case 'por-5-50': {
      const five = has(5) !== 0;
      const x = five ? has(5) : has(50);
      const p = five ? 10 : 100;
      return x % 2 === 0
        ? [S(`${five ? 5 : 50} es ${p} ÷ 2. Saca la mitad`, `${f(x)} ÷ 2`), S(`Multiplica por ${p}`, `${f(x / 2)} × ${p}`)]
        : [S(`${five ? 5 : 50} es ${p} ÷ 2. Multiplica por ${p}`, `${f(x)} × ${p}`), S('Saca la mitad', `${f(x * p)} ÷ 2`)];
    }
    case 'por-25': {
      const x = has(25);
      const c = Math.floor(x / 4);
      const r = x % 4;
      const out = [S(`25 es 100 ÷ 4. ¿Cuántos grupos de 4 caben en ${f(x)}?`, `${f(x - r)} ÷ 4`), S('Cada grupo vale 100', `${f(c)} × 100`)];
      if (r) out.push(S(`Sobran ${r}: cada uno vale 25`, `${r} × 25`), S('Junta', `${f(c * 100)} + ${r * 25}`));
      return out;
    }
    case 'por-9': {
      const nine = has(9) !== 0 ? 9 : 99;
      const x = has(nine);
      return [S(`${nine} es ${nine + 1} − 1. Multiplica por ${nine + 1}`, `${f(x)} × ${nine + 1}`), S(`Quita una vez ${f(x)}`, `${f(x * (nine + 1))} − ${f(x)}`)];
    }
    case 'por-11': {
      const x = has(11);
      if (x > 9 && x < 100) {
        const [d, u] = digits(x);
        return [
          S('Suma las dos cifras', `${d} + ${u}`),
          S(d + u > 9 ? 'Ponlo en medio (lleva 1 a las centenas)' : 'Ponlo en medio de las dos cifras', `${d * 100} + ${(d + u) * 10} + ${u}`),
        ];
      }
      return [S('Multiplica por 10', `${f(x)} × 10`), S('Suma el número una vez más', `${f(x * 10)} + ${f(x)}`)];
    }
    case 'descomp-factores': {
      const [x, y] = easyFactors(b) ? [a, b] : [b, a];
      const [p, r] = easyFactors(y)!;
      const [first, second] = (x * p) % 10 === 0 || (x * r) % 10 !== 0 ? [p, r] : [r, p];
      return [S(`Parte ${f(y)} en factores`, `${first} × ${second}`), S(`Multiplica primero por ${first}`, `${f(x)} × ${first}`), S(`Luego por ${second}`, `${f(x * first)} × ${second}`)];
    }
    case 'compensacion-mul': {
      const da = Math.abs(roundNear(a) - a) || 99;
      const db = Math.abs(roundNear(b) - b) || 99;
      const [x, y] = da < db ? [a, b] : [b, a];
      const r = roundNear(x);
      const k = r - x;
      return [
        S(`Usa ${f(r)} en lugar de ${f(x)}`, `${f(r)} × ${f(y)}`),
        S(k > 0 ? `Te pasaste por ${times(k)} ${f(y)}` : `Te falta ${times(-k)} ${f(y)}`, `${Math.abs(k)} × ${f(y)}`),
        S('Ajusta', `${f(r * y)} ${k > 0 ? '−' : '+'} ${f(Math.abs(k) * y)}`),
      ];
    }
    case 'base-100': {
      const B = nearBase(a, b);
      const da = a - B;
      const db = b - B;
      const d = (x: number, dx: number) => (dx < 0 ? S(`¿Cuánto le falta a ${f(x)} para ${f(B)}?`, `${f(B)} − ${f(x)}`) : S(`¿Cuánto se pasa ${f(x)} de ${f(B)}?`, `${f(x)} − ${f(B)}`));
      const cross = a + db;
      const prod = da * db;
      return [
        d(a, da),
        d(b, db),
        S(`Cruza: ajusta ${f(a)} con la diferencia del otro`, `${f(a)} ${db < 0 ? '−' : '+'} ${f(Math.abs(db))}`),
        S(`Eso son grupos de ${f(B)}`, `${f(cross)} × ${f(B)}`),
        S('Multiplica las diferencias', `${Math.abs(da)} × ${Math.abs(db)}`),
        S(prod < 0 ? 'Una falta y otra sobra: se resta' : 'Mismo lado de la base: se suma', `${f(cross * B)} ${prod < 0 ? '−' : '+'} ${f(Math.abs(prod))}`),
      ];
    }
    case 'dos-cifras': {
      const [a1, a0] = [Math.floor(a / 10) * 10, a % 10];
      const [b1, b0] = [Math.floor(b / 10) * 10, b % 10];
      return [
        S('Decenas por decenas', `${a1} × ${b1}`),
        S('Productos cruzados', `${a1} × ${b0} + ${b1} × ${a0}`),
        S('Unidades por unidades', `${a0} × ${b0}`),
        S('Suma de mayor a menor', `${f(a1 * b1)} + ${f(a1 * b0 + b1 * a0)} + ${a0 * b0}`),
      ];
    }
    case 'cuad-5': {
      const t = Math.floor(a / 10);
      const u = (a % 10) * (b % 10);
      return [
        S(`Multiplica la decena por la siguiente: ${t} y ${t + 1}`, `${t} × ${t + 1}`),
        S('Multiplica las unidades', `${a % 10} × ${b % 10}`),
        S('Escribe un resultado junto al otro', `${f(t * (t + 1) * 100)} + ${u}`),
      ];
    }
    case 'duplicar': {
      let [x, y] = twos(a) >= twos(b) ? [a, b] : [b, a];
      const out: Step[] = [];
      while (x % 2 === 0 && x > 2 && digits(y).filter(Boolean).length > 0) {
        out.push(S(`Mitad de ${f(x)}`, `${f(x)} ÷ 2`), S(`Doble de ${f(y)}`, `${f(y)} × 2`));
        x /= 2;
        y *= 2;
        if (x < 10 && y % 10 === 0) break;
      }
      out.push(S('Multiplica lo que quedó', `${f(x)} × ${f(y)}`));
      return out;
    }
    case 'dif-cuadrados': {
      const m = (a + b) / 2;
      const d = Math.abs(a - m);
      return [
        S('Encuentra el punto medio', `(${f(a)} + ${f(b)}) ÷ 2`),
        S('Distancia al punto medio', `${f(Math.max(a, b))} − ${f(m)}`),
        S('Cuadrado del punto medio', `${f(m)}²`),
        S('Cuadrado de la distancia', `${d}²`),
        S('Resta', `${f(m * m)} − ${f(d * d)}`),
      ];
    }
    case 'tres-cifras': {
      const [x, y] = parts(a).length >= parts(b).length ? [a, b] : [b, a];
      const ps = parts(y);
      const out: Step[] = [];
      let acc = 0;
      ps.forEach((p, i) => {
        out.push(S(i ? `${f(x)} por ${f(p)}` : `Parte ${f(y)} en ${ps.map(f).join(' + ')}. Multiplica por ${f(p)}`, `${f(x)} × ${f(p)}`));
        if (i) out.push(S('Acumula', `${f(acc)} + ${f(x * p)}`));
        acc += x * p;
      });
      return out;
    }
    default: {
      // distributiva
      const [x, y] = a >= b ? [a, b] : [b, a];
      if (x < 10) {
        if (y === 1 || x === 5 || y === 5 || y === 2) return [S('Conteo directo', `${x} × ${y}`)];
        const base = x > 5 ? 5 : 2;
        return [S(`Parte ${x} en ${base} + ${x - base}`, `${base} × ${y}`), S('El resto', `${x - base} × ${y}`), S('Junta', `${base * y} + ${(x - base) * y}`)];
      }
      const ps = parts(x);
      if (ps.length === 1) return [S(`Multiplica ${digits(x)[0]} × ${y} y regresa los ceros`, `${f(x)} × ${f(y)}`)];
      const out = ps.map((p, i) => S(i ? `${f(p)} por ${f(y)}` : `Parte ${f(x)} en ${ps.map(f).join(' + ')}`, `${f(p)} × ${f(y)}`));
      out.push(S('Suma los productos', ps.map((p) => f(p * y)).join(' + ')));
      return out;
    }
  }
}
const twos = (n: number) => {
  let c = 0;
  while (n % 2 === 0 && n > 0) (n /= 2), c++;
  return c;
};
const roundNear = (n: number) => {
  if (n >= 90) {
    const h = Math.round(n / 100) * 100;
    if (Math.abs(h - n) <= 3) return h;
  }
  return Math.round(n / 10) * 10;
};
export function nearBase(a: number, b: number): number {
  for (const B of [10, 100, 1000]) if (Math.abs(a - B) <= B * 0.16 && Math.abs(b - B) <= B * 0.16) return B;
  return a > 316 ? 1000 : a > 31 ? 100 : 10;
}
export function pickMul(a: number, b: number): string {
  const is = (n: number) => a === n || b === n;
  const lo = Math.min(a, b);
  const hi = Math.max(a, b);
  if (/^10+$/.test(String(a)) || /^10+$/.test(String(b))) return 'por-10-100';
  if (hi < 10) return 'distributiva';
  if (lo > 10 && Math.floor(a / 10) === Math.floor(b / 10) && (a % 10) + (b % 10) === 10 && hi < 130) return 'cuad-5';
  if (is(11)) return 'por-11';
  if (is(5) || is(50)) return 'por-5-50';
  if (is(25)) return 'por-25';
  const B = nearBase(a, b);
  if (lo > 10 && Math.abs(a - B) <= B * 0.12 && Math.abs(b - B) <= B * 0.12) return 'base-100';
  if (is(9) || is(99)) return 'por-9';
  if (lo > 12 && (a + b) % 20 === 0 && hi - lo <= 12 && hi !== lo) return 'dif-cuadrados';
  const near = (n: number) => n > 12 && roundNear(n) !== n && Math.abs(roundNear(n) - n) <= (n > 90 ? 2 : 1);
  if (near(a) || near(b)) return 'compensacion-mul';
  if (lo < 10) return 'distributiva';
  if ((a % 10 === 5 && twos(b) >= 1) || (b % 10 === 5 && twos(a) >= 1)) return 'duplicar';
  if (hi < 100) {
    const e = easyFactors(lo);
    if (e && lo <= 18) return 'descomp-factores';
    return 'dos-cifras';
  }
  return 'tres-cifras';
}
export function mul(a: number, b: number, lvl: number, tech = pickMul(a, b)): Exercise {
  return build({ cat: 'multiplicacion', tech, lvl, expr: `${f(a)} × ${f(b)}`, steps: sMul(tech, a, b) });
}

/* ───────────── divisiones ───────────── */
export function sDiv(tech: string, n: number, d: number): Step[] {
  switch (tech) {
    case 'div-5-25-50': {
      const map: Record<number, [number, number]> = { 5: [2, 10], 25: [4, 100], 50: [2, 100], 125: [8, 1000] };
      if (/^10+$/.test(String(d))) return [S(`Recorre el punto ${pl(String(d).length - 1, 'lugar', 'lugares')} a la izquierda`, `${f(n)} ÷ ${f(d)}`)];
      const [m, p] = map[d];
      return [S(`${d} es ${p} ÷ ${m}. Multiplica por ${m}`, `${f(n)} × ${m}`), S(`Divide entre ${f(p)}`, `${f(n * m)} ÷ ${f(p)}`)];
    }
    case 'div-factores': {
      const [p, r] = divFactors(d)!;
      const first = (n / r) % 1 === 0 ? r : p;
      const second = d / first;
      return [S(`${d} = ${first} × ${second}. Divide entre ${first}`, `${f(n)} ÷ ${first}`), S(`Divide entre ${second}`, `${f(Q.of(n).div(first))} ÷ ${second}`)];
    }
    case 'div-decimal': {
      const qi = Math.floor(n / d);
      const r = n - qi * d;
      if (!r) return sDiv('div-descomp', n, d);
      if (!qi) return [S('Convierte la fracción en decimal', `${f(n)} ÷ ${f(d)}`)];
      return [
        S(`Mayor múltiplo de ${f(d)} que cabe en ${f(n)}`, `${f(qi)} × ${f(d)}`),
        S('Lo que sobra', `${f(n)} − ${f(qi * d)}`),
        S(`Reparte el sobrante entre ${f(d)}`, `${f(r)} ÷ ${f(d)}`),
        S('Junta entero y decimales', `${f(qi)} + ${f(new Q(BigInt(r), BigInt(d)))}`),
      ];
    }
    default: {
      const quo = n / d;
      if (quo < 10) return [S(`¿${f(d)} por cuánto da ${f(n)}?`, `${f(n)} ÷ ${f(d)}`)];
      const ps = parts(quo);
      if (ps.length === 1) return [S(`Divide ${f(n)} como grupo completo`, `${f(n)} ÷ ${f(d)}`)];
      const first = ps[0];
      const rest = quo - first;
      return [
        S(`Un múltiplo cómodo de ${f(d)} es ${f(first * d)}`, `${f(first * d)} ÷ ${f(d)}`),
        S('Lo que falta por repartir', `${f(n)} − ${f(first * d)}`),
        S(`Repártelo entre ${f(d)}`, `${f(rest * d)} ÷ ${f(d)}`),
        S('Junta los cocientes', `${f(first)} + ${f(rest)}`),
      ];
    }
  }
}
function divFactors(d: number): [number, number] | null {
  for (const p of [2, 4, 3, 5, 6, 7, 8, 9]) if (d % p === 0 && d / p > 1 && d / p <= 12) return [d / p, p];
  return null;
}
export function pickDiv(n: number, d: number): string {
  if (/^10+$/.test(String(d)) || d === 5 || d === 25 || d === 50 || d === 125) return 'div-5-25-50';
  if (n % d) return 'div-decimal';
  if (d > 10 && divFactors(d)) return 'div-factores';
  return 'div-descomp';
}
export function div(n: number, d: number, lvl: number, tech = pickDiv(n, d)): Exercise {
  return build({ cat: 'division', tech, lvl, expr: `${f(n)} ÷ ${f(d)}`, steps: sDiv(tech, n, d) });
}
export function divRem(n: number, d: number, lvl: number): Exercise {
  const c = Math.floor(n / d);
  const r = n % d;
  const ps = parts(c);
  const steps =
    ps.length > 1
      ? [S(`Múltiplo cómodo: ${ps[0]} veces ${d}`, `${ps[0]} × ${d}`), S('Lo que queda', `${f(n)} − ${f(ps[0] * d)}`), S(`¿Cuántas veces más cabe ${d}? ${c - ps[0]}`, `${c - ps[0]} × ${d}`), S('Residuo', `${f(n - ps[0] * d)} − ${f((c - ps[0]) * d)}`)]
      : [S(`El mayor múltiplo de ${d} que cabe es ${c} × ${d}`, `${c} × ${d}`), S('Residuo', `${f(n)} − ${f(c * d)}`)];
  return build({ cat: 'division', tech: 'residuos', lvl, expr: `${f(n)} ÷ ${f(d)}`, ask: 'Cociente y residuo', ans: { k: 'qr', q: String(c), r: String(r) }, steps, keyExtra: 'r' });
}

/* ───────────── porcentajes ───────────── */
/** Bloques para armar p% a partir de 10%, 5% y 1%. */
export function pctSteps(p: number, n: number | Q): Step[] {
  const N = Q.of(n);
  const F = f(N);
  const at = (x: number) => N.mul(x).div(100);
  if (p === 50) return [S('50% es la mitad', `${F} ÷ 2`)];
  if (p === 25) return [S('25% es la cuarta parte: mitad', `${F} ÷ 2`), S('y otra vez mitad', `${f(at(50))} ÷ 2`)];
  if (p === 75) return [S('50% es la mitad', `${F} ÷ 2`), S('25% es la mitad de eso', `${f(at(50))} ÷ 2`), S('Suma ambos', `${f(at(50))} + ${f(at(25))}`)];
  if (p === 100) return [S('El 100% es el total', `${F} × 1`)];
  if (p === 1) return [S('1%: recorre el punto dos lugares', `${F} ÷ 100`)];
  const T = at(10);
  const O = at(1);
  const ten = S('10%: recorre el punto un lugar', `${F} ÷ 10`);
  const one = S('1%: recorre el punto dos lugares', `${F} ÷ 100`);
  if (p === 10) return [ten];
  if (p === 5) return [ten, S('5% es la mitad del 10%', `${f(T)} ÷ 2`)];
  const a = Math.floor(p / 10);
  const b = p % 10;
  if (b === 0) return [ten, S(`${p}% son ${a} veces el 10%`, `${f(T)} × ${a}`)];
  if (a === 0 && (b <= 4 || b === 6 || b === 7)) return [one, S(`${b}% son ${b} veces el 1%`, `${f(O)} × ${b}`)];
  const out: Step[] = [ten];
  const tens = (k: number) => {
    if (k > 1) out.push(S(`${k * 10}% son ${k} veces el 10%`, `${f(T)} × ${k}`));
    return at(k * 10);
  };
  if (b === 5) {
    const X = tens(a);
    out.push(S('5% es la mitad del 10%', `${f(T)} ÷ 2`), S(`${p}% = ${a * 10}% + 5%`, `${f(X)} + ${f(at(5))}`));
  } else if (b >= 7) {
    const X = tens(a + 1);
    const k = 10 - b;
    out.push(one);
    if (k > 1) out.push(S(`${k}% son ${k} veces el 1%`, `${f(O)} × ${k}`));
    out.push(S(`${p}% = ${(a + 1) * 10}% − ${k}%`, `${f(X)} − ${f(at(k))}`));
  } else {
    const X = tens(a);
    out.push(one);
    if (b > 1) out.push(S(`${b}% son ${b} veces el 1%`, `${f(O)} × ${b}`));
    out.push(S(`${p}% = ${a * 10}% + ${b}%`, `${f(X)} + ${f(at(b))}`));
  }
  return out;
}
export const BASE_PCT = [1, 5, 10, 15, 20, 25, 30, 50, 75];
export function pct(p: number, n: number, lvl: number, tech = BASE_PCT.includes(p) || p % 10 === 0 ? 'pct-base' : 'pct-noconv'): Exercise {
  const steps =
    tech === 'pct-conmuta'
      ? [S(`${p}% de ${f(n)} es lo mismo que ${n}% de ${p}. Voltéalo`), ...pctSteps(n, p)]
      : pctSteps(p, n);
  return build({ cat: 'porcentaje', tech, lvl, expr: `${p}% de ${f(n)}`, steps });
}

/* ───────────── reductor genérico por jerarquía ───────────── */
function show(n: Node, v: Q): string {
  if (n.t === 'num' && n.raw.includes('/')) return n.raw;
  const s = v.decimals() === null ? fmt(v, { frac: true }) : f(v);
  return v.n < 0n ? `(${s})` : s;
}
/** Genera los pasos de cualquier expresión respetando la jerarquía de operaciones. */
export function reduceSteps(src: string): Step[] {
  const out: Step[] = [];
  const NAME = { '+': 'Suma', '-': 'Resta', '*': 'Multiplica', '/': 'Divide' } as const;
  const SYM = { '+': '+', '-': '−', '*': '×', '/': '÷' } as const;
  const go = (n: Node): Q => {
    switch (n.t) {
      case 'num':
        return n.v;
      case 'neg':
        return go(n.a).neg();
      case 'pct':
        return go(n.a).div(100);
      case 'pow': {
        const v = go(n.a);
        out.push(S('Resuelve la potencia', `${show({ t: 'num', v, raw: '' }, v)}${sup(n.e)}`));
        return v.pow(n.e);
      }
      case 'root': {
        const v = go(n.a);
        out.push(S('Resuelve la raíz', `${n.k === 2 ? '√' : '∛'}${f(v)}`));
        return evalNode({ t: 'root', k: n.k, a: { t: 'num', v, raw: '' } });
      }
      case 'bin': {
        const a = go(n.a);
        const b = go(n.b);
        const pa = n.a.t === 'pct' ? `${f(a.mul(100))}%` : show(n.a, a);
        const pb = n.b.t === 'pct' ? `${f(b.mul(100))}%` : show(n.b, b);
        const q = `${pa} ${n.a.t === 'pct' && n.op === '*' ? 'de' : SYM[n.op]} ${pb}`;
        out.push(S(n.a.t === 'pct' ? 'Calcula el porcentaje' : NAME[n.op], q));
        return n.op === '+' ? a.add(b) : n.op === '-' ? a.sub(b) : n.op === '*' ? a.mul(b) : a.div(b);
      }
    }
  };
  go(parse(src));
  return out;
}
export function combo(expr: string, lvl: number, tech = 'jerarquia'): Exercise {
  return build({ cat: 'combinada', tech, lvl, expr, steps: reduceSteps(expr) });
}

/* ───────────── fracciones y decimales ───────────── */
export function frac(a: number, b: number, op: '+' | '−' | '×' | '÷', c: number, d: number, lvl: number): Exercise {
  const x = `${a}/${b}`;
  const y = `${c}/${d}`;
  const expr = `${x} ${op} ${y}`;
  const v = evalExpr(expr);
  const steps: Step[] = [];
  if (op === '+' || op === '−') {
    const m = (b * d) / gcd(b, d);
    if (b === d) steps.push(S('Mismo denominador: opera los numeradores', `${a} ${op} ${c}`));
    else {
      steps.push(S(`Denominador común de ${b} y ${d}: ${m}. Convierte la primera`, `${a} × ${m / b}`));
      steps.push(S('Convierte la segunda', `${c} × ${m / d}`));
      steps.push(S('Opera los numeradores', `${(a * m) / b} ${op} ${(c * m) / d}`));
    }
    const num = op === '+' ? (a * m) / b + (c * m) / d : (a * m) / b - (c * m) / d;
    const rn = Math.abs(num);
    steps.push(S(gcd(rn, m) > 1 ? 'Escribe sobre el denominador común y simplifica' : 'Escribe sobre el denominador común', `${rn}/${m}`));
  } else {
    const [c2, d2] = op === '×' ? [c, d] : [d, c];
    if (op === '÷') steps.push(S('Dividir es multiplicar por el inverso', `${x} × ${c2}/${d2}`));
    steps.push(S('Numeradores', `${a} × ${c2}`), S('Denominadores', `${b} × ${d2}`));
    steps.push(S(gcd(a * c2, b * d2) > 1 ? 'Forma la fracción y simplifica' : 'Forma la fracción', `${a * c2}/${b * d2}`));
  }
  return build({ cat: 'fraccion', tech: 'fracciones', lvl, expr, steps, ans: v.isInt() ? { k: 'num', v: v.toString() } : { k: 'frac', v: v.toString() } });
}
export function simplify(n: number, d: number, lvl: number): Exercise {
  const g = gcd(n, d);
  const steps: Step[] = [];
  let [x, y] = [n, d];
  for (const p of [10, 5, 2, 3, 7, 11, 13, 17, 19]) {
    while (x % p === 0 && y % p === 0) {
      steps.push(S(`Ambos son divisibles entre ${p}: numerador`, `${f(x)} ÷ ${p}`), S('Denominador', `${f(y)} ÷ ${p}`));
      x /= p;
      y /= p;
    }
  }
  steps.push(S('Ya no comparten divisores', `${x}/${y}`));
  return build({ cat: 'fraccion', tech: 'simplificar', lvl, expr: `${n}/${d}`, ask: 'Simplifica', steps, ans: { k: 'frac', v: `${n / g}/${d / g}` }, keyExtra: 's' });
}
const decs = (s: string) => (s.split('.')[1] ?? '').length;
export function decMul(a: string, b: string, lvl: number): Exercise {
  const [x, y] = [a.replace('.', ''), b.replace('.', '')].map(Number);
  const p = decs(a) + decs(b);
  return build({
    cat: 'decimal', tech: 'decimales', lvl, expr: `${a} × ${b}`,
    steps: [S('Olvida los puntos y multiplica enteros', `${f(x)} × ${f(y)}`), S(`Regresa ${pl(p, 'lugar decimal', 'lugares decimales')}`, `${f(x * y)} ÷ ${f(10 ** p)}`)],
  });
}
export function decAdd(a: string, op: '+' | '−', b: string, lvl: number): Exercise {
  const fa = Q.of(a);
  const fb = Q.of(b);
  const [ia, ib] = [new Q(fa.floor()), new Q(fb.floor())];
  const steps: Step[] = [];
  if (op === '+') {
    steps.push(S('Suma los enteros', `${f(ia)} + ${f(ib)}`), S('Suma los decimales', `${f(fa.sub(ia))} + ${f(fb.sub(ib))}`));
    steps.push(S('Junta', `${f(ia.add(ib))} + ${f(fa.sub(ia).add(fb.sub(ib)))}`));
  } else {
    if (ib.n !== 0n) steps.push(S('Quita primero la parte entera', `${f(fa)} − ${f(ib)}`));
    if (!fb.isInt()) steps.push(S('Quita la parte decimal', `${f(fa.sub(ib))} − ${f(fb.sub(ib))}`));
  }
  return build({ cat: 'decimal', tech: 'decimales', lvl, expr: `${f(a)} ${op} ${f(b)}`, steps });
}
export function decDiv(a: string, b: string, lvl: number): Exercise {
  const p = 10 ** Math.max(decs(a), decs(b));
  const x = Q.of(a).mul(p);
  const y = Q.of(b).mul(p);
  return build({
    cat: 'division', tech: 'div-decimal', lvl, expr: `${a} ÷ ${b}`,
    steps: [S(`Multiplica ambos por ${p} para quitar decimales`, `${a} × ${p}`), S('Y el divisor', `${b} × ${p}`), S('Divide enteros', `${f(x)} ÷ ${f(y)}`)],
  });
}

/* ───────────── potencias y raíces ───────────── */
export function square(n: number, lvl: number, tech?: string): Exercise {
  const t = tech ?? (n > 10 && n % 10 === 5 && n < 130 ? 'cuad-5' : (n >= 88 && n <= 112) || (n > 10 && n <= 13) ? 'pot-cerca-10' : 'cuadrados');
  let steps: Step[];
  if (n <= 10) steps = [S(`${n} veces ${n}`, `${n} × ${n}`)];
  else if (t === 'cuad-5') steps = sMul('cuad-5', n, n);
  else if (t === 'pot-cerca-10') {
    const B = n > 50 ? 100 : 10;
    const d = n - B;
    steps = [
      S(d < 0 ? `¿Cuánto le falta para ${B}?` : `¿Cuánto se pasa de ${B}?`, d < 0 ? `${B} − ${n}` : `${n} − ${B}`),
      S('Ajusta el número otra vez en la misma dirección', `${n} ${d < 0 ? '−' : '+'} ${Math.abs(d)}`),
      S(`Multiplica por ${B}`, `${n + d} × ${B}`),
      S('Suma el cuadrado de la diferencia', `${f((n + d) * B)} + ${Math.abs(d)}²`),
    ];
  } else {
    const r = Math.round(n / 10) * 10;
    const d = Math.abs(n - r);
    if (!d) steps = [S('Cuadrado de la decena', `${f(n)}²`)];
    else {
      const o = n < r ? n - d : n + d;
      steps = [
        S(`La decena más cercana es ${r}. Distancia`, n < r ? `${r} − ${n}` : `${n} − ${r}`),
        S('Muévete lo mismo al otro lado', n < r ? `${n} − ${d}` : `${n} + ${d}`),
        S('Multiplica los extremos', `${o} × ${r}`),
        S('Suma el cuadrado de la distancia', `${f(o * r)} + ${d}²`),
      ];
    }
  }
  return build({ cat: 'potencia', tech: t, lvl, expr: `${f(n)}²`, steps });
}
export function cube(n: number, lvl: number): Exercise {
  const t = n === 9 || n === 11 || n === 12 ? 'pot-cerca-10' : 'cubos';
  let steps: Step[];
  if (t === 'pot-cerca-10') {
    const d = Math.abs(n - 10);
    const s = n < 10 ? '−' : '+';
    const a1 = 1000 + (n < 10 ? -300 * d : 300 * d);
    const a2 = a1 + 30 * d * d;
    steps = [S(`${n} = 10 ${s} ${d}. Empieza con 10³ ${s} 3 × 10² × ${d}`, `1,000 ${s} 300 × ${d}`), S(`Suma 3 × 10 × ${d}²`, `${f(a1)} + 30 × ${d}²`), S(`${n < 10 ? 'Resta' : 'Suma'} ${d}³`, `${f(a2)} ${s} ${d}³`)];
  } else steps = [S('Primero el cuadrado', `${n}²`), S('Multiplica una vez más', `${f(n * n)} × ${n}`)];
  return build({ cat: 'potencia', tech: t, lvl, expr: `${n}³`, steps });
}
export function power(b: number, e: number, lvl: number): Exercise {
  const h = Math.ceil(e / 2);
  const l = e - h;
  const steps =
    b === 10
      ? [S(`Un 1 seguido de ${e} ceros`, `10${sup(e)}`)]
      : e <= 3
        ? [S('Eleva al cuadrado', `${b}²`), ...(e === 3 ? [S('Multiplica otra vez', `${b * b} × ${b}`)] : [])]
        : [S(`Separa el exponente: ${e} = ${h} + ${l}`, `${b}${sup(h)}`), S('La otra parte', `${b}${sup(l)}`), S('Multiplica', `${f(b ** h)} × ${f(b ** l)}`)];
  return build({ cat: 'potencia', tech: 'potencias', lvl, expr: `${b}${sup(e)}`, steps });
}
export function sqrt(r: number, lvl: number): Exercise {
  const n = r * r;
  let steps: Step[];
  if (r <= 12) steps = [S(`¿Qué número por sí mismo da ${f(n)}?`, `√${f(n)}`)];
  else if (r % 10 === 0) steps = [S('Aparta dos ceros y saca raíz', `√${f(n / 100)}`), S('Regresa un cero', `${r / 10} × 10`)];
  else {
    const t = Math.floor(r / 10) * 10;
    const u = r % 10;
    steps = [S('Decena cuyo cuadrado cabe', `${t}²`)];
    if (u !== 5) {
      steps.push(S(`Termina en ${n % 10}: la unidad es ${Math.min(u, 10 - u)} o ${Math.max(u, 10 - u)}. Compara con el punto medio`, `${t + 5}²`));
      steps.push(S(n < (t + 5) ** 2 ? `${f(n)} es menor: toma la unidad chica` : `${f(n)} es mayor: toma la unidad grande`, `√${f(n)}`));
    } else steps.push(S('Termina en 25: la raíz termina en 5', `√${f(n)}`));
  }
  return build({ cat: 'raiz', tech: 'raices-exactas', lvl, expr: `√${f(n)}`, steps });
}
export function cbrt(r: number, lvl: number): Exercise {
  const n = r ** 3;
  const t = Math.floor(r / 10);
  const u = r % 10;
  const steps =
    r <= 10
      ? [S(`¿Qué número al cubo da ${f(n)}?`, `∛${f(n)}`)]
      : [
          S(`Los miles son ${f(Math.floor(n / 1000))}: el mayor cubo que cabe es`, `${t}³`),
          S(`Termina en ${n % 10}: el único cubo de una cifra con esa terminación es ${u}³`, `${u}³`),
          S('Junta decena y unidad', `${t * 10} + ${u}`),
        ];
  return build({ cat: 'raiz', tech: 'raices-cubicas', lvl, expr: `∛${f(n)}`, steps });
}
export function sqrtEst(n: number, lvl: number, tol = 0.01): Exercise {
  const lo = Math.floor(Math.sqrt(n));
  const near = n - lo * lo <= (lo + 1) ** 2 - n ? lo : lo + 1;
  const diff = Math.abs(n - near * near);
  const corr = Math.round((diff / (2 * near)) * 100) / 100;
  const sgn = n >= near * near ? '+' : '−';
  const est = Math.round((n >= near * near ? near + corr : near - corr) * 100) / 100;
  const truth = Math.round(Math.sqrt(n) * 1e6) / 1e6;
  return build({
    cat: 'raiz', tech: 'raices-est', lvl, expr: `√${f(n)}`, ask: `Estima (margen ±${tol * 100}%)`,
    ans: { k: 'approx', v: String(truth), tol },
    steps: [
      S('Cuadrado perfecto más cercano', `${near}²`),
      S('Diferencia con tu número', n >= near * near ? `${f(n)} − ${f(near * near)}` : `${f(near * near)} − ${f(n)}`),
      SA('Divide entre el doble de la raíz', `${diff} ÷ (2 × ${near})`, String(corr)),
      SA('Ajusta', `${near} ${sgn} ${corr}`, String(est)),
    ],
  });
}

/* ───────────── estimación ───────────── */
export function estimate(expr: string, rounded: string, lvl: number, tol: number, tip: string): Exercise {
  const v = evalExpr(expr);
  return build({
    cat: 'estimacion', tech: 'estimacion', lvl, expr, ask: `Estima (margen ±${Math.round(tol * 100)}%)`,
    ans: { k: 'approx', v: v.toString(), tol },
    steps: [S(tip, rounded), { t: `El resultado exacto es ${fmt(v, { dec: v.isInt() ? 0 : 2 })}.` }],
    keyExtra: 'e',
  });
}
