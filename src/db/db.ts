import { openDB, type DBSchema, type IDBPDatabase } from 'idb';
import type { Agg, Attempt, DayAgg, Ev } from '../core/model';
import type { Card } from '../core/srs';
import type { Mission } from '../core/missions';
import type { Plan } from '../core/plan';

export interface Settings {
  theme: 'auto' | 'claro' | 'oscuro';
  keypad: 'telefono' | 'calculadora';
  sound: boolean;
  weekDays: number;
  weekMinutes: number;
  /** El aviso de instalación en iPhone ya se cerró. */
  installHint: boolean;
}
export const DEFAULTS: Settings = { theme: 'auto', keypad: 'telefono', sound: false, weekDays: 5, weekMinutes: 60, installHint: true };

interface Schema extends DBSchema {
  attempts: { key: string; value: Attempt; indexes: { ts: number } };
  events: { key: string; value: Ev; indexes: { ts: number } };
  days: { key: string; value: DayAgg };
  cards: { key: string; value: Card };
  missions: { key: string; value: { key: string; list: Mission[] } };
  kv: { key: string; value: unknown };
}
export type DB = IDBPDatabase<Schema>;
export const DB_NAME = 'numa';
export const DB_VERSION = 1;

export function open(name = DB_NAME): Promise<DB> {
  return openDB<Schema>(name, DB_VERSION, {
    upgrade(db, old) {
      if (old < 1) {
        db.createObjectStore('attempts', { keyPath: 'id' }).createIndex('ts', 'ts');
        db.createObjectStore('events', { keyPath: 'id' }).createIndex('ts', 'ts');
        db.createObjectStore('days', { keyPath: 'day' });
        db.createObjectStore('cards', { keyPath: 'key' });
        db.createObjectStore('missions', { keyPath: 'key' });
        db.createObjectStore('kv');
      }
    },
    // Otra pestaña necesita actualizar la base: soltarla para no bloquearla.
    blocking(_c, _b, e) {
      (e.target as IDBDatabase).close();
    },
  });
}

export interface Loaded {
  agg: Agg | undefined;
  plan: Plan | undefined;
  settings: Partial<Settings> | undefined;
  days: DayAgg[];
  events: Ev[];
  cards: Card[];
  missions: { key: string; list: Mission[] }[];
}
export async function loadAll(db: DB): Promise<Loaded> {
  const tx = db.transaction(['kv', 'days', 'events', 'cards', 'missions']);
  const [agg, plan, settings, days, events, cards, missions] = await Promise.all([
    tx.objectStore('kv').get('agg'), tx.objectStore('kv').get('plan'), tx.objectStore('kv').get('settings'), tx.objectStore('days').getAll(),
    tx.objectStore('events').index('ts').getAll(), tx.objectStore('cards').getAll(), tx.objectStore('missions').getAll(),
  ]);
  return { agg: agg as Agg | undefined, plan: plan as Plan | undefined, settings: settings as Partial<Settings> | undefined, days, events, cards, missions };
}

/** Intento + agregados + tarjeta en una sola transacción: o se guarda todo o nada. */
export async function saveAttempt(db: DB, a: Attempt, agg: Agg, day: DayAgg, card?: { key: string; value: Card | null }) {
  const tx = db.transaction(['attempts', 'kv', 'days', 'cards'], 'readwrite');
  void tx.objectStore('attempts').put(a);
  void tx.objectStore('kv').put(agg, 'agg');
  void tx.objectStore('days').put(day);
  if (card) void (card.value ? tx.objectStore('cards').put(card.value) : tx.objectStore('cards').delete(card.key));
  await tx.done;
}
export async function saveEvents(db: DB, evs: Ev[], agg: Agg, days: DayAgg[]) {
  const tx = db.transaction(['events', 'kv', 'days'], 'readwrite');
  for (const e of evs) void tx.objectStore('events').put(e);
  for (const d of days) void tx.objectStore('days').put(d);
  void tx.objectStore('kv').put(agg, 'agg');
  await tx.done;
}
export async function wipe(db: DB) {
  const names = ['attempts', 'events', 'days', 'cards', 'missions', 'kv'] as const;
  const tx = db.transaction(names, 'readwrite');
  for (const n of names) void tx.objectStore(n).clear();
  await tx.done;
}
