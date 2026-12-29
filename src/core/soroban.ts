import { Rng } from './rng';

/**
 * Soroban 1:4. Cada varilla vale (cielo ? 5 : 0) + tierra, y sólo admite cuentas físicas válidas:
 * las reglas (directa, amigos del 5, amigos del 10, combinada) se deducen del estado de las cuentas.
 */
export interface Rod {
  h: 0 | 1;
  e: number;
}
export const rodOf = (v: number): Rod => ({ h: v >= 5 ? 1 : 0, e: v % 5 });
export const rodVal = (r: Rod) => r.h * 5 + r.e;
export const toRods = (n: number, rods: number): number[] => [...String(n).padStart(rods, '0')].map(Number);
export const fromRods = (r: number[]) => r.reduce((a, d) => a * 10 + d, 0);

export type Rule = 'directa' | 'amigos5' | 'amigos10' | 'combinada';
export const RULE_NAME: Record<Rule, string> = {
  directa: 'Movimiento directo',
  amigos5: 'Amigos del 5',
  amigos10: 'Amigos del 10',
  combinada: 'Amigos del 10 y del 5',
};

/** Movimiento de cuentas en una varilla. `rod` se cuenta desde la derecha: 0 = unidades. */
export interface Move {
  rod: number;
  h: -1 | 0 | 1;
  e: number;
  text: string;
  rule: Rule;
}

const canAdd = (v: number, d: number) => {
  const { h, e } = rodOf(v);
  return d >= 5 ? h === 0 && e + d - 5 <= 4 : e + d <= 4;
};
const canSub = (v: number, d: number) => {
  const { h, e } = rodOf(v);
  return d >= 5 ? h === 1 && e >= d - 5 : e >= d;
};

/** Regla que exige sumar o restar `d` en una varilla que muestra `v`. */
export function ruleFor(v: number, d: number, op: '+' | '-'): Rule {
  if (op === '+') {
    if (canAdd(v, d)) return 'directa';
    if (v + d <= 9) return 'amigos5';
    return canSub(v, 10 - d) ? 'amigos10' : 'combinada';
  }
  if (canSub(v, d)) return 'directa';
  if (v >= d) return 'amigos5';
  return canAdd(v, 10 - d) ? 'amigos10' : 'combinada';
}

const name = (rod: number) => ['unidades', 'decenas', 'centenas', 'millares', 'decenas de millar', 'centenas de millar'][rod] ?? `varilla ${rod + 1}`;
const direct = (rod: number, d: number, sign: 1 | -1, rule: Rule, text: string): Move => ({
  rod,
  h: (d >= 5 ? sign : 0) as -1 | 0 | 1,
  e: sign * (d % 5),
  text,
  rule,
});

/** Movimientos exactos para sumar (o restar) el dígito `d` en la varilla `rod`. `rods` se modifica. */
export function digitMoves(rods: number[], rod: number, d: number, op: '+' | '-'): Move[] {
  if (d === 0) return [];
  const i = rods.length - 1 - rod;
  if (i < 0) throw new RangeError('El número no cabe en el soroban');
  const v = rods[i];
  const rule = ruleFor(v, d, op);
  const out: Move[] = [];
  const nm = name(rod);
  if (op === '+') {
    if (rule === 'directa') {
      rods[i] = v + d;
      return [direct(rod, d, 1, rule, `+${d} en ${nm}: hay cuentas libres, súbelas.`)];
    }
    if (rule === 'amigos5') {
      rods[i] = v + d;
      return [{ rod, h: 1, e: -(5 - d), rule, text: `+${d} = +5 − ${5 - d}: baja la cuenta de 5 y quita ${5 - d}.` }];
    }
    const c = 10 - d;
    // Primero se retira el complemento en esta varilla y luego se suma 1 a la izquierda.
    if (rule === 'amigos10') out.push(direct(rod, c, -1, rule, `+${d} = +10 − ${c}: quita ${c} en ${nm}…`));
    else out.push({ rod, h: -1, e: 5 - c, rule, text: `+${d} = +10 − ${c}, y −${c} = −5 + ${5 - c}: quita el 5 y sube ${5 - c}…` });
    rods[i] = v - c;
    const next = digitMoves(rods, rod + 1, 1, '+');
    next[0] = { ...next[0], text: `…y suma 1 en ${name(rod + 1)}.${next[0].rule === 'directa' ? '' : ' ' + next[0].text}` };
    return [...out, ...next];
  }
  if (rule === 'directa') {
    rods[i] = v - d;
    return [direct(rod, d, -1, rule, `−${d} en ${nm}: quita esas cuentas directamente.`)];
  }
  if (rule === 'amigos5') {
    rods[i] = v - d;
    return [{ rod, h: -1, e: 5 - d, rule, text: `−${d} = −5 + ${5 - d}: quita la cuenta de 5 y sube ${5 - d}.` }];
  }
  const c = 10 - d;
  // Al restar se toma primero la decena de la izquierda y después se devuelve el complemento.
  const borrow = digitMoves(rods, rod + 1, 1, '-');
  borrow[0] = { ...borrow[0], text: `−${d} = −10 + ${c}: quita 1 en ${name(rod + 1)}…${borrow[0].rule === 'directa' ? '' : ' ' + borrow[0].text}` };
  out.push(...borrow);
  rods[i] = v + c;
  if (rule === 'amigos10') out.push(direct(rod, c, 1, rule, `…y suma ${c} en ${nm}.`));
  else out.push({ rod, h: 1, e: -(5 - c), rule, text: `…y suma ${c} en ${nm} con amigos del 5: +5 − ${5 - c}.` });
  return out;
}

export function applyMove(rods: number[], m: Move): number[] {
  const i = rods.length - 1 - m.rod;
  const r = rodOf(rods[i]);
  const h = r.h + m.h;
  const e = r.e + m.e;
  if (h < 0 || h > 1 || e < 0 || e > 4) throw new RangeError('Movimiento físicamente imposible');
  const out = [...rods];
  out[i] = h * 5 + e;
  return out;
}

export interface Stage {
  label: string;
  moves: Move[];
  /** Estado de las varillas al terminar esta etapa. */
  rods: number[];
}

/** Suma o resta un número completo, de izquierda a derecha como en el método japonés. */
export function numberStages(start: number[], n: number, op: '+' | '-'): Stage[] {
  const rods = [...start];
  const s = String(n);
  const out: Stage[] = [];
  [...s].forEach((c, k) => {
    if (c === '0') return;
    const rod = s.length - 1 - k;
    const moves = digitMoves(rods, rod, +c, op);
    out.push({ label: `${op === '+' ? '+' : '−'}${+c * 10 ** rod}`, moves, rods: [...rods] });
  });
  return out;
}

export interface SoroProblem {
  skill: string;
  rods: number;
  /** Texto del problema: «27 + 48», «346 × 7». */
  expr: string;
  start: number[];
  stages: Stage[];
  answer: number;
  /** Números que se dictan en modalidad mental. */
  dictation: string[];
}

/** Multiplicación: productos parciales de izquierda a derecha, acumulados en el ábaco. */
export function mulStages(a: number, b: number, rods: number): Stage[] {
  let cur = toRods(0, rods);
  const out: Stage[] = [];
  const A = String(a);
  const B = String(b);
  [...B].forEach((y, j) => {
    [...A].forEach((x, i) => {
      const p = +x * +y * 10 ** (A.length - 1 - i + (B.length - 1 - j));
      if (!p) return;
      const st = numberStages(cur, p, '+');
      cur = st[st.length - 1].rods;
      out.push({ label: `${+x * 10 ** (A.length - 1 - i)} × ${+y * 10 ** (B.length - 1 - j)} = ${p}`, moves: st.flatMap((s) => s.moves), rods: cur });
    });
  });
  return out;
}

/**
 * División entre una cifra. El dividendo se coloca a la derecha; cada cifra del cociente se forma
 * a la izquierda y se resta su producto del dividendo. Al final, a la derecha queda el residuo (0).
 */
export function divStages(n: number, d: number, quoRods: number, divRods: number): { start: number[]; stages: Stage[] } {
  const start = [...toRods(0, quoRods), ...toRods(n, divRods)];
  let cur = [...start];
  const out: Stage[] = [];
  const Q = String(n / d);
  [...Q].forEach((c, i) => {
    if (c === '0') return;
    const pow = Q.length - 1 - i;
    const w = [...cur];
    const put = digitMoves(w, divRods + pow, +c, '+');
    const p = +c * d * 10 ** pow;
    const st = numberStages(w, p, '-');
    cur = st[st.length - 1].rods;
    out.push({
      label: `Cociente ${c}: resta ${c} × ${d}${pow ? ` × ${10 ** pow}` : ''} = ${p}`,
      moves: [...put.map((m) => ({ ...m, text: `Anota ${c} en el cociente (izquierda).` })), ...st.flatMap((s) => s.moves)],
      rods: cur,
    });
  });
  return { start, stages: out };
}

/* ───────────── habilidades del curso ───────────── */
export type SoroMode = 'visual' | 'transicion' | 'mental';
export interface SoroSkill {
  id: string;
  name: string;
  unit: string;
  goal: string;
  teach: string[];
  gen: (r: Rng, lvl: number) => SoroProblem;
  lvl: number;
}

/** Arma una cadena de sumas/restas donde al menos una cifra exige la regla pedida y ninguna otra más difícil. */
function chain(r: Rng, id: string, o: { digits: number; terms: number; need: Rule; op: '+' | '-' | '±' }): SoroProblem {
  const rank: Rule[] = ['directa', 'amigos5', 'amigos10', 'combinada'];
  const max = rank.indexOf(o.need);
  const rods = o.digits + 2;
  const hi = 10 ** o.digits - 1;
  const lo = 10 ** (o.digits - 1);
  for (let tries = 0; tries < 6000; tries++) {
    const first = o.op === '-' ? r.int(Math.max(lo * 2, 2), hi) : r.int(lo, hi);
    let cur = toRods(first, rods);
    const ns = [String(first)];
    const stages: Stage[] = [];
    let used = 0;
    let ok = true;
    for (let k = 1; k < o.terms && ok; k++) {
      const v = fromRods(cur);
      const op = o.op === '±' ? (v > lo && r.bool() ? '-' : '+') : o.op;
      const n = op === '-' ? r.int(Math.min(lo, v), Math.min(hi, v)) : r.int(lo, hi);
      if (n < 1 || (op === '-' && n > v)) {
        ok = false;
        break;
      }
      const st = numberStages(cur, n, op);
      for (const s of st) for (const m of s.moves) used = Math.max(used, rank.indexOf(m.rule));
      if (used > max && o.need !== 'combinada') ok = false;
      stages.push(...st);
      cur = st[st.length - 1].rods;
      ns.push(`${op === '+' ? '+' : '−'} ${n}`);
    }
    if (ok && used === max) return { skill: id, rods, expr: ns.join(' '), start: toRods(first, rods), stages, answer: fromRods(cur), dictation: ns };
  }
  throw new RangeError('Sin problema para ' + id);
}
const placeProblem = (r: Rng, id: string, digits: number): SoroProblem => {
  const n = r.int(digits === 1 ? 1 : 10 ** (digits - 1), 10 ** digits - 1);
  const rods = Math.max(3, digits + 1);
  const stages = numberStages(toRods(0, rods), n, '+');
  return { skill: id, rods, expr: String(n), start: toRods(0, rods), stages, answer: n, dictation: [String(n)] };
};

export const SORO_SKILLS: SoroSkill[] = [
  {
    id: 'soro-valor', name: 'Leer y formar números', unit: 'Fundamentos', lvl: 1, goal: 'Reconocer y colocar cualquier número de un vistazo.',
    teach: [
      'Cada varilla es una posición: unidades a la derecha, luego decenas, centenas y millares.',
      'La cuenta de arriba (cielo) vale 5. Cada una de las cuatro de abajo (tierra) vale 1. Una cuenta sólo cuenta cuando toca la barra central.',
      'El 7 es una cuenta de 5 más dos de 1. El 0 es una varilla sin cuentas junto a la barra.',
    ],
    gen: (r, l) => placeProblem(r, 'soro-valor', l <= 1 ? r.int(1, 2) : l === 2 ? 3 : 4),
  },
  {
    id: 'soro-suma', name: 'Suma directa', unit: 'Fundamentos', lvl: 2, goal: 'Sumar cuando hay cuentas libres en la varilla.',
    teach: [
      'Se suma de izquierda a derecha: primero decenas, después unidades. Igual que se leen los números.',
      'Si la varilla tiene cuentas libres suficientes, simplemente acércalas a la barra. No hay reglas extra.',
    ],
    gen: (r, l) => chain(r, 'soro-suma', { digits: l <= 1 ? 1 : 2, terms: l >= 3 ? 3 : 2, need: 'directa', op: '+' }),
  },
  {
    id: 'soro-resta', name: 'Resta directa', unit: 'Fundamentos', lvl: 2, goal: 'Restar retirando cuentas ya activas.',
    teach: ['Restar directo es alejar de la barra las cuentas que ya están activas.', 'También de izquierda a derecha: decenas y luego unidades.'],
    gen: (r, l) => chain(r, 'soro-resta', { digits: l <= 1 ? 1 : 2, terms: l >= 3 ? 3 : 2, need: 'directa', op: '-' }),
  },
  {
    id: 'soro-5s', name: 'Amigos del 5: suma', unit: 'Amigos del 5', lvl: 3, goal: 'Usar +5 − complemento cuando faltan cuentas de 1.',
    teach: [
      'Tienes 3 y quieres sumar 4. Sólo queda una cuenta de tierra libre: no alcanza.',
      'Como 4 = 5 − 1, baja la cuenta de 5 y retira 1. Las parejas que suman 5 son 1 y 4, 2 y 3.',
      '+1 = +5 −4 · +2 = +5 −3 · +3 = +5 −2 · +4 = +5 −1.',
    ],
    gen: (r, l) => chain(r, 'soro-5s', { digits: l <= 1 ? 1 : 2, terms: l >= 3 ? 3 : 2, need: 'amigos5', op: '+' }),
  },
  {
    id: 'soro-5r', name: 'Amigos del 5: resta', unit: 'Amigos del 5', lvl: 3, goal: 'Usar −5 + complemento al restar.',
    teach: ['Tienes 6 y quieres restar 3. Sólo hay una cuenta de 1 activa: no alcanza.', 'Como 3 = 5 − 2, retira la cuenta de 5 y regresa 2.', '−1 = −5 +4 · −2 = −5 +3 · −3 = −5 +2 · −4 = −5 +1.'],
    gen: (r, l) => chain(r, 'soro-5r', { digits: l <= 1 ? 1 : 2, terms: l >= 3 ? 3 : 2, need: 'amigos5', op: '-' }),
  },
  {
    id: 'soro-10s', name: 'Amigos del 10: suma', unit: 'Amigos del 10', lvl: 4, goal: 'Pasar a la varilla siguiente con el complemento a 10.',
    teach: [
      'Tienes 8 y quieres sumar 7. La varilla no puede mostrar 15.',
      'Como 7 = 10 − 3, retira 3 y suma 1 en la varilla de la izquierda.',
      'Parejas que suman 10: 1-9, 2-8, 3-7, 4-6, 5-5. Primero se quita el complemento, luego se agrega la decena.',
    ],
    gen: (r, l) => chain(r, 'soro-10s', { digits: l <= 1 ? 1 : 2, terms: l >= 3 ? 3 : 2, need: 'amigos10', op: '+' }),
  },
  {
    id: 'soro-10r', name: 'Amigos del 10: resta', unit: 'Amigos del 10', lvl: 4, goal: 'Tomar una decena de la izquierda y regresar el complemento.',
    teach: ['Tienes 13 y quieres restar 8. En unidades sólo hay 3.', 'Como 8 = 10 − 2, quita 1 en decenas y suma 2 en unidades.', 'Al restar el orden se invierte: primero la decena, después el complemento.'],
    gen: (r, l) => chain(r, 'soro-10r', { digits: 2, terms: l >= 3 ? 3 : 2, need: 'amigos10', op: '-' }),
  },
  {
    id: 'soro-comb', name: 'Reglas combinadas', unit: 'Fluidez', lvl: 5, goal: 'Encadenar complementos a 10 y a 5 en el mismo movimiento.',
    teach: [
      'Tienes 6 y quieres sumar 7. 7 = 10 − 3, pero sólo hay una cuenta de 1: para quitar 3 usas −5 + 2.',
      'Así, +7 se vuelve: quita 5, sube 2 y suma 1 a la izquierda.',
      'Con práctica dejas de recitar la regla: la mano (o la imagen mental) la ejecuta sola.',
    ],
    gen: (r, l) => chain(r, 'soro-comb', { digits: l <= 1 ? 1 : 2, terms: l >= 3 ? 4 : 2, need: 'combinada', op: '+' }),
  },
  {
    id: 'soro-multi', name: 'Cadenas de tres cifras', unit: 'Fluidez', lvl: 7, goal: 'Sumar y restar varios números grandes sin perder el estado.',
    teach: ['Mezcla sumas y restas de dos y tres cifras. Siempre de izquierda a derecha.', 'No repitas los números: actualiza la imagen del ábaco y olvida el sumando.'],
    gen: (r, l) => chain(r, 'soro-multi', { digits: l <= 1 ? 2 : 3, terms: l >= 3 ? 4 : 3, need: 'combinada', op: '±' }),
  },
  {
    id: 'soro-mul', name: 'Multiplicación', unit: 'Multiplicar y dividir', lvl: 7, goal: 'Acumular productos parciales sobre las varillas.',
    teach: [
      'El soroban no multiplica: acumula. Tú pones las tablas y el ábaco guarda la suma.',
      '37 × 6: coloca 30 × 6 = 180, luego suma 7 × 6 = 42. En el ábaco lees 222.',
      'La posición importa: el producto de decenas por unidades empieza en decenas.',
    ],
    gen: (r, l) => {
      const a = l <= 1 ? r.int(12, 49) : l === 2 ? r.int(102, 489) : r.int(12, 59);
      const b = l <= 2 ? r.int(3, 9) : r.int(12, 39);
      const stages = mulStages(a, b, 5);
      return { skill: 'soro-mul', rods: 5, expr: `${a} × ${b}`, start: toRods(0, 5), stages, answer: a * b, dictation: [`${a} × ${b}`] };
    },
  },
  {
    id: 'soro-div', name: 'División', unit: 'Multiplicar y dividir', lvl: 8, goal: 'Formar el cociente a la izquierda y restar productos a la derecha.',
    teach: [
      'El dividendo va a la derecha; el cociente se forma a la izquierda.',
      '96 ÷ 4: en 90 el 4 cabe 20 veces. Anota 2 en el cociente y resta 80. Quedan 16: anota 4 y resta 16.',
      'Cuando la derecha queda en cero, la izquierda es el resultado exacto.',
    ],
    gen: (r, l) => {
      const d = r.int(2, 9);
      const quo = l <= 1 ? r.int(12, 24) : l === 2 ? r.int(12, 99) : r.int(102, 199);
      const n = quo * d;
      const dr = String(n).length;
      const qr = String(quo).length;
      const { start, stages } = divStages(n, d, qr, dr);
      return { skill: 'soro-div', rods: qr + dr, expr: `${n} ÷ ${d}`, start, stages, answer: quo, dictation: [`${n} ÷ ${d}`] };
    },
  },
];
export const SORO_BY_ID = Object.fromEntries(SORO_SKILLS.map((s) => [s.id, s])) as Record<string, SoroSkill>;
