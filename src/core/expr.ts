import { Q } from './rational';

/**
 * Analizador de expresiones como se escriben en la app: 98 × 97, 15% de 240, 3² + √81, 3/4 ÷ 1/2.
 * «3/4» sin espacios es un literal de fracción; «÷» es la operación de dividir.
 */
export type Node =
  | { t: 'num'; v: Q; raw: string }
  | { t: 'bin'; op: '+' | '-' | '*' | '/'; a: Node; b: Node }
  | { t: 'neg'; a: Node }
  | { t: 'pct'; a: Node }
  | { t: 'pow'; a: Node; e: number }
  | { t: 'root'; k: 2 | 3; a: Node };

const SUP = '⁰¹²³⁴⁵⁶⁷⁸⁹';
export const sup = (n: number) => [...String(n)].map((c) => SUP[+c]).join('');

type Tok = { k: 'num'; v: Q; raw: string } | { k: 'op'; v: string } | { k: 'sup'; v: number };

function tokenize(src: string): Tok[] {
  const out: Tok[] = [];
  const s = src.replace(/\$/g, '').replace(/\s+/g, ' ');
  let i = 0;
  while (i < s.length) {
    const c = s[i];
    if (c === ' ') {
      i++;
      continue;
    }
    const rest = s.slice(i);
    let m = /^(\d+)\/(\d+)/.exec(rest);
    if (m) {
      out.push({ k: 'num', v: new Q(BigInt(m[1]), BigInt(m[2])), raw: m[0] });
      i += m[0].length;
      continue;
    }
    m = /^(\d{1,3}(,\d{3})+|\d+)(\.\d+)?|^\.\d+/.exec(rest);
    if (m) {
      out.push({ k: 'num', v: Q.of(m[0].replace(/,/g, '')), raw: m[0] });
      i += m[0].length;
      continue;
    }
    if (SUP.includes(c)) {
      let e = '';
      while (i < s.length && SUP.includes(s[i])) e += SUP.indexOf(s[i++]);
      out.push({ k: 'sup', v: +e });
      continue;
    }
    if (/^de\b/.test(rest)) {
      out.push({ k: 'op', v: '*' });
      i += 2;
      continue;
    }
    const map: Record<string, string> = { '×': '*', '*': '*', '·': '*', '÷': '/', '−': '-', '-': '-', '+': '+', '(': '(', ')': ')', '%': '%', '√': '√', '∛': '∛' };
    if (!(c in map)) throw new SyntaxError(`Símbolo inesperado «${c}» en ${src}`);
    out.push({ k: 'op', v: map[c] });
    i++;
  }
  return out;
}

export function parse(src: string): Node {
  const toks = tokenize(src);
  let p = 0;
  const isOp = (v: string) => {
    const t = toks[p];
    return !!t && t.k === 'op' && t.v === v;
  };
  const expr = (): Node => {
    let a = term();
    while (isOp('+') || isOp('-')) {
      const op = (toks[p++] as { v: '+' | '-' }).v;
      a = { t: 'bin', op, a, b: term() };
    }
    return a;
  };
  const term = (): Node => {
    let a = unary();
    while (isOp('*') || isOp('/')) {
      const op = (toks[p++] as { v: '*' | '/' }).v;
      a = { t: 'bin', op, a, b: unary() };
    }
    return a;
  };
  const unary = (): Node => {
    if (isOp('-')) {
      p++;
      return { t: 'neg', a: unary() };
    }
    if (isOp('√') || isOp('∛')) {
      const k = (toks[p++] as { v: string }).v === '√' ? 2 : 3;
      return { t: 'root', k, a: unary() };
    }
    return postfix();
  };
  const postfix = (): Node => {
    let a = atom();
    for (;;) {
      const t = toks[p];
      if (t?.k === 'sup') {
        p++;
        a = { t: 'pow', a, e: t.v };
      } else if (isOp('%')) {
        p++;
        a = { t: 'pct', a };
      } else return a;
    }
  };
  const atom = (): Node => {
    const t = toks[p++];
    if (!t) throw new SyntaxError('Expresión incompleta: ' + src);
    if (t.k === 'num') return { t: 'num', v: t.v, raw: t.raw };
    if (t.k === 'op' && t.v === '(') {
      const e = expr();
      if (!isOp(')')) throw new SyntaxError('Falta cerrar paréntesis: ' + src);
      p++;
      return e;
    }
    throw new SyntaxError('Expresión inválida: ' + src);
  };
  const r = expr();
  if (p !== toks.length) throw new SyntaxError('Sobran símbolos en: ' + src);
  return r;
}

export function evalNode(n: Node): Q {
  switch (n.t) {
    case 'num':
      return n.v;
    case 'neg':
      return evalNode(n.a).neg();
    case 'pct':
      return evalNode(n.a).div(100);
    case 'pow':
      return evalNode(n.a).pow(n.e);
    case 'root': {
      const r = evalNode(n.a).root(n.k);
      if (!r) throw new RangeError('Raíz no exacta');
      return r;
    }
    case 'bin': {
      const a = evalNode(n.a);
      const b = evalNode(n.b);
      return n.op === '+' ? a.add(b) : n.op === '-' ? a.sub(b) : n.op === '*' ? a.mul(b) : a.div(b);
    }
  }
}

export const evalExpr = (src: string): Q => evalNode(parse(src));

/** Valor numérico aproximado (sólo para raíces inexactas y estimaciones). */
export function approx(n: Node): number {
  switch (n.t) {
    case 'num':
      return n.v.toNumber();
    case 'neg':
      return -approx(n.a);
    case 'pct':
      return approx(n.a) / 100;
    case 'pow':
      return approx(n.a) ** n.e;
    case 'root':
      return n.k === 2 ? Math.sqrt(approx(n.a)) : Math.cbrt(approx(n.a));
    case 'bin': {
      const a = approx(n.a);
      const b = approx(n.b);
      return n.op === '+' ? a + b : n.op === '-' ? a - b : n.op === '*' ? a * b : a / b;
    }
  }
}
