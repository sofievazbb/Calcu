import { useLayoutEffect, useRef, type ReactNode } from 'react';
import { Icon } from './icons';
import { back } from './router';

export const cx = (...a: (string | false | null | undefined)[]) => a.filter(Boolean).join(' ');
export const pct = (x: number) => `${Math.round(x * 100)}%`;

export function Page({ title, backTo, action, narrow, children }: { title?: string; backTo?: string; action?: ReactNode; narrow?: boolean; children: ReactNode }) {
  return (
    <main className={cx('page', narrow && 'narrow')}>
      {title && (
        <header className="head">
          {backTo && (
            <button className="iconbtn" aria-label="Volver" onClick={() => back(backTo)}>
              <Icon n="back" />
            </button>
          )}
          <h1>{title}</h1>
          {action}
        </header>
      )}
      {children}
    </main>
  );
}
export function Section({ title, action, children }: { title?: string; action?: ReactNode; children: ReactNode }) {
  return (
    <section className="stack">
      {title && (
        <div className="row between">
          <h2>{title}</h2>
          {action}
        </div>
      )}
      {children}
    </section>
  );
}
export function Bar({ v, gold, label }: { v: number; gold?: boolean; label: string }) {
  const p = Math.max(0, Math.min(1, v));
  return (
    <div className={cx('bar', gold && 'gold')} role="progressbar" aria-label={label} aria-valuenow={Math.round(p * 100)} aria-valuemin={0} aria-valuemax={100}>
      <i style={{ width: `${p * 100}%` }} />
    </div>
  );
}
export function Stat({ v, l, d, goodUp = true }: { v: ReactNode; l: string; d?: { v: number; text: string } | null; goodUp?: boolean }) {
  return (
    <div className="stat">
      <b>{v}</b>
      <span>{l}</span>
      {d && Math.abs(d.v) > 0.0001 && <span className={cx('delta', d.v > 0 === goodUp ? 'up' : 'down')} style={{ display: 'block', color: undefined }}>{d.text}</span>}
    </div>
  );
}
export function Seg<T extends string | number>({ value, onChange, options, label }: { value: T; onChange: (v: T) => void; options: { v: T; l: string }[]; label: string }) {
  return (
    <div className="seg" role="radiogroup" aria-label={label}>
      {options.map((o) => (
        <button key={String(o.v)} type="button" role="radio" aria-checked={o.v === value} onClick={() => onChange(o.v)}>
          {o.l}
        </button>
      ))}
    </div>
  );
}
export function Multi<T extends string>({ value, onChange, options, label }: { value: T[]; onChange: (v: T[]) => void; options: { v: T; l: string }[]; label: string }) {
  return (
    <div className="seg" role="group" aria-label={label}>
      {options.map((o) => {
        const on = value.includes(o.v);
        return (
          <button key={o.v} type="button" aria-pressed={on} onClick={() => onChange(on ? value.filter((x) => x !== o.v) : [...value, o.v])}>
            {o.l}
          </button>
        );
      })}
    </div>
  );
}
export function Switch({ on, onChange, label }: { on: boolean; onChange: (v: boolean) => void; label: string }) {
  return <button type="button" className="switch" role="switch" aria-checked={on} aria-label={label} onClick={() => onChange(!on)} />;
}
export function Dialog({ open, title, children, onClose }: { open: boolean; title: string; children: ReactNode; onClose: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  const live = useRef(false);
  useLayoutEffect(() => {
    const d = ref.current!;
    live.current = open;
    if (open && !d.open) d.showModal();
    if (!open && d.open) d.close();
  }, [open]);
  // El navegador avisa el cierre con retraso, también cuando lo cierra la app: sólo cuenta si fue la persona (Esc).
  const closed = () => {
    if (!live.current) return;
    live.current = false;
    onClose();
  };
  return (
    <dialog ref={ref} aria-label={title} onClose={closed}>
      {open && (
        <div className="stack">
          <h2>{title}</h2>
          {children}
        </div>
      )}
    </dialog>
  );
}
export function Confirm({ open, title, body, yes, no = 'Cancelar', danger, onYes, onNo }: { open: boolean; title: string; body?: ReactNode; yes: string; no?: string; danger?: boolean; onYes: () => void; onNo: () => void }) {
  return (
    <Dialog open={open} title={title} onClose={onNo}>
      {body && <p className="muted">{body}</p>}
      <div className="stack sm">
        <button className={cx('btn block', danger && 'danger')} onClick={onYes}>{yes}</button>
        <button className="btn alt block" onClick={onNo}>{no}</button>
      </div>
    </Dialog>
  );
}
export function Go({ href, title, sub, icon, end }: { href: string; title: ReactNode; sub?: ReactNode; icon?: ReactNode; end?: ReactNode }) {
  return (
    <a className="item" href={href}>
      {icon}
      <span className="grow">
        <strong style={{ display: 'block', fontWeight: 650 }}>{title}</strong>
        {sub && <span className="small muted">{sub}</span>}
      </span>
      {end}
      <Icon n="next" width={18} height={18} />
    </a>
  );
}
