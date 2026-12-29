import { CORE_CATS, type Category, type Exercise, type Mode } from './types';
import { genCat, genTech, soroExercise } from './gens';
import { fastGen } from './bots';
import { MEM_BY_ID } from './memory';
import { FIN_TECHS } from './finance';
import { practiceLevel, ratingOf, type Agg } from './model';
import { check, type Verdict } from './answer';
import { INTERVALS, type Card } from './srs';
import { Rng } from './rng';
import { RETO_BY_ID } from '../content/path';

/** Configuración completa de una sesión. Viaja en la URL, así que recargar no la pierde. */
export interface SessionCfg {
  mode: Mode;
  cats?: Category[];
  /** Técnica, juego de memoria, habilidad de soroban o reto del mapa. */
  tech?: string;
  lvl?: number;
  n?: number;
  secs?: number;
  maxErr?: number;
  mission?: string;
  unit?: string;
  title?: string;
}
export interface Item {
  e: Exercise;
  tag?: string;
  /** Clave de la tarjeta de repaso que originó el ejercicio. */
  card?: string;
  /** Repetición tras un error: ayuda a aprender, no cuenta en la nota. */
  retry?: boolean;
}
export interface Answered {
  item: Item;
  given: string;
  ok: boolean;
  note?: string;
  ms: number;
  hint: boolean;
}
export interface Ctx {
  agg: Agg;
  due: Card[];
  /** Nodos de la unidad que se evalúa. */
  unitTechs?: string[];
}

/** Reglas visibles y límites de cada modalidad. */
export interface ModeRules {
  clock: 'ninguno' | 'global' | 'pregunta' | 'oculto';
  hints: boolean;
  feedback: 'pasos' | 'breve';
  freeEnd: boolean;
}
export const RULES: Record<string, ModeRules> = {
  libre: { clock: 'oculto', hints: true, feedback: 'pasos', freeEnd: true },
  mixto: { clock: 'oculto', hints: true, feedback: 'pasos', freeEnd: true },
  repaso: { clock: 'oculto', hints: true, feedback: 'pasos', freeEnd: true },
  precision: { clock: 'ninguno', hints: false, feedback: 'pasos', freeEnd: true },
  contrarreloj: { clock: 'global', hints: false, feedback: 'breve', freeEnd: true },
  supervivencia: { clock: 'pregunta', hints: false, feedback: 'breve', freeEnd: true },
  financiero: { clock: 'oculto', hints: true, feedback: 'pasos', freeEnd: true },
  memoria: { clock: 'oculto', hints: false, feedback: 'pasos', freeEnd: true },
  soroban: { clock: 'oculto', hints: false, feedback: 'pasos', freeEnd: true },
  reto: { clock: 'global', hints: false, feedback: 'breve', freeEnd: true },
  dominio: { clock: 'oculto', hints: false, feedback: 'breve', freeEnd: true },
  unidad: { clock: 'oculto', hints: false, feedback: 'breve', freeEnd: true },
};

/** Dominio: 9 de 10 y ritmo promedio de hasta 1.5 veces el tiempo objetivo. */
export const MASTERY = { n: 10, acc: 0.9, ratio: 1.5 };
export const UNIT_TEST = { n: 12, acc: 0.8, ratio: 2 };
export const SURVIVAL_LIVES = 3;
export const PENALTY_MS = 3000;

export class Session {
  readonly cfg: SessionCfg;
  readonly rules: ModeRules;
  readonly answers: Answered[] = [];
  readonly start: number;
  item: Item | null;
  over: 'fin' | 'tiempo' | 'vidas' | 'errores' | 'salir' | null = null;
  streak = 0;
  best = 0;
  score = 0;
  lives = SURVIVAL_LIVES;
  level: number;
  /** Penalización acumulada en contrarreloj. */
  penalty = 0;
  private queue: { at: number; item: Item }[] = [];
  private plan: Item[] = [];
  private seen = new Set<string>();
  private order: Category[] = [];

  constructor(
    cfg: SessionCfg,
    private ctx: Ctx,
    private r: Rng = new Rng(),
    now = Date.now(),
  ) {
    this.cfg = cfg;
    this.rules = { ...RULES[cfg.mode] };
    if (cfg.mode === 'reto' && !cfg.secs) this.rules.clock = 'oculto';
    this.start = now;
    this.level = cfg.lvl ?? this.autoLevel();
    if (cfg.mode === 'mixto') this.plan = planMixed(ctx, cfg.n ?? 20, r);
    if (cfg.mode === 'repaso') this.plan = ctx.due.slice(0, cfg.n ?? 20).map((c) => fromCard(c, r));
    this.item = this.next();
  }

  /** Total de preguntas, si la modalidad lo define. */
  get total(): number | null {
    const m = this.cfg.mode;
    if (m === 'mixto' || m === 'repaso') return this.plan.length;
    if (m === 'dominio') return MASTERY.n;
    if (m === 'unidad') return UNIT_TEST.n;
    if (m === 'memoria' || m === 'soroban') return this.cfg.n ?? 10;
    if (m === 'libre' || m === 'contrarreloj' || m === 'supervivencia') return null;
    return this.cfg.n ?? 20;
  }
  /** Respuestas que cuentan para la nota (sin repeticiones). */
  get graded(): Answered[] {
    return this.answers.filter((a) => !a.item.retry);
  }
  private autoLevel(): number {
    const { mode, cats, tech } = this.cfg;
    if (mode === 'memoria') return this.ctx.agg.mem[tech ?? '']?.lvl ?? 2;
    if (mode === 'soroban') return this.ctx.agg.mem['soro-mental']?.lvl ?? 3;
    if (mode === 'supervivencia') return Math.max(1, this.avg(cats ?? CORE_CATS) - 2);
    if (mode === 'financiero') return practiceLevel(ratingOf(this.ctx.agg, 'finanzas'));
    return this.avg(cats ?? CORE_CATS);
  }
  private avg(cats: Category[]) {
    return practiceLevel(cats.reduce((a, c) => a + ratingOf(this.ctx.agg, c), 0) / cats.length);
  }
  private cat(): Category {
    if (!this.order.length) this.order = this.r.shuffle(this.cfg.cats ?? CORE_CATS);
    return this.order.pop()!;
  }
  /** Nivel para una categoría: fijo si lo elegiste; si no, según tu habilidad en ella. */
  private lvlFor(c: Category): number {
    if (this.cfg.lvl) return this.level;
    const j = this.r.pick([-1, 0, 0, 1]);
    return Math.min(10, Math.max(1, practiceLevel(ratingOf(this.ctx.agg, c)) + j));
  }

  private make(): Item {
    const { mode, tech } = this.cfg;
    const r = this.r;
    switch (mode) {
      case 'contrarreloj': {
        // Ritmo progresivo: el nivel sube cada 6 aciertos seguidos y baja tras un error.
        const c = this.cat();
        return { e: fastGen(c, this.cfg.lvl ? this.level : Math.max(1, Math.min(10, this.level)), r) };
      }
      case 'supervivencia':
        return { e: fastGen(this.cat(), Math.min(10, this.level + Math.floor(this.answers.length / 5)), r) };
      case 'financiero': {
        const st = this.level <= 4 ? 1 : this.level <= 6 ? 2 : 3;
        const id = tech ?? r.pick([...FIN_TECHS, 'impuestos', 'descuentos', 'pct-variacion']);
        const e = genTech(id, st, r);
        return { e: { ...e, cat: 'finanzas' } };
      }
      case 'memoria':
        return { e: MEM_BY_ID[tech!].gen(r, this.level) };
      case 'soroban':
        return { e: soroExercise(r, Math.max(3, this.level), tech) };
      case 'dominio':
        return { e: genTech(tech!, this.answers.length < 4 ? 2 : 3, r) };
      case 'unidad': {
        // Las unidades de Maestro evalúan categorías de alto nivel en vez de técnicas.
        const ts = this.ctx.unitTechs!;
        const id = ts[this.answers.length % ts.length];
        const reto = RETO_BY_ID[id];
        return { e: reto ? genCat(reto.cat, reto.lvl, r) : genTech(id, 2, r) };
      }
      case 'reto': {
        const c = this.cat();
        return { e: fastGen(c, this.lvlFor(c), r) };
      }
      default: {
        if (tech) return { e: genTech(tech, this.cfg.lvl ? Math.max(1, Math.ceil(this.cfg.lvl / 3.4)) : r.pick([1, 2, 2, 3]), r) };
        const c = this.cat();
        return { e: genCat(c, this.lvlFor(c), r) };
      }
    }
  }
  private next(): Item | null {
    const i = this.answers.length;
    const q = this.queue.findIndex((x) => x.at <= i);
    if (q >= 0) return this.queue.splice(q, 1)[0].item;
    if (this.cfg.mode === 'mixto' || this.cfg.mode === 'repaso') return this.plan[this.graded.length] ?? this.queue.shift()?.item ?? null;
    if (this.total !== null && this.graded.length >= this.total) return this.queue.shift()?.item ?? null;
    let it = this.make();
    for (let t = 0; t < 30 && this.seen.has(it.e.key); t++) it = this.make();
    this.seen.add(it.e.key);
    return it;
  }

  /** Límite de la pregunta actual en supervivencia: empieza holgado y se cierra poco a poco. */
  questionLimit(): number | null {
    if (this.cfg.mode !== 'supervivencia' || !this.item) return null;
    const f = Math.max(1.1, 2.6 - this.answers.length * 0.05);
    return Math.round(this.item.e.ms * f + 1500);
  }
  remaining(now: number): number | null {
    return this.cfg.secs ? Math.max(0, this.cfg.secs * 1000 - (now - this.start) - this.penalty) : null;
  }
  checkClock(now: number): boolean {
    if (!this.over && this.cfg.secs && this.remaining(now) === 0) this.over = 'tiempo';
    return this.over !== null;
  }

  /** Registra una respuesta y prepara lo que sigue, según las reglas de la modalidad. */
  answer(given: string, ms: number, hint = false): Verdict {
    const item = this.item!;
    const v = check(item.e.ans, given);
    this.answers.push({ item, given, ok: v.ok, note: v.note, ms, hint });
    const m = this.cfg.mode;
    if (!item.retry) {
      this.streak = v.ok ? this.streak + 1 : 0;
      this.best = Math.max(this.best, this.streak);
    }
    if (m === 'contrarreloj') {
      if (v.ok) {
        this.score += item.e.lvl * 10 + Math.min(this.streak - 1, 10) * 2;
        if (!this.cfg.lvl && this.streak % 6 === 0) this.level = Math.min(10, this.level + 1);
      } else {
        this.penalty += PENALTY_MS;
        if (!this.cfg.lvl) this.level = Math.max(1, this.level - 1);
      }
    } else if (m === 'supervivencia') {
      if (v.ok) this.score++;
      else if (--this.lives <= 0) this.over = 'vidas';
    } else if (m === 'memoria' || m === 'soroban') {
      const last = this.answers.slice(-2);
      if (!v.ok) this.level = Math.max(m === 'soroban' ? 3 : 1, this.level - 1);
      else if (last.length === 2 && last.every((a) => a.ok && a.item.e.lvl === item.e.lvl)) this.level = Math.min(10, this.level + 1);
      if (v.ok) this.score = Math.max(this.score, item.e.lvl);
    } else if (!item.retry && v.ok) this.score++;
    if (!v.ok) this.onError(item);
    if (m === 'reto' && this.cfg.maxErr !== undefined && this.graded.filter((a) => !a.ok).length > this.cfg.maxErr) this.over = 'errores';
    if (!this.over) {
      this.item = this.next();
      if (!this.item) this.over = 'fin';
    }
    return v;
  }
  private onError(item: Item) {
    const m = this.cfg.mode;
    const i = this.answers.length;
    // Precisión: se corrige de inmediato con un ejercicio hermano hasta que salga bien.
    if (m === 'precision') this.queue.push({ at: i, item: { e: this.sibling(item.e), retry: true, tag: 'Corrección' } });
    // Práctica: el mismo ejercicio regresa unas preguntas después.
    else if ((m === 'libre' || m === 'mixto' || m === 'repaso' || m === 'financiero') && !item.retry) this.queue.push({ at: i + 3, item: { e: item.e, retry: true, tag: 'Reintento' } });
  }
  private sibling(e: Exercise): Exercise {
    for (let i = 0; i < 30; i++) {
      const s = genCat(e.cat, e.lvl, this.r);
      if (s.tech === e.tech && s.key !== e.key) return s;
    }
    return genCat(e.cat, e.lvl, this.r);
  }
  quit() {
    if (!this.over) this.over = 'salir';
  }

  summary() {
    const g = this.graded;
    const ok = g.filter((a) => a.ok).length;
    const ms = this.answers.reduce((s, a) => s + a.ms, 0);
    const rt = g.length ? g.reduce((s, a) => s + a.ms / a.item.e.ms, 0) / g.length : 0;
    const acc = g.length ? ok / g.length : 0;
    let pass: boolean | undefined;
    const m = this.cfg.mode;
    const full = this.total !== null && g.length >= this.total;
    if (m === 'dominio') pass = full && acc >= MASTERY.acc && rt <= MASTERY.ratio;
    if (m === 'unidad') pass = full && acc >= UNIT_TEST.acc && rt <= UNIT_TEST.ratio;
    if (m === 'reto') pass = this.over === 'fin' && full && g.length - ok <= (this.cfg.maxErr ?? Infinity);
    return { n: g.length, ok, acc, ms, avg: g.length ? Math.round(g.reduce((s, a) => s + a.ms, 0) / g.length) : 0, ratio: rt, best: this.best, score: this.score, pass };
  }
}

/** Una tarjeta en caja impar regresa como variante: se repasa el método, no la respuesta memorizada. */
export function fromCard(c: Card, r: Rng): Item {
  if (c.box % 2 === 1 && c.box < INTERVALS.length) {
    for (let i = 0; i < 40; i++) {
      const v = genCat(c.ex.cat, c.ex.lvl, r);
      if (v.tech === c.ex.tech) return { e: v, card: c.key, tag: 'Repaso · variante' };
    }
  }
  return { e: c.ex, card: c.key, tag: 'Repaso' };
}

/** Debilidad 0–1 de una técnica según sus últimos intentos. */
export function weakness(h: [0 | 1, number][]): number {
  if (!h.length) return 0;
  const acc = h.filter((x) => x[0]).length / h.length;
  const t = h.filter((x) => x[1] >= 0);
  const rt = t.length ? t.reduce((s, x) => s + x[1], 0) / t.length : 1;
  return Math.min(1, (1 - acc) * 0.75 + Math.max(0, Math.min(1, (rt - 1) / 2)) * 0.45);
}

/**
 * Sesión mixta del entrenador: hasta 30 % repasos vencidos, 40 % puntos débiles,
 * 20 % nivel actual y 10 % mantenimiento de lo que ya dominas. Todo intercalado.
 */
export function planMixed(ctx: Ctx, n: number, r: Rng): Item[] {
  const out: Item[] = [];
  const seen = new Set<string>();
  const push = (it: Item) => {
    if (seen.has(it.e.key)) return false;
    seen.add(it.e.key);
    out.push(it);
    return true;
  };
  for (const c of ctx.due.slice(0, Math.round(n * 0.3))) push(fromCard(c, r));
  const cats: Category[] = [...CORE_CATS, 'estimacion', 'finanzas'];
  const byR = [...cats].sort((a, b) => ratingOf(ctx.agg, a) - ratingOf(ctx.agg, b));
  const weakTechs = Object.entries(ctx.agg.tech)
    .filter(([id, t]) => !id.startsWith('mem-') && !id.startsWith('soro-') && t.h.length >= 4 && weakness(t.h) >= 0.25)
    .sort((a, b) => weakness(b[1].h) - weakness(a[1].h))
    .slice(0, 5)
    .map(([id]) => id);
  const fill = (count: number, make: () => Item) => {
    const goal = Math.min(n, out.length + count);
    for (let i = 0; i < count * 20 && out.length < goal; i++) push(make());
  };
  fill(Math.round(n * 0.4), () => {
    if (weakTechs.length && r.bool(0.6)) return { e: genTech(r.pick(weakTechs), r.pick([1, 2, 2]), r), tag: 'Punto débil' };
    const c = r.pick(byR.slice(0, 4));
    return { e: genCat(c, practiceLevel(ratingOf(ctx.agg, c)), r), tag: 'Punto débil' };
  });
  fill(Math.max(1, Math.round(n * 0.1)), () => {
    const c = r.pick(byR.slice(-3));
    return { e: genCat(c, practiceLevel(ratingOf(ctx.agg, c)), r), tag: 'Mantenimiento' };
  });
  fill(n - out.length, () => {
    const c = r.pick(cats);
    return { e: genCat(c, Math.min(10, practiceLevel(ratingOf(ctx.agg, c)) + r.int(0, 1)), r), tag: 'Nivel actual' };
  });
  return r.shuffle(out).slice(0, n);
}

/* ───────────── configuración ⇄ URL ───────────── */
export function cfgToQuery(c: SessionCfg): string {
  const p = new URLSearchParams();
  for (const [k, v] of Object.entries(c)) if (v !== undefined) p.set(k, Array.isArray(v) ? v.join(',') : String(v));
  return p.toString();
}
export function cfgFromQuery(q: URLSearchParams): SessionCfg | null {
  const mode = q.get('mode') as Mode | null;
  if (!mode || !RULES[mode]) return null;
  const num = (k: string) => (q.get(k) ? Number(q.get(k)) || undefined : undefined);
  const maxErr = q.get('maxErr');
  return {
    mode, cats: q.get('cats')?.split(',') as Category[] | undefined, tech: q.get('tech') ?? undefined, lvl: num('lvl'), n: num('n'), secs: num('secs'),
    maxErr: maxErr === null ? undefined : Number(maxErr), mission: q.get('mission') ?? undefined, unit: q.get('unit') ?? undefined, title: q.get('title') ?? undefined,
  };
}
/** Identifica configuraciones comparables para los récords personales. */
export const cfgKey = (c: SessionCfg) => [c.mode, c.tech ?? '', (c.cats ?? []).slice().sort().join('+'), c.lvl ?? 'auto', c.secs ?? '', c.n ?? ''].join('|');
