import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { UNIT_BY_ID } from '../content/path';
import { soroFrom } from '../core/gens';
import { nextStep, unitOpen } from '../core/progress';
import { fmt } from '../core/rational';
import { Rng } from '../core/rng';
import { applyMove, fromRods, RULE_NAME, SORO_BY_ID, toRods, type SoroMode, type SoroProblem, type Stage } from '../core/soroban';
import type { Exercise } from '../core/types';
import { addEvents, newSid, record, useMilestones } from '../store/store';
import { Abacus } from '../ui/abacus';
import { Solve } from '../ui/ask';
import { Icon } from '../ui/icons';
import { Bar, Confirm, cx, Page, pct, Section, Stat } from '../ui/kit';
import { sesion, stepLink } from '../core/plan';
import { back } from '../ui/router';
import { beep } from '../ui/sound';

const N = 8;
const NEED = 7;
const UN = 10;
const UNEED = 8;
export const SORO_MODES: { id: SoroMode; name: string; desc: string }[] = [
  { id: 'visual', name: '1. Con el ábaco', desc: 'Mueves las cuentas. Puedes pedir el movimiento, pero ese ejercicio no suma.' },
  { id: 'transicion', name: '2. Transición', desc: 'El marco sigue ahí, las cuentas no. Escribes el resultado de cada paso.' },
  { id: 'mental', name: '3. Mental', desc: 'Sin ábaco: los números aparecen y desaparecen. Imagina las cuentas.' },
];
const same = (a: number[], b: number[]) => a.length === b.length && a.every((x, i) => x === b[i]);

export function Soroban({ path }: { path: string[] }) {
  const [, a, b] = path;
  if (a === 'libre') return <Free />;
  if (a === 'unidad') return <UnitExam key={b} id={b} />;
  if (!SORO_BY_ID[a]) return <Page title="Habilidad no encontrada" backTo="#/soroban" narrow><a className="btn" href="#/soroban">Ver el curso</a></Page>;
  if (b && SORO_MODES.some((m) => m.id === b)) return <Practice key={path.join()} id={a} mode={b as SoroMode} />;
  return <Skill key={a} id={a} />;
}

function Free() {
  const [rods, setRods] = useState(() => toRods(0, 7));
  return (
    <Page title="Ábaco libre" backTo="#/soroban" narrow>
      <p className="center num" style={{ fontSize: 44, fontWeight: 700 }} aria-live="polite">{fmt(fromRods(rods))}</p>
      <Abacus rods={rods} onChange={setRods} max={620} />
      <p className="small muted">Toca una cuenta para acercarla o alejarla de la barra. La de arriba vale 5; cada una de abajo vale 1. Los puntos claros marcan las unidades de cada grupo de tres.</p>
      <button className="btn alt" onClick={() => setRods(toRods(0, 7))}>Poner en cero</button>
    </Page>
  );
}

function Skill({ id }: { id: string }) {
  const s = SORO_BY_ID[id];
  const m = useMilestones();
  const done = m.soro[id] ?? {};
  const open = (i: number) => i === 0 || !!done[SORO_MODES[i - 1].id];
  const next = SORO_MODES.findIndex((x) => !done[x.id]);
  const [seed, setSeed] = useState(1);
  const demo = useMemo(() => s.gen(new Rng(`demo|${id}|${seed}`), 1), [s, id, seed]);
  return (
    <Page title={s.name} backTo="#/soroban" narrow>
      <p style={{ fontSize: 18, marginTop: -12 }}>{s.goal}</p>
      <div className="stack sm">
        {SORO_MODES.map((x, i) => (
          open(i) ? (
            <a key={x.id} className={cx('card', i === next && 'on')} href={`#/soroban/${id}/${x.id}`} style={{ padding: 14 }}>
              <span className="row between"><strong>{x.name}</strong>{done[x.id] ? <span className="tag ok"><Icon n="check" strokeWidth="3" />Aprobada</span> : <Icon n="next" width={18} />}</span>
              <span className="small muted">{x.desc}</span>
            </a>
          ) : (
            <div key={x.id} className="card" style={{ padding: 14, background: 'transparent' }}>
              <span className="row between"><strong className="muted">{x.name}</strong><Icon n="lock" width={18} style={{ color: 'var(--ink2)' }} /></span>
              <span className="small muted">Se abre al aprobar la etapa anterior.</span>
            </div>
          )
        ))}
      </div>
      <Section title="Cómo funciona">
        <ul className="bul">{s.teach.map((t) => <li key={t}>{t}</li>)}</ul>
      </Section>
      <Section title="Míralo en movimiento" action={<button className="link" onClick={() => setSeed(seed + 1)}><Icon n="repeat" width={18} />Otro</button>}>
        <Demo key={seed} p={demo} />
      </Section>
    </Page>
  );
}

function Demo({ p }: { p: SoroProblem }) {
  const moves = useMemo(() => p.stages.flatMap((s) => s.moves.map((m) => ({ m, label: s.label }))), [p]);
  const [k, setK] = useState(0);
  const rods = useMemo(() => moves.slice(0, k).reduce((r, x) => applyMove(r, x.m), p.start), [moves, k, p]);
  const cur = moves[k];
  return (
    <div className="card stack">
      <p className="center num" style={{ fontSize: 26, fontWeight: 650 }}>{p.expr}{k >= moves.length ? ` = ${fmt(p.answer)}` : ''}</p>
      <Abacus rods={rods} focus={cur?.m.rod} />
      <p className="small center" style={{ minHeight: 44 }}>
        {cur ? <><strong>{RULE_NAME[cur.m.rule]}.</strong> {cur.m.text}</> : 'Listo: así queda el resultado en el ábaco.'}
      </p>
      <button className="btn soft block" onClick={() => setK(cur ? k + 1 : 0)}>{cur ? 'Hacer este movimiento' : 'Verlo otra vez'}</button>
    </div>
  );
}

/* ───────────── práctica por etapas ───────────── */
function Practice({ id, mode }: { id: string; mode: SoroMode }) {
  const s = SORO_BY_ID[id];
  const m = useMilestones();
  const [run, setRun] = useState(0);
  const allowed = mode === 'visual' || (mode === 'transicion' ? m.soro[id]?.visual : m.soro[id]?.transicion);
  if (!allowed)
    return <Page title={s.name} backTo={`#/soroban/${id}`} narrow><p>Esta etapa se abre al aprobar la anterior.</p><a className="btn" href={`#/soroban/${id}`}>Ver las etapas</a></Page>;
  return <Round key={run} id={id} mode={mode} again={() => setRun(run + 1)} />;
}

function Round({ id, mode, again }: { id: string; mode: SoroMode; again: () => void }) {
  const s = SORO_BY_ID[id];
  const m = useMilestones();
  const sid = useRef(newSid());
  const list = useMemo(() => {
    const r = new Rng();
    const seen = new Set<string>();
    return Array.from({ length: N }, (_, i) => {
      const lvl = i < 3 ? 1 : i < 6 ? 2 : 3;
      let p = s.gen(r, lvl);
      for (let t = 0; t < 20 && seen.has(p.expr); t++) p = s.gen(r, lvl);
      seen.add(p.expr);
      return p;
    });
  }, [s]);
  const [i, setI] = useState(0);
  const [quit, setQuit] = useState(false);
  const [end, setEnd] = useState<{ ok: number; xp: number; ms: number } | null>(null);
  const acc = useRef({ ok: 0, xp: 0, ms: 0, run: 0, best: 0 });

  const done = useCallback(
    (ok: boolean, ms: number, given: string) => {
      const a = acc.current;
      // Con el ábaco a la vista no se mide la habilidad mental: cuenta como práctica asistida.
      const e = soroFrom(list[i], Math.min(10, s.lvl + (mode === 'mental' ? 1 : 0)));
      a.xp += record({ e, given, ok, ms, mode: 'leccion', sid: sid.current, hint: mode === 'visual', noTime: mode !== 'mental', retry: true });
      a.ms += ms;
      if (ok) {
        a.ok++;
        a.best = Math.max(a.best, ++a.run);
      } else a.run = 0;
      if (i + 1 < N) return setI(i + 1);
      const pass = a.ok >= NEED;
      const gain = pass && !m.soro[id]?.[mode] ? 25 : 0;
      addEvents([
        { type: 'sesion', xp: 0, mode: 'soroban', n: N, ok: a.ok, ms: a.ms, avg: Math.round(a.ms / N), best: a.best, score: a.ok, cfgKey: `soro|${id}|${mode}`, pass },
        { type: 'nodo', xp: gain, node: `soro:${id}:${mode}`, pass, acc: a.ok / N, ratio: 0 },
      ]);
      beep('end');
      setEnd({ ok: a.ok, xp: a.xp + gain, ms: a.ms });
    },
    [i, list, id, mode, m, s],
  );

  if (end) {
    const pass = end.ok >= NEED;
    const k = SORO_MODES.findIndex((x) => x.id === mode);
    const nxt = SORO_MODES[k + 1];
    const map = stepLink(nextStep(m));
    return (
      <Page narrow>
        <header className="stack sm" data-summary>
          <p className="muted">{s.name} · {SORO_MODES[k].name.slice(3)}</p>
          <h1>{pass ? 'Etapa aprobada' : 'Una ronda más'}</h1>
          <p>{pass ? `${end.ok} de ${N} ejercicios limpios.` : `Llevas ${end.ok} de ${N} y se necesitan ${NEED}. Los números cambian en cada ronda.`}</p>
        </header>
        <div className="card"><div className="stats"><Stat v={pct(end.ok / N)} l="aciertos" /><Stat v={`${(end.ms / N / 1000).toFixed(1)} s`} l="por ejercicio" /><Stat v={`+${end.xp}`} l="XP" /></div></div>
        <div className="stack sm">
          {!pass ? <button className="btn block" onClick={again}>Repetir la etapa</button> : nxt ? <a className="btn block" href={`#/soroban/${id}/${nxt.id}`}>Seguir: {nxt.name.slice(3)}</a> : <a className="btn block" href={sesion({ mode: 'soroban', n: 10 })}>Soroban mental mixto</a>}
          <a className="btn alt block" href={map.href}>En tu mapa: {map.title}</a>
          <a className="btn alt block" href={`#/soroban/${id}`}>Volver a la habilidad</a>
        </div>
      </Page>
    );
  }
  const p = list[i];
  return (
    <main className="play">
      <div className="top">
        <button className="iconbtn" aria-label="Salir de la práctica" onClick={() => setQuit(true)}><Icon n="x" /></button>
        <Bar v={i / N} label="Avance de la práctica" />
        <span className="small muted num">{i + 1}/{N}</span>
      </div>
      {id === 'soro-valor' ? (
        mode === 'visual' && i % 2 === 0 ? <Visual key={i} p={p} onDone={done} form /> : <Read key={i} p={p} ms={mode === 'visual' ? null : mode === 'transicion' ? 1600 : 800} onDone={done} />
      ) : mode === 'visual' ? (
        <Visual key={i} p={p} onDone={done} />
      ) : mode === 'transicion' ? (
        <Ghost key={i} p={p} keep={i >= 4} onDone={done} />
      ) : (
        <Mental key={i} p={p} lvl={s.lvl} onDone={done} />
      )}
      <Confirm open={quit} title="¿Salir de la práctica?" body="La etapa sólo se aprueba al terminar los ocho ejercicios." yes="Salir" no="Seguir" onNo={() => setQuit(false)} onYes={() => back(`#/soroban/${id}`)} />
    </main>
  );
}

type Done = (ok: boolean, ms: number, given: string) => void;
/** Etapa visual: cada paso se valida contra el estado físico exacto de las varillas. */
function Visual({ p, onDone, form }: { p: SoroProblem; onDone: Done; form?: boolean }) {
  // Formar un número es un solo paso: no se anuncia varilla por varilla.
  const stages: Stage[] = useMemo(() => (form ? [{ label: `Forma ${fmt(p.answer)}`, moves: p.stages.flatMap((s) => s.moves), rods: p.stages[p.stages.length - 1].rods }] : p.stages), [p, form]);
  const [k, setK] = useState(0);
  const [rods, setRods] = useState(p.start);
  const [help, setHelp] = useState(false);
  const used = useRef(false);
  const t0 = useRef(performance.now());
  const st = stages[k];
  const div = p.skill === 'soro-div';
  const change = (r: number[]) => {
    setRods(r);
    if (st && same(r, st.rods)) {
      beep('tick');
      setHelp(false);
      setK(k + 1);
    }
  };
  const base = k ? stages[k - 1].rods : p.start;
  return (
    <>
      <div className="stage" style={{ gap: 10 }}>
        <p className={cx('expr', 'long')} data-soro={p.expr}>{form ? `Forma ${fmt(p.answer)}` : p.expr}{!st && !form ? ` = ${fmt(p.answer)}` : ''}</p>
        {!form && (
          <p style={{ minHeight: 28, fontWeight: 650, fontSize: 19 }} role="status">{st ? <>{stages.length > 1 && <span className="muted small">Paso {k + 1} de {stages.length}: </span>}{st.label}</> : 'Resultado correcto'}</p>
        )}
        <Abacus rods={rods} onChange={st ? change : undefined} focus={help ? st?.moves[0]?.rod : undefined} split={div ? String(p.expr.split(' ')[0]).length : undefined} />
      </div>
      {help && st && (
        <div className="small" style={{ padding: '6px 4px' }} data-help>
          <strong>{RULE_NAME[st.moves.reduce((a, m) => (m.rule === 'directa' ? a : m), st.moves[0]).rule]}.</strong>
          <ol style={{ paddingLeft: 4 }}>{st.moves.map((m, i) => <li key={i}>{m.text}</li>)}</ol>
        </div>
      )}
      {st ? (
        <div className="duo">
          <button className="btn alt" onClick={() => { used.current = true; setHelp(true); setRods(base); }}>Ver movimiento</button>
          <button className="btn alt" disabled={same(rods, base)} onClick={() => setRods(base)}>Rehacer paso</button>
        </div>
      ) : (
        <button className="btn block" data-next autoFocus onClick={() => onDone(!used.current, Math.round(performance.now() - t0.current), used.current ? 'con ayuda' : String(p.answer))}>{used.current ? 'Siguiente (contó como práctica)' : 'Siguiente'}</button>
      )}
    </>
  );
}

const numEx = (p: SoroProblem, v: string, ask: string): Exercise => ({ key: `${p.expr}|${ask}|${v}`, cat: 'soroban', tech: p.skill, lvl: 1, expr: '', ask, ans: { k: 'num', v }, steps: [], ms: 4000 });

/** Lectura: el ábaco se muestra un instante (o queda fijo) y se escribe el número. */
function Read({ p, ms, onDone }: { p: SoroProblem; ms: number | null; onDone: Done }) {
  const [on, setOn] = useState(true);
  const [res, setRes] = useState<{ ok: boolean; ms: number; given: string } | null>(null);
  const rods = p.stages[p.stages.length - 1].rods;
  useEffect(() => {
    if (ms === null) return;
    const t = setTimeout(() => setOn(false), ms + rods.length * 120);
    return () => clearTimeout(t);
  }, [ms, rods.length]);
  if (res) return <Reveal ok={res.ok} rods={rods} text={res.ok ? 'Bien leído' : `Eran ${fmt(p.answer)}`} onNext={() => onDone(res.ok, res.ms, res.given)} />;
  if (ms !== null && on) return <div className="stage"><p className="muted">Lee el número</p><Abacus rods={rods} /></div>;
  return (
    <GhostAsk e={numEx(p, String(p.answer), '¿Qué número muestra?')} rods={rods} ghost={ms !== null} onAnswer={(ok, t, g) => setRes({ ok, ms: t, given: g })} />
  );
}
function GhostAsk({ e, rods, ghost, onAnswer, top }: { e: Exercise; rods: number[]; ghost: boolean; onAnswer: (ok: boolean, ms: number, given: string) => void; top?: ReactNode }) {
  return (
    <>
      <div className="ghostbox">
        {top}
        <Abacus rods={rods} ghost={ghost} max={270} />
      </div>
      <Solve e={{ ...e, text: ' ' }} onAnswer={(r) => { const ok = r.given === (e.ans as { v: string }).v; beep(ok ? 'ok' : 'no'); onAnswer(ok, r.ms, r.given); }} />
    </>
  );
}
function Reveal({ ok, rods, text, note, onNext }: { ok: boolean; rods: number[]; text: string; note?: ReactNode; onNext: () => void }) {
  return (
    <>
      <div className="stage">
        <p className={cx('given', ok ? 'ok' : 'no')} style={{ fontSize: 24 }}>{text}</p>
        <Abacus rods={rods} />
        {note}
      </div>
      <button className="btn block" data-next autoFocus onClick={onNext}>Siguiente</button>
    </>
  );
}
/** Transición: se ve el punto de partida, las cuentas se ocultan y se escribe cada estado. */
function Ghost({ p, keep, onDone }: { p: SoroProblem; keep: boolean; onDone: Done }) {
  // Multiplicación y división se siguen completas; en sumas y restas se verifica cada paso.
  const whole = p.skill === 'soro-div' || p.skill === 'soro-mul';
  const stages = useMemo(() => (whole ? [{ ...p.stages[p.stages.length - 1], label: p.expr }] : p.stages), [p, whole]);
  const start = fromRods(p.start);
  const [k, setK] = useState(whole ? 0 : -1);
  const [wrong, setWrong] = useState<string | null>(null);
  const bad = useRef(false);
  const ms = useRef(0);
  const last = useRef('');
  if (k === -1)
    return (
      <>
        <div className="stage"><p className="muted">Fija esta imagen</p><Abacus rods={p.start} /><p className="given">{fmt(start)}</p></div>
        <button className="btn block" data-next autoFocus onClick={() => setK(0)}>Ocultar las cuentas</button>
      </>
    );
  const finish = () => onDone(!bad.current, ms.current, last.current);
  if (k >= stages.length) return <Reveal ok={!bad.current} rods={p.stages[p.stages.length - 1].rods} text={`${p.expr} = ${fmt(p.answer)}`} note={whole ? <p className="small muted">{p.stages.map((s) => s.label.replace(/: resta.*/, '')).join(' · ')}</p> : undefined} onNext={finish} />;
  const st = stages[k];
  if (wrong !== null)
    return (
      <Reveal ok={false} rods={st.rods} text={whole ? `Era ${fmt(p.answer)}` : `${st.label} → ${fmt(fromRods(st.rods))}`}
        note={!whole ? <p className="small">{st.moves.map((m) => m.text).join(' ')}</p> : undefined} onNext={() => { setWrong(null); setK(k + 1); }} />
    );
  const target = whole ? p.answer : fromRods(st.rods);
  return (
    <GhostAsk key={k} e={numEx(p, String(target), whole ? 'Resuélvelo imaginando las cuentas' : '¿Qué muestra ahora?')} rods={k ? stages[k - 1].rods : p.start} ghost={keep || k === 0 || whole}
      top={<p className="center" style={{ fontSize: 34, fontWeight: 700, fontVariantNumeric: 'tabular-nums' }} data-soro={p.expr} data-target={target}>{st.label}</p>}
      onAnswer={(ok, t, g) => {
        ms.current += t;
        last.current = g;
        if (ok) setK(k + 1);
        else {
          bad.current = true;
          setWrong(g);
        }
      }} />
  );
}
function Mental({ p, lvl, onDone }: { p: SoroProblem; lvl: number; onDone: Done }) {
  const e = useMemo(() => soroFrom(p, lvl), [p, lvl]);
  const [res, setRes] = useState<{ ok: boolean; ms: number; given: string } | null>(null);
  if (res) return <Reveal ok={res.ok} rods={p.stages[p.stages.length - 1].rods} text={`${p.expr} = ${fmt(p.answer)}`} onNext={() => onDone(res.ok, res.ms, res.given)} />;
  return <Solve e={e} onAnswer={(r) => { const ok = r.given === String(p.answer); beep(ok ? 'ok' : 'no'); setRes({ ok, ms: r.ms, given: r.given }); }} />;
}

/* ───────────── evaluación de una unidad de soroban ───────────── */
function UnitExam({ id }: { id: string }) {
  const u = UNIT_BY_ID[id];
  const m = useMilestones();
  const [run, setRun] = useState(0);
  if (!u || !unitOpen(u, m)) return <Page title="Evaluación no disponible" backTo="#/aprender" narrow><p>Aprueba primero la unidad anterior.</p><a className="btn" href="#/aprender">Volver al mapa</a></Page>;
  return <UnitRun key={run} id={id} again={() => setRun(run + 1)} />;
}
function UnitRun({ id, again }: { id: string; again: () => void }) {
  const u = UNIT_BY_ID[id];
  const m = useMilestones();
  const list = useMemo(() => {
    const r = new Rng();
    return Array.from({ length: UN }, (_, i) => SORO_BY_ID[u.nodes[i % u.nodes.length].id].gen(r, i < 5 ? 1 : 2));
  }, [u]);
  const [i, setI] = useState(-1);
  const [rods, setRods] = useState<number[]>([]);
  const [res, setRes] = useState<boolean | null>(null);
  const [quit, setQuit] = useState(false);
  const acc = useRef({ ok: 0, xp: 0, ms: 0, t0: 0, sid: newSid() });
  const [end, setEnd] = useState<{ ok: number; xp: number } | null>(null);
  const load = (k: number) => {
    setI(k);
    setRods(list[k].start);
    setRes(null);
    acc.current.t0 = performance.now();
  };
  if (end) {
    const pass = end.ok >= UNEED;
    const map = stepLink(nextStep(m));
    return (
      <Page narrow>
        <header className="stack sm" data-summary><p className="muted">Evaluación · {u.name}</p><h1>{pass ? 'Unidad aprobada' : 'Todavía no'}</h1><p>{end.ok} de {UN} correctos. Se aprueba con {UNEED}. Ganaste {end.xp} XP.</p></header>
        <div className="stack sm">
          {pass ? <a className="btn block" href={map.href}>Continuar: {map.title}</a> : <button className="btn block" onClick={again}>Intentar de nuevo</button>}
          <a className="btn alt block" href="#/aprender">Volver al mapa</a>
        </div>
      </Page>
    );
  }
  if (i < 0)
    return (
      <Page title={u.name} backTo="#/aprender" narrow>
        <p>Evaluación sobre el ábaco: {UN} ejercicios sin ayuda. Deja el resultado final en las varillas y compruébalo. Apruebas con {UNEED}.</p>
        <button className="btn block" onClick={() => load(0)}>Comenzar</button>
      </Page>
    );
  const p = list[i];
  const target = p.stages[p.stages.length - 1].rods;
  const form = p.skill === 'soro-valor';
  const verify = () => {
    const a = acc.current;
    const ok = same(rods, target);
    const ms = Math.round(performance.now() - a.t0);
    a.ms += ms;
    if (ok) a.ok++;
    a.xp += record({ e: soroFrom(p, SORO_BY_ID[p.skill].lvl), given: String(fromRods(rods)), ok, ms, mode: 'unidad', sid: a.sid, hint: true, noTime: true, retry: true });
    beep(ok ? 'ok' : 'no');
    setRes(ok);
  };
  const next = () => {
    if (i + 1 < UN) return load(i + 1);
    const a = acc.current;
    const pass = a.ok >= UNEED;
    const gain = pass && !m.units.has(id) ? 100 : 0;
    addEvents([
      { type: 'sesion', xp: 0, mode: 'unidad', n: UN, ok: a.ok, ms: a.ms, avg: Math.round(a.ms / UN), best: 0, score: a.ok, cfgKey: `soro-unidad|${id}`, pass },
      { type: 'nodo', xp: gain, node: `unidad:${id}`, pass, acc: a.ok / UN, ratio: 0 },
    ]);
    beep('end');
    setEnd({ ok: a.ok, xp: a.xp + gain });
  };
  return (
    <main className="play">
      <div className="top">
        <button className="iconbtn" aria-label="Salir de la evaluación" onClick={() => setQuit(true)}><Icon n="x" /></button>
        <Bar v={i / UN} label="Avance de la evaluación" />
        <span className="small muted num">{i + 1}/{UN}</span>
      </div>
      <div className="stage">
        <p className="expr long" data-soro={p.expr} data-target={target.join('')}>{form ? `Forma ${fmt(p.answer)}` : p.expr}</p>
        {res !== null && <p className={cx('tag', res ? 'ok' : 'bad')} style={{ fontSize: 16 }}>{res ? 'Correcto' : `Así queda ${p.expr}${form ? '' : ` = ${fmt(p.answer)}`}`}</p>}
        <Abacus rods={res === false ? target : rods} onChange={res === null ? setRods : undefined} split={p.skill === 'soro-div' ? p.expr.split(' ')[0].length : undefined} />
      </div>
      {res === null ? <button className="btn block" data-check onClick={verify}>Comprobar</button> : <button className="btn block" data-next autoFocus onClick={next}>{i + 1 < UN ? 'Siguiente' : 'Ver resultado'}</button>}
      <Confirm open={quit} title="¿Salir de la evaluación?" body="Tendrás que empezar de nuevo." yes="Salir" no="Seguir" onNo={() => setQuit(false)} onYes={() => back('#/aprender')} />
    </main>
  );
}
