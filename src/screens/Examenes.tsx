import { useCallback, useEffect, useMemo, useReducer, useRef, useState } from 'react';
import { RANKS, UNIT_BY_ID } from '../content/path';
import { check } from '../core/answer';
import { addDays, diffDays, longDate, mmss, secs, shortDate } from '../core/dates';
import { parallelForm } from '../core/diagnostic';
import { buildExam, buildExamReport, CAT_EXAMS, DIFF_DESC, DIFFS, examSpec, PROGRESS, weakestCats, type ExamAnswer, type ExamSpec } from '../core/exams';
import { ratio, type DiagReport, type EvOf, type ExamReport, type ReportItem } from '../core/model';
import { rankReady } from '../core/progress';
import { Rng } from '../core/rng';
import { CAT_NAME, type Category, type Exercise } from '../core/types';
import { addEvents, firstDiag, newSid, record, useMilestones, useStore } from '../store/store';
import { Solve, type Reply } from '../ui/ask';
import { Lines } from '../ui/charts';
import { Icon } from '../ui/icons';
import { Bar, Confirm, cx, Dialog, Go, Page, pct, Section, Seg, Stat } from '../ui/kit';
import { sesion } from '../core/plan';
import { go, replace, useRoute } from '../ui/router';
import { LastLine, MissList, TechAdvice, type Last } from '../ui/result';
import { beep } from '../ui/sound';

type ExamEv = EvOf<'examen'>;
const exams = (evs: ReturnType<typeof useStore.getState>['events']) => evs.filter((e) => e.type === 'examen') as ExamEv[];
const goodDiff = (r: number) => Math.min(4, Math.max(1, r <= 1 ? 1 : r <= 3 ? 2 : r <= 4 ? 3 : 4));

export function Examenes() {
  const events = useStore((s) => s.events);
  const today = useStore((s) => s.today);
  const m = useMilestones();
  const [d, setD] = useState(goodDiff(m.rank));
  const list = useMemo(() => exams(events).reverse(), [events]);
  const diag = firstDiag(events);
  const best = (id: string) => {
    const xs = list.filter((e) => e.report.specId === id);
    return xs.length ? Math.max(...xs.map((e) => e.report.score)) : null;
  };
  const End = ({ id }: { id: string }) => (best(id) !== null ? <span className="tag num">Mejor: {best(id)}</span> : null);
  return (
    <Page title="Exámenes">
      <Section title="Dificultad">
        <Seg label="Dificultad" value={d} onChange={setD} options={DIFFS.map((l, i) => ({ v: i + 1, l }))} />
        <p className="small muted">{DIFF_DESC[d - 1]}</p>
      </Section>
      <div className="cols">
        <div className="stack lg">
          <a className="card on" href={`#/examen/general_${d}`}>
            <div className="row between"><h2>Examen general</h2><End id={`general_${d}`} /></div>
            <p className="muted" style={{ marginTop: 4 }}>30 preguntas de diez categorías en {examSpec(`general_${d}`)!.limitMs! / 60000} minutos. Puedes saltar preguntas y volver a ellas.</p>
          </a>
          <Section title="Por categoría">
            <ul className="list twocol">
              {CAT_EXAMS.map((c) => <li key={c.id}><Go href={`#/examen/cat_${c.id}_${d}`} title={c.name} sub={`20 preguntas · ${c.limits[d - 1]} min`} end={<End id={`cat_${c.id}_${d}`} />} /></li>)}
            </ul>
          </Section>
          <Section title="Velocidad">
            <p className="small muted">Todas las operaciones correctas que logres antes de que termine el tiempo.</p>
            <div className="grid3">
              {[1, 3, 5, 10].map((x) => (
                <a key={x} className="card" href={`#/examen/vel_${x}_${d}`}><strong style={{ fontSize: 22 }}>{x} min</strong><span className="small muted" style={{ display: 'block' }}>{best(`vel_${x}_${d}`) !== null ? `Mejor: ${best(`vel_${x}_${d}`)}` : 'Sin intentos'}</span></a>
              ))}
            </div>
          </Section>
          <a className="card" href={`#/examen/pre_${d}`}>
            <div className="row between"><h3>Precisión</h3><End id={`pre_${d}`} /></div>
            <p className="small muted">25 preguntas sin reloj. Sólo cuenta acertar: se aprueba con 90%.</p>
          </a>
        </div>
        <div className="stack lg">
          <Section title="Progreso contra tu inicio">
            {!diag ? (
              <div className="card stack"><p>Repiten tu diagnóstico con preguntas nuevas de la misma dificultad, para medir cuánto avanzaste.</p><a className="btn" href="#/diagnostico">Hacer el diagnóstico primero</a></div>
            ) : (
              <ul className="list">
                {PROGRESS.map((p) => {
                  const last = list.find((e) => e.report.specId === p.id);
                  const due = addDays(last?.day ?? diag.day, p.days);
                  const wait = diffDays(today, due);
                  return <li key={p.id}><Go href={`#/examen/${p.id}`} title={`${p.name}: cada ${p.days} días`} sub={wait <= 0 ? `${p.desc} Ya te toca.` : `${p.desc} Sugerido el ${shortDate(due)}.`} end={wait <= 0 ? <span className="tag gold">Toca</span> : undefined} /></li>;
                })}
              </ul>
            )}
          </Section>
          <Section title="Ascenso">
            {m.crown ? <p>Aprobaste el examen final. Tienes la categoría máxima.</p> : rankReady(m.rank, m) ? (
              <Go href={`#/examen/ascenso_${m.rank}`} title={`Examen de ascenso: ${RANKS[m.rank - 1].name}`} sub="Todas las unidades aprobadas. Ya puedes presentarlo." />
            ) : <p className="small muted">Se habilita cuando apruebes las unidades de {RANKS[m.rank - 1].name}: llevas {RANKS[m.rank - 1].units.filter((u) => m.units.has(UNIT_BY_ID[u.id].id)).length} de {RANKS[m.rank - 1].units.length}. <a className="link" style={{ minHeight: 0 }} href="#/aprender">Ver el mapa</a></p>}
          </Section>
          <Section title="Historial">
            {list.length === 0 ? <p className="small muted">Aquí quedarán todos tus exámenes para repetirlos y compararlos.</p> : <History list={list} />}
          </Section>
        </div>
      </div>
    </Page>
  );
}
function History({ list }: { list: ExamEv[] }) {
  const [n, setN] = useState(6);
  return (
    <>
      <ul className="list">
        {list.slice(0, n).map((e) => <li key={e.id}><Go href={`#/reporte/${e.id}`} title={e.report.title} sub={`${longDate(e.ts)} · ${pct(e.report.n ? e.report.ok / e.report.n : 0)} de aciertos`} end={<strong className="num" style={{ fontSize: 20 }}>{e.report.score}</strong>} /></li>)}
      </ul>
      {list.length > n && <button className="link" onClick={() => setN(n + 12)}>Ver más</button>}
    </>
  );
}

/* ───────────── presentación ───────────── */
interface Paper {
  spec: ExamSpec;
  exercises: Exercise[];
}
function progressSpec(id: string, n: number): ExamSpec | null {
  const p = PROGRESS.find((x) => x.id === id);
  return p ? { id, kind: 'progreso', title: `Progreso ${p.name.toLowerCase()}`, desc: p.desc, diff: 0, n, limitMs: null, nav: false, groups: [], lvls: [1, 10], passAcc: 0 } : null;
}
export function Examen({ id }: { id: string }) {
  const { query, raw } = useRoute();
  const events = useStore((s) => s.events);
  const m = useMilestones();
  const again = query.get('repetir');
  const [paper, setPaper] = useState<Paper | null>(null);
  const prog = PROGRESS.find((p) => p.id === id);
  const diag = firstDiag(events);
  const spec = prog ? progressSpec(id, prog.perCat * 12) : examSpec(id);
  const src = again ? exams(events).find((e) => e.id === again) : undefined;
  if (!spec || (prog && !diag))
    return <Page title={prog ? 'Falta tu diagnóstico' : 'Examen no encontrado'} backTo="#/examenes" narrow><a className="btn" href={prog ? '#/diagnostico' : '#/examenes'}>{prog ? 'Hacer el diagnóstico' : 'Ver exámenes'}</a></Page>;
  if (spec.kind === 'ascenso' && !(Number(id.split('_')[1]) === m.rank && rankReady(m.rank, m)) && !(Number(id.split('_')[1]) < m.rank))
    return <Page title={spec.title} backTo="#/examenes" narrow><p>Este examen se habilita al aprobar todas las unidades de la categoría.</p><a className="btn" href="#/aprender">Ver el mapa</a></Page>;
  if (paper) return <Runner key={raw} paper={paper} />;
  const start = () => {
    if (src) return setPaper({ spec, exercises: src.report.paper });
    const prev = exams(events).filter((e) => e.report.specId === id).slice(-3).flatMap((e) => e.report.items.map((x) => x.key));
    if (prog) {
      const f = parallelForm(diag!.report, prog.perCat, new Set([...diag!.report.items.map((x) => x.key), ...prev]), new Rng());
      return setPaper({ spec, exercises: f.exercises });
    }
    setPaper({ spec, exercises: buildExam(spec, new Rng(), new Set(prev)) });
  };
  const mem = spec.groups.some((g) => g.cats.includes('memoria') || g.cats.includes('soroban')) || !!prog;
  return (
    <Page title={spec.title} backTo="#/examenes" narrow>
      <p style={{ fontSize: 18 }}>{prog ? `${prog.desc} La dificultad es la misma que resolviste en tu diagnóstico inicial, con preguntas diferentes.` : spec.desc}</p>
      <ul className="stack">
        {[
          spec.limitMs ? `Tiempo límite: ${spec.limitMs / 60000} ${spec.limitMs === 60000 ? 'minuto' : 'minutos'}. Al terminar se entrega solo.` : 'Sin límite de tiempo, pero se mide tu ritmo.',
          spec.nav ? 'Puedes saltar preguntas, volver a ellas y cambiar tus respuestas antes de entregar.' : 'Las preguntas van en orden y no se puede regresar.',
          spec.kind === 'velocidad' ? 'Verás al momento si acertaste. Un error descuenta la mitad de lo que vale un acierto.' : 'Los resultados se muestran al final. No hay pistas.',
          ...(mem ? ['Las secuencias se muestran una sola vez.'] : []),
          ...(src ? [`Repites las mismas ${src.report.paper.length} preguntas del ${shortDate(src.day)}.`] : []),
        ].map((t) => <li key={t} className="row" style={{ alignItems: 'start' }}><Icon n="check" style={{ color: 'var(--mark)', flex: 'none', marginTop: 2 }} />{t}</li>)}
      </ul>
      <button className="btn block" onClick={start}>Comenzar examen</button>
    </Page>
  );
}

function Runner({ paper }: { paper: Paper }) {
  const { spec, exercises: ex } = paper;
  const sid = useRef(newSid());
  const t0 = useRef(Date.now());
  const closed = useRef(false);
  const ans = useRef<(ExamAnswer & { hidden?: boolean; seen?: boolean } | null)[]>(ex.map(() => null));
  const m = useMilestones();
  const [i, setI] = useState(0);
  const [visit, setVisit] = useState(0);
  const [, bump] = useReducer((x: number) => x + 1, 0);
  const [pal, setPal] = useState(false);
  const [ask, setAsk] = useState<'salir' | 'entregar' | null>(null);
  const [last, setLast] = useState<Last | null>(null);
  const spent = useRef(performance.now());
  const speed = spec.kind === 'velocidad';

  const finish = useCallback(() => {
    if (closed.current) return;
    closed.current = true;
    const total = Math.min(spec.limitMs ?? Infinity, Date.now() - t0.current);
    const clean = ans.current.map((a) => (a ? { given: a.given, ok: a.ok, ms: a.ms } : null));
    const report = buildExamReport(spec, ex, clean, total);
    // Las respuestas se registran al entregar: hasta entonces se pueden cambiar.
    report.paper.forEach((e, k) => {
      const a = ans.current[k];
      if (a?.given) record({ e, given: a.given, ok: a.ok, ms: a.ms, mode: 'examen', sid: sid.current, noTime: a.hidden });
    });
    const list: Parameters<typeof addEvents>[0] = [];
    const xp = Math.round(report.score * (0.3 + 0.15 * Math.max(1, spec.diff)) * Math.min(1, report.n / 15));
    list.push({ type: 'examen', xp, report });
    if (spec.kind === 'ascenso') {
      const n = Number(spec.id.split('_')[1]);
      const rt = report.items.length ? report.items.reduce((s, x) => s + ratio(x), 0) / report.items.length : 0;
      list.push({ type: 'nodo', xp: report.pass && n >= m.rank && !m.crown ? 250 : 0, node: `ascenso:${n}`, pass: !!report.pass, acc: report.n ? report.ok / report.n : 0, ratio: rt });
    }
    const evs = addEvents(list);
    beep('end');
    replace(`#/reporte/${evs[0].id}?nuevo=1`);
  }, [spec, ex, m]);

  const left = spec.limitMs ? spec.limitMs - (Date.now() - t0.current) : null;
  useEffect(() => {
    const t = setInterval(() => {
      if (spec.limitMs && Date.now() - t0.current >= spec.limitMs) finish();
      else bump();
    }, 250);
    return () => clearInterval(t);
  }, [spec, finish]);

  /** Suma el tiempo dedicado a la pregunta, también si se deja en blanco para después. */
  const leave = () => {
    const a = ans.current[i];
    const ms = Math.round(performance.now() - spent.current);
    ans.current[i] = a ? { ...a, ms: a.ms + ms } : { given: '', ok: false, ms, seen: true };
  };
  const show = (k: number) => {
    setI(k);
    setVisit((v) => v + 1);
    spent.current = performance.now();
  };
  const jump = (k: number) => {
    leave();
    setPal(false);
    show(k);
  };
  const onAnswer = (r: Reply) => {
    const e = ex[i];
    const v = check(e.ans, r.given);
    const prev = ans.current[i];
    ans.current[i] = { given: r.given, ok: v.ok, ms: (prev?.ms ?? 0) + r.ms, hidden: r.hidden || prev?.hidden, seen: true };
    if (speed) {
      beep(v.ok ? 'ok' : 'no');
      setLast({ e, given: r.given, v, ms: r.ms });
    }
    const nx = i + 1 < ex.length ? i + 1 : -1;
    if (nx >= 0) return show(nx);
    if (spec.nav) return setAsk('entregar');
    finish();
  };
  const answered = ans.current.filter((a) => a?.given).length;
  const blank = ex.length - answered;
  const cur = ans.current[i];
  return (
    <main className="play">
      <div className="top">
        <button className="iconbtn" aria-label="Salir del examen" onClick={() => setAsk('salir')}><Icon n="x" /></button>
        {speed ? <span className="grow small muted">{ans.current.filter((a) => a?.ok).length} correctas</span> : <Bar v={answered / ex.length} label="Preguntas respondidas" />}
        {spec.nav ? <button className="link num" onClick={() => setPal(true)}><Icon n="grid" width={20} />{i + 1}/{ex.length}</button> : !speed && <span className="small muted num">{i + 1}/{ex.length}</span>}
        {left !== null && <span className={cx('clock', left < 30000 && 'low')} role="timer">{mmss(left)}</span>}
      </div>
      <Solve
        key={`${i}-${visit}`}
        e={ex[i]}
        initial={cur?.given ?? ''}
        noReveal={!!cur?.seen && !!ex[i].flash}
        onAnswer={onAnswer}
        submit={spec.nav && i === ex.length - 1 ? 'Guardar' : 'Siguiente'}
        below={speed ? <LastLine last={last} /> : (
          <div className="row between" style={{ minHeight: 44 }}>
            {spec.nav ? <button className="link" disabled={i === 0} style={{ visibility: i ? 'visible' : 'hidden' }} onClick={() => jump(i - 1)}>Anterior</button> : <span />}
            {spec.nav ? (
              i + 1 < ex.length ? <button className="link" data-skip onClick={() => jump(i + 1)}>Saltar</button> : <button className="link" onClick={() => { leave(); spent.current = performance.now(); setAsk('entregar'); }}>Entregar</button>
            ) : <button className="link" data-skip onClick={() => onAnswer({ given: '', ms: Math.round(performance.now() - spent.current), hidden: false })}>No la sé</button>}
          </div>
        )}
      />
      <Dialog open={pal} title="Preguntas" onClose={() => setPal(false)}>
        <p className="small muted">{answered} respondidas, {blank} en blanco.</p>
        <div className="palette">
          {ex.map((_, k) => <button key={k} className={cx(ans.current[k]?.given && 'done', k === i && 'cur')} aria-label={`Pregunta ${k + 1}${ans.current[k]?.given ? ', respondida' : ', en blanco'}`} onClick={() => jump(k)}>{k + 1}</button>)}
        </div>
        <button className="btn block" onClick={() => { setPal(false); setAsk('entregar'); }}>Entregar examen</button>
      </Dialog>
      <Confirm open={ask === 'entregar'} title="¿Entregar el examen?" body={blank ? `Tienes ${blank} ${blank === 1 ? 'pregunta' : 'preguntas'} en blanco. Cuentan como incorrectas.` : 'Respondiste todas las preguntas.'} yes="Entregar" no={blank ? 'Seguir respondiendo' : 'Revisar'} onNo={() => { setAsk(null); const k = ans.current.findIndex((a) => !a?.given); show(k >= 0 ? k : i); }} onYes={finish} />
      <Confirm open={ask === 'salir'} title="¿Abandonar el examen?" body="No se guardará ningún resultado de este intento." danger yes="Abandonar" no="Seguir" onNo={() => setAsk(null)} onYes={() => go('#/examenes')} />
    </main>
  );
}

/* ───────────── reporte ───────────── */
const itemMiss = (x: ReportItem, paper: Exercise[]) => {
  const e = paper.find((p) => p.key === x.key);
  const g = !x.given ? 'sin respuesta' : e?.ans.k === 'choice' ? e.ans.options[+x.given] : e?.ans.k === 'qr' ? x.given.replace(' ', ' r ') : x.given;
  return { q: x.q, given: g, right: x.right, ms: x.ms, steps: e?.steps, tech: x.tech };
};
const gradeWord = (s: number) => (s >= 95 ? 'Sobresaliente' : s >= 85 ? 'Muy bien' : s >= 70 ? 'Bien' : s >= 60 ? 'Suficiente' : 'Por mejorar');

export function Reporte({ id }: { id: string }) {
  const events = useStore((s) => s.events);
  const { query } = useRoute();
  const all = useMemo(() => exams(events), [events]);
  const ev = all.find((e) => e.id === id);
  if (!ev) return <Page title="Reporte no encontrado" backTo="#/examenes" narrow><a className="btn" href="#/examenes">Ver exámenes</a></Page>;
  const r = ev.report;
  const same = all.filter((e) => e.report.specId === r.specId && e.ts <= ev.ts);
  const prev = same[same.length - 2]?.report;
  const acc = r.n ? r.ok / r.n : 0;
  const pacc = prev && prev.n ? prev.ok / prev.n : 0;
  const weak = weakestCats(r.byCat);
  const cats = Object.entries(r.byCat) as [Category, NonNullable<ExamReport['byCat'][Category]>][];
  const wrong = r.items.filter((x) => !x.ok).map((x) => itemMiss(x, r.paper));
  const diag = firstDiag(events);
  const asc = r.kind === 'ascenso' ? Number(r.specId.split('_')[1]) : 0;
  return (
    <Page title={r.kind === 'ascenso' ? (r.pass ? (asc === 6 ? 'Maestro del cálculo' : `Ahora eres ${RANKS[asc].name}`) : 'Ascenso no aprobado') : 'Reporte'} backTo="#/examenes" narrow>
      <div className="band row between" style={{ alignItems: 'end' }} data-report>
        <div className="stack sm">
          <p className="muted">{r.title}</p>
          <p style={{ fontSize: 72, fontWeight: 750, fontStretch: '114%', lineHeight: 0.95 }} className="num">{r.score}</p>
          <p>{r.kind === 'velocidad' ? `${((r.ok * 60000) / (r.limitMs ?? 1)).toFixed(1)} correctas por minuto` : gradeWord(r.score)}{r.pass !== undefined ? (r.pass ? ' · Aprobado' : ' · No aprobado') : ''}</p>
        </div>
        {prev && r.kind !== 'progreso' && <p className="num" style={{ textAlign: 'right' }}><strong style={{ fontSize: 24 }}>{r.score - prev.score > 0 ? '+' : r.score < prev.score ? '−' : ''}{Math.abs(r.score - prev.score)}</strong><br /><span className="small muted">contra el anterior</span></p>}
      </div>
      <div className="card"><div className="stats">
        <Stat v={pct(acc)} l={`${r.ok} de ${r.n}`} d={prev && Math.round(Math.abs(acc - pacc) * 100) ? { v: acc - pacc, text: `${acc > pacc ? '+' : '−'}${Math.round(Math.abs(acc - pacc) * 100)} puntos` } : null} />
        <Stat v={mmss(r.totalMs)} l="tiempo total" />
        <Stat v={secs(r.avgMs)} l="por respuesta" goodUp={false} d={prev && prev.avgMs && Math.abs(r.avgMs - prev.avgMs) >= 50 ? { v: r.avgMs - prev.avgMs, text: `${r.avgMs > prev.avgMs ? '+' : '−'}${secs(Math.abs(r.avgMs - prev.avgMs))}` } : null} />
        <Stat v={r.n - r.answered} l="en blanco" />
      </div></div>
      {r.kind === 'progreso' && diag && <VsDiag r={r} d={diag.report} day={diag.day} />}
      {same.length > 1 && r.kind !== 'progreso' && (
        <Section title="Evolución en este examen">
          <div className="card"><Lines label="Calificación por intento" dom={[0, 100]} fmt={(y) => String(Math.round(y))} series={[{ name: 'Calificación', color: 'var(--mark)', pts: same.slice(-20).map((e) => ({ x: shortDate(e.day), y: e.report.score, note: `${pct(e.report.n ? e.report.ok / e.report.n : 0)} de aciertos` })) }]} /></div>
        </Section>
      )}
      <Section title="Por categoría">
        <table>
          <thead><tr><th>Categoría</th><th className="r">Aciertos</th><th className="r">Tiempo medio</th><th className="r">Objetivo</th></tr></thead>
          <tbody>{cats.map(([c, v]) => <tr key={c}><td>{CAT_NAME[c]}{weak.includes(c) && <span className="tag bad" style={{ marginLeft: 8 }}>Débil</span>}</td><td className="r">{v.ok}/{v.n}</td><td className="r">{secs(v.ms / v.n)}</td><td className="r">{secs(v.target / v.n)}</td></tr>)}</tbody>
        </table>
      </Section>
      {(weak.length > 0 || wrong.length > 0) && (
        <Section title="Qué practicar ahora">
          {weak.length > 0 && <p>Tus categorías más débiles aquí: {weak.map((c) => CAT_NAME[c].toLowerCase()).join(', ')}.</p>}
          <TechAdvice items={r.items} />
          {weak.some((c) => !['memoria', 'soroban'].includes(c)) && <a className="btn soft" href={sesion({ mode: 'libre', cats: weak.filter((c) => !['memoria', 'soroban'].includes(c)) })}>Practicar esas categorías</a>}
        </Section>
      )}
      {wrong.length > 0 ? <Section title={`Preguntas equivocadas: ${wrong.length}`}><MissList items={wrong} /></Section> : <p>No fallaste ninguna pregunta.</p>}
      <div className="stack sm">
        {r.kind === 'ascenso' && r.pass ? <a className="btn block" href="#/aprender">Ver el mapa</a> : r.kind !== 'progreso' && (
          <>
            <a className="btn block" href={`#/examen/${r.specId}`}>Otro intento con preguntas nuevas</a>
            <a className="btn alt block" href={`#/examen/${r.specId}?repetir=${ev.id}`}>Repetir las mismas preguntas</a>
          </>
        )}
        {query.get('nuevo') ? <a className="btn alt block" href="#/examenes">Terminar</a> : null}
      </div>
      <p className="small muted">{longDate(ev.ts)}. {r.kind === 'velocidad' ? 'La calificación compara el tiempo objetivo de lo que resolviste bien con el tiempo disponible, menos un descuento por errores.' : 'La calificación pondera cada acierto por su dificultad.'}</p>
    </Page>
  );
}
/** Comparación con las mismas posiciones del diagnóstico: igual categoría y nivel, preguntas distintas. */
function VsDiag({ r, d, day }: { r: ExamReport; d: DiagReport; day: string }) {
  const per = r.n / 12;
  const base = Object.keys(r.byCat).flatMap((c) => d.items.filter((x) => x.cat === c).slice(-per));
  const bAcc = base.length ? base.filter((x) => x.ok).length / base.length : 0;
  const acc = r.n ? r.ok / r.n : 0;
  const pace = (xs: ReportItem[]) => (xs.length ? xs.reduce((s, x) => s + ratio(x), 0) / xs.length : 0);
  const p0 = pace(base);
  const p1 = pace(r.items);
  return (
    <Section title={`Contra tu diagnóstico del ${shortDate(day)}`}>
      <table>
        <thead><tr><th></th><th className="r">Inicio</th><th className="r">Hoy</th></tr></thead>
        <tbody>
          <tr><td>Aciertos</td><td className="r">{pct(bAcc)}</td><td className="r"><strong>{pct(acc)}</strong></td></tr>
          <tr><td>Ritmo (veces el objetivo)</td><td className="r">{p0.toFixed(1)}×</td><td className="r"><strong>{p1.toFixed(1)}×</strong></td></tr>
          {(Object.keys(r.byCat) as Category[]).map((c) => {
            const b = d.items.filter((x) => x.cat === c).slice(-per);
            const n = r.byCat[c]!;
            return <tr key={c}><td>{CAT_NAME[c]}</td><td className="r">{b.filter((x) => x.ok).length}/{b.length}</td><td className="r">{n.ok}/{n.n}</td></tr>;
          })}
        </tbody>
      </table>
      <p className="small muted">Mismas categorías y mismos niveles de dificultad que en tu diagnóstico, con preguntas diferentes.</p>
    </Section>
  );
}
