import { streakOf, type Agg, type DayAgg, type Ev, type EvOf } from './model';
import type { Milestones, League } from './progress';
import { DIVISIONS } from './progress';

export interface World {
  agg: Agg;
  days: Record<string, DayAgg>;
  events: Ev[];
  ms: Milestones;
  league: League;
  today: string;
}
export type Medal = 'bronce' | 'plata' | 'oro';
export interface Award {
  id: string;
  name: string;
  desc: string;
  medal: Medal;
  xp: number;
  /** [avance, meta] */
  prog: (w: World) => [number, number];
}
const count = (n: number, goal: number): [number, number] => [Math.min(n, goal), goal];
const evs = <T extends Ev['type']>(w: World, t: T) => w.events.filter((e) => e.type === t) as EvOf<T>[];
const tiers = (id: string, name: string, desc: (n: number) => string, goals: [number, number, number], f: (w: World) => number): Award[] =>
  goals.map((g, i) => ({ id: `${id}-${g}`, name: `${name} ${['I', 'II', 'III'][i]}`, desc: desc(g), medal: (['bronce', 'plata', 'oro'] as const)[i], xp: [30, 80, 200][i], prog: (w) => count(f(w), g) }));

export const AWARDS: Award[] = [
  { id: 'diag', name: 'Punto de partida', desc: 'Completa el examen diagnóstico.', medal: 'bronce', xp: 30, prog: (w) => count(evs(w, 'diagnostico').length, 1) },
  ...tiers('racha', 'Constancia', (n) => `Entrena ${n} días seguidos.`, [3, 14, 60], (w) => streakOf(w.days, w.today).best),
  ...tiers('aciertos', 'Volumen', (n) => `${n.toLocaleString('es-MX')} respuestas correctas.`, [250, 2500, 10000], (w) => w.agg.ok),
  ...tiers('seguidas', 'Imparable', (n) => `${n} respuestas correctas seguidas.`, [20, 50, 100], (w) => w.agg.run.best),
  ...tiers('dominio', 'Repertorio', (n) => `Domina ${n} técnicas.`, [5, 20, 45], (w) => w.ms.mastered.size),
  ...tiers('rango', 'Ascenso', (n) => ['', '', 'Alcanza Aprendiz numérico.', '', 'Alcanza Estratega matemático.', '', 'Aprueba el examen final de Maestro del cálculo.'][n], [2, 4, 6], (w) => (w.ms.crown ? 6 : Math.min(5, w.ms.rank))),
  ...tiers('duelos', 'Competidor', (n) => `Gana ${n} duelos.`, [5, 25, 100], (w) => evs(w, 'duelo').filter((e) => e.duel.result === 'gana').length),
  { id: 'bot-experto', name: 'Mejor que Kiyomi', desc: 'Vence a la rival Experto.', medal: 'plata', xp: 80, prog: (w) => count(evs(w, 'duelo').filter((e) => e.duel.bot === 'experto' && e.duel.result === 'gana').length, 1) },
  { id: 'bot-maestro', name: 'Jaque a Ada', desc: 'Vence a la rival Maestro.', medal: 'oro', xp: 200, prog: (w) => count(evs(w, 'duelo').filter((e) => e.duel.bot === 'maestro' && e.duel.result === 'gana').length, 1) },
  { id: 'liga-oro', name: 'Liga Oro', desc: 'Asciende a la liga Oro.', medal: 'plata', xp: 80, prog: (w) => count(peakDiv(w), 2) },
  { id: 'liga-maestro', name: 'Liga Maestro', desc: `Llega a la cima: ${DIVISIONS[5]}.`, medal: 'oro', xp: 200, prog: (w) => count(peakDiv(w), 5) },
  { id: 'examen-90', name: 'Mención honorífica', desc: 'Obtén 90 o más en un examen general.', medal: 'plata', xp: 80, prog: (w) => count(evs(w, 'examen').some((e) => e.report.kind === 'general' && e.report.score >= 90) ? 1 : 0, 1) },
  { id: 'examen-experto', name: 'Nivel experto', desc: 'Aprueba un examen general Experto.', medal: 'oro', xp: 200, prog: (w) => count(evs(w, 'examen').some((e) => e.report.kind === 'general' && e.report.diff === 4 && e.report.pass) ? 1 : 0, 1) },
  { id: 'impecable', name: 'Impecable', desc: 'Termina un examen de precisión sin errores.', medal: 'oro', xp: 150, prog: (w) => count(evs(w, 'examen').some((e) => e.report.kind === 'precision' && e.report.ok === e.report.n) ? 1 : 0, 1) },
  { id: 'soro-mental', name: 'Ábaco invisible', desc: 'Completa la modalidad mental de 3 habilidades de soroban.', medal: 'plata', xp: 80, prog: (w) => count(Object.values(w.ms.soro).filter((s) => s.mental).length, 3) },
  { id: 'soro-total', name: 'Maestría en soroban', desc: 'Completa la modalidad mental de las 11 habilidades.', medal: 'oro', xp: 200, prog: (w) => count(Object.values(w.ms.soro).filter((s) => s.mental).length, 11) },
  { id: 'memoria-7', name: 'Memoria de trabajo', desc: 'Alcanza el nivel 7 en cualquier juego de memoria.', medal: 'plata', xp: 80, prog: (w) => count(Math.max(0, ...Object.entries(w.agg.mem).filter(([k]) => k.startsWith('mem-')).map(([, m]) => m.max)), 7) },
  { id: 'superviviente', name: 'Superviviente', desc: 'Resuelve 40 operaciones en una partida de supervivencia.', medal: 'oro', xp: 150, prog: (w) => count(Math.max(0, ...evs(w, 'sesion').filter((e) => e.mode === 'supervivencia').map((e) => e.score)), 40) },
  { id: 'progreso-90', name: 'Tres meses después', desc: 'Completa el examen trimestral de progreso.', medal: 'oro', xp: 200, prog: (w) => count(evs(w, 'examen').some((e) => e.report.specId === 'prog_90') ? 1 : 0, 1) },
];
export const AWARD_BY_ID = Object.fromEntries(AWARDS.map((a) => [a.id, a])) as Record<string, Award>;
function peakDiv(w: World): number {
  return Math.max(w.league.div, ...evs(w, 'duelo').map((e) => e.duel.div));
}
/** Logros recién cumplidos que aún no se registran. */
export function newAwards(w: World): Award[] {
  const have = new Set(evs(w, 'logro').map((e) => e.aid));
  return AWARDS.filter((a) => {
    if (have.has(a.id)) return false;
    const [x, g] = a.prog(w);
    return x >= g;
  });
}

/* ───────────── récords personales ───────────── */
export interface RecordRow {
  id: string;
  name: string;
  value: string;
  ts: number;
}
const max = <T,>(xs: T[], f: (x: T) => number): T | null => xs.reduce<T | null>((m, x) => (m === null || f(x) > f(m) ? x : m), null);
export function records(w: World): RecordRow[] {
  const s = evs(w, 'sesion');
  const out: RecordRow[] = [];
  for (const sec of [60, 120, 180]) {
    const b = max(s.filter((e) => e.mode === 'contrarreloj' && e.cfgKey.split('|')[4] === String(sec) && e.score > 0), (e) => e.score);
    if (b) out.push({ id: 'cr' + sec, name: `Contrarreloj ${sec / 60} min`, value: `${b.score} pts · ${b.ok} aciertos`, ts: b.ts });
  }
  const sv = max(s.filter((e) => e.mode === 'supervivencia' && e.score > 0), (e) => e.score);
  if (sv) out.push({ id: 'sv', name: 'Supervivencia', value: `${sv.score} operaciones`, ts: sv.ts });
  const rn = max(s.filter((e) => e.best > 1), (e) => e.best);
  if (rn) out.push({ id: 'rn', name: 'Racha en una sesión', value: `${rn.best} aciertos`, ts: rn.ts });
  const fa = max(s.filter((e) => e.n >= 15 && e.ok / e.n >= 0.9 && !['memoria', 'soroban'].includes(e.mode)), (e) => -e.avg);
  if (fa) out.push({ id: 'fa', name: 'Mejor ritmo (15+ preguntas, 90% o más)', value: `${(fa.avg / 1000).toFixed(1)} s por respuesta`, ts: fa.ts });
  const ex = max(evs(w, 'examen').filter((e) => e.report.kind !== 'velocidad'), (e) => e.report.score + e.report.diff / 10);
  if (ex) out.push({ id: 'ex', name: 'Mejor calificación', value: `${ex.report.score} · ${ex.report.title}`, ts: ex.ts });
  const vx = max(evs(w, 'examen').filter((e) => e.report.kind === 'velocidad' && e.report.totalMs > 0), (e) => e.report.ok / (e.report.limitMs ?? 1));
  if (vx) out.push({ id: 'vx', name: 'Examen de velocidad', value: `${((vx.report.ok * 60000) / vx.report.limitMs!).toFixed(1)} correctas por minuto`, ts: vx.ts });
  const du = max(evs(w, 'duelo').filter((e) => e.duel.result === 'gana'), (e) => e.duel.me.points / Math.max(1, e.duel.me.n));
  if (du) out.push({ id: 'du', name: 'Mejor duelo ganado', value: `${du.duel.me.points} pts en ${du.duel.me.n} operaciones`, ts: du.ts });
  return out;
}
/** ¿La puntuación supera todo lo anterior en la misma configuración? La primera vez no cuenta como récord. */
export function isRecord(events: Ev[], cfgKey: string, score: number): boolean {
  const prev = events.filter((e) => e.type === 'sesion' && e.cfgKey === cfgKey) as EvOf<'sesion'>[];
  return prev.length > 0 && score > Math.max(...prev.map((e) => e.score));
}
