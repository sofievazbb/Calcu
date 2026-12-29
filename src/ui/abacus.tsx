import { useId } from 'react';
import { rodOf } from '../core/soroban';

const W = 58;
const BH = 30;
const GAP = 17;
const TOP = 12;
const BAR_Y = TOP + BH + GAP;
const BAR = 9;
const LOW = BAR_Y + BAR;
const H = LOW + BH * 4 + GAP + TOP;
const bead = (x: number, y: number) => `M${x - 27} ${y + BH / 2} L${x - 11} ${y + 1.5} H${x + 11} L${x + 27} ${y + BH / 2} L${x + 11} ${y + BH - 1.5} H${x - 11} Z`;
const NAMES = ['unidades', 'decenas', 'centenas', 'millares', 'decenas de millar', 'centenas de millar'];

/** Soroban 1:4 interactivo. `rods` es la cifra de cada varilla, de izquierda a derecha. */
export function Abacus({ rods, onChange, focus, ghost, split, max = 460 }: {
  rods: number[];
  onChange?: (r: number[]) => void;
  /** Varilla por mover (contada desde la derecha). */
  focus?: number;
  /** Etapa de transición: el marco se ve, las cuentas no. */
  ghost?: boolean;
  /** Varillas a la derecha de esta línea son el dividendo. */
  split?: number;
  max?: number;
}) {
  const id = useId();
  const n = rods.length;
  const w = n * W + 24;
  const put = (i: number, v: number) => {
    if (!onChange || v < 0 || v > 9 || v === rods[i]) return;
    const r = [...rods];
    r[i] = v;
    onChange(r);
  };
  return (
    <svg className="soro" viewBox={`0 0 ${w} ${H}`} style={{ maxWidth: Math.min(max, w * 1.35), margin: '0 auto' }} role={onChange ? 'group' : 'img'} aria-label={ghost ? 'Soroban con las cuentas ocultas' : onChange ? 'Soroban interactivo' : `Soroban que muestra ${Number(rods.join(''))}`}>
      <defs>
        <linearGradient id={id} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="var(--bead)" />
          <stop offset="0.5" stopColor="var(--bead)" />
          <stop offset="0.5" stopColor="var(--bead2)" />
          <stop offset="1" stopColor="var(--bead2)" />
        </linearGradient>
      </defs>
      <rect x="4" y="4" width={w - 8} height={H - 8} rx="10" fill="none" stroke="var(--frame)" strokeWidth="7" />
      {split !== undefined && <path d={`M${12 + (n - split) * W} 10V${H - 10}`} stroke="var(--mark)" strokeWidth="2" strokeDasharray="5 6" />}
      {rods.map((v, i) => {
        const pos = n - 1 - i;
        const x = 12 + i * W + W / 2;
        const { h, e } = rodOf(v);
        const slot = [0, 1, 2, 3];
        const label = `Varilla de ${NAMES[pos] ?? pos + 1}`;
        const kids = (
          <>
            {focus === pos && <rect x={x - W / 2 + 1} y="9" width={W - 2} height={H - 18} rx="6" fill="var(--pri-soft)" />}
            <path d={`M${x} 8V${H - 8}`} stroke="var(--ink2)" strokeWidth="3" opacity="0.55" />
            {!ghost && (
              <>
                <path className="b" d={bead(x, 0)} fill={h ? `url(#${id})` : 'var(--surface)'} stroke="var(--bead2)" strokeWidth="1.6" style={{ transform: `translateY(${h ? BAR_Y - BH : TOP - 2}px)` }} />
                {slot.map((k) => (
                  <path key={k} className="b" d={bead(x, 0)} fill={k < e ? `url(#${id})` : 'var(--surface)'} stroke="var(--bead2)" strokeWidth="1.6" style={{ transform: `translateY(${LOW + k * BH + (k < e ? 0 : GAP)}px)` }} />
                ))}
              </>
            )}
            {onChange && (
              <>
                <rect className="hit" x={x - W / 2} y="0" width={W} height={BAR_Y} fill="transparent" onClick={() => put(i, h ? v - 5 : v + 5)} />
                {slot.map((k) => (
                  <rect key={k} className="hit" x={x - W / 2} y={k === 0 ? BAR_Y : LOW + k * BH + GAP / 2} width={W} height={k === 0 ? BAR + BH + GAP / 2 : BH + (k === 3 ? GAP : 0)} fill="transparent" onClick={() => put(i, h * 5 + (k < e ? k : k + 1))} />
                ))}
              </>
            )}
          </>
        );
        return onChange ? (
          <g key={pos} tabIndex={0} role="slider" aria-label={label} aria-valuemin={0} aria-valuemax={9} aria-valuenow={v} data-rod={pos}
            onKeyDown={(ev) => {
              if (ev.key === 'ArrowUp' || ev.key === 'ArrowDown') {
                ev.preventDefault();
                put(i, v + (ev.key === 'ArrowUp' ? 1 : -1));
              }
            }}>
            {kids}
          </g>
        ) : (
          <g key={pos}>{kids}</g>
        );
      })}
      <rect x="8" y={BAR_Y} width={w - 16} height={BAR} fill="var(--frame)" pointerEvents="none" />
      {rods.map((_, i) => (n - 1 - i) % 3 === 0 && <circle key={i} cx={12 + i * W + W / 2} cy={BAR_Y + BAR / 2} r="2.6" fill="#f3e6cf" pointerEvents="none" />)}
    </svg>
  );
}
