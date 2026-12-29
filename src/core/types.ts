export const CATS = [
  'suma', 'resta', 'multiplicacion', 'division', 'porcentaje', 'fraccion', 'decimal',
  'potencia', 'raiz', 'memoria', 'estimacion', 'combinada', 'finanzas', 'soroban',
] as const;
export type Category = (typeof CATS)[number];

export const CAT_NAME: Record<Category, string> = {
  suma: 'Sumas', resta: 'Restas', multiplicacion: 'Multiplicaciones', division: 'Divisiones',
  porcentaje: 'Porcentajes', fraccion: 'Fracciones', decimal: 'Decimales', potencia: 'Potencias',
  raiz: 'Raíces', memoria: 'Memoria numérica', estimacion: 'Estimación', combinada: 'Operaciones combinadas',
  finanzas: 'Cálculo financiero', soroban: 'Soroban',
};
/** Categorías que evalúa el diagnóstico (las 12 pedidas). */
export const DIAG_CATS: Category[] = [
  'suma', 'resta', 'multiplicacion', 'division', 'porcentaje', 'fraccion',
  'decimal', 'potencia', 'raiz', 'memoria', 'estimacion', 'combinada',
];
/** Categorías con respuesta numérica exacta, aptas para duelos y contrarreloj. */
export const CORE_CATS: Category[] = [
  'suma', 'resta', 'multiplicacion', 'division', 'porcentaje', 'fraccion', 'decimal', 'potencia', 'raiz', 'combinada',
];

export type Answer =
  | { k: 'num'; v: string; dec?: number }
  | { k: 'frac'; v: string }
  | { k: 'approx'; v: string; tol: number }
  | { k: 'qr'; q: string; r: string }
  | { k: 'choice'; options: string[]; i: number }
  | { k: 'seq'; v: string };

/** Un paso del método mental. `q` es una expresión evaluable y `a` su resultado exacto. */
export interface Step {
  t: string;
  q?: string;
  a?: string;
  ap?: boolean;
}

export interface Flash {
  frames: string[];
  ms: number;
  gap: number;
}

export interface Exercise {
  key: string;
  cat: Category;
  tech: string;
  lvl: number;
  /** Expresión evaluable. Es también el enunciado cuando no hay `text`. */
  expr: string;
  text?: string;
  ask?: string;
  ans: Answer;
  steps: Step[];
  /** Tiempo objetivo para una persona que domina la técnica. */
  ms: number;
  unit?: '%' | '$' | '';
  flash?: Flash;
  soro?: { value: number; rods: number };
}

export type Mode =
  | 'libre' | 'leccion' | 'contrarreloj' | 'precision' | 'supervivencia' | 'duelo' | 'mixto'
  | 'reto' | 'soroban' | 'financiero' | 'memoria' | 'examen' | 'diagnostico' | 'dominio' | 'unidad' | 'repaso';

export const MODE_NAME: Record<Mode, string> = {
  libre: 'Entrenamiento libre', leccion: 'Lección guiada', contrarreloj: 'Contrarreloj', precision: 'Modo precisión',
  supervivencia: 'Supervivencia', duelo: 'Duelo', mixto: 'Entrenamiento mixto', reto: 'Reto', soroban: 'Soroban mental',
  financiero: 'Modo financiero', memoria: 'Memoria numérica', examen: 'Examen', diagnostico: 'Diagnóstico',
  dominio: 'Prueba de dominio', unidad: 'Evaluación de unidad', repaso: 'Repaso espaciado',
};
