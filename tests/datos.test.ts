import 'fake-indexeddb/auto';
import { describe, expect, it } from 'vitest';
import { loadAll, open, saveAttempt, saveEvents, wipe } from '../src/db/db';
import { exportData, importData, parseBackup } from '../src/db/backup';
import { applyAttempt, applyEvent, emptyAgg, emptyDay, type Attempt, type DayAgg, type Ev } from '../src/core/model';
import { buildExam, examSpec } from '../src/core/exams';
import { review } from '../src/core/srs';
import { Rng } from '../src/core/rng';

const att = (i: number, dev: string): Attempt => ({ id: dev + i, ts: 1000 * i + (dev === 'pc' ? 0 : 1), day: '2026-03-10', mode: 'libre', sid: dev, cat: 'suma', tech: 'izq-der', lvl: 4, key: 'k' + i, q: '1 + 1', ok: i % 4 !== 0, ms: 3000, target: 4000, given: '2', right: '2', xp: i % 4 ? 11 : 0 });
async function device(name: string, n: number) {
  const db = await open(name);
  const agg = emptyAgg();
  const days: Record<string, DayAgg> = {};
  for (let i = 1; i <= n; i++) {
    const a = att(i, name);
    applyAttempt(agg, (days[a.day] ??= emptyDay(a.day)), a);
    await saveAttempt(db, a, agg, days[a.day]);
  }
  const e: Ev = { id: name + '-logro', ts: 999999, day: '2026-03-10', xp: 30, type: 'logro', aid: 'aciertos-250' };
  applyEvent(agg, days['2026-03-10'], e);
  await saveEvents(db, [e], agg, Object.values(days));
  return db;
}
describe('IndexedDB', () => {
  it('los datos sobreviven a cerrar y reabrir', async () => {
    const db = await device('persistencia', 8);
    db.close();
    const l = await loadAll(await open('persistencia'));
    expect(l.agg).toMatchObject({ n: 8, ok: 6 });
    expect(l.days[0]).toMatchObject({ n: 8, ok: 6 });
    expect(l.events).toHaveLength(1);
  });
  it('exportar e importar reproduce exactamente el estado', async () => {
    const a = await device('origen', 20);
    const text = JSON.stringify(await exportData(a));
    const b = await open('destino');
    await importData(b, parseBackup(text), 'reemplazar');
    const [x, y] = [await loadAll(a), await loadAll(b)];
    expect(y.agg).toEqual(x.agg);
    expect(y.days).toEqual(x.days);
    expect(y.events).toEqual(x.events);
  });
  it('fusionar une computadora e iPhone sin duplicar, ni al repetir la importación', async () => {
    const pc = await device('pc', 10);
    const ios = await device('ios', 6);
    const bk = parseBackup(JSON.stringify(await exportData(ios)));
    expect((await importData(pc, bk, 'fusionar')).attempts).toBe(6);
    expect((await importData(pc, bk, 'fusionar')).attempts).toBe(0);
    const l = await loadAll(pc);
    expect(l.agg!.n).toBe(16);
    // El mismo logro ganado en ambos dispositivos se cuenta una vez.
    expect(l.events.filter((e) => e.type === 'logro')).toHaveLength(1);
    expect(l.agg!.xp).toBe([...Array(10)].reduce((s, _, i) => s + ((i + 1) % 4 ? 11 : 0), 0) + [...Array(6)].reduce((s, _, i) => s + ((i + 1) % 4 ? 11 : 0), 0) + 30);
  });
  it('conserva la tarjeta de repaso más reciente al fusionar', async () => {
    const e = buildExam(examSpec('cat_divisiones_2')!, new Rng(1))[0];
    const old = review(undefined, e, false, 1, '2026-03-01', 1)!;
    const fresh = review(old, e, true, 1, '2026-03-02', 2)!;
    const db = await open('tarjetas');
    await db.put('cards', fresh);
    const bk = { ...(await exportData(await open('vacia'))), cards: [old] };
    await importData(db, bk, 'fusionar');
    expect((await db.getAll('cards'))[0]).toEqual(fresh);
  });
  it('rechaza archivos ajenos o dañados con un mensaje claro y sin tocar los datos', async () => {
    expect(() => parseBackup('hola')).toThrow('no es un JSON');
    expect(() => parseBackup('{"app":"otra"}')).toThrow('no es un respaldo');
    expect(() => parseBackup('{"app":"numa","version":9}')).toThrow('más nueva');
    expect(() => parseBackup('{"app":"numa","version":1,"attempts":[]}')).toThrow('incompleto');
    expect(() => parseBackup('{"app":"numa","version":1,"attempts":[{"id":1}],"events":[],"cards":[],"missions":[]}')).toThrow('dañadas');
  });
  it('borrar todo deja la base vacía', async () => {
    const db = await device('borrar', 3);
    await wipe(db);
    expect(await loadAll(db)).toMatchObject({ days: [], events: [], agg: undefined });
  });
});
