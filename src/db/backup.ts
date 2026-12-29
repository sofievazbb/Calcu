import { rebuild, type Attempt, type Ev } from '../core/model';
import type { Card } from '../core/srs';
import type { Mission } from '../core/missions';
import type { DB, Settings } from './db';

/** Respaldo portátil. Sólo contiene hechos (respuestas y eventos); lo demás se reconstruye al importar. */
export interface Backup {
  app: 'numa';
  version: 1;
  exportedAt: string;
  attempts: Attempt[];
  events: Ev[];
  cards: Card[];
  missions: { key: string; list: Mission[] }[];
  settings: Partial<Settings>;
}
export async function exportData(db: DB, now = new Date()): Promise<Backup> {
  const [attempts, events, cards, missions, settings] = await Promise.all([
    db.getAll('attempts'), db.getAll('events'), db.getAll('cards'), db.getAll('missions'), db.get('kv', 'settings'),
  ]);
  return { app: 'numa', version: 1, exportedAt: now.toISOString(), attempts, events, cards, missions, settings: (settings ?? {}) as Partial<Settings> };
}

const isObj = (x: unknown): x is Record<string, unknown> => typeof x === 'object' && x !== null && !Array.isArray(x);
const DAY = /^\d{4}-\d{2}-\d{2}$/;
/** Valida la estructura antes de tocar la base de datos. Lanza un error legible si el archivo no sirve. */
export function parseBackup(text: string): Backup {
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    throw new Error('El archivo no es un JSON válido.');
  }
  if (!isObj(raw) || raw.app !== 'numa') throw new Error('Este archivo no es un respaldo de Numa.');
  if (raw.version !== 1) throw new Error('El respaldo es de una versión más nueva de Numa. Actualiza la app y vuelve a intentar.');
  for (const k of ['attempts', 'events', 'cards', 'missions']) if (!Array.isArray(raw[k])) throw new Error(`Respaldo incompleto: falta «${k}».`);
  const b = raw as unknown as Backup;
  const base = (x: unknown) => isObj(x) && typeof x.id === 'string' && typeof x.ts === 'number' && typeof x.day === 'string' && DAY.test(x.day) && typeof x.xp === 'number';
  if (!b.attempts.every((a) => base(a) && typeof a.ok === 'boolean' && typeof a.ms === 'number' && typeof a.target === 'number' && typeof a.lvl === 'number' && typeof a.cat === 'string' && typeof a.tech === 'string')) throw new Error('El respaldo contiene respuestas dañadas.');
  if (!b.events.every((e) => base(e) && typeof e.type === 'string')) throw new Error('El respaldo contiene eventos dañados.');
  if (!b.cards.every((c) => isObj(c) && typeof c.key === 'string' && isObj(c.ex) && typeof c.due === 'string')) throw new Error('El respaldo contiene repasos dañados.');
  return { ...b, settings: isObj(raw.settings) ? (raw.settings as Partial<Settings>) : {} };
}

export type ImportMode = 'fusionar' | 'reemplazar';
/**
 * Fusionar une por identificador: nada se duplica aunque importes el mismo archivo dos veces,
 * y sirve para juntar lo entrenado en la computadora con lo del iPhone.
 */
export async function importData(db: DB, b: Backup, mode: ImportMode): Promise<{ attempts: number; events: number }> {
  const cur = mode === 'fusionar' ? await exportData(db) : null;
  const byId = <T extends { id: string }>(a: T[], c: T[]) => [...new Map([...a, ...c].map((x) => [x.id, x])).values()];
  const attempts = byId(cur?.attempts ?? [], b.attempts);
  const events = dedupe(byId(cur?.events ?? [], b.events));
  const cards = new Map<string, Card>();
  for (const c of [...(cur?.cards ?? []), ...b.cards]) if (!cards.has(c.key) || cards.get(c.key)!.updated < c.updated) cards.set(c.key, c);
  const missions = new Map([...b.missions, ...(cur?.missions ?? [])].map((m) => [m.key, m]));
  const { agg, days } = rebuild(attempts, events);
  const tx = db.transaction(['attempts', 'events', 'days', 'cards', 'missions', 'kv'], 'readwrite');
  for (const s of ['attempts', 'events', 'days', 'cards', 'missions'] as const) void tx.objectStore(s).clear();
  for (const a of attempts) void tx.objectStore('attempts').put(a);
  for (const e of events) void tx.objectStore('events').put(e);
  for (const d of Object.values(days)) void tx.objectStore('days').put(d);
  for (const c of cards.values()) void tx.objectStore('cards').put(c);
  for (const m of missions.values()) void tx.objectStore('missions').put(m);
  void tx.objectStore('kv').put(agg, 'agg');
  void tx.objectStore('kv').delete('plan');
  void tx.objectStore('kv').put({ ...b.settings, ...(cur?.settings ?? {}) }, 'settings');
  await tx.done;
  return { attempts: attempts.length - (cur?.attempts.length ?? 0), events: events.length - (cur?.events.length ?? 0) };
}
/** Un mismo logro o reto cobrado en dos dispositivos cuenta una sola vez (la primera). */
function dedupe(evs: Ev[]): Ev[] {
  const seen = new Set<string>();
  return [...evs].sort((a, b) => a.ts - b.ts).filter((e) => {
    const k = e.type === 'logro' ? 'l:' + e.aid : e.type === 'mision' ? 'm:' + e.mid : null;
    if (!k) return true;
    if (seen.has(k)) return false;
    seen.add(k);
    return true;
  });
}
