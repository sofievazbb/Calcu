import { RANKS, UNITS, type PathNode, type Unit } from '../content/path';
import type { Agg, Ev, EvOf } from './model';
import type { SoroMode } from './soroban';

/** Hitos alcanzados, derivados de los eventos. */
export interface Milestones {
  lessons: Set<string>;
  mastered: Map<string, number>;
  units: Set<string>;
  soro: Record<string, Partial<Record<SoroMode, true>>>;
  retos: Set<string>;
  rank: number;
  /** Categoría asignada por el diagnóstico más alto. */
  placed: number;
  crown: boolean;
}
export function milestones(events: Iterable<Ev>): Milestones {
  const m: Milestones = { lessons: new Set(), mastered: new Map(), units: new Set(), soro: {}, retos: new Set(), rank: 1, placed: 0, crown: false };
  for (const e of events) {
    if (e.type === 'diagnostico') m.placed = Math.max(m.placed, e.report.rank);
    if (e.type !== 'nodo' || !e.pass) continue;
    const [k, id, mode] = e.node.split(':');
    if (k === 'leccion') m.lessons.add(id);
    else if (k === 'dominio') m.mastered.set(id, Math.max(m.mastered.get(id) ?? 0, e.ts));
    else if (k === 'unidad') m.units.add(id);
    else if (k === 'reto') m.retos.add(id);
    else if (k === 'soro') (m.soro[id] ??= {})[mode as SoroMode] = true;
    else if (k === 'ascenso') {
      if (+id >= 6) m.crown = true;
      m.rank = Math.max(m.rank, Math.min(6, +id + 1));
    }
  }
  m.rank = Math.max(m.rank, m.placed, 1);
  return m;
}

export type TechState = 'nueva' | 'aprendida' | 'dominada' | 'refuerzo';
/** Una técnica dominada vuelve a «refuerzo» si tus últimas respuestas caen por debajo de 70 %. */
export function techState(id: string, m: Milestones, g: Agg): TechState {
  const h = g.tech[id]?.h ?? [];
  const last = h.slice(-10);
  const acc = last.length >= 6 ? last.filter((x) => x[0]).length / last.length : null;
  if (acc !== null && acc < 0.7 && (m.mastered.has(id) || m.lessons.has(id))) return 'refuerzo';
  if (m.mastered.has(id)) return 'dominada';
  if (m.lessons.has(id)) return 'aprendida';
  return 'nueva';
}
export function nodeDone(n: PathNode, m: Milestones): boolean {
  if (n.k === 'tech') return m.lessons.has(n.id) || m.mastered.has(n.id);
  if (n.k === 'soro') return !!m.soro[n.id]?.visual;
  return m.retos.has(n.id);
}
export function nodeGold(n: PathNode, m: Milestones): boolean {
  if (n.k === 'tech') return m.mastered.has(n.id);
  if (n.k === 'soro') return !!m.soro[n.id]?.mental;
  return m.retos.has(n.id);
}
/** Una unidad se abre al aprobar la evaluación de la anterior, o si tu categoría ya la superó. */
export function unitOpen(u: Unit & { rank: number }, m: Milestones): boolean {
  if (u.rank < m.rank) return true;
  if (u.rank > m.rank) return false;
  const units = RANKS[u.rank - 1].units;
  const i = units.findIndex((x) => x.id === u.id);
  return i === 0 || unitDone(units[i - 1].id, m);
}
export const unitDone = (id: string, m: Milestones) => m.units.has(id);
export function nodeOpen(u: Unit & { rank: number }, i: number, m: Milestones): boolean {
  if (!unitOpen(u, m)) return false;
  // Aprobar la evaluación libera las lecciones que te saltaste.
  return i === 0 || u.rank < m.rank || unitDone(u.id, m) || nodeDone(u.nodes[i - 1], m) || nodeDone(u.nodes[i], m);
}
/** El examen de ascenso se habilita al aprobar todas las unidades de la categoría. */
export const rankReady = (rank: number, m: Milestones) => RANKS[rank - 1].units.every((u) => m.units.has(u.id));

export function rankProgress(m: Milestones): { done: number; total: number } {
  const units = RANKS[m.rank - 1].units;
  const total = units.reduce((a, u) => a + u.nodes.length + 1, 0) + 1;
  // Aprobar la evaluación acredita toda la unidad, aunque te hayas saltado lecciones.
  const done = units.reduce((a, u) => a + (m.units.has(u.id) ? u.nodes.length + 1 : u.nodes.filter((n) => nodeDone(n, m)).length), 0) + (m.crown ? 1 : 0);
  return { done, total };
}
/** Siguiente paso en el mapa: primera lección abierta sin completar, evaluación o examen de ascenso. */
export function nextStep(m: Milestones): { kind: 'nodo'; node: PathNode; unit: Unit & { rank: number } } | { kind: 'unidad'; unit: Unit & { rank: number } } | { kind: 'ascenso'; rank: number } {
  for (const u of UNITS.filter((x) => x.rank === m.rank)) {
    if (m.units.has(u.id)) continue;
    const n = u.nodes.find((x) => !nodeDone(x, m));
    return n ? { kind: 'nodo', node: n, unit: u } : { kind: 'unidad', unit: u };
  }
  return { kind: 'ascenso', rank: m.rank };
}

/* ───────────── ligas ───────────── */
export const DIVISIONS = ['Bronce', 'Plata', 'Oro', 'Platino', 'Diamante', 'Maestro'] as const;
/** Para subir desde cada división: precisión media en los últimos 3 duelos y rival mínimo vencido. */
export const DIV_REQ = [
  { acc: 0.7, tier: 0 },
  { acc: 0.75, tier: 1 },
  { acc: 0.8, tier: 2 },
  { acc: 0.85, tier: 3 },
  { acc: 0.9, tier: 4 },
];
export interface League {
  div: number;
  lp: number;
  duels: number;
  wins: number;
  /** Requisitos pendientes para ascender cuando ya hay 100 puntos. */
  hold: string | null;
  last3: number;
}
/** Puntos de liga de un duelo: cuenta el resultado y también cómo jugaste. */
export function leaguePoints(result: 'gana' | 'pierde' | 'empate', acc: number, speed: number, tier: number): number {
  const perf = 0.65 * acc + 0.35 * Math.min(1, speed);
  const base = result === 'gana' ? 16 + 6 * tier : result === 'empate' ? 6 : -16 + 3 * tier;
  let pts = Math.round(base + (perf - 0.7) * 50);
  // Ganar jugando mal no impulsa el ascenso.
  if (acc < 0.6) pts = Math.min(pts, 4);
  return Math.max(-30, Math.min(55, pts));
}
export function league(events: Iterable<Ev>, tierOf: (bot: string) => number): League {
  const duels = ([...events].filter((e) => e.type === 'duelo') as EvOf<'duelo'>[]).sort((a, b) => a.ts - b.ts);
  const L: League = { div: 0, lp: 0, duels: duels.length, wins: 0, hold: null, last3: 0 };
  const recent: { acc: number; tier: number; win: boolean }[] = [];
  for (const { duel: d } of duels) {
    if (d.result === 'gana') L.wins++;
    recent.push({ acc: d.me.n ? d.me.ok / d.me.n : 0, tier: tierOf(d.bot), win: d.result === 'gana' });
    const r3 = recent.slice(-3);
    L.last3 = r3.reduce((a, x) => a + x.acc, 0) / r3.length;
    L.lp += d.lp;
    L.hold = null;
    if (L.lp < 0) {
      if (L.div > 0) {
        L.div--;
        L.lp = 60;
      } else L.lp = 0;
    }
    if (L.lp >= 100 && L.div < 5) {
      const req = DIV_REQ[L.div];
      const okAcc = L.last3 >= req.acc && r3.length === 3;
      const okTier = recent.slice(-6).some((x) => x.win && x.tier >= req.tier);
      if (okAcc && okTier) {
        L.div++;
        L.lp = Math.min(40, L.lp - 100);
      } else {
        L.lp = 100;
        L.hold = !okAcc ? `Precisión media de ${Math.round(req.acc * 100)}% en tus últimos 3 duelos (llevas ${Math.round(L.last3 * 100)}%)` : 'Vence a un rival de mayor nivel';
      }
    }
    if (L.div === 5) L.lp = Math.min(999, L.lp);
  }
  return L;
}
