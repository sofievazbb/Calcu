import { useCallback, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import type { Exercise } from '../core/types';
import { group } from '../core/rational';
import { givenText } from '../core/answer';
import { useStore } from '../store/store';
import { Expr } from './math';
import { Abacus } from './abacus';
import { Icon } from './icons';
import { cx } from './kit';

/** Lo tecleado, con separador de miles y la forma de cada tipo de respuesta. */
export function shown(e: Exercise, g: string): ReactNode {
  if (!g) return null;
  if (e.ans.k === 'choice') return e.ans.options[+g];
  if (e.ans.k === 'qr') {
    const [q, r] = g.split(' ');
    return r === undefined ? group(q) : `${group(q)} r ${r}`;
  }
  if (e.ans.k === 'seq') return g;
  if (/^-?\d+\/\d+$/.test(g)) return <Expr s={g.replace('-', '−')} />;
  const m = /^(-?)(\d*)(\.?\d*)$/.exec(g);
  return m ? (m[1] ? '−' : '') + group(m[2]) + m[3] : g.replace('-', '−');
}

/** Enunciado. Nunca muestra la expresión cuando debe retenerse en la memoria. */
export function Prompt({ e, done }: { e: Exercise; done?: boolean }) {
  return (
    <>
      {e.ask && <p className="muted" style={{ fontSize: e.flash ? 22 : 16, fontWeight: 550, color: e.flash ? 'var(--ink)' : undefined }}>{e.ask}</p>}
      {e.soro ? (
        <div style={{ width: '100%', maxWidth: 300 }}>
          <Abacus rods={[...String(e.soro.value).padStart(e.soro.rods, '0')].map(Number)} />
        </div>
      ) : e.flash && !done ? null : e.text ? (
        <p className="word">{e.text}</p>
      ) : (
        <p className={cx('expr', e.expr.length > 13 && 'long')} data-expr={e.expr}>
          <Expr s={e.expr} />
        </p>
      )}
    </>
  );
}

function Flasher({ e, onDone }: { e: Exercise; onDone: () => void }) {
  const f = e.flash!;
  const [i, setI] = useState(-1);
  const [on, setOn] = useState(true);
  const cb = useRef(onDone);
  cb.current = onDone;
  useEffect(() => {
    let t: ReturnType<typeof setTimeout>;
    const step = (k: number) => {
      if (k >= f.frames.length) return cb.current();
      setI(k);
      setOn(true);
      t = setTimeout(() => {
        setOn(false);
        t = setTimeout(() => step(k + 1), f.gap);
      }, f.ms);
    };
    t = setTimeout(() => step(0), 750);
    return () => clearTimeout(t);
  }, [f]);
  const s = f.frames[i] ?? '';
  return (
    <div className="stack center" aria-live="off">
      <p className="muted small">{i < 0 ? 'Prepárate' : `${i + 1} de ${f.frames.length}`}</p>
      <div className={cx('flash', s.length > 7 && 'txt')} data-flash={i} style={{ visibility: on && i >= 0 ? 'visible' : 'hidden' }}>
        {s || ' '}
      </div>
    </div>
  );
}

export interface Reply {
  given: string;
  ms: number;
  /** La app pasó a segundo plano mientras corría el tiempo. */
  hidden: boolean;
}

/**
 * Pregunta completa: estímulo, captura (teclado en pantalla y físico) y cronometraje.
 * El tiempo empieza cuando la pregunta puede responderse, no mientras se muestran los números.
 * Debe montarse con una `key` distinta por pregunta.
 */
export function Solve({ e, onAnswer, limitMs, below, initial = '', submit = 'Responder', noReveal }: {
  e: Exercise;
  onAnswer: (r: Reply) => void;
  limitMs?: number | null;
  below?: ReactNode;
  initial?: string;
  submit?: string;
  /** La secuencia ya se mostró antes (al volver a una pregunta en un examen). */
  noReveal?: boolean;
}) {
  const [phase, setPhase] = useState<'flash' | 'ask'>(e.flash && !noReveal ? 'flash' : 'ask');
  const [given, setGiven] = useState(initial);
  const t0 = useRef(performance.now());
  const hidden = useRef(false);
  const sent = useRef(false);
  const layout = useStore((s) => s.settings.keypad);

  useLayoutEffect(() => {
    if (phase === 'ask') t0.current = performance.now();
  }, [phase]);
  useEffect(() => {
    const f = () => document.hidden && (hidden.current = true);
    document.addEventListener('visibilitychange', f);
    return () => document.removeEventListener('visibilitychange', f);
  }, []);

  const send = useCallback(
    (g: string) => {
      if (sent.current) return;
      sent.current = true;
      onAnswer({ given: g, ms: Math.max(1, Math.round(performance.now() - t0.current)), hidden: hidden.current });
    },
    [onAnswer],
  );
  // Límite por pregunta: al agotarse se envía vacía.
  const [left, setLeft] = useState(1);
  useEffect(() => {
    if (!limitMs || phase !== 'ask') return;
    const t = setInterval(() => {
      const x = 1 - (performance.now() - t0.current) / limitMs;
      setLeft(Math.max(0, x));
      if (x <= 0) send('');
    }, 100);
    return () => clearInterval(t);
  }, [limitMs, phase, send]);

  const type = useCallback(
    (k: string) => {
      setGiven((g) => {
        if (k === 'del') return g.slice(0, -1);
        if (k === '-') return g.startsWith('-') ? g.slice(1) : '-' + g;
        if (k === 'r') return e.ans.k === 'qr' && g && !g.includes(' ') ? g + ' ' : g;
        if (k === '.') return g.slice(g.lastIndexOf(' ') + 1).includes('.') || g.includes('/') ? g : (g === '' || g === '-' ? g + '0.' : g + '.');
        if (k === '/') return /\d$/.test(g) && !g.includes('/') ? g + '/' : g;
        if (k === ' ') return /^-?\d+$/.test(g) ? g + ' ' : g;
        return g.replace(/\D/g, '').length >= 14 ? g : g + k;
      });
    },
    [e],
  );
  // En la misma confirmación que pinta la pregunta: ninguna tecla rápida se pierde.
  useLayoutEffect(() => {
    if (phase !== 'ask') return;
    const f = (ev: KeyboardEvent) => {
      if (ev.ctrlKey || ev.metaKey || ev.altKey || document.querySelector('dialog[open]')) return;
      const k = ev.key;
      if (e.ans.k === 'choice') {
        const i = /^[1-9]$/.test(k) ? +k - 1 : 'abcd'.indexOf(k.toLowerCase());
        if (k.length === 1 && i >= 0 && i < e.ans.options.length) send(String(i));
        return;
      }
      if (/^\d$/.test(k)) type(k);
      else if (k === 'Backspace') type('del');
      else if (k === '.' || k === ',') type('.');
      else if (k === '/') type('/');
      else if (k === '-') type('-');
      else if (k === 'r' || (k === ' ' && e.ans.k === 'qr')) type('r');
      else if (k === ' ' && e.ans.k === 'frac') type(' ');
      else if (k === 'Enter') {
        if (valid(given)) send(given);
      } else return;
      ev.preventDefault();
    };
    window.addEventListener('keydown', f);
    return () => window.removeEventListener('keydown', f);
  }, [phase, e, type, send, given]);
  const valid = (g: string) => /\d$/.test(g.trim()) || /\d\.$/.test(g);

  if (phase === 'flash')
    return (
      <>
        <div className="stage">
          <Flasher e={e} onDone={() => setPhase('ask')} />
        </div>
        {below}
      </>
    );
  const digits = layout === 'telefono' ? ['1', '2', '3', '4', '5', '6', '7', '8', '9'] : ['7', '8', '9', '4', '5', '6', '1', '2', '3'];
  const D = (d: string) => (
    <button key={d} type="button" onClick={() => type(d)}>
      {d}
    </button>
  );
  const F = (k: string, label: string, aria: string, off = false) => (
    <button key={k} type="button" className="fn" aria-label={aria} disabled={off} onClick={() => type(k)}>
      {k === 'del' ? <Icon n="del" /> : label}
    </button>
  );
  const qr = e.ans.k === 'qr';
  const seq = e.ans.k === 'seq';
  return (
    <>
      {limitMs ? (
        <div className="bar" role="timer" aria-label="Tiempo para responder">
          <i style={{ width: `${left * 100}%`, background: left < 0.3 ? 'var(--bad)' : undefined, transition: 'none' }} />
        </div>
      ) : null}
      <div className="stage" data-kind={e.ans.k}>
        <Prompt e={e} />
        {e.ans.k !== 'choice' && (
          <div className="given" role="status" aria-label={given ? `Tu respuesta: ${givenText(e.ans, given)}` : 'Escribe tu respuesta'}>
            {e.unit === '$' && <span className="muted">$</span>}
            {shown(e, given)}
            <span className="caret" />
            {e.unit === '%' && <span className="muted">%</span>}
          </div>
        )}
      </div>
      {below}
      {e.ans.k === 'choice' ? (
        <>
          <div className="opts">
            {e.ans.options.map((o, i) => (
              <button key={i} type="button" onClick={() => send(String(i))}>
                <Expr s={o} />
              </button>
            ))}
          </div>
          <p className="kbd">También puedes usar las teclas 1 a {e.ans.options.length}.</p>
        </>
      ) : (
        <>
          <div className="pad">
            {digits.slice(0, 3).map(D)}
            {F('del', '', 'Borrar')}
            {digits.slice(3, 6).map(D)}
            {qr ? F('r', 'r', 'Residuo') : F('/', 'a/b', 'Diagonal de fracción', seq)}
            {digits.slice(6, 9).map(D)}
            {F('-', '±', 'Cambiar signo', qr || seq)}
            {F('.', '.', 'Punto decimal', qr || seq)}
            {D('0')}
            <button type="button" className="go" disabled={!valid(given)} onClick={() => send(given)}>
              {submit}
            </button>
          </div>
          <p className="kbd">Puedes escribir con tu teclado y enviar con Enter.</p>
        </>
      )}
    </>
  );
}
