/**
 * Días calendario locales. La racha se calcula sobre estas claves («2026-03-09»), nunca sobre
 * «hace 24 horas» ni sobre la sesión, así que cerrar o reabrir la app no la afecta.
 */
export function dayKey(t: number | Date = Date.now()): string {
  const d = new Date(t);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}
/** Mediodía local: evita saltos por horario de verano al sumar días. */
export function keyToDate(k: string): Date {
  const [y, m, d] = k.split('-').map(Number);
  return new Date(y, m - 1, d, 12);
}
export function addDays(k: string, n: number): string {
  const d = keyToDate(k);
  d.setDate(d.getDate() + n);
  return dayKey(d);
}
export function diffDays(a: string, b: string): number {
  const [y1, m1, d1] = a.split('-').map(Number);
  const [y2, m2, d2] = b.split('-').map(Number);
  return Math.round((Date.UTC(y2, m2 - 1, d2) - Date.UTC(y1, m1 - 1, d1)) / 86400000);
}
/** Lunes de la semana a la que pertenece el día. */
export function weekKey(k: string): string {
  const dow = (keyToDate(k).getDay() + 6) % 7;
  return addDays(k, -dow);
}
export const monthKey = (k: string) => k.slice(0, 7);

/** Días consecutivos con actividad que terminan hoy, o ayer si hoy todavía no entrenas. */
export function streak(active: ReadonlySet<string>, today: string): { current: number; best: number; doneToday: boolean } {
  const doneToday = active.has(today);
  let cur = 0;
  let k = doneToday ? today : addDays(today, -1);
  while (active.has(k)) {
    cur++;
    k = addDays(k, -1);
  }
  let best = 0;
  let run = 0;
  let prev = '';
  for (const d of [...active].sort()) {
    run = prev && diffDays(prev, d) === 1 ? run + 1 : 1;
    best = Math.max(best, run);
    prev = d;
  }
  return { current: cur, best: Math.max(best, cur), doneToday };
}

const MES = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];
export function shortDate(k: string): string {
  const [, m, d] = k.split('-').map(Number);
  return `${d} ${MES[m - 1]}`;
}
export function longDate(t: number): string {
  const d = new Date(t);
  return `${d.getDate()} ${MES[d.getMonth()]} ${d.getFullYear()}, ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}
export function mmss(ms: number): string {
  const s = Math.max(0, Math.round(ms / 1000));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}
export const secs = (ms: number) => `${(ms / 1000).toFixed(1)} s`;
