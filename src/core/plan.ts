import { RANKS, RETO_BY_ID, UNIT_BY_ID, type PathNode } from '../content/path';
import { TECH, techName } from '../content/techniques';
import { diffDays } from './dates';
import { dayPlan, type PlanTask } from './diagnostic';
import type { Agg, Ev, EvOf } from './model';
import { nextStep, techState, type Milestones } from './progress';
import { cfgToQuery, weakness, type SessionCfg } from './session';
import { SORO_BY_ID } from './soroban';

/* ───────────── enlaces del mapa ───────────── */
export const sesion = (c: SessionCfg) => '#/sesion?' + cfgToQuery(c);
export const nodeName = (n: PathNode) => (n.k === 'reto' ? n.name : n.k === 'soro' ? SORO_BY_ID[n.id].name : techName(n.id));
export const nodeHref = (n: PathNode, learned = false) =>
  n.k === 'soro' ? `#/soroban/${n.id}`
  : n.k === 'reto' ? sesion({ mode: 'reto', tech: n.id, cats: [n.cat], lvl: n.lvl, n: 12, maxErr: 2, title: RETO_BY_ID[n.id].name })
  : learned ? `#/tecnica/${n.id}` : `#/leccion/${n.id}`;
/** Las unidades de soroban se evalúan sobre el ábaco; las demás, en una sesión. */
export const unitHref = (id: string) => (UNIT_BY_ID[id].nodes.every((n) => n.k === 'soro') ? `#/soroban/unidad/${id}` : sesion({ mode: 'unidad', unit: id }));
export function stepLink(s: ReturnType<typeof nextStep>): { title: string; sub: string; href: string } {
  if (s.kind === 'nodo') return { title: nodeName(s.node), sub: s.unit.name, href: nodeHref(s.node) };
  if (s.kind === 'unidad') return { title: `Evaluación: ${s.unit.name}`, sub: 'Aprueba para abrir la siguiente unidad', href: unitHref(s.unit.id) };
  return { title: `Examen de ascenso: ${RANKS[s.rank - 1].name}`, sub: 'Todas las unidades aprobadas', href: `#/examen/ascenso_${s.rank}` };
}

/* ───────────── plan del día ───────────── */
/** Se calcula una vez por día y se guarda: las tareas no cambian mientras las vas completando. */
export interface Plan {
  day: string;
  diag: string;
  tasks: PlanTask[];
}
/** Lo que tus últimos resultados señalan va primero; después, lo que marcó el diagnóstico. */
export function focusOf(agg: Agg, m: Milestones, diag: string[]): string[] {
  const weak = Object.entries(agg.tech)
    .filter(([id, t]) => TECH[id] && t.h.length >= 6 && weakness(t.h) >= 0.3)
    .sort((a, b) => weakness(b[1].h) - weakness(a[1].h))
    .map(([id]) => id)
    .slice(0, 3);
  const open = diag.filter((id) => !TECH[id] || techState(id, m, agg) !== 'dominada');
  return [...new Set([...weak, ...open])];
}
export function makePlan(diag: EvOf<'diagnostico'>, today: string, agg: Agg, m: Milestones): Plan {
  const tasks = dayPlan(Math.max(0, diffDays(diag.day, today)), focusOf(agg, m, diag.report.focus), stepLink(nextStep(m))).map((t) => {
    // Con la lección hecha, el siguiente paso es la prueba de dominio.
    const id = /#\/leccion\/(.+)/.exec(t.href)?.[1];
    return id && m.lessons.has(id) ? { ...t, title: `Dominar: ${TECH[id].name}`, href: sesion({ mode: 'dominio', tech: id }) } : t;
  });
  return { day: today, diag: diag.id, tasks };
}
export function taskDone(t: PlanTask, today: string, events: Ev[]): boolean {
  const ev = events.filter((e) => e.day === today);
  if (t.href.startsWith('#/competir')) return ev.some((e) => e.type === 'duelo');
  if (t.href.startsWith('#/examenes') || t.href.startsWith('#/examen/')) return ev.some((e) => e.type === 'examen');
  const les = /#\/leccion\/(.+)/.exec(t.href)?.[1];
  if (les) return ev.some((e) => e.type === 'nodo' && e.node === `leccion:${les}`);
  if (t.href.startsWith('#/soroban/')) return ev.some((e) => e.type === 'nodo' && (e.node.startsWith('soro:') || e.node.startsWith('unidad:')));
  const q = new URLSearchParams(t.href.split('?')[1]);
  const [mode, tech] = [q.get('mode'), q.get('tech')];
  return ev.some((e) => e.type === 'sesion' && e.mode === mode && e.n >= 5 && (!tech || e.cfgKey.split('|')[1] === tech));
}
