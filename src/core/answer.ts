import { Q, fmt, gcdBig, mxn } from './rational';
import type { Answer, Exercise } from './types';

/** Interpreta lo tecleado: «1,250.5», «3/4», «1 1/2», «−12», «0,5». Devuelve null si no es un número. */
export function parseAnswer(raw: string): { v: Q; reduced: boolean } | null {
  let s = raw.trim().replace(/[−–]/g, '-').replace(/[$%]/g, '').replace(/\s+/g, ' ');
  if (!s) return null;
  const neg = /^-\s*/.test(s);
  s = s.replace(/^-\s*/, '');
  let m = /^(\d+) (\d+)\/(\d+)$/.exec(s);
  try {
    if (m) {
      const [w, n, d] = [BigInt(m[1]), BigInt(m[2]), BigInt(m[3])];
      const v = new Q(w * d + n, d);
      return { v: neg ? v.neg() : v, reduced: gcdBig(n, d) === 1n };
    }
    m = /^(\d+)\/(\d+)$/.exec(s);
    if (m) {
      const [n, d] = [BigInt(m[1]), BigInt(m[2])];
      const v = new Q(n, d);
      return { v: neg ? v.neg() : v, reduced: gcdBig(n, d) === 1n && !(d === 1n) };
    }
    if (/^\d{1,3}(,\d{3})+(\.\d*)?$/.test(s)) s = s.replace(/,/g, '');
    else if (/^\d*,\d+$/.test(s)) s = s.replace(',', '.');
    if (!/^(\d+\.?\d*|\.\d+)$/.test(s)) return null;
    const v = Q.of(s);
    return { v: neg ? v.neg() : v, reduced: true };
  } catch {
    return null;
  }
}

export interface Verdict {
  ok: boolean;
  /** Explicación breve cuando el valor es correcto pero la forma no, o cuando es aproximado. */
  note?: string;
}

export function check(ans: Answer, given: string): Verdict {
  switch (ans.k) {
    case 'choice':
      return { ok: given === String(ans.i) };
    case 'seq':
      return { ok: given.replace(/\D/g, '') === ans.v.replace(/\D/g, '') };
    case 'qr': {
      const m = /^\s*(\d+)\s*[rR ]\s*(\d+)\s*$/.exec(given);
      return { ok: !!m && BigInt(m[1]) === BigInt(ans.q) && BigInt(m[2]) === BigInt(ans.r) };
    }
    case 'num': {
      const p = parseAnswer(given);
      if (!p) return { ok: false };
      const v = Q.of(ans.v);
      if (p.v.eq(v)) return { ok: true };
      if (ans.dec !== undefined) {
        // Se acepta redondear o truncar a los decimales pedidos.
        const unit = new Q(1n, 10n ** BigInt(ans.dec));
        if (p.v.sub(v).abs().cmp(unit) < 0) return { ok: true, note: `Valor más exacto: ${fmt(v, { dec: ans.dec + 2 })}` };
      }
      return { ok: false };
    }
    case 'frac': {
      const p = parseAnswer(given);
      if (!p || !p.v.eq(ans.v)) return { ok: false };
      if (!p.reduced) return { ok: false, note: 'El valor es equivalente, pero falta simplificar.' };
      return { ok: true };
    }
    case 'approx': {
      const p = parseAnswer(given);
      if (!p) return { ok: false };
      const v = Q.of(ans.v);
      const lim = v.abs().mul(Q.of(ans.tol));
      const diff = p.v.sub(v).abs();
      if (diff.cmp(lim) > 0) return { ok: false };
      const err = v.n === 0n ? 0 : (diff.toNumber() / Math.abs(v.toNumber())) * 100;
      return { ok: true, note: err < 0.005 ? 'Exacto.' : `Te desviaste ${err.toFixed(1)}%.` };
    }
  }
}

export function answerText(e: Pick<Exercise, 'ans' | 'unit'>): string {
  const a = e.ans;
  const pre = e.unit === '$' ? '$' : '';
  const post = e.unit === '%' ? '%' : '';
  switch (a.k) {
    case 'choice':
      return a.options[a.i];
    case 'seq':
      return a.v;
    case 'qr':
      return `${fmt(a.q)} r ${a.r}`;
    case 'frac':
      return fmt(a.v, { frac: true });
    case 'approx':
      return `≈ ${pre}${fmt(a.v, { dec: Math.abs(Q.of(a.v).toNumber()) < 100 ? 2 : 0 })}${post}`;
    case 'num':
      if (e.unit === '$') return mxn(a.v);
      return fmt(a.v, a.dec !== undefined ? { dec: a.dec } : {}) + post;
  }
}

/** Texto de lo que respondió la persona, para reportes. */
export function givenText(ans: Answer, given: string): string {
  if (!given) return 'sin respuesta';
  if (ans.k === 'choice') return ans.options[+given] ?? given;
  if (ans.k === 'qr') return given.replace(/\s*[rR ]\s*/, ' r ');
  return given.replace(/-/g, '−');
}

export type ErrorKind = 'decimal' | 'acarreo' | 'unidad' | 'transposicion' | 'signo' | 'forma' | 'omision' | 'otro';
export const ERROR_NAME: Record<ErrorKind, string> = {
  decimal: 'Orden de magnitud o punto decimal',
  acarreo: 'Acarreo o decena perdida',
  unidad: 'Desliz de una o dos unidades',
  transposicion: 'Cifras intercambiadas',
  signo: 'Signo',
  forma: 'Falta simplificar',
  omision: 'Sin responder',
  otro: 'Resultado lejano: revisar el método',
};

/** Clasifica un error real comparando lo tecleado con el resultado. */
export function classifyError(ans: Answer, given: string): ErrorKind {
  if (!given.trim()) return 'omision';
  if (ans.k === 'choice') return 'otro';
  if (ans.k === 'seq') {
    const a = [...given.replace(/\D/g, '')].sort().join('');
    return a === [...ans.v.replace(/\D/g, '')].sort().join('') ? 'transposicion' : 'otro';
  }
  if (ans.k === 'qr') return 'otro';
  const p = parseAnswer(given);
  if (!p) return 'otro';
  const v = Q.of(ans.v);
  if (ans.k === 'frac' && p.v.eq(v)) return 'forma';
  if (v.n !== 0n && p.v.eq(v.neg())) return 'signo';
  if (v.n !== 0n && p.v.n !== 0n) {
    const ratio = p.v.div(v).abs();
    if (/^10+$/.test(String(ratio.n)) && ratio.d === 1n) return 'decimal';
    if (/^10+$/.test(String(ratio.d)) && ratio.n === 1n) return 'decimal';
  }
  const diff = p.v.sub(v).abs();
  if (diff.isInt() && /^10+$/.test(String(diff.n))) return 'acarreo';
  const digits = (x: Q) => [...fmt(x.abs()).replace(/\D/g, '')].sort().join('');
  if (digits(p.v) === digits(v)) return 'transposicion';
  if (diff.cmp(2) <= 0) return 'unidad';
  return 'otro';
}
