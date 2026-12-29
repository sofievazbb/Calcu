/** Generador pseudoaleatorio con semilla (mulberry32): mismas semillas, mismos retos. */
export class Rng {
  private s: number;
  constructor(seed: number | string = Math.floor(Math.random() * 2 ** 32)) {
    this.s = typeof seed === 'string' ? hash(seed) : seed >>> 0;
  }
  next(): number {
    this.s = (this.s + 0x6d2b79f5) >>> 0;
    let t = this.s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }
  /** Entero uniforme en [a, b]. */
  int(a: number, b: number): number {
    return a + Math.floor(this.next() * (b - a + 1));
  }
  pick<T>(xs: readonly T[]): T {
    return xs[Math.floor(this.next() * xs.length)];
  }
  bool(p = 0.5): boolean {
    return this.next() < p;
  }
  shuffle<T>(xs: readonly T[]): T[] {
    const a = [...xs];
    for (let i = a.length - 1; i > 0; i--) {
      const j = this.int(0, i);
      [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
  }
  sample<T>(xs: readonly T[], n: number): T[] {
    return this.shuffle(xs).slice(0, n);
  }
  weighted<T>(xs: readonly T[], w: (x: T) => number): T {
    const total = xs.reduce((a, x) => a + Math.max(0, w(x)), 0);
    if (total <= 0) return this.pick(xs);
    let r = this.next() * total;
    for (const x of xs) {
      r -= Math.max(0, w(x));
      if (r < 0) return x;
    }
    return xs[xs.length - 1];
  }
  /** Normal estándar (Box-Muller). */
  normal(): number {
    const u = 1 - this.next();
    return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * this.next());
  }
  /** Entero en [a, b] que cumple la condición. */
  where(a: number, b: number, ok: (x: number) => boolean): number {
    for (let i = 0; i < 400; i++) {
      const x = this.int(a, b);
      if (ok(x)) return x;
    }
    for (let x = a; x <= b; x++) if (ok(x)) return x;
    throw new RangeError(`Sin candidatos en [${a}, ${b}]`);
  }
}

export function hash(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return h >>> 0;
}
