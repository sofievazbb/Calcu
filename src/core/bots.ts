import { check, answerText } from './answer';
import { parse, type Node } from './expr';
import { genCat, genUnique } from './gens';
import { Q, fmt } from './rational';
import { Rng } from './rng';
import { leaguePoints } from './progress';
import type { DuelReport, DuelSide } from './model';
import type { Category, Exercise } from './types';

/**
 * Rivales que calculan de verdad. Cada bot resuelve la operación cifra por cifra con aritmética entera;
 * cada micro-operación cuesta tiempo y puede salir mal (un acarreo olvidado, una tabla vecina).
 * El resultado, correcto o no, es la salida de ese cálculo: no hay marcadores decididos de antemano.
 */
export interface Bot {
  id: string;
  name: string;
  level: string;
  tier: number;
  bio: string;
  /** Usa el algoritmo escolar o las técnicas mentales de la biblioteca. */
  method: 'tradicional' | 'mental';
  msPerOp: number;
  readMs: number;
  slip: number;
  lvls: [number, number];
  strong: Category[];
  weak: Category[];
}
export const BOTS: Bot[] = [
  { id: 'principiante', name: 'Tadeo', level: 'Principiante', tier: 0, bio: 'Hace las cuentas como en la primaria: columna por columna.', method: 'tradicional', msPerOp: 1500, readMs: 1800, slip: 0.028, lvls: [1, 3], strong: ['suma'], weak: ['division', 'porcentaje', 'fraccion'] },
  { id: 'intermedio', name: 'Lina', level: 'Intermedio', tier: 1, bio: 'Constante y ordenada. Suma y resta con soltura; duda con las fracciones.', method: 'tradicional', msPerOp: 1150, readMs: 1500, slip: 0.015, lvls: [3, 5], strong: ['suma', 'resta'], weak: ['fraccion', 'potencia'] },
  { id: 'avanzado', name: 'Bruno', level: 'Avanzado', tier: 2, bio: 'Descompone y compensa. Su fuerte son los productos.', method: 'mental', msPerOp: 720, readMs: 1200, slip: 0.010, lvls: [4, 7], strong: ['multiplicacion', 'potencia'], weak: ['porcentaje'] },
  { id: 'experto', name: 'Kiyomi', level: 'Experto', tier: 3, bio: 'Formación en soroban: rápida en porcentajes y divisiones.', method: 'mental', msPerOp: 500, readMs: 950, slip: 0.005, lvls: [5, 8], strong: ['porcentaje', 'division', 'suma'], weak: ['raiz'] },
  { id: 'maestro', name: 'Ada', level: 'Maestro', tier: 4, bio: 'Ve la estructura antes que los números. Casi no falla.', method: 'mental', msPerOp: 330, readMs: 700, slip: 0.0018, lvls: [7, 10], strong: ['multiplicacion', 'raiz', 'combinada', 'porcentaje'], weak: [] },
];
export const BOT_BY_ID = Object.fromEntries(BOTS.map((b) => [b.id, b])) as Record<string, Bot>;
export const tierOf = (id: string) => BOT_BY_ID[id]?.tier ?? 0;

const big = (x: bigint) => (x < 0n ? -x : x);

/** Calculadora cifra por cifra con errores humanos posibles. */
export class Brain {
  ops = 0;
  slips = 0;
  constructor(
    private slip: number,
    private r: Rng,
  ) {}
  private tick(cost = 1): boolean {
    this.ops += cost;
    if (this.r.next() < this.slip * cost) {
      this.slips++;
      return true;
    }
    return false;
  }
  addInt(a: bigint, b: bigint): bigint {
    if (a < 0n !== b < 0n) return a < 0n ? this.subInt(b, -a) : this.subInt(a, -b);
    if (a < 0n) return -this.addInt(-a, -b);
    const x = [...String(a)].reverse().map(Number);
    const y = [...String(b)].reverse().map(Number);
    let out = '';
    let carry = 0;
    for (let i = 0; i < Math.max(x.length, y.length); i++) {
      const [dx, dy] = [x[i] ?? 0, y[i] ?? 0];
      let s = dx + dy + carry;
      const trivial = dx === 0 || dy === 0;
      const bad = this.tick(trivial ? (carry ? 0.5 : 0.15) : 1);
      let c = s >= 10 ? 1 : 0;
      s %= 10;
      if (bad) {
        if (c) c = 0; // olvida lo que «llevaba»
        else s = (s + (this.r.bool() ? 1 : 9)) % 10;
      }
      out = s + out;
      carry = c;
    }
    return BigInt((carry ? '1' : '') + out);
  }
  subInt(a: bigint, b: bigint): bigint {
    if (b < 0n) return this.addInt(a, -b);
    if (a < 0n) return -this.addInt(-a, b);
    if (a < b) return -this.subInt(b, a);
    const x = [...String(a)].reverse().map(Number);
    const y = [...String(b)].reverse().map(Number);
    let out = '';
    let borrow = 0;
    for (let i = 0; i < x.length; i++) {
      const dy = y[i] ?? 0;
      let s = x[i] - dy - borrow;
      const bad = this.tick(dy === 0 ? (borrow ? 0.6 : 0.15) : 1);
      let bo = 0;
      if (s < 0) {
        s += 10;
        bo = 1;
      }
      if (bad) {
        if (bo && i < x.length - 1) bo = 0; // olvida el préstamo
        else s = Math.min(9, s + 1);
      }
      out = s + out;
      borrow = bo;
    }
    return BigInt(out);
  }
  mulInt(a: bigint, b: bigint): bigint {
    const sign = a < 0n !== b < 0n ? -1n : 1n;
    const x = [...String(big(a))].reverse().map(Number);
    const y = [...String(big(b))].reverse().map(Number);
    let acc = 0n;
    let first = true;
    y.forEach((dy, j) =>
      x.forEach((dx, i) => {
        if (!dx || !dy) return;
        let p = dx * dy;
        // Equivocarse en la tabla es caer en el producto vecino.
        if (this.tick(dx === 1 || dy === 1 ? 0.3 : 1)) p += this.r.bool() ? dx : -dx;
        const term = BigInt(p) * 10n ** BigInt(i + j);
        acc = first ? term : this.addInt(acc, term);
        first = false;
      }),
    );
    return sign * acc;
  }
  /** División larga exacta: cada cifra del cociente cuesta estimar, multiplicar y restar. */
  divInt(a: bigint, b: bigint): bigint {
    const sign = a < 0n !== b < 0n ? -1n : 1n;
    const quo = String(big(a) / big(b));
    if (/^10*$/.test(String(big(b)))) {
      this.tick(0.4);
      return (sign * big(a)) / big(b);
    }
    let out = '';
    for (const c of quo) {
      let d = +c;
      if (c !== '0' && this.tick(1.6 + 0.6 * (String(big(b)).length - 1))) d = Math.max(1, Math.min(9, d + (this.r.bool() ? 1 : -1)));
      out += d;
    }
    return sign * BigInt(out);
  }
  private scale(a: Q, b: Q): [bigint, bigint, number] | null {
    const da = a.decimals();
    const db = b.decimals();
    if (da === null || db === null) return null;
    const p = Math.max(da, db);
    const s = 10n ** BigInt(p);
    return [a.mul(s).n, b.mul(s).n, p];
  }
  op(o: '+' | '-' | '*' | '/', a: Q, b: Q, frac = false): Q {
    const s = frac ? null : this.scale(a, b);
    if (s) {
      const [x, y, p] = s;
      const S10 = 10n ** BigInt(p);
      if (o === '+') return new Q(this.addInt(x, y), S10);
      if (o === '-') return new Q(this.subInt(x, y), S10);
      if (o === '*') {
        // Los ceros finales no cuestan: 40 × 20 se piensa como 4 × 2.
        const strip = (n: bigint): [bigint, bigint] => {
          let z = 1n;
          while (n !== 0n && n % 10n === 0n) (n /= 10n), (z *= 10n);
          return [n, z];
        };
        const [m, zm] = strip(x);
        const [n, zn] = strip(y);
        if (big(n) === 1n || big(m) === 1n) {
          this.tick(0.3);
          return new Q(x * y, S10 * S10);
        }
        return new Q(this.mulInt(m, n) * zm * zn, S10 * S10);
      }
      const exact = a.div(b);
      const dp = exact.decimals();
      if (dp !== null && dp <= 6) {
        const k = 10n ** BigInt(dp);
        return new Q(this.divInt(x * k, y), k);
      }
    }
    // Fracciones: numeradores y denominadores por separado.
    if (o === '*') return new Q(this.mulInt(a.n, b.n), this.mulInt(a.d, b.d) || 1n);
    if (o === '/') return new Q(this.mulInt(a.n, b.d), this.mulInt(a.d, b.n) || 1n);
    if (a.d === b.d) return new Q(o === '+' ? this.addInt(a.n, b.n) : this.subInt(a.n, b.n), a.d);
    const l = this.mulInt(a.n, b.d);
    const r = this.mulInt(b.n, a.d);
    return new Q(o === '+' ? this.addInt(l, r) : this.subInt(l, r), this.mulInt(a.d, b.d) || 1n);
  }
  eval(n: Node, seen: Map<string, Q>): Q {
    switch (n.t) {
      case 'num':
        // Si un paso anterior salió mal, el error se arrastra a los siguientes.
        return seen.get(n.v.toString()) ?? n.v;
      case 'neg':
        return this.eval(n.a, seen).neg();
      case 'pct':
        this.tick(0.3);
        return this.eval(n.a, seen).div(100);
      case 'pow': {
        const b = this.eval(n.a, seen);
        let v = b;
        for (let i = 1; i < n.e; i++) v = this.op('*', v, b);
        return v;
      }
      case 'root': {
        const v = this.eval(n.a, seen);
        const exact = v.root(n.k);
        const len = String(big(v.n)).length;
        const bad = this.tick(1.2 + 0.8 * len);
        const base = exact ?? Q.of(Math.round(Math.pow(Math.abs(v.toNumber()), 1 / n.k)));
        return bad ? base.add(this.r.bool() ? 1 : -1) : base;
      }
      case 'bin': {
        const isFrac = (x: Node) => x.t === 'num' && x.raw.includes('/');
        const a = this.eval(n.a, seen);
        const b = this.eval(n.b, seen);
        return this.op(n.op, a, b, isFrac(n.a) || isFrac(n.b));
      }
    }
  }
}

export interface BotAnswer {
  ms: number;
  given: string;
  ok: boolean;
  ops: number;
}
/** El bot resuelve un ejercicio de respuesta numérica. */
export function botSolve(bot: Bot, e: Exercise, r: Rng): BotAnswer {
  const strong = bot.strong.includes(e.cat);
  const weak = bot.weak.includes(e.cat);
  const brain = new Brain(bot.slip * (strong ? 0.6 : weak ? 1.7 : 1), r);
  let v: Q;
  const steps = e.steps.filter((s) => s.q && !s.ap);
  if (bot.method === 'mental' && steps.length) {
    const seen = new Map<string, Q>();
    v = new Q(0n);
    for (const s of steps) {
      v = brain.eval(parse(s.q!), seen);
      if (v.toString() !== s.a) seen.set(s.a!, v);
      else seen.delete(s.a!);
    }
  } else v = brain.eval(parse(e.expr), new Map());
  const given = fmt(v, { frac: e.ans.k === 'frac' });
  const speed = bot.msPerOp * (strong ? 0.75 : weak ? 1.3 : 1) * Math.exp(0.18 * r.normal());
  const ms = bot.readMs + (e.text?.length ?? 0) * 22 + brain.ops * speed + given.replace(/[,\s]/g, '').length * 220;
  return { ms: Math.round(ms), given, ok: check(e.ans, given.replace(/,/g, '')).ok, ops: brain.ops };
}

/* ───────────── duelos ───────────── */
export interface DuelKind {
  id: string;
  name: string;
  desc: string;
  cats: Category[];
  n: number;
  secs?: number;
  precision?: boolean;
}
const ARIT: Category[] = ['suma', 'resta', 'multiplicacion', 'division'];
const MIX: Category[] = ['suma', 'resta', 'multiplicacion', 'division', 'porcentaje', 'fraccion', 'decimal', 'potencia', 'raiz', 'combinada'];
export const DUELS: DuelKind[] = [
  { id: 'carrera10', name: 'Carrera de 10', desc: 'Las cuatro operaciones. Terminar primero suma un bono.', cats: ARIT, n: 10 },
  { id: 'carrera20', name: 'Carrera de 20', desc: 'Ritmo sostenido con las cuatro operaciones.', cats: ARIT, n: 20 },
  { id: 'carrera30', name: 'Carrera de 30', desc: 'Resistencia: la concentración decide.', cats: ARIT, n: 30 },
  { id: 'multiplicaciones', name: 'Multiplicaciones', desc: '15 productos. Los atajos hacen la diferencia.', cats: ['multiplicacion'], n: 15 },
  { id: 'porcentajes', name: 'Porcentajes', desc: '15 porcentajes, descuentos y variaciones.', cats: ['porcentaje'], n: 15 },
  { id: 'mixto', name: 'Mixto', desc: '20 operaciones de diez categorías.', cats: MIX, n: 20 },
  { id: 'precision', name: 'Precisión', desc: '15 operaciones. La velocidad no puntúa; cada error resta.', cats: MIX, n: 15, precision: true },
  { id: 'contrarreloj', name: 'Contrarreloj', desc: '90 segundos. Gana quien acumule más puntos.', cats: ARIT, n: 60, secs: 90 },
];
export const DUEL_BY_ID = Object.fromEntries(DUELS.map((d) => [d.id, d])) as Record<string, DuelKind>;

/** Sólo respuestas numéricas exactas: se teclean rápido y se comparan sin ambigüedad. */
export const isFast = (e: Exercise) => (e.ans.k === 'num' || e.ans.k === 'frac') && !e.flash;
export function fastGen(cat: Category, lvl: number, r: Rng): Exercise {
  for (let i = 0; i < 60; i++) {
    const e = genCat(cat, lvl, r);
    if (isFast(e)) return e;
  }
  return genCat(cat, Math.max(1, lvl - 1), r);
}
export interface Duel {
  bot: Bot;
  kind: DuelKind;
  exercises: Exercise[];
  /** El rival ya resolvió su hoja con la misma semilla; no conoce tu marcador. */
  plan: BotAnswer[];
}
export function makeDuel(botId: string, kindId: string, seed: number | string): Duel {
  const bot = BOT_BY_ID[botId];
  const kind = DUEL_BY_ID[kindId];
  const r = new Rng(seed);
  const order: Category[] = [];
  while (order.length < kind.n) order.push(...r.shuffle(kind.cats));
  const exercises = genUnique(kind.n, (i) => fastGen(order[i], r.int(bot.lvls[0], bot.lvls[1]), r));
  const rb = new Rng(`${seed}|${botId}`);
  return { bot, kind, exercises, plan: exercises.map((e) => botSolve(bot, e, rb)) };
}
export function pointsFor(kind: DuelKind, ok: boolean, ms: number, target: number): number {
  if (kind.precision) return ok ? 100 : -100;
  if (!ok) return 0;
  return 100 + Math.round(50 * Math.max(0, Math.min(1, 1.5 - ms / target)));
}
export interface Given {
  given: string;
  ms: number;
  ok: boolean;
}
export function sideOf(kind: DuelKind, ex: Exercise[], as: Given[]): DuelSide {
  const ok = as.filter((a) => a.ok).length;
  const totalMs = as.reduce((s, a) => s + a.ms, 0);
  return { points: as.reduce((s, a, i) => s + pointsFor(kind, a.ok, a.ms, ex[i].ms), 0), ok, n: as.length, avgMs: as.length ? Math.round(totalMs / as.length) : 0, totalMs };
}
/** Respuestas del bot dentro de un tiempo dado. */
export function botUntil(d: Duel, ms: number): BotAnswer[] {
  let t = 0;
  const out: BotAnswer[] = [];
  for (const a of d.plan) {
    t += a.ms;
    if (t > ms) break;
    out.push(a);
  }
  return out;
}
export const finishBonus = (k: DuelKind) => (k.secs || k.precision ? 0 : k.n * 10);

export function settleDuel(d: Duel, mine: Given[], div: number): DuelReport {
  const foeAs = d.kind.secs ? botUntil(d, d.kind.secs * 1000) : d.plan;
  const me = sideOf(d.kind, d.exercises, mine);
  const foe = sideOf(d.kind, d.exercises, foeAs);
  // El bono de llegada exige al menos 70 % de aciertos: correr sin pensar no gana.
  const bonus = finishBonus(d.kind);
  if (bonus && mine.length === d.exercises.length) {
    const first = me.totalMs <= foe.totalMs ? me : foe;
    if (first.ok / first.n >= 0.7) first.points += bonus;
  }
  const result = me.points > foe.points ? 'gana' : me.points < foe.points ? 'pierde' : me.totalMs < foe.totalMs && d.kind.precision ? 'gana' : 'empate';
  const target = mine.reduce((s, _, i) => s + d.exercises[i].ms, 0);
  const acc = me.n ? me.ok / me.n : 0;
  const lp = leaguePoints(result, acc, me.totalMs ? target / me.totalMs : 0, d.bot.tier);
  return {
    bot: d.bot.id, kind: d.kind.id, me, foe, result, lp, div,
    items: mine.map((a, i) => {
      const e = d.exercises[i];
      const b = d.plan[i];
      return { key: e.key, q: e.text ?? e.expr, cat: e.cat, tech: e.tech, lvl: e.lvl, given: a.given, right: answerText(e), ok: a.ok, ms: a.ms, target: e.ms, botMs: b.ms, botGiven: b.given, botOk: b.ok };
    }),
  };
}
const cache = new Map<string, { acc: number; avgMs: number }>();
/** Rendimiento medido: el bot resuelve 200 operaciones reales de su nivel. */
export function benchmark(bot: Bot): { acc: number; avgMs: number } {
  const hit = cache.get(bot.id);
  if (hit) return hit;
  const r = new Rng('banco|' + bot.id);
  let ok = 0;
  let ms = 0;
  for (let i = 0; i < 200; i++) {
    const a = botSolve(bot, fastGen(r.pick(ARIT), r.int(bot.lvls[0], bot.lvls[1]), r), r);
    if (a.ok) ok++;
    ms += a.ms;
  }
  const out = { acc: ok / 200, avgMs: ms / 200 };
  cache.set(bot.id, out);
  return out;
}
