import { answerText } from './answer';
import { fastGen } from './bots';
import { genCat, genUnique } from './gens';
import type { CatScore, ExamKind, ExamReport, ReportItem } from './model';
import { Rng } from './rng';
import { CAT_NAME, CORE_CATS, type Category, type Exercise } from './types';
import { RANKS } from '../content/path';

export const DIFFS = ['Básico', 'Intermedio', 'Avanzado', 'Experto'] as const;
/** La dificultad cambia el tipo de operación (nivel del generador), no sólo el reloj. */
export const DIFF_LVLS: [number, number][] = [[1, 3], [4, 6], [6, 8], [8, 10]];
export const DIFF_DESC = [
  'Una operación, números pequeños y porcentajes redondos.',
  'Dos y tres cifras, porcentajes comunes, cuadrados y fracciones sencillas.',
  'Productos de dos cifras, porcentajes irregulares, raíces y cadenas.',
  'Tres cifras, porcentajes sucesivos e inversos, raíces cúbicas y problemas compuestos.',
];

export interface ExamSpec {
  id: string;
  kind: ExamKind;
  title: string;
  desc: string;
  diff: number;
  n: number;
  limitMs: number | null;
  /** Permite saltar preguntas y volver a ellas. */
  nav: boolean;
  groups: { cats: Category[]; label: string }[];
  lvls: [number, number];
  /** Precisión mínima para aprobar. */
  passAcc: number;
  passRatio?: number;
}
const GEN_CATS: Category[] = ['suma', 'resta', 'multiplicacion', 'division', 'porcentaje', 'fraccion', 'decimal', 'potencia', 'raiz', 'combinada'];
const min = (m: number) => m * 60000;

export const CAT_EXAMS: { id: string; name: string; cats: Category[]; limits: number[] }[] = [
  { id: 'sumas-restas', name: 'Sumas y restas', cats: ['suma', 'resta'], limits: [3, 5, 6, 8] },
  { id: 'multiplicaciones', name: 'Multiplicaciones', cats: ['multiplicacion'], limits: [3, 4, 6, 8] },
  { id: 'divisiones', name: 'Divisiones', cats: ['division'], limits: [3, 5, 6, 7] },
  { id: 'porcentajes', name: 'Porcentajes', cats: ['porcentaje'], limits: [3, 5, 7, 9] },
  { id: 'soroban', name: 'Soroban', cats: ['soroban'], limits: [4, 5, 6, 7] },
  { id: 'potencias-raices', name: 'Potencias y raíces', cats: ['potencia', 'raiz'], limits: [3, 5, 6, 8] },
  { id: 'financiero', name: 'Cálculo financiero', cats: ['finanzas'], limits: [5, 6, 8, 10] },
  { id: 'memoria', name: 'Memoria numérica', cats: ['memoria'], limits: [6, 7, 9, 10] },
];
export function examSpec(id: string): ExamSpec | null {
  const p = id.split('_');
  const d = Math.min(4, Math.max(1, Number(p[p.length - 1]) || 1));
  const base = { diff: d, lvls: DIFF_LVLS[d - 1], passAcc: 0.7 };
  switch (p[0]) {
    case 'general':
      return { ...base, id, kind: 'general', title: `Examen general · ${DIFFS[d - 1]}`, desc: '30 preguntas: tres de cada una de las diez categorías.', n: 30, limitMs: min([5, 7, 9, 11][d - 1]), nav: true, groups: GEN_CATS.map((c) => ({ cats: [c], label: CAT_NAME[c] })) };
    case 'cat': {
      const c = CAT_EXAMS.find((x) => x.id === p[1]);
      return c ? { ...base, id, kind: 'categoria', title: `${c.name} · ${DIFFS[d - 1]}`, desc: '20 preguntas de una sola especialidad.', n: 20, limitMs: min(c.limits[d - 1]), nav: !['memoria', 'soroban'].includes(c.id), groups: c.cats.map((x) => ({ cats: [x], label: CAT_NAME[x] })) } : null;
    }
    case 'vel': {
      const m = Number(p[1]);
      return [1, 3, 5, 10].includes(m) ? { ...base, id, kind: 'velocidad', title: `Velocidad ${m} min · ${DIFFS[d - 1]}`, desc: 'Todas las operaciones correctas que puedas. Sin regresar.', n: Math.ceil(m * 40), limitMs: min(m), nav: false, groups: [{ cats: CORE_CATS, label: 'Mixto' }] } : null;
    }
    case 'pre':
      return { ...base, id, kind: 'precision', title: `Precisión · ${DIFFS[d - 1]}`, desc: '25 preguntas sin reloj. Sólo cuenta acertar.', n: 25, limitMs: null, nav: true, passAcc: 0.9, groups: GEN_CATS.map((c) => ({ cats: [c], label: CAT_NAME[c] })) };
    case 'ascenso': {
      const r = RANKS[Number(p[1]) - 1];
      return r ? { id, kind: 'ascenso', title: `Ascenso: ${r.name}`, desc: `${r.exam.n} preguntas. Aprueba con ${Math.round(r.exam.acc * 100)}% de precisión y ritmo de hasta ${r.exam.ratio}× el tiempo objetivo.`, diff: Math.min(4, Math.ceil(r.n * 0.7)), n: r.exam.n, limitMs: null, nav: false, groups: r.exam.cats.map((c) => ({ cats: [c], label: CAT_NAME[c] })), lvls: r.exam.lvls, passAcc: r.exam.acc, passRatio: r.exam.ratio } : null;
    }
    default:
      return null;
  }
}

export function buildExam(s: ExamSpec, r: Rng, exclude: Set<string> = new Set()): Exercise[] {
  const [lo, hi] = s.lvls;
  if (s.kind === 'velocidad') {
    const order: Category[] = [];
    while (order.length < s.n) order.push(...r.shuffle(s.groups[0].cats));
    return genUnique(s.n, (i) => fastGen(order[i], r.int(lo, hi), r), new Set(exclude));
  }
  // Los niveles se reparten por igual dentro del rango y las preguntas van de menor a mayor dificultad.
  const plan = Array.from({ length: s.n }, (_, i) => ({ cat: s.groups[i % s.groups.length].cats[0], lvl: lo + (Math.floor(i / s.groups.length) % (hi - lo + 1)) }));
  const ordered = r.shuffle(plan).sort((a, b) => a.lvl - b.lvl);
  return genUnique(s.n, (i) => genCat(ordered[i].cat, ordered[i].lvl, r), new Set(exclude));
}

export interface ExamAnswer {
  given: string;
  ok: boolean;
  ms: number;
}
export function reportItem(e: Exercise, a: ExamAnswer): ReportItem {
  return { key: e.key, q: e.text ?? (e.flash ? `${e.ask}  [${e.expr}]` : e.expr), cat: e.cat, tech: e.tech, lvl: e.lvl, given: a.given, right: answerText(e), ok: a.ok, ms: a.ms, target: e.ms };
}
export function scoreByCat(items: ReportItem[]): Partial<Record<Category, CatScore>> {
  const out: Partial<Record<Category, CatScore>> = {};
  for (const x of items) {
    const c = (out[x.cat] ??= { n: 0, ok: 0, ms: 0, target: 0 });
    c.n++;
    if (x.ok) c.ok++;
    c.ms += x.ms;
    c.target += x.target;
  }
  return out;
}
/**
 * Calificación 0–100.
 * · Examen y precisión: aciertos ponderados por nivel (una difícil vale más).
 * · Velocidad: tiempo objetivo de lo resuelto correctamente entre el tiempo disponible, con descuento por errores.
 */
export function grade(s: Pick<ExamSpec, 'kind' | 'limitMs'>, items: ReportItem[]): number {
  if (!items.length) return 0;
  if (s.kind === 'velocidad' && s.limitMs) {
    const good = items.filter((x) => x.ok).reduce((a, x) => a + x.target, 0);
    const bad = items.filter((x) => !x.ok && x.given).reduce((a, x) => a + x.target * 0.5, 0);
    return Math.max(0, Math.min(100, Math.round((100 * (good - bad)) / s.limitMs)));
  }
  const w = (x: ReportItem) => x.lvl + 4;
  return Math.round((100 * items.filter((x) => x.ok).reduce((a, x) => a + w(x), 0)) / items.reduce((a, x) => a + w(x), 0));
}
export function buildExamReport(s: Pick<ExamSpec, 'id' | 'kind' | 'title' | 'diff' | 'limitMs' | 'passAcc' | 'passRatio'>, paper: Exercise[], answers: (ExamAnswer | null)[], totalMs: number): ExamReport {
  const used = s.kind === 'velocidad' ? paper.slice(0, answers.filter(Boolean).length) : paper;
  const items = used.map((e, i) => reportItem(e, answers[i] ?? { given: '', ok: false, ms: 0 }));
  const ok = items.filter((x) => x.ok).length;
  const answered = answers.filter((a) => a && a.given).length;
  const ms = items.reduce((a, x) => a + x.ms, 0);
  const rt = items.length ? ms / items.reduce((a, x) => a + x.target, 0) : 0;
  const acc = items.length ? ok / items.length : 0;
  return {
    specId: s.id, kind: s.kind, title: s.title, diff: s.diff, score: grade(s, items), n: items.length, ok, answered, totalMs, limitMs: s.limitMs,
    avgMs: answered ? Math.round(ms / answered) : 0, items, byCat: scoreByCat(items),
    pass: s.kind === 'velocidad' || s.kind === 'progreso' ? undefined : acc >= s.passAcc && (s.passRatio === undefined || rt <= s.passRatio),
    paper: used,
  };
}
/** Peores categorías del examen: precisión y, a igualdad, lentitud. */
export function weakestCats(byCat: ExamReport['byCat'], max = 3): Category[] {
  return (Object.entries(byCat) as [Category, CatScore][])
    .map(([c, v]) => ({ c, acc: v.ok / v.n, rt: v.ms / v.target }))
    .filter((x) => x.acc < 0.85 || x.rt > 1.6)
    .sort((a, b) => a.acc - b.acc || b.rt - a.rt)
    .slice(0, max)
    .map((x) => x.c);
}
/** Técnicas falladas o lentas, de mayor a menor frecuencia. */
export function techsToReview(items: ReportItem[], max = 3): { tech: string; miss: number; slow: number }[] {
  const m = new Map<string, { miss: number; slow: number }>();
  for (const x of items) {
    const s = m.get(x.tech) ?? { miss: 0, slow: 0 };
    if (!x.ok) s.miss++;
    else if (x.ms > x.target * 1.8) s.slow++;
    m.set(x.tech, s);
  }
  return [...m].map(([tech, s]) => ({ tech, ...s })).filter((x) => x.miss || x.slow).sort((a, b) => b.miss * 2 + b.slow - (a.miss * 2 + a.slow)).slice(0, max);
}

/* ───────────── exámenes de progreso ───────────── */
export const PROGRESS: { id: string; days: number; perCat: number; name: string; desc: string }[] = [
  { id: 'prog_7', days: 7, perCat: 1, name: 'Semanal', desc: '12 preguntas, una por categoría.' },
  { id: 'prog_30', days: 30, perCat: 2, name: 'Mensual', desc: '24 preguntas, dos por categoría.' },
  { id: 'prog_90', days: 90, perCat: 4, name: 'Trimestral', desc: 'Repite el diagnóstico completo: 48 preguntas nuevas.' },
];
