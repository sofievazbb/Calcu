/**
 * Números racionales exactos sobre BigInt.
 * Toda la matemática de Numa pasa por aquí: 0.1 + 0.2 es exactamente 0.3 y 1/3 × 3 es exactamente 1.
 */
const abs = (x: bigint) => (x < 0n ? -x : x);
export function gcdBig(a: bigint, b: bigint): bigint {
  a = abs(a);
  b = abs(b);
  while (b) [a, b] = [b, a % b];
  return a;
}

export type Qish = Q | number | bigint | string;

export class Q {
  readonly n: bigint;
  readonly d: bigint;

  constructor(n: bigint, d: bigint = 1n) {
    if (d === 0n) throw new RangeError('División entre cero');
    if (d < 0n) {
      n = -n;
      d = -d;
    }
    const g = gcdBig(n, d) || 1n;
    this.n = n / g;
    this.d = d / g;
  }

  static of(x: Qish): Q {
    if (x instanceof Q) return x;
    if (typeof x === 'bigint') return new Q(x);
    if (typeof x === 'number') {
      if (!Number.isFinite(x)) throw new RangeError('Número no finito');
      const s = String(x);
      if (/e/i.test(s)) throw new RangeError('Notación exponencial no admitida: ' + s);
      return Q.of(s);
    }
    const s = x.trim().replace(/−/g, '-');
    let m = /^(-?\d+)\/(\d+)$/.exec(s);
    if (m) return new Q(BigInt(m[1]), BigInt(m[2]));
    m = /^(-?)(\d*)\.?(\d*)$/.exec(s);
    if (!m || (!m[2] && !m[3])) throw new SyntaxError('Número inválido: ' + x);
    const v = new Q(BigInt((m[2] || '0') + m[3]), 10n ** BigInt(m[3].length));
    return m[1] ? v.neg() : v;
  }

  add(o: Qish) {
    const b = Q.of(o);
    return new Q(this.n * b.d + b.n * this.d, this.d * b.d);
  }
  sub(o: Qish) {
    return this.add(Q.of(o).neg());
  }
  mul(o: Qish) {
    const b = Q.of(o);
    return new Q(this.n * b.n, this.d * b.d);
  }
  div(o: Qish) {
    const b = Q.of(o);
    return new Q(this.n * b.d, this.d * b.n);
  }
  neg() {
    return new Q(-this.n, this.d);
  }
  abs() {
    return this.n < 0n ? this.neg() : this;
  }
  pow(e: number): Q {
    if (!Number.isInteger(e)) throw new RangeError('Exponente no entero');
    if (e < 0) return new Q(1n).div(this.pow(-e));
    return new Q(this.n ** BigInt(e), this.d ** BigInt(e));
  }
  /** Raíz exacta de orden k, o null si no es racional. */
  root(k: 2 | 3): Q | null {
    const a = iroot(this.n, k);
    const b = iroot(this.d, k);
    return a === null || b === null ? null : new Q(a, b);
  }
  cmp(o: Qish): number {
    const b = Q.of(o);
    const l = this.n * b.d;
    const r = b.n * this.d;
    return l < r ? -1 : l > r ? 1 : 0;
  }
  eq(o: Qish) {
    return this.cmp(o) === 0;
  }
  isInt() {
    return this.d === 1n;
  }
  /** Redondeo a `dec` decimales, mitades alejándose de cero. */
  round(dec = 0): Q {
    const p = 10n ** BigInt(dec);
    const num = abs(this.n) * p;
    const r = (num * 2n + this.d) / (2n * this.d);
    return new Q(this.n < 0n ? -r : r, p);
  }
  floor(): bigint {
    const q = this.n / this.d;
    return this.n < 0n && q * this.d !== this.n ? q - 1n : q;
  }
  toNumber(): number {
    const whole = this.n / this.d;
    return Number(whole) + Number(this.n - whole * this.d) / Number(this.d);
  }
  toString() {
    return this.d === 1n ? String(this.n) : `${this.n}/${this.d}`;
  }
  /** Decimales exactos necesarios para escribirlo, o null si es periódico. */
  decimals(): number | null {
    let d = this.d;
    let two = 0;
    let five = 0;
    while (d % 2n === 0n) (d /= 2n), two++;
    while (d % 5n === 0n) (d /= 5n), five++;
    return d === 1n ? Math.max(two, five) : null;
  }
}

function iroot(x: bigint, k: 2 | 3): bigint | null {
  if (x < 0n) {
    if (k === 2) return null;
    const r = iroot(-x, 3);
    return r === null ? null : -r;
  }
  let r = BigInt(Math.round(k === 2 ? Math.sqrt(Number(x)) : Math.cbrt(Number(x))));
  const K = BigInt(k);
  while (r ** K > x) r--;
  while ((r + 1n) ** K <= x) r++;
  return r ** K === x ? r : null;
}

export const q = Q.of;
export function gcd(a: number, b: number): number {
  a = Math.abs(a);
  b = Math.abs(b);
  while (b) [a, b] = [b, a % b];
  return a;
}
export const lcm = (a: number, b: number) => (a / gcd(a, b)) * b;

/** Agrupa miles con coma, como se escribe en México: 1234567.8 → 1,234,567.8 */
export function group(intDigits: string): string {
  return intDigits.replace(/\B(?=(\d{3})+(?!\d))/g, ',');
}

/** Formato legible: entero o decimal exacto cuando termina; fracción cuando es periódico. */
export function fmt(x: Qish, opts: { dec?: number; frac?: boolean } = {}): string {
  let v = Q.of(x);
  if (opts.dec !== undefined) v = v.round(opts.dec);
  const sign = v.n < 0n ? '−' : '';
  const a = v.abs();
  const places = a.decimals();
  if (opts.frac && !a.isInt()) return `${sign}${a.n}/${a.d}`;
  if (places === null || places > 8) return `${sign}${group(String(a.n))}/${group(String(a.d))}`;
  const scaled = String(a.mul(10n ** BigInt(places)).n).padStart(places + 1, '0');
  const int = scaled.slice(0, scaled.length - places);
  const decs = scaled.slice(scaled.length - places);
  return sign + group(int) + (places ? '.' + decs : '');
}

/** Pesos mexicanos: $1,250 o $1,250.50 */
export function mxn(x: Qish): string {
  const v = Q.of(x).round(2);
  const s = fmt(v.abs(), {});
  const [i, d] = s.split('.');
  return (v.n < 0n ? '−$' : '$') + i + (d ? '.' + d.padEnd(2, '0') : '');
}
