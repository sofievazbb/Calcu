import { addDays, diffDays } from './dates';
import type { Exercise } from './types';

/** Repetición espaciada. Una tarjeta nace de un error o de una respuesta demasiado lenta. */
export interface Card {
  key: string;
  ex: Exercise;
  box: number;
  due: string;
  lapses: number;
  updated: number;
  reason: 'error' | 'lento';
}
/** Días hasta el siguiente repaso según la caja. Tras la última, la tarjeta se gradúa. */
export const INTERVALS = [1, 3, 7, 16, 35];
export const SLOW = 2;

/** Sólo se repasan operaciones: las secuencias de memoria y dictados no tienen sentido como tarjeta. */
export const reviewable = (e: Exercise) => !e.flash && !e.soro;

export function review(card: Card | undefined, e: Exercise, ok: boolean, r: number | null, today: string, now: number): Card | null | undefined {
  if (!reviewable(e)) return card;
  const slow = r !== null && r > SLOW;
  if (!card) {
    if (ok && !slow) return undefined;
    return { key: e.key, ex: e, box: 0, due: addDays(today, 1), lapses: ok ? 0 : 1, updated: now, reason: ok ? 'lento' : 'error' };
  }
  if (!ok) return { ...card, box: 0, due: addDays(today, 1), lapses: card.lapses + 1, updated: now, reason: 'error' };
  // Repasar antes de tiempo no adelanta la caja.
  if (diffDays(card.due, today) < 0) return card;
  if (slow) return { ...card, due: addDays(today, 2), updated: now, reason: 'lento' };
  const box = card.box + 1;
  if (box >= INTERVALS.length) return null;
  return { ...card, box, due: addDays(today, INTERVALS[box]), updated: now };
}
export const dueCards = (cards: Iterable<Card>, today: string) =>
  [...cards].filter((c) => c.due <= today).sort((a, b) => (a.due < b.due ? -1 : a.due > b.due ? 1 : b.lapses - a.lapses));
