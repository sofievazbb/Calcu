import { useCallback, useEffect, useMemo, useReducer, useRef, useState } from 'react';
import { RANKS } from '../content/path';
import { TECH, techName } from '../content/techniques';
import { check } from '../core/answer';
import { mmss, secs, shortDate } from '../core/dates';
import { buildReport, DIAG_LIMIT_MS, Diagnostic, dayPlan, Q_LIMIT_MS } from '../core/diagnostic';
import { reportItem } from '../core/exams';
import type { DiagReport } from '../core/model';
import { nextStep } from '../core/progress';
import { CAT_NAME, DIAG_CATS, type Category } from '../core/types';
import { addEvents, askPersist, firstDiag, lastDiag, newSid, record, useMilestones, useStore } from '../store/store';
import { Solve, type Reply } from '../ui/ask';
import { Row } from '../ui/charts';
import { Icon } from '../ui/icons';
import { Bar, Confirm, cx, Page, pct, Section, Stat } from '../ui/kit';
import { stepLink } from '../core/plan';
import { go, replace } from '../ui/router';
import { beep } from '../ui/sound';

export function Diagnostico({ sub }: { sub?: string }) {
  const [on, setOn] = useState(false);
  if (sub === 'resultado') return <Resultado />;
  return on ? <Run onExit={() => go('#/')} /> : <Intro onStart={() => { void askPersist(); setOn(true); }} />;
}
function Intro({ onStart }: { onStart: () => void }) {
  const prev = useStore((s) => lastDiag(s.events));
  return (
    <Page title="Examen diagnóstico" backTo="#/" narrow>
      <p style={{ fontSize: 18 }}>48 preguntas en 12 categorías. Empieza en dificultad media y se ajusta con cada respuesta, así que encontrarás ejercicios fáciles y otros que no alcanzarás a resolver.</p>
      <ul className="stack">
        {[
          `Toma entre 10 y 15 minutos. Al llegar a ${DIAG_LIMIT_MS / 60000} minutos termina solo.`,
          `Cada pregunta tiene ${Q_LIMIT_MS / 1000} segundos. Si no la sabes, pulsa «No la sé»: es mejor que adivinar.`,
          'Hazlo sin papel ni calculadora y en un lugar tranquilo.',
          'Verás algunas secuencias de números que aparecen y desaparecen. Espera a que terminen para responder.',
        ].map((t) => <li key={t} className="row" style={{ alignItems: 'start' }}><Icon n="check" style={{ color: 'var(--mark)', flex: 'none', marginTop: 2 }} />{t}</li>)}
      </ul>
      {prev && <p className="small muted">Tu último diagnóstico fue el {shortDate(prev.day)}. Repetirlo actualiza tu nivel por categoría; el primero se conserva como punto de comparación.</p>}
      <div className="stack sm">
        <button className="btn block" onClick={onStart}>Comenzar</button>
        {prev && <a className="btn alt block" href="#/diagnostico/resultado">Ver mi perfil actual</a>}
      </div>
    </Page>
  );
}

function Run({ onExit }: { onExit: () => void }) {
  const d = useMemo(() => new Diagnostic(), []);
  const sid = useRef(newSid());
  const t0 = useRef(Date.now());
  const closed = useRef(false);
  const [, bump] = useReducer((x: number) => x + 1, 0);
  const [quit, setQuit] = useState(false);
  const finish = useCallback(() => {
    if (closed.current) return;
    closed.current = true;
    const total = Math.min(DIAG_LIMIT_MS, Date.now() - t0.current);
    addEvents([{ type: 'diagnostico', xp: 50, report: buildReport(d.items, total) }]);
    beep('end');
    replace('#/diagnostico/resultado');
  }, [d]);
  const left = DIAG_LIMIT_MS - (Date.now() - t0.current);
  useEffect(() => {
    const t = setInterval(() => {
      if (Date.now() - t0.current >= DIAG_LIMIT_MS) finish();
      bump();
    }, 500);
    return () => clearInterval(t);
  }, [finish]);
  const onAnswer = useCallback(
    (r: Reply) => {
      const e = d.current;
      const ok = check(e.ans, r.given).ok;
      record({ e, given: r.given, ok, ms: r.ms, mode: 'diagnostico', sid: sid.current, noTime: r.hidden });
      d.record(reportItem(e, { given: r.given, ok, ms: r.ms }));
      if (d.done) finish();
      else bump();
    },
    [d, finish],
  );
  const n = d.items.length;
  return (
    <main className="play">
      <div className="top">
        <button className="iconbtn" aria-label="Salir del diagnóstico" onClick={() => setQuit(true)}><Icon n="x" /></button>
        <Bar v={n / d.total} label="Avance del diagnóstico" />
        <span className="small muted num">{n + 1}/{d.total}</span>
        <span className={cx('clock', left < 60000 && 'low')} role="timer">{mmss(left)}</span>
      </div>
      {!d.done && (
        <Ask key={n} e={d.current} onAnswer={onAnswer} />
      )}
      <Confirm open={quit} title="¿Salir del diagnóstico?" body={n >= 24 ? 'Ya respondiste la mitad: puedes terminar y obtener tu perfil con lo que llevas.' : 'Necesitas al menos 24 respuestas para obtener un perfil confiable.'} yes={n >= 24 ? 'Terminar y ver mi perfil' : 'Salir sin perfil'} no="Seguir" onNo={() => setQuit(false)} onYes={() => { setQuit(false); if (n >= 24) finish(); else onExit(); }} />
    </main>
  );
}
function Ask({ e, onAnswer }: { e: Diagnostic['current']; onAnswer: (r: Reply) => void }) {
  const t = useRef(performance.now());
  return (
    <Solve
      e={e}
      onAnswer={onAnswer}
      limitMs={Q_LIMIT_MS}
      below={<div className="center" style={{ display: 'grid' }}><button className="link" style={{ justifySelf: 'center' }} data-skip onClick={() => onAnswer({ given: '', ms: Math.round(performance.now() - t.current), hidden: false })}>No la sé</button></div>}
    />
  );
}

export function SkillRows({ now, from }: { now: Partial<Record<Category, number>>; from?: DiagReport['ratings'] }) {
  return (
    <div>
      {DIAG_CATS.filter((c) => now[c] !== undefined).map((c) => (
        <Row key={c} name={CAT_NAME[c]} v={now[c]!} from={from?.[c]} text={Math.min(10, now[c]!).toFixed(1)} />
      ))}
    </div>
  );
}

function Resultado() {
  const ev = useStore((s) => lastDiag(s.events));
  const first = useStore((s) => firstDiag(s.events));
  const m = useMilestones();
  if (!ev) return <Page title="Perfil de habilidades" backTo="#/" narrow><p>Todavía no haces el examen diagnóstico.</p><a className="btn" href="#/diagnostico">Hacer el diagnóstico</a></Page>;
  const r = ev.report;
  const rank = RANKS[r.rank - 1];
  const step = stepLink(nextStep(m));
  const tasks = dayPlan(0, r.focus, step);
  return (
    <Page title="Tu perfil" backTo="#/" narrow>
      <div className="band stack" data-diag-result>
        <p className="muted">Categoría asignada</p>
        <p style={{ fontSize: 32, fontWeight: 750, fontStretch: '112%', lineHeight: 1.1 }}>{rank.name}</p>
        <p style={{ fontSize: 17 }}>{r.summary}</p>
      </div>
      <div className="card"><div className="stats">
        <Stat v={pct(r.n ? r.ok / r.n : 0)} l={`${r.ok} de ${r.n} aciertos`} />
        <Stat v={secs(r.avgMs)} l="por respuesta" />
        <Stat v={`${r.maxLvl}/10`} l="dificultad máxima" />
        <Stat v={pct(r.multiStep)} l="en varios pasos" />
        <Stat v={mmss(r.totalMs)} l="tiempo total" />
      </div></div>
      <Section title="Habilidad por categoría">
        <p className="small muted">Escala de 0 a 10. Combina la dificultad de lo que resolviste, tus aciertos y tu rapidez.{first && first.id !== ev.id ? ' La marca vertical es tu diagnóstico inicial.' : ''}</p>
        <SkillRows now={r.ratings} from={first && first.id !== ev.id ? first.report.ratings : undefined} />
        <Detail r={r} />
      </Section>
      <Section title="Tu plan">
        <p>Cada día tendrás tres tareas cortas que se adaptan a tus resultados. Hoy:</p>
        <ol className="list">
          {tasks.map((t) => (
            <li key={t.id}><a className="item" href={t.href}><span className="grow"><strong>{t.title}</strong><span className="small muted" style={{ display: 'block' }}>{t.why}</span></span><span className="small muted nowrap">{t.mins} min</span><Icon n="next" width={18} /></a></li>
          ))}
        </ol>
      </Section>
      {r.focus.length > 0 && (
        <Section title="Técnicas que más te ayudarán">
          <ul className="list">
            {r.focus.slice(0, 6).map((t) => <li key={t}><a className="item" href={TECH[t] ? `#/leccion/${t}` : `#/sesion?mode=memoria&tech=${t}&n=10`}><span className="grow"><strong>{techName(t)}</strong>{TECH[t] && <span className="small muted" style={{ display: 'block' }}>{TECH[t].short}</span>}</span><Icon n="next" width={18} /></a></li>)}
          </ul>
        </Section>
      )}
      <a className="btn block" href="#/">Ir al inicio</a>
    </Page>
  );
}
function Detail({ r }: { r: DiagReport }) {
  return (
    <details>
      <summary><Icon n="next" /> Detalle por categoría</summary>
      <table>
        <thead><tr><th>Categoría</th><th className="r">Aciertos</th><th className="r">Tiempo</th><th className="r">Nivel</th></tr></thead>
        <tbody>
          {DIAG_CATS.map((c) => {
            const xs = r.items.filter((x) => x.cat === c);
            if (!xs.length) return null;
            return (
              <tr key={c}>
                <td>{CAT_NAME[c]}</td>
                <td className="r">{xs.filter((x) => x.ok).length}/{xs.length}</td>
                <td className="r">{secs(xs.reduce((a, x) => a + x.ms, 0) / xs.length)}</td>
                <td className="r">{Math.max(0, ...xs.filter((x) => x.ok).map((x) => x.lvl)) || '–'}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </details>
  );
}
