import { addDays } from './dates';
import { ERROR_NAME, type ErrorKind } from './answer';
import { ratingOf, sumDays, type Agg, type DayAgg } from './model';
import type { Milestones } from './progress';
import { techState } from './progress';
import { weakness } from './session';
import { dueCards, type Card } from './srs';
import { CAT_NAME, CATS, type Category } from './types';
import { TECH, techName } from '../content/techniques';
import { techsFor } from './diagnostic';

/** Observación del entrenador. Cada frase cita cifras medidas; sin muestra suficiente no se afirma nada. */
export interface Insight {
  id: string;
  tone: 'logro' | 'alerta' | 'info';
  text: string;
  action?: { label: string; href: string };
  weight: number;
}
/** Muestra mínima para comparar semanas en una categoría. */
export const MIN_WEEK = 15;
const pc = (x: number) => `${Math.round(x * 100)}%`;

export function techAction(id: string): { label: string; href: string } {
  if (id.startsWith('mem-')) return { label: 'Entrenar 5 minutos', href: `#/sesion?mode=memoria&tech=${id}&n=10` };
  if (id.startsWith('soro-')) return { label: 'Practicar en el soroban', href: `#/soroban/${id}` };
  return { label: 'Practicar 5 minutos', href: `#/sesion?mode=libre&tech=${id}` };
}

export function insights(o: { agg: Agg; days: Record<string, DayAgg>; cards: Iterable<Card>; ms: Milestones; today: string; hasDiag: boolean }): Insight[] {
  const { agg, days, today, ms } = o;
  const out: Insight[] = [];
  const now = sumDays(days, addDays(today, -6), today);
  const prev = sumDays(days, addDays(today, -13), addDays(today, -7));

  const due = dueCards(o.cards, today).length;
  if (due >= 3) out.push({ id: 'srs', tone: 'info', weight: 60 + Math.min(20, due), text: `Tienes ${due} ejercicios por repasar: los fallaste o te tomaron más del doble del tiempo objetivo.`, action: { label: 'Repasar ahora', href: '#/sesion?mode=repaso&n=20' } });

  // Técnicas con debilidad comprobada en los últimos 20 intentos.
  const weak = Object.entries(agg.tech)
    .filter(([, t]) => t.h.length >= 6)
    .map(([id, t]) => {
      const timed = t.h.filter((x) => x[1] >= 0 && x[0]);
      return { id, w: weakness(t.h), acc: t.h.filter((x) => x[0]).length / t.h.length, rt: timed.length >= 4 ? timed.reduce((s, x) => s + x[1], 0) / timed.length : null, n: t.h.length };
    })
    .sort((a, b) => b.w - a.w);
  const top = weak[0];

  for (const c of CATS) {
    const a = now.cats[c];
    const b = prev.cats[c];
    if (!a || !b || a.n < MIN_WEEK || b.n < MIN_WEEK) continue;
    const dAcc = a.ok / a.n - b.ok / b.n;
    const dt = a.t >= 8 && b.t >= 8 ? a.ratio / a.t / (b.ratio / b.t) - 1 : 0;
    const name = CAT_NAME[c].toLowerCase();
    if (dAcc >= 0.05) {
      // Mejora general, pero quizá con una técnica rezagada dentro de la misma categoría.
      const lag = weak.find((x) => TECH[x.id]?.cat === c && x.rt !== null && x.rt > 1.5);
      out.push({
        id: `up-${c}`, tone: 'logro', weight: 55 + dAcc * 100,
        text: `Tu precisión en ${name} subió ${Math.round(dAcc * 100)} puntos esta semana (${pc(b.ok / b.n)} → ${pc(a.ok / a.n)}).${lag ? ` Sin embargo, en «${techName(lag.id).toLowerCase()}» tardas ${lag.rt!.toFixed(1)} veces el tiempo objetivo.` : ''}`,
        action: lag ? techAction(lag.id) : undefined,
      });
    } else if (dAcc <= -0.07) {
      const t = techsFor(c, ratingOf(agg, c))[0];
      out.push({ id: `down-${c}`, tone: 'alerta', weight: 62 - dAcc * 100, text: `Tu precisión en ${name} bajó ${Math.round(-dAcc * 100)} puntos frente a la semana pasada (${pc(b.ok / b.n)} → ${pc(a.ok / a.n)}). Baja el ritmo y refuerza el método.`, action: t ? techAction(t) : undefined });
    }
    if (dt <= -0.1) out.push({ id: `fast-${c}`, tone: 'logro', weight: 50 - dt * 60, text: `Respondes ${name} ${Math.round(-dt * 100)}% más rápido que la semana pasada, a igual dificultad.` });
  }

  if (top && top.w >= 0.25) {
    const slow = top.rt !== null && top.rt > 1.5 && top.acc >= 0.75;
    out.push({
      id: `tech-${top.id}`, tone: 'alerta', weight: 58 + top.w * 40,
      text: slow
        ? `Aciertas ${pc(top.acc)} en «${techName(top.id).toLowerCase()}», pero tardas ${top.rt!.toFixed(1)} veces el tiempo objetivo. Cinco minutos diarios de esta técnica bastan para automatizarla.`
        : `En «${techName(top.id).toLowerCase()}» llevas ${pc(top.acc)} de aciertos en tus últimos ${top.n} intentos. Conviene volver al método antes de buscar velocidad.`,
      action: slow || !TECH[top.id] ? techAction(top.id) : { label: 'Repasar la técnica', href: `#/tecnica/${top.id}` },
    });
  }
  const relapse = [...ms.mastered.keys()].filter((id) => techState(id, ms, agg) === 'refuerzo');
  if (relapse.length) out.push({ id: 'relapse', tone: 'alerta', weight: 57, text: `«${techName(relapse[0])}» estaba dominada, pero tus últimas respuestas cayeron por debajo de 70%.`, action: techAction(relapse[0]) });

  const errs = Object.entries(agg.errs).filter(([k]) => k !== 'otro' && k !== 'omision') as [ErrorKind, number][];
  const totalErr = errs.reduce((s, [, n]) => s + n, 0);
  const te = errs.sort((a, b) => b[1] - a[1])[0];
  if (te && totalErr >= 12 && te[1] / totalErr >= 0.35) {
    const tips: Partial<Record<ErrorKind, string>> = {
      acarreo: 'Calcula de izquierda a derecha y verifica la última cifra.',
      decimal: 'Estima primero: así detectas un cero de más o de menos.',
      unidad: 'Comprueba sólo la cifra de las unidades antes de responder.',
      transposicion: 'Di el resultado completo en voz baja antes de teclearlo.',
      forma: 'Antes de enviar una fracción, prueba dividir entre 2, 3 y 5.',
      signo: 'Decide si el resultado sube o baja antes de calcular.',
    };
    out.push({ id: 'err', tone: 'info', weight: 45, text: `${pc(te[1] / totalErr)} de tus errores identificados son del mismo tipo: ${ERROR_NAME[te[0]].toLowerCase()}. ${tips[te[0]] ?? ''}` });
  }

  const idle = o.hasDiag
    ? (CATS.filter((c) => c !== 'soroban' && agg.ratings[c]) as Category[]).filter((c) => sumDays(days, addDays(today, -9), today).cats[c] === undefined && Object.keys(days).length >= 5)
    : [];
  if (idle.length) out.push({ id: 'idle', tone: 'info', weight: 35, text: `Llevas más de una semana sin practicar ${CAT_NAME[idle[0]].toLowerCase()}.`, action: { label: 'Practicar', href: `#/sesion?mode=libre&cats=${idle[0]}` } });

  return out.sort((a, b) => b.weight - a.weight);
}
/** Qué falta para que el entrenador tenga datos comparables. */
export function sampleNote(agg: Agg): string | null {
  if (agg.n < 30) return `Con ${30 - agg.n} respuestas más podré detectar tus técnicas débiles con tus propios datos.`;
  return null;
}
