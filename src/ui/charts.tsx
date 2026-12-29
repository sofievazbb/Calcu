import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Icon } from './icons';

function useWidth() {
  const ref = useRef<HTMLDivElement>(null);
  const [w, setW] = useState(340);
  useEffect(() => {
    const el = ref.current!;
    const ro = new ResizeObserver(() => setW(Math.max(240, el.clientWidth)));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  return [ref, w] as const;
}
export interface Pt {
  /** Etiqueta del eje. */
  x: string;
  /** null: sin datos ese periodo; la línea se interrumpe en vez de inventar un valor. */
  y: number | null;
  note?: string;
}
export interface Series {
  name: string;
  color: string;
  pts: Pt[];
}
const H = 190;
const M = { t: 14, r: 14, b: 26, l: 40 };

function ticks(lo: number, hi: number): number[] {
  const raw = (hi - lo) / 4 || 1;
  const p = 10 ** Math.floor(Math.log10(raw));
  const step = [1, 2, 2.5, 5, 10].map((k) => k * p).find((s) => s >= raw)!;
  const out: number[] = [];
  for (let v = Math.ceil(lo / step) * step; v <= hi + 1e-9; v += step) out.push(+v.toFixed(6));
  return out;
}
function useHover(n: number, xAt: (i: number) => number) {
  const [i, setI] = useState<number | null>(null);
  const move = (ev: React.PointerEvent<SVGSVGElement>) => {
    const b = ev.currentTarget.getBoundingClientRect();
    const px = ev.clientX - b.left;
    let best = 0;
    for (let k = 1; k < n; k++) if (Math.abs(xAt(k) - px) < Math.abs(xAt(best) - px)) best = k;
    setI(best);
  };
  const key = (ev: React.KeyboardEvent) => {
    if (ev.key !== 'ArrowRight' && ev.key !== 'ArrowLeft') return;
    ev.preventDefault();
    setI((c) => Math.max(0, Math.min(n - 1, (c ?? (ev.key === 'ArrowRight' ? -1 : n)) + (ev.key === 'ArrowRight' ? 1 : -1))));
  };
  return { i, on: { onPointerMove: move, onPointerDown: move, onPointerLeave: () => setI(null), onKeyDown: key, onBlur: () => setI(null), tabIndex: 0 } };
}
function Tip({ x, y, w, children }: { x: number; y: number; w: number; children: ReactNode }) {
  return (
    <div className="tip" style={{ left: Math.max(64, Math.min(w - 64, x)), top: Math.max(30, y - 12) }}>
      {children}
    </div>
  );
}
const xLabels = (n: number, w: number) => {
  const every = Math.ceil(n / Math.max(2, Math.floor((w - 60) / 58)));
  return (i: number) => (n - 1 - i) % every === 0;
};

/** Línea(s) sobre un solo eje. Una serie va sin leyenda; dos llevan leyenda arriba. */
export function Lines({ series, dom, fmt, label, target }: { series: Series[]; dom?: [number, number]; fmt: (y: number) => string; label: string; target?: { y: number; name: string } }) {
  const [ref, w] = useWidth();
  const pts = series[0].pts;
  const n = pts.length;
  const ys = series.flatMap((s) => s.pts.map((p) => p.y).filter((y): y is number => y !== null));
  const lo = dom?.[0] ?? Math.max(0, Math.min(...ys) * 0.85);
  const hi = dom?.[1] ?? (Math.max(...ys) * 1.1 || 1);
  const X = (i: number) => M.l + (n < 2 ? 0.5 : i / (n - 1)) * (w - M.l - M.r);
  const Y = (y: number) => H - M.b - ((y - lo) / (hi - lo || 1)) * (H - M.t - M.b);
  const { i, on } = useHover(n, X);
  const show = xLabels(n, w);
  const path = (s: Series) => {
    let d = '';
    let pen = false;
    s.pts.forEach((p, k) => {
      if (p.y === null) return;
      d += `${pen ? 'L' : 'M'}${X(k).toFixed(1)} ${Y(p.y).toFixed(1)}`;
      pen = true;
    });
    return d;
  };
  return (
    <figure style={{ margin: 0 }} className="stack sm">
      {series.length > 1 && (
        <div className="row wrap small muted">
          {series.map((s) => (
            <span key={s.name} className="row" style={{ gap: 6 }}>
              <i style={{ width: 16, height: 3, borderRadius: 2, background: s.color }} />
              {s.name}
            </span>
          ))}
        </div>
      )}
      <div className="chart" ref={ref}>
        <svg height={H} viewBox={`0 0 ${w} ${H}`} role="img" aria-label={label} {...on}>
          {ticks(lo, hi).map((t) => (
            <g key={t}>
              <path d={`M${M.l} ${Y(t)}H${w - M.r}`} stroke="var(--line)" />
              <text x={M.l - 8} y={Y(t) + 4} textAnchor="end">{fmt(t)}</text>
            </g>
          ))}
          {target && target.y >= lo && target.y <= hi && (
            <g>
              <path d={`M${M.l} ${Y(target.y)}H${w - M.r}`} stroke="var(--ink2)" strokeDasharray="4 4" />
              <text x={w - M.r} y={Y(target.y) - 6} textAnchor="end">{target.name}</text>
            </g>
          )}
          {pts.map((p, k) => show(k) && <text key={k} x={X(k)} y={H - 6} textAnchor={k === n - 1 && n > 1 ? 'end' : k === 0 && n > 1 ? 'start' : 'middle'}>{p.x}</text>)}
          {i !== null && <path d={`M${X(i)} ${M.t}V${H - M.b}`} stroke="var(--ink2)" opacity="0.5" />}
          {series.map((s) => (
            <g key={s.name}>
              <path d={path(s)} fill="none" stroke={s.color} strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" />
              {s.pts.map((p, k) => p.y !== null && (k === i || ys.length <= 12 * series.length || k === n - 1) && <circle key={k} cx={X(k)} cy={Y(p.y)} r="4.5" fill={s.color} stroke="var(--surface)" strokeWidth="2" />)}
            </g>
          ))}
        </svg>
        {i !== null && (
          <Tip x={X(i)} y={Math.min(...series.map((s) => (s.pts[i].y === null ? H / 2 : Y(s.pts[i].y!))))} w={w}>
            {pts[i].x}
            {series.map((s) => (
              <b key={s.name}>{s.pts[i].y === null ? 'Sin datos' : fmt(s.pts[i].y!)}{series.length > 1 ? ` ${s.name.toLowerCase()}` : ''}</b>
            ))}
            {pts[i].note}
          </Tip>
        )}
      </div>
      <Table head={['Periodo', ...series.map((s) => s.name)]} rows={pts.map((p, k) => [p.x, ...series.map((s) => (s.pts[k].y === null ? '–' : fmt(s.pts[k].y!)))]).filter((r) => r.slice(1).some((x) => x !== '–'))} />
    </figure>
  );
}

export function Columns({ pts, fmt, label, name, goal }: { pts: Pt[]; fmt: (y: number) => string; label: string; name: string; goal?: { y: number; name: string } }) {
  const [ref, w] = useWidth();
  const n = pts.length;
  const hi = Math.max(goal ? goal.y * 1.15 : 0, ...pts.map((p) => p.y ?? 0), 1) * 1.05;
  const slot = (w - M.l - M.r) / n;
  const bw = Math.min(24, Math.max(2, slot - 2));
  const X = (i: number) => M.l + slot * (i + 0.5);
  const Y = (y: number) => H - M.b - (y / hi) * (H - M.t - M.b);
  const { i, on } = useHover(n, X);
  const show = xLabels(n, w);
  return (
    <figure style={{ margin: 0 }} className="stack sm">
      <div className="chart" ref={ref}>
        <svg height={H} viewBox={`0 0 ${w} ${H}`} role="img" aria-label={label} {...on}>
          {ticks(0, hi).map((t) => (
            <g key={t}>
              <path d={`M${M.l} ${Y(t)}H${w - M.r}`} stroke="var(--line)" />
              <text x={M.l - 8} y={Y(t) + 4} textAnchor="end">{fmt(t)}</text>
            </g>
          ))}
          {pts.map((p, k) => {
            const y = Y(p.y ?? 0);
            const h = H - M.b - y;
            const r = Math.min(4, bw / 2, h);
            return (
              <g key={k}>
                {h > 0.5 && <path d={`M${X(k) - bw / 2} ${H - M.b}V${y + r}q0 ${-r} ${r} ${-r}h${bw - 2 * r}q${r} 0 ${r} ${r}V${H - M.b}z`} fill="var(--mark)" opacity={i === null || i === k ? 1 : 0.55} />}
                {show(k) && <text x={X(k)} y={H - 6} textAnchor="middle">{p.x}</text>}
              </g>
            );
          })}
          {goal && (
            <g>
              <path d={`M${M.l} ${Y(goal.y)}H${w - M.r}`} stroke="var(--ink2)" strokeDasharray="4 4" />
              <text x={w - M.r} y={Y(goal.y) - 6} textAnchor="end">{goal.name}</text>
            </g>
          )}
        </svg>
        {i !== null && (
          <Tip x={X(i)} y={Y(pts[i].y ?? 0)} w={w}>
            {pts[i].x}
            <b>{fmt(pts[i].y ?? 0)}</b>
            {pts[i].note}
          </Tip>
        )}
      </div>
      <Table head={['Día', name]} rows={pts.filter((p) => p.y).map((p) => [p.x, fmt(p.y!)])} />
    </figure>
  );
}
function Table({ head, rows }: { head: string[]; rows: string[][] }) {
  if (!rows.length) return null;
  return (
    <details className="small">
      <summary>
        <Icon n="next" /> Ver como tabla
      </summary>
      <table>
        <thead>
          <tr>{head.map((h, i) => <th key={h} className={i ? 'r' : ''}>{h}</th>)}</tr>
        </thead>
        <tbody>
          {rows.map((r, i) => (
            <tr key={i}>{r.map((c, k) => <td key={k} className={k ? 'r' : ''}>{c}</td>)}</tr>
          ))}
        </tbody>
      </table>
    </details>
  );
}
/** Barra horizontal 0–10 con marca opcional del punto de partida. */
export function Row({ name, v, max = 10, from, text, href }: { name: string; v: number; max?: number; from?: number; text: string; href?: string }) {
  const body = (
    <>
      <span>{name}</span>
      <span className="t">
        <i style={{ width: `${Math.max(1.5, Math.min(100, (v / max) * 100))}%` }} />
        {from !== undefined && <em style={{ left: `calc(${Math.min(100, (from / max) * 100)}% - 1px)` }} title={`Diagnóstico inicial: ${Math.min(max, from).toFixed(1)}`} />}
      </span>
      <b>{text}</b>
    </>
  );
  return href ? <a className="hrow" href={href}>{body}</a> : <div className="hrow">{body}</div>;
}
