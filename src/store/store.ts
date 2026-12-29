import { create } from 'zustand';
import { useMemo } from 'react';
import { AWARD_BY_ID, newAwards, type World } from '../core/awards';
import { answerText, classifyError, givenText } from '../core/answer';
import { tierOf } from '../core/bots';
import { dayKey } from '../core/dates';
import { currentKeys, dailyMissions, missionProgress, specialMissions, weeklyMissions, type Mission } from '../core/missions';
import { applyAttempt, applyEvent, emptyAgg, emptyDay, levelInfo, streakOf, xpFor, type Agg, type Attempt, type DayAgg, type Ev, type EvOf } from '../core/model';
import { league, milestones } from '../core/progress';
import { makePlan, type Plan } from '../core/plan';
import { dueCards, review, type Card } from '../core/srs';
import type { Ctx } from '../core/session';
import type { Exercise, Mode } from '../core/types';
import { exportData, importData, type Backup, type ImportMode } from '../db/backup';
import { DEFAULTS, loadAll, open, saveAttempt, saveEvents, wipe, type DB, type Settings } from '../db/db';

export interface Toast {
  id: number;
  kind: 'logro' | 'aviso' | 'error';
  title: string;
  body?: string;
  action?: { label: string; run: () => void };
}
interface State {
  ready: boolean;
  fatal: string | null;
  today: string;
  agg: Agg;
  days: Record<string, DayAgg>;
  events: Ev[];
  cards: Record<string, Card>;
  missions: Record<string, Mission[]>;
  /** Tareas de hoy; null mientras no exista un diagnóstico. */
  plan: Plan | null;
  settings: Settings;
  toasts: Toast[];
  /** null: el navegador no informa; true: almacenamiento protegido contra limpieza automática. */
  persisted: boolean | null;
}
export const useStore = create<State>(() => ({
  ready: false, fatal: null, today: dayKey(), agg: emptyAgg(), days: {}, events: [], cards: {}, missions: {}, plan: null, settings: { ...DEFAULTS }, toasts: [], persisted: null,
}));
const set = useStore.setState;
const get = useStore.getState;

let db: DB;
/** Último nivel de XP anunciado. */
let announced = 1;
let uidN = 0;
const uid = () => `${Date.now().toString(36)}-${(uidN++).toString(36)}-${Math.floor(Math.random() * 2 ** 32).toString(36)}`;

/* ───────────── avisos ───────────── */
let toastN = 0;
export function toast(t: Omit<Toast, 'id'>, ms = 5000) {
  const id = ++toastN;
  set((s) => ({ toasts: [...s.toasts.slice(-1), { ...t, id }] }));
  if (ms) setTimeout(() => dismiss(id), ms);
}
export const dismiss = (id: number) => set((s) => ({ toasts: s.toasts.filter((t) => t.id !== id) }));
const saved = (p: Promise<unknown>) =>
  p.catch((e: unknown) => {
    console.error(e);
    toast({ kind: 'error', title: 'No se pudo guardar', body: 'Revisa el espacio disponible del dispositivo y exporta un respaldo.' }, 0);
  });

/* ───────────── arranque ───────────── */
async function hydrate() {
  const l = await loadAll(db);
  set({
    agg: l.agg ?? emptyAgg(),
    days: Object.fromEntries(l.days.map((d) => [d.day, d])),
    events: l.events,
    cards: Object.fromEntries(l.cards.map((c) => [c.key, c])),
    missions: Object.fromEntries(l.missions.map((m) => [m.key, m.list])),
    plan: l.plan ?? null,
    settings: { ...DEFAULTS, ...l.settings },
    today: dayKey(),
    ready: true,
  });
  announced = levelInfo(get().agg.xp).level;
  ensureMissions();
  ensurePlan();
}
export async function init() {
  try {
    db = await open();
    await hydrate();
  } catch (e) {
    console.error(e);
    set({ fatal: e instanceof Error ? e.message : String(e) });
    return;
  }
  setInterval(rollDay, 60000);
  document.addEventListener('visibilitychange', () => document.visibilityState === 'visible' && rollDay());
  try {
    const st = navigator.storage;
    if (st?.persisted) set({ persisted: await st.persisted() });
  } catch {
    /* no disponible */
  }
}
/** Cambio de fecha local: al volver a la app, cada minuto y antes de registrar algo. Reiniciar no influye. */
function rollDay() {
  if (dayKey() === get().today) return;
  set({ today: dayKey() });
  ensureMissions();
  ensurePlan();
}
/** Pide al navegador que no borre los datos si falta espacio. */
export async function askPersist() {
  try {
    if (navigator.storage?.persist) set({ persisted: await navigator.storage.persist() });
  } catch {
    /* no disponible */
  }
}

/* ───────────── retos ───────────── */
export function ensureMissions() {
  const { today, missions, agg } = get();
  const k = currentKeys(today);
  const add: Record<string, Mission[]> = {};
  if (!missions[k.dia]) add[k.dia] = dailyMissions(k.dia, agg);
  if (!missions['s' + k.semana]) add['s' + k.semana] = weeklyMissions(k.semana, agg);
  if (!missions[k.mes]) add[k.mes] = specialMissions(k.mes, agg);
  if (!Object.keys(add).length) return;
  set({ missions: { ...missions, ...add } });
  for (const [key, list] of Object.entries(add)) void saved(db.put('missions', { key, list }));
}
/** Tras el diagnóstico, los retos del día se rehacen con tu nivel real (si aún no cobras ninguno). */
function refreshMissions() {
  const { today, missions, events } = get();
  const k = currentKeys(today);
  const next = { ...missions };
  for (const key of [k.dia, 's' + k.semana, k.mes]) if (!missions[key]?.some((m) => events.some((e) => e.type === 'mision' && e.mid === m.id))) delete next[key];
  set({ missions: next });
  ensureMissions();
}
export interface MissionView extends Mission {
  done: number;
  of: number;
  claimed: boolean;
}
export function missionViews(s: Pick<State, 'missions' | 'days' | 'events' | 'today'>): { dia: MissionView[]; semana: MissionView[]; mes: MissionView[] } {
  const k = currentKeys(s.today);
  const got = new Set(s.events.filter((e) => e.type === 'mision').map((e) => (e as EvOf<'mision'>).mid));
  const view = (m: Mission): MissionView => {
    const [done, of] = missionProgress(m, s.days, s.events);
    const claimed = got.has(m.id);
    return { ...m, done: claimed ? of : done, of, claimed };
  };
  return { dia: (s.missions[k.dia] ?? []).map(view), semana: (s.missions['s' + k.semana] ?? []).map(view), mes: (s.missions[k.mes] ?? []).map(view) };
}

/** Fija el plan del día: sólo se rehace al cambiar la fecha o al repetir el diagnóstico. */
export function ensurePlan() {
  const { today, plan, events, agg } = get();
  const d = lastDiag(events);
  if (!d || (plan?.day === today && plan.diag === d.id)) return;
  const next = makePlan(d, today, agg, milestones(events));
  set({ plan: next });
  void saved(db.put('kv', next, 'plan'));
}

/* ───────────── registro ───────────── */
export interface Rec {
  e: Exercise;
  given: string;
  ok: boolean;
  ms: number;
  mode: Mode;
  sid: string;
  hint?: boolean;
  noTime?: boolean;
  card?: string;
  /** Repetición inmediata tras ver la solución: no mueve la tarjeta de repaso. */
  retry?: boolean;
}
export function record(r: Rec): number {
  rollDay();
  const s = get();
  const now = Date.now();
  const day = dayKey(now);
  const rt = r.noTime ? null : r.ms / r.e.ms;
  const xp = xpFor(r.ok, r.e.lvl, rt, r.hint);
  const a: Attempt = {
    id: uid(), ts: now, day, mode: r.mode, sid: r.sid, cat: r.e.cat, tech: r.e.tech, lvl: r.e.lvl, key: r.e.key,
    q: r.e.text ?? (r.e.flash && r.e.ask ? `${r.e.ask} [${r.e.expr}]` : r.e.expr), ok: r.ok, ms: Math.round(r.ms), target: r.e.ms, given: r.given && givenText(r.e.ans, r.given), right: answerText(r.e), xp,
    ...(r.ok ? {} : { err: classifyError(r.e.ans, r.given) }), ...(r.hint ? { hint: true } : {}), ...(r.noTime ? { noTime: true } : {}),
  };
  const agg = structuredClone(s.agg);
  const d = structuredClone(s.days[day] ?? emptyDay(day));
  applyAttempt(agg, d, a);
  // Repaso espaciado: la tarjeta original se actualiza aunque hayas resuelto una variante.
  const key = r.card ?? r.e.key;
  const prev = s.cards[key];
  const src = prev?.ex ?? r.e;
  const next = r.retry ? prev : review(prev, src, r.ok && !r.hint, rt, day, now);
  const cards = { ...s.cards };
  let cardSave: { key: string; value: Card | null } | undefined;
  if (next === null) {
    delete cards[key];
    cardSave = { key, value: null };
  } else if (next && next !== prev) {
    cards[key] = next;
    cardSave = { key, value: next };
  }
  set({ agg, days: { ...s.days, [day]: d }, cards });
  void saved(saveAttempt(db, a, agg, d, cardSave));
  return xp;
}
type NewEv = Ev extends infer E ? (E extends Ev ? Omit<E, 'id' | 'ts' | 'day'> : never) : never;
/** Guarda eventos y, en consecuencia, cobra retos y logros recién cumplidos. */
export function addEvents(list: NewEv[]): Ev[] {
  rollDay();
  const now = Date.now();
  const day = dayKey(now);
  const evs = list.map((e, i) => ({ ...e, id: uid(), ts: now + i, day }) as Ev);
  const s = get();
  const agg = structuredClone(s.agg);
  const d = structuredClone(s.days[day] ?? emptyDay(day));
  const won: string[] = [];
  let bonus = 0;
  let events = [...s.events, ...evs];
  for (const e of evs) applyEvent(agg, d, e);
  const extra: Ev[] = [];
  const grant = (e: NewEv) => {
    const x = { ...e, id: uid(), ts: now + evs.length + extra.length, day } as Ev;
    extra.push(x);
    events = [...events, x];
    applyEvent(agg, d, x);
  };
  const days = { ...s.days, [day]: d };
  const v = missionViews({ missions: s.missions, days, events, today: day });
  for (const m of [...v.dia, ...v.semana, ...v.mes])
    if (!m.claimed && m.done >= m.of) {
      grant({ type: 'mision', mid: m.id, title: m.title, xp: m.xp });
      won.push(`Reto cumplido: ${m.title}`);
      bonus += m.xp;
    }
  const w: World = { agg, days, events, ms: milestones(events), league: league(events, tierOf), today: day };
  for (const a of newAwards(w)) {
    grant({ type: 'logro', aid: a.id, xp: a.xp });
    won.push(`Medalla: ${AWARD_BY_ID[a.id].name}`);
    bonus += a.xp;
  }
  set({ agg, days, events });
  void saved(saveEvents(db, [...evs, ...extra], agg, [d]));
  // Un solo aviso al terminar la sesión, con todo lo ganado: nunca a mitad de un ejercicio.
  const level = levelInfo(agg.xp).level;
  if (level > announced) won.push(`Nivel ${level}`);
  announced = Math.max(announced, level);
  if (won.length) toast({ kind: 'logro', title: won[0], body: [won.slice(1).join(' · '), bonus ? `+${bonus} XP` : ''].filter(Boolean).join(' · ') || undefined }, 6000);
  if (list.some((e) => e.type === 'diagnostico')) {
    refreshMissions();
    ensurePlan();
  }
  return evs;
}
export const newSid = uid;

/* ───────────── ajustes y respaldo ───────────── */
export function saveSettings(p: Partial<Settings>) {
  const settings = { ...get().settings, ...p };
  set({ settings });
  void saved(db.put('kv', settings, 'settings'));
}
export const exportAll = (): Promise<Backup> => exportData(db);
export async function importAll(b: Backup, mode: ImportMode) {
  const r = await importData(db, b, mode);
  await hydrate();
  return r;
}
export async function resetAll() {
  await wipe(db);
  await hydrate();
}
export const lastAttempts = async (n: number): Promise<Attempt[]> => {
  const out: Attempt[] = [];
  let c = await db.transaction('attempts').store.index('ts').openCursor(null, 'prev');
  while (c && out.length < n) {
    out.push(c.value);
    c = await c.continue();
  }
  return out;
};

/* ───────────── derivados ───────────── */
export const useMilestones = () => {
  const events = useStore((s) => s.events);
  return useMemo(() => milestones(events), [events]);
};
export const useLeague = () => {
  const events = useStore((s) => s.events);
  return useMemo(() => league(events, tierOf), [events]);
};
export const useMissions = () => {
  const { missions, days, events, today } = useStore();
  return useMemo(() => missionViews({ missions, days, events, today }), [missions, days, events, today]);
};
export const useStreak = () => {
  const { days, today } = useStore();
  return useMemo(() => streakOf(days, today), [days, today]);
};
export const useWorld = (): World => {
  const { agg, days, events, today } = useStore();
  const ms = useMilestones();
  const lg = useLeague();
  return useMemo(() => ({ agg, days, events, ms, league: lg, today }), [agg, days, events, ms, lg, today]);
};
export const lastDiag = (events: Ev[]) => [...events].reverse().find((e) => e.type === 'diagnostico') as EvOf<'diagnostico'> | undefined;
export const firstDiag = (events: Ev[]) => events.find((e) => e.type === 'diagnostico') as EvOf<'diagnostico'> | undefined;
export function sessionCtx(extra: Partial<Ctx> = {}): Ctx {
  const s = get();
  return { agg: s.agg, due: dueCards(Object.values(s.cards), s.today), ...extra };
}
