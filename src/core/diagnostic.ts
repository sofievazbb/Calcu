import { CAT_NAME, DIAG_CATS, type Category, type Exercise } from './types';
import { genCat, genTech } from './gens';
import { Rng } from './rng';
import type { DiagReport, ReportItem } from './model';
import { ratio } from './model';
import { TECHNIQUES, techName } from '../content/techniques';
import { TECH_RANK } from '../content/path';

/** 4 rondas × 12 categorías = 48 preguntas. Tope global de 15 minutos y 60 s por pregunta. */
export const ROUNDS = 4;
export const DIAG_LIMIT_MS = 15 * 60000;
export const Q_LIMIT_MS = 60000;
const STEP = [3, 2, 1];

type Rec = { lvl: number; ok: boolean; r: number };

/**
 * Habilidad estimada en una categoría: media a posteriori sobre una rejilla 0–11 con un modelo logístico.
 * Usa todas las respuestas (nivel, acierto y rapidez), no sólo la última.
 */
export function estimate(recs: Rec[]): number {
  let num = 0;
  let den = 0;
  for (let t = 0; t <= 11; t += 0.1) {
    let lp = -((t - 4.5) ** 2) / (2 * 3.2 ** 2);
    for (const x of recs) {
      // Acertar rápido es evidencia de un nivel mayor; acertar muy lento, de uno menor.
      const eff = x.lvl + (x.ok ? (x.r <= 1 ? 0.5 : x.r > 2.5 ? -1 : x.r > 1.6 ? -0.4 : 0) : 0);
      const p = 1 / (1 + Math.exp(-1.25 * (t - eff + 0.6)));
      lp += Math.log(x.ok ? p : 1 - p);
    }
    const w = Math.exp(lp);
    num += w * t;
    den += w;
  }
  return Math.round((num / den) * 10) / 10;
}

export class Diagnostic {
  readonly items: (ReportItem & { round: number })[] = [];
  private lvl: Record<string, number> = {};
  private order: Category[] = [];
  private seen = new Set<string>();
  round = 0;
  current: Exercise;
  constructor(private r: Rng = new Rng()) {
    for (const c of DIAG_CATS) this.lvl[c] = 4;
    this.order = this.shuffled();
    this.current = this.make();
  }
  get total() {
    return ROUNDS * DIAG_CATS.length;
  }
  get done() {
    return this.items.length >= this.total;
  }
  private shuffled() {
    return this.r.shuffle(DIAG_CATS);
  }
  private make(): Exercise {
    const c = this.order[this.items.length % DIAG_CATS.length];
    let e = genCat(c, this.lvl[c], this.r);
    for (let i = 0; i < 30 && this.seen.has(e.key); i++) e = genCat(c, this.lvl[c], this.r);
    this.seen.add(e.key);
    return e;
  }
  /** Escalera adaptativa: parte del nivel medio y salta ±3, ±2, ±1. Acertar lento sube menos. */
  record(it: ReportItem) {
    this.items.push({ ...it, round: this.round });
    const c = it.cat;
    const step = STEP[this.round] ?? 1;
    const up = it.ok ? (ratio(it) > 2 ? Math.max(1, step - 1) : step) : -step;
    this.lvl[c] = Math.min(10, Math.max(1, this.lvl[c] + up));
    if (this.items.length % DIAG_CATS.length === 0) {
      this.round++;
      this.order = this.shuffled();
    }
    if (!this.done) this.current = this.make();
  }
}

export function rankFrom(overall: number): number {
  // Maestro nunca se asigna por diagnóstico: se demuestra en el examen de ascenso.
  return overall < 2.8 ? 1 : overall < 4.3 ? 2 : overall < 5.9 ? 3 : overall < 7.5 ? 4 : 5;
}
const list = (cs: Category[]) => {
  const n = cs.map((c) => CAT_NAME[c].toLowerCase());
  return n.length < 2 ? n.join('') : n.slice(0, -1).join(', ') + ' y ' + n[n.length - 1];
};

/** Técnicas sugeridas para una categoría débil, acordes con tu nivel en ella. */
export function techsFor(c: Category, r: number, skip: Set<string> = new Set()): string[] {
  const extra: Partial<Record<Category, string[]>> = {
    potencia: ['cuad-5', 'cuadrados', 'potencias', 'pot-cerca-10', 'cubos'],
    division: ['div-descomp', 'div-5-25-50', 'div-factores', 'residuos', 'divisibilidad', 'div-decimal'],
    suma: ['descomposicion', 'izq-der', 'compensacion', 'agrupacion', 'redondeo', 'consecutivos'],
    resta: ['complementos', 'dif-constantes', 'resta-complementos', 'descomposicion'],
    fraccion: ['simplificar', 'fracciones'],
    combinada: ['jerarquia', 'combinadas'],
    decimal: ['decimales', 'por-10-100', 'div-decimal'],
    memoria: ['mem-secuencia', 'mem-cadena', 'mem-flash'],
  };
  const ids = extra[c] ?? TECHNIQUES.filter((t) => t.cat === c).map((t) => t.id);
  const want = Math.min(5, Math.max(1, Math.round(r / 2)));
  return ids
    .filter((id) => !skip.has(id))
    .map((id, i) => ({ id, d: Math.abs((TECH_RANK[id] ?? want) - want), i }))
    .sort((a, b) => a.d - b.d || a.i - b.i)
    .map((x) => x.id);
}

export function buildReport(items: (ReportItem & { round: number })[], totalMs: number): DiagReport {
  const ratings: Partial<Record<Category, number>> = {};
  const pace: Partial<Record<Category, number>> = {};
  for (const c of DIAG_CATS) {
    const xs = items.filter((x) => x.cat === c);
    if (!xs.length) continue;
    ratings[c] = estimate(xs.map((x) => ({ lvl: x.lvl, ok: x.ok, r: ratio(x) })));
    const good = xs.filter((x) => x.ok);
    if (good.length) pace[c] = good.reduce((s, x) => s + ratio(x), 0) / good.length;
  }
  const cats = Object.keys(ratings) as Category[];
  const overall = cats.length ? cats.reduce((s, c) => s + ratings[c]!, 0) / cats.length : 1;
  const sorted = [...cats].sort((a, b) => ratings[b]! - ratings[a]!);
  const strong = sorted.filter((c) => ratings[c]! >= overall + 0.3).slice(0, 3);
  const weak = sorted.filter((c) => ratings[c]! <= overall - 0.3).slice(-3).reverse();
  if (!weak.length && sorted.length > 1) weak.push(sorted[sorted.length - 1]);
  const slow = cats.filter((c) => (pace[c] ?? 0) > 1.6 && !weak.includes(c)).sort((a, b) => pace[b]! - pace[a]!).slice(0, 2);
  const ok = items.filter((x) => x.ok).length;
  const multi = items.filter((x) => (x.cat === 'combinada' || x.cat === 'memoria') && x.lvl >= 3);
  const multiStep = multi.length ? multi.filter((x) => x.ok).length / multi.length : 0;
  const maxLvl = items.filter((x) => x.ok).reduce((m, x) => Math.max(m, x.lvl), 0);

  const focus: string[] = [];
  const pool = [...weak, ...slow];
  for (let k = 0; k < 4; k++) for (const c of pool) {
    const t = techsFor(c, ratings[c]!, new Set(focus))[0];
    if (t && !focus.includes(t) && focus.length < 8) focus.push(t);
  }
  const main = focus.find((t) => !t.startsWith('mem-'));
  const parts: string[] = [];
  parts.push(strong.length ? `Tu mejor desempeño está en ${list(strong)}.` : 'Tu perfil es parejo: ninguna categoría sobresale claramente.');
  if (weak.length) parts.push(`Donde más puedes crecer es en ${list(weak)}.`);
  if (slow.length) parts.push(`En ${list(slow)} aciertas, pero tardas más del tiempo objetivo.`);
  if (multi.length >= 3) parts.push(multiStep >= 0.7 ? 'Sostienes bien los cálculos de varios pasos.' : 'Los cálculos de varios pasos todavía te exigen demasiada memoria de trabajo.');
  if (main) parts.push(`Tu principal oportunidad: ${techName(main).toLowerCase()}.`);
  return {
    items, ratings, n: items.length, ok, totalMs, maxLvl, multiStep, strong, weak, slow, focus,
    avgMs: items.length ? Math.round(items.reduce((s, x) => s + x.ms, 0) / items.length) : 0,
    overall: Math.round(overall * 10) / 10, rank: rankFrom(overall), summary: parts.join(' '),
  };
}

/* ───────────── plan diario ───────────── */
export interface PlanTask {
  id: string;
  title: string;
  why: string;
  mins: number;
  href: string;
}
const ROTATION: Omit<PlanTask, 'id'>[] = [
  { title: 'Contrarreloj de 1 minuto', why: 'Convierte precisión en velocidad.', mins: 3, href: '#/sesion?mode=contrarreloj&secs=60' },
  { title: 'Cadena de operaciones', why: 'Fortalece la memoria de trabajo.', mins: 5, href: '#/sesion?mode=memoria&tech=mem-cadena&n=10' },
  { title: 'Modo precisión', why: 'Hoy importa acertar, no correr.', mins: 7, href: '#/sesion?mode=precision&n=15' },
  { title: 'Duelo contra un bot', why: 'Practica bajo presión.', mins: 5, href: '#/competir' },
  { title: 'Casos financieros', why: 'Aplica lo aprendido con pesos y tasas.', mins: 8, href: '#/sesion?mode=financiero&n=8' },
  { title: 'Soroban mental', why: 'Entrena la visualización.', mins: 6, href: '#/sesion?mode=soroban&n=10' },
  { title: 'Examen por categoría', why: 'Mide lo que consolidaste en la semana.', mins: 10, href: '#/examenes' },
];
/** Tres tareas por día: técnica foco, sesión mixta adaptativa y un complemento que rota. */
export function dayPlan(i: number, focus: string[], next: { title: string; href: string } | null): PlanTask[] {
  const out: PlanTask[] = [];
  const f = focus[i % Math.max(1, focus.length)];
  if (f?.startsWith('mem-')) out.push({ id: 'foco', title: techName(f), why: 'Punto débil detectado en tu diagnóstico.', mins: 6, href: `#/sesion?mode=memoria&tech=${f}&n=10` });
  else if (f) out.push({ id: 'foco', title: `Técnica: ${techName(f)}`, why: 'Punto débil detectado en tus resultados.', mins: 8, href: `#/leccion/${f}` });
  else if (next) out.push({ id: 'foco', title: next.title, why: 'Siguiente paso en tu mapa.', mins: 8, href: next.href });
  out.push({ id: 'mixto', title: 'Entrenamiento mixto', why: 'Repasos, puntos débiles y mantenimiento intercalados.', mins: 8, href: '#/sesion?mode=mixto&n=20' });
  out.push({ id: 'extra', ...ROTATION[((i % 7) + 7) % 7] });
  return out;
}

/** Examen de progreso: mismas categorías y niveles que el diagnóstico, preguntas nuevas. */
export function parallelForm(base: DiagReport, perCat: number, exclude: Set<string>, r: Rng): { exercises: Exercise[]; ref: ReportItem[] } {
  const exercises: Exercise[] = [];
  const ref: ReportItem[] = [];
  const seen = new Set(exclude);
  for (const c of DIAG_CATS) {
    // Se comparan las rondas finales: son las más cercanas al nivel real.
    for (const it of base.items.filter((x) => x.cat === c).slice(-perCat)) {
      let e = sameLevel(it, r);
      for (let i = 0; i < 60 && seen.has(e.key); i++) e = sameLevel(it, r);
      seen.add(e.key);
      exercises.push(e);
      ref.push(it);
    }
  }
  const idx = r.shuffle(exercises.map((_, i) => i));
  return { exercises: idx.map((i) => exercises[i]), ref: idx.map((i) => ref[i]) };
}
/** Equivalente en dificultad: mismo nivel y, si se puede, misma técnica y tiempo objetivo parecido. */
function sameLevel(it: ReportItem, r: Rng): Exercise {
  let best: Exercise | null = null;
  let bd = Infinity;
  for (let i = 0; i < 14; i++) {
    const e = genCat(it.cat, it.lvl, r);
    const d = Math.abs(e.ms - it.target) / it.target + (e.tech === it.tech ? 0 : 0.6);
    if (d < bd) {
      bd = d;
      best = e;
    }
  }
  return best ?? genTech(it.tech, 2, r);
}
