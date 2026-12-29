import { useCallback, useMemo, useRef, useState } from 'react';
import { TECH } from '../content/techniques';
import { answerText, check } from '../core/answer';
import { genTech, genUnique } from '../core/gens';
import { nextStep } from '../core/progress';
import { Q } from '../core/rational';
import { Rng } from '../core/rng';
import { MASTERY } from '../core/session';
import type { Exercise, Step } from '../core/types';
import { addEvents, newSid, record, useMilestones } from '../store/store';
import { Prompt, Solve, type Reply } from '../ui/ask';
import { Icon } from '../ui/icons';
import { Bar, Confirm, Page, pct, Section, Stat } from '../ui/kit';
import { sesion, stepLink } from '../core/plan';
import { Expr, Steps, val } from '../ui/math';
import { back } from '../ui/router';
import { LastLine, MissList, missOf, Solution, type Last, type Miss } from '../ui/result';
import { beep } from '../ui/sound';

const GUIDED = 3;
const ALONE = 6;
const NEED = 5;

/** Un paso del método convertido en pregunta. */
function stepExercise(e: Exercise, s: Step): Exercise {
  const v = Q.of(s.a!);
  return { ...e, key: `${e.key}#${s.q}`, expr: s.q!, text: undefined, ask: undefined, unit: undefined, flash: undefined, ans: v.decimals() === null ? { k: 'frac', v: s.a! } : { k: 'num', v: s.a! }, steps: [] };
}

export function Leccion({ id }: { id: string }) {
  const [run, setRun] = useState(0);
  if (!TECH[id])
    return <Page title="Lección no encontrada" backTo="#/aprender" narrow><a className="btn" href="#/biblioteca">Ver la biblioteca</a></Page>;
  return <Run key={id + run} id={id} again={() => setRun((r) => r + 1)} />;
}

function Run({ id, again }: { id: string; again: () => void }) {
  const t = TECH[id];
  const ms = useMilestones();
  const [phase, setPhase] = useState<'idea' | 'guia' | 'solo' | 'fin'>('idea');
  const [i, setI] = useState(0);
  const [quit, setQuit] = useState(false);
  const [res, setRes] = useState<{ ok: number; xp: number; miss: Miss[]; ms: number } | null>(null);
  const set = useMemo(() => {
    const r = new Rng();
    const seen = new Set<string>();
    return { guided: genUnique(GUIDED, () => genTech(id, 1, r), seen), alone: genUnique(ALONE, () => genTech(id, 2, r), seen) };
  }, [id]);
  const total = GUIDED + ALONE;
  const at = phase === 'idea' ? 0 : phase === 'guia' ? i : GUIDED + i;

  if (phase === 'idea') return <Idea id={id} onStart={() => setPhase('guia')} />;
  if (phase === 'fin' && res) {
    const pass = res.ok >= NEED;
    const mastered = ms.mastered.has(id);
    const next = stepLink(nextStep(ms));
    return (
      <Page narrow>
        <header className="stack sm" data-summary>
          <p className="muted">Lección guiada · {t.name}</p>
          <h1>{pass ? 'Lección aprendida' : 'Falta afianzarla'}</h1>
          <p>{pass ? `Resolviste ${res.ok} de ${ALONE} ejercicios sin ayuda.` : `Resolviste ${res.ok} de ${ALONE} sin ayuda y se necesitan ${NEED}. Repasa el método y vuelve a intentarlo.`}</p>
        </header>
        <div className="card"><div className="stats">
          <Stat v={pct(res.ok / ALONE)} l="aciertos" />
          <Stat v={`${(res.ms / ALONE / 1000).toFixed(1)} s`} l="por respuesta" />
          <Stat v={`+${res.xp}`} l="XP" />
        </div></div>
        <div className="stack sm">
          {pass && !mastered ? (
            <>
              <a className="btn block" href={sesion({ mode: 'dominio', tech: id })}>Prueba de dominio</a>
              <p className="small muted">{MASTERY.n} ejercicios más exigentes. Con {pct(MASTERY.acc)} de aciertos y buen ritmo queda dominada.</p>
              <a className="btn alt block" href={next.href}>Seguir en el mapa: {next.title}</a>
            </>
          ) : pass ? (
            <a className="btn block" href={next.href}>Seguir: {next.title}</a>
          ) : (
            <>
              <button className="btn block" onClick={again}>Repetir la lección</button>
              <a className="btn alt block" href={`#/tecnica/${id}`}>Repasar el método</a>
            </>
          )}
          <a className="btn alt block" href="#/aprender">Volver al mapa</a>
        </div>
        {res.miss.length > 0 && <Section title="Tus errores"><MissList items={res.miss} /></Section>}
      </Page>
    );
  }
  return (
    <main className="play">
      <div className="top">
        <button className="iconbtn" aria-label="Salir de la lección" onClick={() => setQuit(true)}><Icon n="x" /></button>
        <Bar v={at / total} label="Avance de la lección" />
        <span className="small muted nowrap">{phase === 'guia' ? 'Con guía' : 'Por tu cuenta'}</span>
      </div>
      {phase === 'guia' ? (
        <Guided key={i} e={set.guided[i]} last={i === GUIDED - 1} onDone={() => { if (i + 1 < GUIDED) setI(i + 1); else { setI(0); setPhase('solo'); } }} />
      ) : (
        <Alone id={id} list={set.alone} i={i} setI={setI} onEnd={(r) => { setRes(r); setPhase('fin'); }} />
      )}
      <Confirm open={quit} title="¿Salir de la lección?" body="Tendrás que empezarla de nuevo." yes="Salir" no="Seguir" onNo={() => setQuit(false)} onYes={() => back('#/aprender')} />
    </main>
  );
}

function Idea({ id, onStart }: { id: string; onStart: () => void }) {
  const t = TECH[id];
  const e = useMemo(() => t.ex(), [t]);
  const [n, setN] = useState(0);
  return (
    <Page title={t.name} backTo="#/aprender" narrow>
      <p style={{ fontSize: 18 }}>{t.idea}</p>
      <div className="card stack">
        {e.text ? <p className="word" style={{ maxWidth: 'none' }}>{e.text}</p> : <p className="expr long"><Expr s={e.expr} /></p>}
        {n > 0 && <Steps steps={e.steps.slice(0, n)} />}
        {n < e.steps.length ? (
          <button className="btn soft block" onClick={() => setN(n + 1)}>{n === 0 ? 'Ver el primer paso' : 'Siguiente paso'}</button>
        ) : (
          <p>Resultado: <strong>{answerText(e)}</strong></p>
        )}
      </div>
      <Section title="Por qué funciona">
        <p>{t.why}</p>
        <p className="rule">{t.rule}</p>
      </Section>
      <div className="stack sm">
        <button className="btn block" onClick={onStart}>Practicar con guía</button>
        <p className="small muted center">{GUIDED} ejercicios paso a paso y luego {ALONE} por tu cuenta.</p>
      </div>
    </Page>
  );
}

function Guided({ e, last, onDone }: { e: Exercise; last: boolean; onDone: () => void }) {
  const direct = e.ans.k === 'choice' || !e.steps.some((s) => s.q && !s.ap);
  const ask = useCallback((s: Step) => !!s.q && !s.ap, []);
  // Los pasos que sólo explican se muestran junto con el siguiente que se responde.
  const nextAsk = (from: number) => {
    let k = from;
    while (k < e.steps.length && !ask(e.steps[k])) k++;
    return k;
  };
  const [k, setK] = useState(() => (direct ? 0 : nextAsk(0)));
  const [tries, setTries] = useState(0);
  const [note, setNote] = useState<{ ok: boolean; text: string } | null>(null);
  const [sol, setSol] = useState<Last | null>(null);
  const done = !direct && k >= e.steps.length;

  const reply = (r: Reply) => {
    const s = stepExercise(e, e.steps[k]);
    const v = check(s.ans, r.given);
    beep(v.ok ? 'ok' : 'no');
    if (v.ok || tries >= 1) {
      setNote({ ok: v.ok, text: v.ok ? 'Bien' : `Era ${val(e.steps[k].a!)}. Sigue con ese resultado.` });
      setTries(0);
      setK(nextAsk(k + 1));
    } else {
      setTries(1);
      setNote({ ok: false, text: v.note ?? 'No es correcto. Inténtalo una vez más.' });
    }
  };
  if (direct)
    return sol ? (
      <><div className="stage"><Prompt e={sol.e} done /></div><Solution last={sol} onNext={onDone} label={last ? 'Ahora por tu cuenta' : 'Siguiente'} /></>
    ) : (
      <Solve e={e} onAnswer={(r) => { const v = check(e.ans, r.given); beep(v.ok ? 'ok' : 'no'); setSol({ e, given: r.given, v, ms: r.ms }); }} below={<div style={{ minHeight: 40 }} />} />
    );
  return (
    <>
      <div className="guide">
        <p className={e.text ? 'word' : 'expr long'} style={e.text ? { fontSize: 18 } : undefined}>{e.text ?? <Expr s={e.expr} />}</p>
        <Steps steps={e.steps.slice(0, Math.min(k, e.steps.length))} />
      </div>
      {done ? (
        <>
          <div className="stage"><p className="given ok">{answerText(e)}</p></div>
          <button className="btn block" onClick={onDone} autoFocus data-next>{last ? 'Ahora por tu cuenta' : 'Siguiente ejemplo'}</button>
        </>
      ) : (
        <Solve key={`${k}-${tries}`} e={{ ...stepExercise(e, e.steps[k]), ask: e.steps[k].t }} onAnswer={reply}
          below={<p className="center small" style={{ minHeight: 34, color: note ? (note.ok ? 'var(--pri)' : 'var(--bad)') : undefined, fontWeight: 600 }} role="status">{note?.text ?? ''}</p>} />
      )}
    </>
  );
}

function Alone({ id, list, i, setI, onEnd }: { id: string; list: Exercise[]; i: number; setI: (n: number) => void; onEnd: (r: { ok: number; xp: number; miss: Miss[]; ms: number }) => void }) {
  const ms = useMilestones();
  const sid = useRef(newSid());
  const acc = useRef({ ok: 0, xp: 0, miss: [] as Miss[], ms: 0, ratio: 0, run: 0, best: 0 });
  const [last, setLast] = useState<Last | null>(null);
  const [sheet, setSheet] = useState(false);
  const advance = () => {
    setSheet(false);
    if (i + 1 < list.length) return setI(i + 1);
    const a = acc.current;
    const pass = a.ok >= NEED;
    const gain = pass && !ms.lessons.has(id) ? 30 : 0;
    addEvents([
      { type: 'sesion', xp: 0, mode: 'leccion', n: list.length, ok: a.ok, ms: a.ms, avg: Math.round(a.ms / list.length), best: a.best, score: a.ok, cfgKey: `leccion|${id}`, pass },
      { type: 'nodo', xp: gain, node: `leccion:${id}`, pass, acc: a.ok / list.length, ratio: a.ratio / list.length },
    ]);
    beep('end');
    onEnd({ ok: a.ok, xp: a.xp + gain, miss: a.miss, ms: a.ms });
  };
  const reply = (r: Reply) => {
    const e = list[i];
    const v = check(e.ans, r.given);
    const a = acc.current;
    a.xp += record({ e, given: r.given, ok: v.ok, ms: r.ms, mode: 'leccion', sid: sid.current, noTime: r.hidden });
    a.ms += r.ms;
    a.ratio += r.ms / e.ms;
    if (v.ok) {
      a.ok++;
      a.best = Math.max(a.best, ++a.run);
    } else {
      a.run = 0;
      a.miss.push(missOf(e, r.given, r.ms));
    }
    beep(v.ok ? 'ok' : 'no');
    setLast({ e, given: r.given, v, ms: r.ms });
    if (v.ok && i + 1 < list.length) setI(i + 1);
    else setSheet(true);
  };
  return sheet && last ? (
    <><div className="stage"><Prompt e={last.e} done /></div><Solution last={last} onNext={advance} label={i + 1 < list.length ? 'Siguiente' : 'Ver resultado'} /></>
  ) : (
    <Solve key={i} e={list[i]} onAnswer={reply} below={<LastLine last={last} />} />
  );
}
