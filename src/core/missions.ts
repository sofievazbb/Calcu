import { addDays, monthKey, weekKey } from './dates';
import { practiceLevel, ratingOf, sumDays, type Agg, type DayAgg, type Ev } from './model';
import { Rng } from './rng';
import { cfgToQuery, type SessionCfg } from './session';
import { CAT_NAME, CORE_CATS, type Category } from './types';

/**
 * Retos generados localmente. La semilla es la fecha local, así que son estables durante el día
 * (o la semana o el mes) y cambian solos al siguiente. El avance se deriva del historial real.
 */
export type Period = 'dia' | 'semana' | 'mes';
type Goal =
  | { k: 'sesion' }
  | { k: 'cat'; cat: Category; n: number }
  | { k: 'aciertos'; n: number }
  | { k: 'racha'; n: number }
  | { k: 'soroban'; n: number }
  | { k: 'record' }
  | { k: 'duelos'; n: number }
  | { k: 'dias'; n: number }
  | { k: 'minutos'; n: number }
  | { k: 'dominio'; n: number }
  | { k: 'examen'; score: number }
  | { k: 'memoria'; n: number };
export interface Mission {
  id: string;
  period: Period;
  title: string;
  desc: string;
  goal: Goal;
  xp: number;
  /** Sesión dedicada, si el reto se juega en su propia ronda. */
  href: string;
}

const mk = (id: string, period: Period, title: string, desc: string, goal: Goal, xp: number, href: string): Mission => ({ id, period, title, desc, goal, xp, href });
function retoHref(id: string, title: string, c: Omit<SessionCfg, 'mode'>) {
  return '#/sesion?' + cfgToQuery({ mode: 'reto', mission: id, title, ...c });
}
const TOTAL: Category[] = ['suma', 'resta', 'multiplicacion', 'division'];

/** Segundos por operación según el nivel: exigente pero realista. */
const pace: Partial<Record<Category, number[]>> = {
  multiplicacion: [4, 5, 6, 6, 7, 9, 12, 13, 16, 18],
  suma: [3, 4, 5, 6, 7, 9, 10, 11, 14, 17],
  division: [4, 4, 6, 8, 9, 11, 11, 13, 14, 18],
};
const secsFor = (c: Category, l: number, n: number) => Math.ceil(((pace[c]?.[l - 1] ?? 8) * n) / 10) * 10;
const human = (s: number) => (s < 60 ? `${s} segundos` : s % 60 === 0 ? `${s / 60} ${s === 60 ? 'minuto' : 'minutos'}` : `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')} min`);

export function dailyMissions(day: string, g: Agg): Mission[] {
  const r = new Rng('dia|' + day);
  const lv = (c: Category) => practiceLevel(ratingOf(g, c));
  const id = (x: string) => `${day}:${x}`;
  const weak = [...CORE_CATS].sort((a, b) => ratingOf(g, a) - ratingOf(g, b))[r.int(0, 2)];
  const A: (() => Mission)[] = [
    () => {
      const l = lv('multiplicacion');
      const s = secsFor('multiplicacion', l, 20);
      return mk(id('mul'), 'dia', `20 multiplicaciones en ${human(s)}`, 'Hasta 3 errores.', { k: 'sesion' }, 40, retoHref(id('mul'), '20 multiplicaciones', { cats: ['multiplicacion'], n: 20, secs: s, maxErr: 3, lvl: l }));
    },
    () => mk(id('pct'), 'dia', '10 porcentajes sin errores', 'Sin límite de tiempo, pero un error termina el intento.', { k: 'sesion' }, 40, retoHref(id('pct'), '10 porcentajes sin errores', { cats: ['porcentaje'], n: 10, maxErr: 0 })),
    () => mk(id('racha'), 'dia', '15 respuestas correctas seguidas', 'En cualquier sesión de hoy.', { k: 'racha', n: 15 }, 35, '#/sesion?' + cfgToQuery({ mode: 'libre' })),
    () => {
      const l = lv('suma');
      const s = secsFor('suma', l, 15);
      return mk(id('sum'), 'dia', `15 sumas y restas en ${human(s)}`, 'Hasta 2 errores.', { k: 'sesion' }, 35, retoHref(id('sum'), '15 sumas y restas', { cats: ['suma', 'resta'], n: 15, secs: s, maxErr: 2, lvl: l }));
    },
    () => mk(id('comb'), 'dia', '12 operaciones combinadas correctas', 'Acumúlalas durante el día, en cualquier modalidad.', { k: 'cat', cat: 'combinada', n: 12 }, 35, '#/sesion?' + cfgToQuery({ mode: 'libre', cats: ['combinada'] })),
    () => {
      const l = lv('division');
      const s = secsFor('division', l, 12);
      return mk(id('div'), 'dia', `12 divisiones en ${human(s)}`, 'Hasta 2 errores.', { k: 'sesion' }, 40, retoHref(id('div'), '12 divisiones', { cats: ['division'], n: 12, secs: s, maxErr: 2, lvl: l }));
    },
  ];
  const B: (() => Mission)[] = [
    () => mk(id('soro'), 'dia', 'Una sesión de Soroban mental', 'Con al menos 60% de aciertos.', { k: 'soroban', n: 1 }, 35, '#/sesion?' + cfgToQuery({ mode: 'soroban', n: 10 })),
    () => mk(id('mem'), 'dia', 'Dos rondas de memoria numérica', 'Cualquiera de los ocho juegos.', { k: 'memoria', n: 2 }, 30, '#/memoria'),
    () => mk(id('rec'), 'dia', 'Supera un récord de velocidad', 'Mejora tu marca en cualquier contrarreloj.', { k: 'record' }, 45, '#/sesion?' + cfgToQuery({ mode: 'contrarreloj', secs: 60 })),
    () => mk(id('duel'), 'dia', 'Gana un duelo', 'Contra cualquier rival.', { k: 'duelos', n: 1 }, 35, '#/competir'),
  ];
  const C = mk(id('weak'), 'dia', `Punto débil: 15 aciertos en ${CAT_NAME[weak].toLowerCase()}`, 'Elegido por tu nivel actual en cada categoría.', { k: 'cat', cat: weak, n: 15 }, 35, '#/sesion?' + cfgToQuery({ mode: 'libre', cats: [weak] }));
  return [r.pick(A)(), C, r.pick(B)()];
}
export function weeklyMissions(week: string, g: Agg): Mission[] {
  const r = new Rng('semana|' + week);
  const id = (x: string) => `${week}:s-${x}`;
  const avg = CORE_CATS.reduce((s, c) => s + ratingOf(g, c), 0) / CORE_CATS.length;
  const n = Math.round((120 + avg * 15) / 10) * 10;
  const A = [
    () => mk(id('duel'), 'semana', 'Gana 3 duelos', 'Contra cualquier rival.', { k: 'duelos', n: 3 }, 90, '#/competir'),
    () => mk(id('exam'), 'semana', 'Obtén 80 o más en un examen', 'De cualquier tipo.', { k: 'examen', score: 80 }, 90, '#/examenes'),
  ];
  const B = [
    () => mk(id('dom'), 'semana', 'Domina 2 técnicas nuevas', 'Aprueba sus pruebas de dominio.', { k: 'dominio', n: 2 }, 100, '#/aprender'),
    () => mk(id('soro'), 'semana', '3 sesiones de Soroban mental', 'Con al menos 60% de aciertos.', { k: 'soroban', n: 3 }, 80, '#/sesion?' + cfgToQuery({ mode: 'soroban', n: 10 })),
    () => mk(id('mem'), 'semana', '6 rondas de memoria numérica', 'Varía los juegos.', { k: 'memoria', n: 6 }, 80, '#/memoria'),
  ];
  return [mk(id('ac'), 'semana', `${n} respuestas correctas`, 'En cualquier modalidad.', { k: 'aciertos', n }, 100, '#/entrenar'), r.pick(A)(), r.pick(B)()];
}
export function specialMissions(month: string, g: Agg): Mission[] {
  const r = new Rng('mes|' + month);
  const id = (x: string) => `${month}:m-${x}`;
  const weak = [...CORE_CATS].sort((a, b) => ratingOf(g, a) - ratingOf(g, b))[0];
  const A = [
    () => mk(id('dias'), 'mes', 'Entrena 16 días este mes', 'Cuenta cada día con 10 aciertos o más.', { k: 'dias', n: 16 }, 250, '#/'),
    () => mk(id('dom'), 'mes', 'Domina 6 técnicas este mes', 'Aprueba sus pruebas de dominio.', { k: 'dominio', n: 6 }, 250, '#/aprender'),
  ];
  return [r.pick(A)(), mk(id('weak'), 'mes', `Convierte tu debilidad en fuerza: 150 aciertos en ${CAT_NAME[weak].toLowerCase()}`, TOTAL.includes(weak) ? 'Los fundamentos sostienen todo lo demás.' : 'Un mes basta para que se sienta distinto.', { k: 'cat', cat: weak, n: 150 }, 250, '#/sesion?' + cfgToQuery({ mode: 'libre', cats: [weak] }))];
}

export function periodRange(p: Period, key: string): [string, string] {
  if (p === 'dia') return [key, key];
  if (p === 'semana') return [key, addDays(key, 6)];
  const [y, m] = key.split('-').map(Number);
  return [`${key}-01`, `${key}-${String(new Date(y, m, 0).getDate()).padStart(2, '0')}`];
}
export const currentKeys = (today: string) => ({ dia: today, semana: weekKey(today), mes: monthKey(today) });

/** Avance [hecho, meta] calculado sobre el historial del periodo. */
export function missionProgress(m: Mission, days: Record<string, DayAgg>, events: Ev[]): [number, number] {
  const [from, to] = periodRange(m.period, m.id.split(':')[0]);
  const ev = events.filter((e) => e.day >= from && e.day <= to);
  const g = m.goal;
  const cap = (x: number, n: number): [number, number] => [Math.min(x, n), n];
  switch (g.k) {
    case 'sesion':
      return cap(ev.some((e) => e.type === 'sesion' && e.mission === m.id && e.pass) ? 1 : 0, 1);
    case 'cat':
      return cap(sumDays(days, from, to).cats[g.cat]?.ok ?? 0, g.n);
    case 'aciertos':
      return cap(sumDays(days, from, to).ok, g.n);
    case 'racha':
      return cap(Math.max(0, ...ev.map((e) => (e.type === 'sesion' ? e.best : 0))), g.n);
    case 'soroban':
      return cap(ev.filter((e) => e.type === 'sesion' && e.mode === 'soroban' && e.n >= 10 && e.ok / e.n >= 0.6).length, g.n);
    case 'memoria':
      return cap(ev.filter((e) => e.type === 'sesion' && e.mode === 'memoria' && e.n >= 10).length, g.n);
    case 'record':
      return cap(ev.some((e) => e.type === 'sesion' && e.record && e.mode === 'contrarreloj') ? 1 : 0, 1);
    case 'duelos':
      return cap(ev.filter((e) => e.type === 'duelo' && e.duel.result === 'gana').length, g.n);
    case 'dias':
      return cap(Object.values(days).filter((d) => d.day >= from && d.day <= to && d.ok >= 10).length, g.n);
    case 'minutos':
      return cap(Math.floor(sumDays(days, from, to).ms / 60000), g.n);
    case 'dominio':
      return cap(new Set(ev.filter((e) => e.type === 'nodo' && e.pass && e.node.startsWith('dominio:')).map((e) => (e as { node: string }).node)).size, g.n);
    case 'examen':
      return cap(ev.some((e) => e.type === 'examen' && e.report.score >= g.score && e.report.n >= 10) ? 1 : 0, 1);
  }
}
