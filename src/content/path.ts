import type { Category } from '../core/types';

/** Mapa de aprendizaje: 6 categorías → unidades → lecciones. */
export type PathNode =
  | { k: 'tech'; id: string }
  | { k: 'soro'; id: string }
  | { k: 'reto'; id: string; name: string; cat: Category; lvl: number };
export interface Unit {
  id: string;
  name: string;
  nodes: PathNode[];
}
export interface Rank {
  n: number;
  name: string;
  motto: string;
  units: Unit[];
  /** Requisitos del examen de ascenso. */
  exam: { cats: Category[]; lvls: [number, number]; n: number; acc: number; ratio: number };
}
const t = (...ids: string[]): PathNode[] => ids.map((id) => ({ k: id.startsWith('soro-') ? 'soro' : 'tech', id }) as PathNode);
const p = (id: string, name: string, cat: Category, lvl: number): PathNode => ({ k: 'reto', id, name, cat, lvl });

export const RANKS: Rank[] = [
  {
    n: 1, name: 'Principiante', motto: 'Construye los cimientos: ver los números por partes.',
    units: [
      { id: 'u1-1', name: 'Pensar en bloques', nodes: t('descomposicion', 'complementos', 'izq-der') },
      { id: 'u1-2', name: 'Equilibrar y ajustar', nodes: t('compensacion', 'redondeo', 'agrupacion') },
      { id: 'u1-3', name: 'Soroban: fundamentos', nodes: t('soro-valor', 'soro-suma', 'soro-resta') },
      { id: 'u1-4', name: 'Primeros atajos', nodes: t('por-10-100', 'distributiva', 'por-5-50') },
    ],
    exam: { cats: ['suma', 'resta', 'multiplicacion', 'division'], lvls: [2, 4], n: 20, acc: 0.85, ratio: 1.8 },
  },
  {
    n: 2, name: 'Aprendiz numérico', motto: 'Reconocer patrones antes de calcular.',
    units: [
      { id: 'u2-1', name: 'Restar es medir distancias', nodes: t('resta-complementos', 'dif-constantes', 'consecutivos') },
      { id: 'u2-2', name: 'Multiplicar con patrones', nodes: t('por-9', 'por-11', 'por-25', 'duplicar') },
      { id: 'u2-3', name: 'Dividir sin casita', nodes: t('div-descomp', 'div-5-25-50', 'divisibilidad') },
      { id: 'u2-4', name: 'Porcentajes al instante', nodes: t('pct-base', 'pct-conmuta', 'descuentos') },
      { id: 'u2-5', name: 'Soroban: amigos del 5', nodes: t('soro-5s', 'soro-5r') },
    ],
    exam: { cats: ['suma', 'resta', 'multiplicacion', 'division', 'porcentaje'], lvls: [3, 5], n: 20, acc: 0.85, ratio: 1.6 },
  },
  {
    n: 3, name: 'Calculista', motto: 'Elegir el método más corto para cada operación.',
    units: [
      { id: 'u3-1', name: 'Productos de dos cifras', nodes: t('compensacion-mul', 'descomp-factores', 'cuad-5', 'dos-cifras') },
      { id: 'u3-2', name: 'Factores y residuos', nodes: t('div-factores', 'residuos', 'simplificar') },
      { id: 'u3-3', name: 'Cualquier porcentaje', nodes: t('pct-noconv', 'pct-cambio', 'impuestos', 'regla-3') },
      { id: 'u3-4', name: 'Fracciones y decimales', nodes: t('fracciones', 'decimales', 'div-decimal') },
      { id: 'u3-5', name: 'Soroban: amigos del 10', nodes: t('soro-10s', 'soro-10r') },
      { id: 'u3-6', name: 'Interés y comisiones', nodes: t('interes-simple', 'comisiones') },
    ],
    exam: { cats: ['multiplicacion', 'division', 'porcentaje', 'fraccion', 'decimal', 'suma', 'resta'], lvls: [5, 6], n: 24, acc: 0.85, ratio: 1.5 },
  },
  {
    n: 4, name: 'Estratega matemático', motto: 'Combinar técnicas y anticipar el resultado.',
    units: [
      { id: 'u4-1', name: 'Productos con estructura', nodes: t('dif-cuadrados', 'base-100') },
      { id: 'u4-2', name: 'Cuadrados y raíces', nodes: t('cuadrados', 'potencias', 'raices-exactas', 'pot-cerca-10') },
      { id: 'u4-3', name: 'Porcentajes en cadena', nodes: t('pct-variacion', 'pct-sucesivos', 'proporciones') },
      { id: 'u4-4', name: 'Orden y estimación', nodes: t('jerarquia', 'estimacion') },
      { id: 'u4-5', name: 'Dinero que trabaja', nodes: t('rendimientos', 'tasas', 'regla-72') },
      { id: 'u4-6', name: 'Soroban: fluidez', nodes: t('soro-comb', 'soro-multi') },
    ],
    exam: { cats: ['multiplicacion', 'porcentaje', 'potencia', 'raiz', 'combinada', 'finanzas', 'division'], lvls: [6, 7], n: 24, acc: 0.85, ratio: 1.4 },
  },
  {
    n: 5, name: 'Experto mental', motto: 'Operaciones largas con la mente en calma.',
    units: [
      { id: 'u5-1', name: 'Tres cifras y cubos', nodes: t('tres-cifras', 'cubos') },
      { id: 'u5-2', name: 'Raíces a ojo', nodes: t('raices-est', 'raices-cubicas') },
      { id: 'u5-3', name: 'El tiempo del dinero', nodes: t('conversion-tasas', 'interes-compuesto', 'valor-presente', 'comparar') },
      { id: 'u5-4', name: 'Todo junto', nodes: t('combinadas') },
      { id: 'u5-5', name: 'Soroban: multiplicar y dividir', nodes: t('soro-mul', 'soro-div') },
    ],
    exam: { cats: ['multiplicacion', 'division', 'porcentaje', 'potencia', 'raiz', 'combinada', 'finanzas', 'fraccion'], lvls: [7, 8], n: 28, acc: 0.85, ratio: 1.3 },
  },
  {
    n: 6, name: 'Maestro del cálculo', motto: 'Sostener la excelencia en las operaciones más exigentes.',
    units: [
      { id: 'u6-1', name: 'Maestría aritmética', nodes: [p('m-suma', 'Sumas de alto nivel', 'suma', 9), p('m-resta', 'Restas de alto nivel', 'resta', 9), p('m-mul', 'Productos de tres cifras', 'multiplicacion', 9), p('m-div', 'Divisiones exigentes', 'division', 9)] },
      { id: 'u6-2', name: 'Maestría en razones', nodes: [p('m-pct', 'Porcentajes de tres cifras', 'porcentaje', 9), p('m-frac', 'Cadenas de fracciones', 'fraccion', 9), p('m-dec', 'Productos decimales', 'decimal', 9)] },
      { id: 'u6-3', name: 'Maestría avanzada', nodes: [p('m-pot', 'Potencias de tres cifras', 'potencia', 9), p('m-raiz', 'Raíces mayores', 'raiz', 9), p('m-comb', 'Combinadas maestras', 'combinada', 9), p('m-fin', 'Finanzas maestras', 'finanzas', 9)] },
    ],
    exam: { cats: ['suma', 'resta', 'multiplicacion', 'division', 'porcentaje', 'potencia', 'raiz', 'combinada', 'finanzas'], lvls: [8, 10], n: 30, acc: 0.9, ratio: 1.2 },
  },
];

export const UNITS: (Unit & { rank: number })[] = RANKS.flatMap((r) => r.units.map((u) => ({ ...u, rank: r.n })));
export const UNIT_BY_ID = Object.fromEntries(UNITS.map((u) => [u.id, u])) as Record<string, Unit & { rank: number }>;
/** Categoría del mapa donde vive cada técnica (1–6). */
export const TECH_RANK: Record<string, number> = Object.fromEntries(UNITS.flatMap((u) => u.nodes.map((n) => [n.id, u.rank])));
export const RETO_BY_ID = Object.fromEntries(UNITS.flatMap((u) => u.nodes.filter((n) => n.k === 'reto').map((n) => [n.id, n]))) as Record<string, Extract<PathNode, { k: 'reto' }>>;
