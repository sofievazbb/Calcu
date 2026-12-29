import { Rng } from './rng';
import { mxn, Q, fmt } from './rational';
import { S, SA, build, f, pctSteps, val } from './ops';
import type { Exercise, Step } from './types';

type G = (r: Rng, st: number) => Exercise;
const fin = (tech: string, lvl: number, text: string, expr: string, steps: Step[], unit: '$' | '%' | '' = '$', dec?: number): Exercise =>
  build({ cat: 'finanzas', tech, lvl, text, expr, steps, unit, dec });
const L = (st: number, a: number, b: number, c: number) => [a, b, c][st - 1];
const per = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

export const FIN: Record<string, G> = {
  'interes-simple': (r, st) => {
    const c = r.int(2, L(st, 9, 20, 48)) * L(st, 1000, 1000, 500);
    const t = r.pick(st > 1 ? [4, 6, 8, 9, 12, 15] : [5, 10, 20]);
    const y = st === 3 ? 0 : r.int(2, st === 1 ? 3 : 5);
    if (st < 3) {
      const one = val(`${c} × ${t}%`);
      return fin('interes-simple', L(st, 3, 5, 6), `Inviertes ${mxn(c)} al ${t}% anual de interés simple durante ${y} años. ¿Cuánto interés ganas?`, `${f(c)} × ${t}% × ${y}`, [
        ...pctSteps(t, c),
        S(`El interés simple se repite cada año: ${y} años`, `${f(one)} × ${y}`),
      ]);
    }
    const m = r.pick([3, 4, 6]);
    // A 4 meses (1/3 de año) el capital es múltiplo de 1,500 para que el interés sea exacto en centavos.
    const k = m === 4 ? Math.ceil(c / 1500) * 1500 : c;
    const yearly = val(`${k} × ${t}%`);
    return fin('interes-simple', 6, `Pides ${mxn(k)} al ${t}% anual de interés simple y pagas a los ${m} meses. ¿Cuánto interés debes?`, `${f(k)} × ${t}% × ${m}/12`, [
      ...pctSteps(t, k),
      S(`${m} meses son 1/${12 / m} de año`, `${f(yearly)} ÷ ${12 / m}`),
    ]);
  },
  'interes-compuesto': (r, st) => {
    const c = r.int(1, L(st, 9, 9, 6)) * L(st, 1000, 10000, 10000);
    const t = r.pick([[10, 20], [5, 10, 20, 30], [4, 6, 8, 12]][st - 1]);
    if (st === 3 && r.bool()) {
      return fin('interes-compuesto', 8, `Un fondo rinde ${t}% anual compuesto. ¿Qué rendimiento total acumula en 2 años?`, `((1 + ${t}%)² − 1) × 100`, [
        S('Dos años sin capitalizar', `2 × ${t}`),
        S('Interés sobre interés: el cuadrado de la tasa entre 100', `${t}² ÷ 100`),
        S('Suma ambos', `${2 * t} + ${f(val(`${t}² ÷ 100`))}`),
      ], '%');
    }
    const i1 = val(`${c} × ${t}%`);
    const m1 = i1.add(c);
    const i2 = m1.mul(t).div(100);
    return fin('interes-compuesto', L(st, 5, 6, 8), `Inviertes ${mxn(c)} al ${t}% anual, capitalizable cada año. ¿Cuánto tienes después de 2 años?`, `${f(c)} × (1 + ${t}%)²`, [
      S(`Interés del primer año: ${t}%`, `${t}% de ${f(c)}`),
      S('Capital al terminar el primer año', `${f(c)} + ${f(i1)}`),
      S('Interés del segundo año, ya sobre el nuevo capital', `${t}% de ${f(m1)}`),
      S('Monto final', `${f(m1)} + ${f(i2)}`),
    ], '$', 2);
  },
  rendimientos: (r, st) => {
    const base = r.pick([[100, 200, 500, 1000], [40, 80, 250, 400, 600, 1200], [120, 160, 240, 320, 750, 1500]][st - 1]);
    const p = r.pick([[10, 20, 30, 50], [5, 15, 25, 35, 45], [7.5, 12.5, 17.5, 22.5]][st - 1]);
    const gain = val(`${base} × ${p}%`);
    if (st === 3) {
      const dv = val(`${base} × ${r.pick([2.5, 5])}%`);
      const end = gain.add(base);
      const tot = gain.add(dv);
      return fin('rendimientos', 7, `Compraste una acción en ${mxn(base)}, recibiste ${mxn(dv)} de dividendo y la vendiste en ${mxn(end)}. ¿Cuál fue tu rendimiento total?`, `(${f(end)} − ${f(base)} + ${f(dv)}) ÷ ${f(base)} × 100`, [
        S('Ganancia de precio', `${f(end)} − ${f(base)}`),
        S('Suma el dividendo', `${f(gain)} + ${f(dv)}`),
        S('Compárala con lo que invertiste', `${f(tot)} ÷ ${f(base)}`),
        S('En porcentaje', `${f(tot.div(base))} × 100`),
      ], '%');
    }
    const sign = r.bool(0.75) ? 1 : -1;
    const end = sign > 0 ? gain.add(base) : new Q(BigInt(base)).sub(gain);
    return fin('rendimientos', L(st, 4, 5, 7), `Compras una acción en ${mxn(base)} y la vendes en ${mxn(end)}. ¿Cuál es tu rendimiento? (usa − si perdiste)`, `(${f(end)} − ${f(base)}) ÷ ${f(base)} × 100`, [
      S(sign > 0 ? 'Ganancia' : 'Pérdida', `${f(end)} − ${f(base)}`),
      S('1% de la inversión', `${f(base)} ÷ 100`),
      S('¿Cuántos 1% caben en el cambio?', `${sign < 0 ? '−' : ''}${f(gain)} ÷ ${f(val(`${base} ÷ 100`))}`),
    ], '%');
  },
  tasas: (r, st) => {
    const c = r.pick([[1000, 2000, 5000, 10000], [2500, 4000, 6000, 8000], [12000, 15000, 24000, 36000]][st - 1]);
    const t = r.pick([[5, 10, 20], [6, 8, 12, 15], [7, 9, 11, 14]][st - 1]);
    const y = L(st, 1, 1, r.pick([2, 3]));
    const i = val(`${c} × ${t}% × ${y}`);
    const steps = y > 1 ? [S('Interés de un solo año', `${f(i)} ÷ ${y}`)] : [];
    steps.push(S('1% del capital', `${f(c)} ÷ 100`), S('¿Cuántos 1% caben?', `${f(i.div(y))} ÷ ${f(c / 100)}`));
    return fin('tasas', L(st, 4, 6, 7), `Un préstamo de ${mxn(c)} generó ${mxn(i)} de interés simple en ${per(y, 'año', 'años')}. ¿Cuál fue la tasa anual?`, y > 1 ? `${f(i)} ÷ ${y} ÷ ${f(c)} × 100` : `${f(i)} ÷ ${f(c)} × 100`, steps, '%');
  },
  'regla-72': (r, st) => {
    const t = r.pick([[6, 8, 9, 12], [3, 4, 18, 24], [5, 7, 10, 16]][st - 1]);
    const truth = Math.log(2) / Math.log(1 + t / 100);
    const est = Math.round((72 / t) * 10) / 10;
    return build({
      cat: 'finanzas', tech: 'regla-72', lvl: L(st, 4, 5, 6), expr: `72 ÷ ${t}`, unit: '',
      text: `Tu inversión rinde ${t}% anual compuesto. ¿En cuántos años se duplica, aproximadamente?`,
      ask: 'Años (margen ±10%)',
      ans: { k: 'approx', v: truth.toFixed(3), tol: 0.1 },
      steps: [72 % t === 0 ? S('Divide 72 entre la tasa', `72 ÷ ${t}`) : SA('Divide 72 entre la tasa', `72 ÷ ${t}`, String(est)), { t: `Con logaritmos serían ${truth.toFixed(2)} años: la regla del 72 queda muy cerca.` }],
    });
  },
  'conversion-tasas': (r, st) => {
    const P = [['mensual', 12], ['trimestral', 4], ['semestral', 2], ['bimestral', 6]] as const;
    if (st === 1 || (st === 2 && r.bool())) {
      const [nm, m] = r.pick(P);
      const per1 = r.pick([1, 1.5, 2, 2.5, 3, 4, 5]);
      const nom = val(`${per1} × ${m}`);
      return r.bool()
        ? fin('conversion-tasas', L(st, 3, 4, 5), `Una tasa nominal de ${f(nom)}% anual, ¿a qué tasa ${nm} equivale?`, `${f(nom)} ÷ ${m}`, [S(`Un año tiene ${m} periodos (${nm}): divide`, `${f(nom)} ÷ ${m}`)], '%')
        : fin('conversion-tasas', L(st, 3, 4, 5), `Te cobran ${per1}% ${nm}. ¿Cuál es la tasa nominal anual?`, `${per1} × ${m}`, [S(`Un año tiene ${m} periodos (${nm}): multiplica`, `${per1} × ${m}`)], '%');
    }
    const s = r.pick(st === 2 ? [5, 10, 20] : [3, 4, 6, 8, 12]);
    return fin('conversion-tasas', L(st, 5, 6, 8), `Una tasa nominal de ${2 * s}% anual capitalizable cada semestre, ¿qué tasa efectiva anual da?`, `((1 + ${s}%)² − 1) × 100`, [
      S('Tasa de cada semestre', `${2 * s} ÷ 2`),
      S('Dos semestres sin capitalizar', `2 × ${s}`),
      S('Interés sobre interés', `${s}² ÷ 100`),
      S('Tasa efectiva', `${2 * s} + ${f(val(`${s}² ÷ 100`))}`),
    ], '%');
  },
  'valor-presente': (r, st) => {
    const t = r.pick([[10, 25], [5, 10, 20], [5, 10, 20, 25]][st - 1]);
    const n = L(st, 1, 1, 2);
    const vp = r.int(2, L(st, 9, 24, 12)) * 1000;
    const fac = val(`1 + ${t}%`);
    const vf = fac.pow(n).mul(vp);
    const steps: Step[] = [S('Factor de un año', `1 + ${t}%`)];
    let acc = vf;
    for (let i = 0; i < n; i++) {
      steps.push(S(i ? 'Regresa otro año' : 'Regresa un año: divide entre el factor', `${f(acc)} ÷ ${f(fac)}`));
      acc = acc.div(fac);
    }
    return fin('valor-presente', L(st, 6, 7, 9), `Te prometen ${mxn(vf)} dentro de ${per(n, 'año', 'años')}. Con una tasa de ${t}% anual, ¿cuánto vale hoy ese pago?`, n > 1 ? `${f(vf)} ÷ (1 + ${t}%)²` : `${f(vf)} ÷ (1 + ${t}%)`, steps, '$', 2);
  },
  comisiones: (r, st) => {
    const c = r.int(2, L(st, 12, 40, 90)) * L(st, 1000, 1000, 2000);
    const p = r.pick([[1, 2, 5, 10], [1.5, 2.5, 3, 4], [0.5, 1.5, 2.5, 3.5]][st - 1]);
    const one = val(`${c} ÷ 100`);
    const com = one.mul(Q.of(p));
    const steps = [S('1% del monto', `${f(c)} ÷ 100`), S(`${p}% de comisión`, `${f(one)} × ${p}`)];
    if (st < 3) return fin('comisiones', L(st, 3, 5, 7), `Vendes un equipo de ${mxn(c)} y ganas ${p}% de comisión. ¿Cuánto recibes?`, `${p}% de ${f(c)}`, steps);
    steps.push(S('10% de la comisión, para armar el IVA', `${f(com)} ÷ 10`), S('6% de la comisión', `${f(com)} × 6%`), S('Comisión + 10% + 6%', `${f(com)} + ${f(com.div(10))} + ${f(com.mul(6).div(100))}`));
    return fin('comisiones', 7, `Una casa de bolsa cobra ${p}% de comisión más IVA (16%) por operar ${mxn(c)}. ¿Cuánto pagas en total?`, `${p}% de ${f(c)} × (1 + 16%)`, steps, '$', 2);
  },
  comparar: (r, st) => {
    const c = r.int(1, 9) * L(st, 1000, 10000, 10000);
    if (st === 1) {
      const p = r.pick([10, 20, 30]);
      const base = r.int(2, 9) * 500;
      const cash = r.pick([-1, 1]) * r.pick([50, 100]) + (base * p) / 100;
      const best = (base * p) / 100 > cash ? 0 : 1;
      return build({
        cat: 'finanzas', tech: 'comparar', lvl: 4, expr: `${p}% de ${f(base)}`, unit: '$',
        text: `Un artículo cuesta ${mxn(base)}. ¿Qué te conviene más?`,
        ans: { k: 'choice', options: [`${p}% de descuento`, `${mxn(cash)} menos`], i: best },
        steps: [S(`Convierte el ${p}% a pesos`, `${p}% de ${f(base)}`), { t: `Compáralo con ${mxn(cash)}: conviene ${best ? 'la rebaja fija' : 'el porcentaje'}.` }],
        keyExtra: String(cash),
      });
    }
    const y = 2;
    const cp = r.pick(st === 2 ? [10, 20] : [6, 8, 10, 12]);
    const comp = val(`(${(1 + cp / 100).toFixed(2)}² − 1) × 100`);
    const simple = r.pick([2 * cp + 1, 2 * cp + 2, 2 * cp - 1, 2 * cp + 4]);
    const sRate = Q.of(simple);
    const diff = comp.sub(sRate).abs();
    const win = comp.cmp(sRate) > 0;
    return fin('comparar', L(st, 5, 7, 9), `Tienes ${mxn(c)}. Opción A: ${cp}% anual compuesto por ${y} años. Opción B: ${simple}% total al cabo de los ${y} años. ¿Cuántos pesos más paga la mejor?`,
      win ? `${f(c)} × ((1 + ${cp}%)² − 1) − ${f(c)} × ${simple}%` : `${f(c)} × ${simple}% − ${f(c)} × ((1 + ${cp}%)² − 1)`, [
        S('A: rendimiento sin capitalizar', `2 × ${cp}`),
        S('A: agrega interés sobre interés', `${2 * cp} + ${cp}² ÷ 100`),
        S(`Diferencia en puntos porcentuales (gana ${win ? 'A' : 'B'})`, win ? `${f(comp)} − ${simple}` : `${simple} − ${f(comp)}`),
        S('Conviértela a pesos', `${f(diff)}% de ${f(c)}`),
      ]);
  },
  descuentos: (r, st) => {
    const b = r.int(2, L(st, 18, 40, 60)) * L(st, 100, 50, 20);
    const p = r.pick([[10, 20, 25, 50], [15, 30, 35, 40], [12, 18, 35, 45]][st - 1]);
    const rest = 100 - p;
    const useRest = rest === 75 || rest === 50 || rest % 10 === 0;
    const d = val(`${p}% de ${b}`);
    return build({
      cat: 'porcentaje', tech: 'descuentos', lvl: L(st, 4, 5, 7), unit: '$',
      text: `Un artículo de ${mxn(b)} tiene ${p}% de descuento. ¿Cuánto pagas?`,
      expr: `${f(b)} × (1 − ${p}%)`,
      steps: useRest ? [S('No calcules el descuento: calcula lo que sí pagas', `100 − ${p}`), ...pctSteps(rest, b)] : [...pctSteps(p, b), S('Réstalo del precio', `${f(b)} − ${f(d)}`)],
    });
  },
  impuestos: (r, st) => {
    if (st < 3) {
      const b = r.int(2, st === 1 ? 12 : 48) * (st === 1 ? 100 : 50);
      return build({
        cat: 'porcentaje', tech: 'impuestos', lvl: L(st, 4, 6, 8), unit: '$',
        text: `Una factura es de ${mxn(b)} más IVA (16%). ¿Cuál es el total?`,
        expr: `${f(b)} × (1 + 16%)`,
        steps: [
          S('10%', `${f(b)} ÷ 10`),
          S('5% es la mitad', `${f(b / 10)} ÷ 2`),
          S('1%', `${f(b)} ÷ 100`),
          S('IVA = 10% + 5% + 1%', `${f(b / 10)} + ${f(b / 20)} + ${f(b / 100)}`),
          S('Total', `${f(b)} + ${f(val(`${b} × 16%`))}`),
        ],
      });
    }
    const b = r.int(2, 24) * 50;
    const tot = val(`${b} × 1.16`);
    return build({
      cat: 'porcentaje', tech: 'impuestos', lvl: 8, unit: '$',
      text: `Pagaste ${mxn(tot)} con IVA (16%) incluido. ¿Cuál era el precio sin IVA?`,
      expr: `${f(tot)} ÷ (1 + 16%)`,
      steps: [S('El total es 116% del precio. Encuentra el 1%', `${f(tot)} ÷ 116`), S('El precio es el 100%', `${f(tot.div(116))} × 100`)],
    });
  },
  'regla-3': (r, st) => {
    const it = r.pick([
      { n: 'litros de gasolina', v: 'cuestan', u: [20, 25, 24] },
      { n: 'kilos de café', v: 'cuestan', u: [200, 250, 185] },
      { n: 'dólares', v: 'equivalen a', u: [20, 18, 17.5] },
      { n: 'acciones', v: 'valen', u: [50, 80, 125] },
    ]);
    const unit = it.u[st - 1];
    const a = r.pick([[2, 4, 5], [3, 4, 6, 8], [4, 6, 8, 12]][st - 1]);
    const b = r.where(3, st === 1 ? 10 : 25, (x) => x !== a);
    const pa = val(`${unit} × ${a}`);
    const dbl = b % a === 0;
    return build({
      cat: 'porcentaje', tech: 'regla-3', lvl: L(st, 3, 5, 7), unit: '$',
      text: `Si ${a} ${it.n} ${it.v} ${mxn(pa)}, ¿cuánto ${it.v === 'equivalen a' ? 'son' : it.v} ${b}?`,
      expr: `${f(pa)} ÷ ${a} × ${b}`,
      steps: dbl ? [S(`${b} es un múltiplo de ${a}`, `${b} ÷ ${a}`), S('Multiplica el precio por ese factor', `${f(pa)} × ${b / a}`)] : [S('Valor de uno', `${f(pa)} ÷ ${a}`), S(`Valor de ${b}`, `${unit} × ${b}`)],
    });
  },
};
export const FIN_TECHS = ['interes-simple', 'interes-compuesto', 'rendimientos', 'tasas', 'regla-72', 'conversion-tasas', 'valor-presente', 'comisiones', 'comparar'];
export const pctLabel = (x: Q) => fmt(x) + '%';
