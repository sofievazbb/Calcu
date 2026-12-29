import { Fragment } from 'react';
import type { Step } from '../core/types';
import { fmt, Q } from '../core/rational';

/** Escribe una expresión con fracciones apiladas y radicales con vinculum. */
export function Expr({ s }: { s: string }) {
  const parts = s.split(/(\d+\/\d+|[√∛][\d,]+)/g).filter(Boolean);
  return (
    <span aria-label={s}>
      {parts.map((p, i) => {
        const f = /^(\d+)\/(\d+)$/.exec(p);
        if (f)
          return (
            <span className="fr" key={i} aria-hidden="true">
              <i>{f[1]}</i>
              <i>{f[2]}</i>
            </span>
          );
        const r = /^([√∛])(.+)$/.exec(p);
        if (r)
          return (
            <span className="nowrap" key={i} aria-hidden="true">
              {r[1]}
              <span className="rad">{r[2]}</span>
            </span>
          );
        return <Fragment key={i}>{p}</Fragment>;
      })}
    </span>
  );
}
export const val = (a: string) => {
  const q = Q.of(a);
  return q.decimals() === null ? fmt(q, { frac: true }) : fmt(q);
};
export function Steps({ steps }: { steps: Step[] }) {
  return (
    <ol className="steps">
      {steps.map((s, i) => (
        <li key={i}>
          <span className="t">{s.t}</span>
          {s.q && (
            <span className="q">
              <Expr s={s.q} /> {s.ap ? '≈' : '='} <Expr s={val(s.a!)} />
            </span>
          )}
        </li>
      ))}
    </ol>
  );
}
