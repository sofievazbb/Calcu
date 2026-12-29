import { useState } from 'react';
import type { Exercise, Step } from '../core/types';
import type { ReportItem } from '../core/model';
import { answerText, givenText, type Verdict } from '../core/answer';
import { secs } from '../core/dates';
import { techAction } from '../core/coach';
import { techsToReview } from '../core/exams';
import { TECH, techName } from '../content/techniques';
import { Expr, Steps } from './math';
import { Icon } from './icons';
import { cx, Go } from './kit';

export interface Last {
  e: Exercise;
  given: string;
  v: Verdict;
  ms: number;
}
/** Enunciado corto para tiras y reportes. */
export const brief = (e: Exercise) => (e.text ? e.text : e.flash ? `${e.ask} (${e.expr})` : e.soro ? 'Lectura del soroban' : e.expr);

/** Tira con la respuesta anterior: no interrumpe el ritmo. */
export function LastLine({ last, onOpen }: { last: Last | null; onOpen?: () => void }) {
  if (!last) return <div style={{ minHeight: 40 }} />;
  const short = !last.e.text && !last.e.flash && !last.e.soro;
  return (
    <div className="row small" style={{ minHeight: 40, justifyContent: 'center', gap: 8 }} data-last={last.v.ok ? 'ok' : 'no'}>
      <span className={cx('tag', last.v.ok ? 'ok' : 'bad')}>
        <Icon n={last.v.ok ? 'check' : 'x'} strokeWidth="3" />
        {last.v.ok ? 'Bien' : 'Era'}
      </span>
      <span className="num" style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
        {short && <><Expr s={last.e.expr} /> = </>}
        <strong>{answerText(last.e)}</strong>
        {last.v.note ? ` · ${last.v.note}` : ''}
      </span>
      {onOpen && last.e.steps.length > 0 && (
        <button className="link" style={{ minHeight: 40 }} onClick={onOpen}>
          Método
        </button>
      )}
    </div>
  );
}
/** Solución paso a paso tras una respuesta. */
export function Solution({ last, onNext, label = 'Siguiente' }: { last: Last; onNext: () => void; label?: string }) {
  const { e, v } = last;
  return (
    <div className={cx('sheet', v.ok ? 'ok' : 'no')} role="dialog" aria-label="Solución">
      <div>
        <strong style={{ fontSize: 20, color: v.ok ? 'var(--pri)' : 'var(--bad)' }}>{v.ok ? 'Correcto' : 'Respuesta: '}{!v.ok && <Expr s={answerText(e)} />}</strong>
        <p className="small muted">
          {v.ok ? `${secs(last.ms)}, objetivo ${secs(e.ms)}` : `Respondiste ${givenText(e.ans, last.given)}`}
          {v.note ? `. ${v.note}` : ''}{TECH[e.tech] ? `. Método: ${techName(e.tech).toLowerCase()}` : ''}
        </p>
      </div>
      <Steps steps={e.steps} />
      <button className="btn block" onClick={onNext} autoFocus data-next>
        {label}
      </button>
    </div>
  );
}

export interface Miss {
  q: string;
  given: string;
  right: string;
  ms: number;
  steps?: Step[];
  tech: string;
}
export const missOf = (e: Exercise, given: string, ms: number): Miss => ({ q: brief(e), given: givenText(e.ans, given), right: answerText(e), ms, steps: e.steps, tech: e.tech });

export function MissList({ items, max = 8 }: { items: Miss[]; max?: number }) {
  const [all, setAll] = useState(false);
  const xs = all ? items : items.slice(0, max);
  return (
    <div>
      <ul className="list">
        {xs.map((m, i) => (
          <li key={i} style={{ padding: '10px 0' }}>
            <p style={{ fontWeight: 600 }}><Expr s={m.q} /></p>
            <p className="small">
              <span className="muted">Respondiste </span>
              <span style={{ color: 'var(--bad)', fontWeight: 600 }}>{m.given}</span>
              <span className="muted"> · correcto </span>
              <strong>{m.right}</strong>
              <span className="muted"> · {secs(m.ms)}</span>
            </p>
            {m.steps && m.steps.length > 0 && (
              <details className="small">
                <summary><Icon n="next" /> Cómo se hace: {techName(m.tech).toLowerCase()}</summary>
                <Steps steps={m.steps} />
              </details>
            )}
          </li>
        ))}
      </ul>
      {items.length > max && !all && (
        <button className="link" onClick={() => setAll(true)}>Ver las {items.length}</button>
      )}
    </div>
  );
}
/** Técnicas falladas o lentas, calculadas con las respuestas de esta sesión. */
export function TechAdvice({ items }: { items: ReportItem[] }) {
  const ts = techsToReview(items);
  if (!ts.length) return null;
  return (
    <ul className="list">
      {ts.map((t) => (
        <li key={t.tech}>
          <Go
            href={TECH[t.tech] ? `#/tecnica/${t.tech}` : techAction(t.tech).href}
            title={techName(t.tech)}
            sub={[t.miss && `${t.miss} ${t.miss === 1 ? 'error' : 'errores'}`, t.slow && `${t.slow} ${t.slow === 1 ? 'respuesta lenta' : 'respuestas lentas'}`].filter(Boolean).join(' · ')}
          />
        </li>
      ))}
    </ul>
  );
}
