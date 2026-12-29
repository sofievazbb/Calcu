import { addDays, streak } from './dates';
import type { ErrorKind } from './answer';
import type { Category, Exercise, Mode } from './types';

/** Cada respuesta real. Todas las estadísticas se derivan de aquí. */
export interface Attempt {
  id: string;
  ts: number;
  day: string;
  mode: Mode;
  sid: string;
  cat: Category;
  tech: string;
  lvl: number;
  key: string;
  q: string;
  ok: boolean;
  ms: number;
  target: number;
  given: string;
  right: string;
  err?: ErrorKind;
  xp: number;
  /** Se usó ayuda: no cuenta para medir habilidad. */
  hint?: boolean;
  /** La app pasó a segundo plano: el tiempo no es confiable. */
  noTime?: boolean;
}

export interface ReportItem {
  key: string;
  q: string;
  cat: Category;
  tech: string;
  lvl: number;
  given: string;
  right: string;
  ok: boolean;
  ms: number;
  target: number;
}
export interface CatScore {
  n: number;
  ok: number;
  ms: number;
  target: number;
}
export type ExamKind = 'general' | 'categoria' | 'velocidad' | 'precision' | 'progreso' | 'ascenso';
export interface ExamReport {
  specId: string;
  kind: ExamKind;
  title: string;
  diff: number;
  score: number;
  n: number;
  ok: number;
  answered: number;
  totalMs: number;
  limitMs: number | null;
  avgMs: number;
  items: ReportItem[];
  byCat: Partial<Record<Category, CatScore>>;
  /** Ascensos: si cumplió precisión y tiempo. */
  pass?: boolean;
  /** Ejercicios originales, para poder repetir el mismo examen. */
  paper: Exercise[];
}
export interface DiagReport {
  items: (ReportItem & { round: number })[];
  ratings: Partial<Record<Category, number>>;
  n: number;
  ok: number;
  avgMs: number;
  totalMs: number;
  maxLvl: number;
  multiStep: number;
  overall: number;
  rank: number;
  strong: Category[];
  weak: Category[];
  slow: Category[];
  summary: string;
  focus: string[];
}
export interface DuelSide {
  points: number;
  ok: number;
  n: number;
  avgMs: number;
  totalMs: number;
}
export interface DuelReport {
  bot: string;
  kind: string;
  me: DuelSide;
  foe: DuelSide;
  result: 'gana' | 'pierde' | 'empate';
  lp: number;
  div: number;
  items: (ReportItem & { botMs: number; botGiven: string; botOk: boolean })[];
}
interface Base {
  id: string;
  ts: number;
  day: string;
  xp: number;
}
export type Ev =
  | (Base & {
      type: 'sesion';
      mode: Mode;
      n: number;
      ok: number;
      ms: number;
      avg: number;
      /** Racha de aciertos más larga dentro de la sesión. */
      best: number;
      score: number;
      level?: number;
      cfgKey: string;
      mission?: string;
      pass?: boolean;
      record?: boolean;
    })
  | (Base & { type: 'examen'; report: ExamReport })
  | (Base & { type: 'duelo'; duel: DuelReport })
  | (Base & { type: 'diagnostico'; report: DiagReport })
  | (Base & { type: 'mision'; mid: string; title: string })
  | (Base & { type: 'logro'; aid: string })
  /** Hitos: «leccion:por-11», «dominio:por-11», «soro:soro-5s:mental», «unidad:u1-1», «ascenso:2». */
  | (Base & { type: 'nodo'; node: string; pass: boolean; acc: number; ratio: number });
export type EvOf<T extends Ev['type']> = Extract<Ev, { type: T }>;

export interface DayAgg {
  day: string;
  n: number;
  ok: number;
  xp: number;
  /** Milisegundos realmente respondiendo. */
  ms: number;
  cats: Partial<Record<Category, { n: number; ok: number; t: number; ms: number; ratio: number }>>;
}
export interface TechAgg {
  n: number;
  ok: number;
  last: number;
  /** Últimos 20 intentos: [acierto, tiempo ÷ objetivo]; -1 si el tiempo no es confiable. */
  h: [0 | 1, number][];
}
export interface Agg {
  ratings: Partial<Record<Category, { r: number; n: number }>>;
  tech: Record<string, TechAgg>;
  mem: Record<string, { lvl: number; up: number; max: number }>;
  run: { cur: number; best: number };
  n: number;
  ok: number;
  xp: number;
  errs: Partial<Record<ErrorKind, number>>;
}
export const emptyAgg = (): Agg => ({ ratings: {}, tech: {}, mem: {}, run: { cur: 0, best: 0 }, n: 0, ok: 0, xp: 0, errs: {} });
export const emptyDay = (day: string): DayAgg => ({ day, n: 0, ok: 0, xp: 0, ms: 0, cats: {} });

export const ratio = (a: { ms: number; target: number }) => a.ms / Math.max(500, a.target);

/** Puntuación 0–1 de una respuesta: acertar vale; acertar a tiempo vale más. */
export function answerScore(ok: boolean, r: number | null): number {
  if (!ok) return 0;
  if (r === null || r <= 1) return 1;
  return r <= 2 ? 1 - 0.3 * (r - 1) : 0.65;
}
/** Probabilidad esperada de resolver nivel `lvl` con habilidad `r` (ambos en escala 1–10). */
export const expected = (r: number, lvl: number) => 1 / (1 + Math.exp(-0.9 * (r - lvl)));

export const START_RATING = 3;
export function updateRating(cur: { r: number; n: number } | undefined, lvl: number, score: number): { r: number; n: number } {
  const c = cur ?? { r: START_RATING, n: 0 };
  const K = c.n < 15 ? 0.7 : c.n < 60 ? 0.35 : 0.2;
  return { r: Math.min(11, Math.max(0.5, c.r + K * (score - expected(c.r, lvl)))), n: c.n + 1 };
}
export const ratingOf = (g: Agg, c: Category) => g.ratings[c]?.r ?? START_RATING;
/** Nivel de práctica: exigente pero alcanzable (≈ 75–80 % de aciertos esperados). */
export const practiceLevel = (r: number) => Math.min(10, Math.max(1, Math.round(r - 1.2)));

/** Aplica una respuesta a los agregados. Función pura salvo por la mutación de sus argumentos. */
export function applyAttempt(g: Agg, d: DayAgg, a: Attempt): void {
  const r = a.noTime ? null : ratio(a);
  g.n++;
  g.xp += a.xp;
  d.n++;
  d.xp += a.xp;
  d.ms += Math.min(a.ms, 180000);
  if (a.ok) {
    g.ok++;
    d.ok++;
    g.run.cur++;
    g.run.best = Math.max(g.run.best, g.run.cur);
  } else {
    g.run.cur = 0;
    if (a.err) g.errs[a.err] = (g.errs[a.err] ?? 0) + 1;
  }
  const c = (d.cats[a.cat] ??= { n: 0, ok: 0, t: 0, ms: 0, ratio: 0 });
  c.n++;
  if (a.ok) c.ok++;
  if (r !== null) {
    c.t++;
    c.ms += a.ms;
    c.ratio += Math.min(r, 5);
  }
  if (!a.hint) {
    if (a.mode !== 'diagnostico') g.ratings[a.cat] = updateRating(g.ratings[a.cat], a.lvl, answerScore(a.ok, r));
    const t = (g.tech[a.tech] ??= { n: 0, ok: 0, last: 0, h: [] });
    t.n++;
    if (a.ok) t.ok++;
    t.last = Math.max(t.last, a.ts);
    t.h.push([a.ok ? 1 : 0, r === null ? -1 : Math.round(Math.min(r, 9.9) * 100) / 100]);
    if (t.h.length > 20) t.h.shift();
  }
  if (a.mode === 'memoria' || a.mode === 'soroban') {
    const id = a.mode === 'soroban' ? 'soro-mental' : a.tech;
    g.mem[id] = stair(g.mem[id], a.lvl, a.ok);
  }
}
/** Escalera 2 arriba / 1 abajo: sube tras dos aciertos seguidos, baja con cada error. */
export function stair(cur: { lvl: number; up: number; max: number } | undefined, lvl: number, ok: boolean) {
  const c = cur ?? { lvl, up: 0, max: 0 };
  if (!ok) return { lvl: Math.max(1, lvl - 1), up: 0, max: c.max };
  const max = Math.max(c.max, lvl);
  return c.up >= 1 ? { lvl: Math.min(10, lvl + 1), up: 0, max } : { lvl, up: 1, max };
}
export function applyEvent(g: Agg, d: DayAgg, e: Ev): void {
  g.xp += e.xp;
  d.xp += e.xp;
  if (e.type === 'diagnostico') {
    for (const [c, r] of Object.entries(e.report.ratings)) g.ratings[c as Category] = { r: r!, n: 15 };
    // Finanzas y soroban no se examinan: parten de lo más cercano que sí se midió.
    const p = e.report.ratings;
    g.ratings.finanzas ??= { r: Math.max(1, ((p.porcentaje ?? 3) + (p.combinada ?? 3)) / 2 - 0.5), n: 5 };
    g.ratings.soroban ??= { r: START_RATING, n: 0 };
    for (const id of ['mem-secuencia', 'mem-inversa', 'mem-cantidades', 'mem-flash', 'mem-parciales', 'mem-series', 'mem-cadena', 'mem-visual']) g.mem[id] ??= { lvl: Math.max(1, Math.round((p.memoria ?? 3) - 1)), up: 0, max: 0 };
  }
}
/** Reconstruye todo desde el historial (se usa al importar o fusionar respaldos). */
export function rebuild(attempts: Attempt[], events: Ev[]): { agg: Agg; days: Record<string, DayAgg> } {
  const agg = emptyAgg();
  const days: Record<string, DayAgg> = {};
  const all = [...attempts.map((a) => ({ ts: a.ts, a, e: null as Ev | null })), ...events.map((e) => ({ ts: e.ts, a: null as Attempt | null, e }))].sort((x, y) => x.ts - y.ts);
  for (const { a, e } of all) {
    const day = (a ?? e)!.day;
    const d = (days[day] ??= emptyDay(day));
    if (a) applyAttempt(agg, d, a);
    else applyEvent(agg, d, e!);
  }
  return { agg, days };
}

/* ───────────── XP y nivel ───────────── */
export function xpFor(ok: boolean, lvl: number, r: number | null, hint = false): number {
  if (!ok) return 0;
  const base = 4 + lvl;
  if (hint) return Math.ceil(base / 2);
  return base + (r !== null && r <= 1 ? 3 : 0);
}
/** XP acumulada para alcanzar el nivel n: 0, 150, 450, 900, 1500… */
export const xpAt = (n: number) => 75 * n * (n - 1);
export function levelInfo(xp: number) {
  let n = 1;
  while (xpAt(n + 1) <= xp) n++;
  const lo = xpAt(n);
  const hi = xpAt(n + 1);
  return { level: n, into: xp - lo, need: hi - lo, frac: (xp - lo) / (hi - lo) };
}

/** Un día cuenta para la racha con al menos 10 respuestas correctas. */
export const STREAK_MIN = 10;
export const activeDays = (days: Record<string, DayAgg>) => new Set(Object.values(days).filter((d) => d.ok >= STREAK_MIN).map((d) => d.day));
export const streakOf = (days: Record<string, DayAgg>, today: string) => streak(activeDays(days), today);

export function sumDays(days: Record<string, DayAgg>, from: string, to: string): DayAgg {
  const out = emptyDay(from);
  for (let k = from, i = 0; k <= to && i < 800; k = addDays(k, 1), i++) {
    const d = days[k];
    if (!d) continue;
    out.n += d.n;
    out.ok += d.ok;
    out.xp += d.xp;
    out.ms += d.ms;
    for (const [c, v] of Object.entries(d.cats)) {
      const o = (out.cats[c as Category] ??= { n: 0, ok: 0, t: 0, ms: 0, ratio: 0 });
      o.n += v!.n;
      o.ok += v!.ok;
      o.t += v!.t;
      o.ms += v!.ms;
      o.ratio += v!.ratio;
    }
  }
  return out;
}
