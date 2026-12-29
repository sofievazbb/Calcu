import { useEffect, useMemo, useState } from 'react';
import { TECHNIQUES } from '../content/techniques';
import { ERROR_NAME, type ErrorKind } from '../core/answer';
import { AWARDS, records } from '../core/awards';
import { insights, sampleNote } from '../core/coach';
import { addDays, dayKey, longDate, monthKey, secs, shortDate, weekKey } from '../core/dates';
import { levelInfo, sumDays, type Attempt, type DayAgg, type EvOf } from '../core/model';
import { techState } from '../core/progress';
import { CAT_NAME, CATS, DIAG_CATS, MODE_NAME, type Category } from '../core/types';
import { firstDiag, lastAttempts, useMilestones, useStore, useStreak, useWorld } from '../store/store';
import { Columns, Lines, Row, type Pt } from '../ui/charts';
import { Icon } from '../ui/icons';
import { Bar, cx, Go, Page, pct, Section, Seg, Stat } from '../ui/kit';
import { Expr } from '../ui/math';
import { StateTag } from './Aprender';

const TABS = [['', 'Resumen'], ['tecnicas', 'Técnicas'], ['logros', 'Logros y récords'], ['historial', 'Historial']] as const;
export function Progreso({ tab = '' }: { tab?: string }) {
  return (
    <Page title="Progreso" action={<a className="iconbtn" href="#/ajustes" aria-label="Ajustes"><Icon n="gear" /></a>}>
      <nav className="seg" aria-label="Secciones de Progreso">
        {TABS.map(([k, l]) => <a key={k} className={cx('tabpill', tab === k && 'on')} aria-current={tab === k ? 'page' : undefined} href={`#/progreso${k ? '/' + k : ''}`}>{l}</a>)}
      </nav>
      {tab === 'tecnicas' ? <Tecnicas /> : tab === 'logros' ? <Logros /> : tab === 'historial' ? <Historial /> : <Resumen />}
    </Page>
  );
}

type Span = 14 | 84 | 365;
/** Agrupa los días en puntos: por día, por semana o por mes. */
function buckets(days: Record<string, DayAgg>, today: string, span: Span): { x: string; d: DayAgg }[] {
  if (span === 14) return Array.from({ length: 14 }, (_, i) => addDays(today, i - 13)).map((k) => ({ x: shortDate(k), d: sumDays(days, k, k) }));
  if (span === 84) {
    const w0 = weekKey(today);
    return Array.from({ length: 12 }, (_, i) => addDays(w0, (i - 11) * 7)).map((k) => ({ x: shortDate(k), d: sumDays(days, k, addDays(k, 6)) }));
  }
  const [y, m] = monthKey(today).split('-').map(Number);
  return Array.from({ length: 12 }, (_, i) => new Date(y, m - 1 - (11 - i), 1, 12)).map((d) => {
    const from = dayKey(d);
    const to = dayKey(new Date(d.getFullYear(), d.getMonth() + 1, 0, 12));
    return { x: shortDate(from).slice(2).trim(), d: sumDays(days, from, to) };
  });
}
const MIN_POINT = 10;

function Resumen() {
  const { agg, days, today, events, cards } = useStore();
  const m = useMilestones();
  const st = useStreak();
  const [span, setSpan] = useState<Span>(14);
  const [cat, setCat] = useState<Category | ''>('');
  const diag = firstDiag(events);
  const bs = useMemo(() => buckets(days, today, span), [days, today, span]);
  const lv = levelInfo(agg.xp);
  const tips = useMemo(() => insights({ agg, days, cards: Object.values(cards), ms: m, today, hasDiag: !!diag }).slice(0, 4), [agg, days, cards, m, today, diag]);
  const ratings = Object.fromEntries(CATS.filter((c) => agg.ratings[c] && agg.ratings[c]!.n > 0).map((c) => [c, agg.ratings[c]!.r])) as Partial<Record<Category, number>>;
  if (!agg.n)
    return <div className="card stack"><h2>Todavía no hay datos</h2><p>Esta pantalla sólo muestra resultados tuyos. Haz el diagnóstico o una sesión y empezará a llenarse.</p><a className="btn" href="#/diagnostico">Hacer el diagnóstico</a></div>;
  const pick = (d: DayAgg) => (cat ? d.cats[cat] : undefined);
  const acc: Pt[] = bs.map(({ x, d }) => {
    const n = cat ? (pick(d)?.n ?? 0) : d.n;
    const ok = cat ? (pick(d)?.ok ?? 0) : d.ok;
    return { x, y: n >= MIN_POINT ? ok / n : null, note: n ? `${ok} de ${n}` : undefined };
  });
  const pace: Pt[] = bs.map(({ x, d }) => {
    const cs = cat ? [pick(d)] : Object.values(d.cats);
    const t = cs.reduce((a, c) => a + (c?.t ?? 0), 0);
    const r = cs.reduce((a, c) => a + (c?.ratio ?? 0), 0);
    return { x, y: t >= MIN_POINT ? r / t : null, note: t ? `${t} respuestas` : undefined };
  });
  const enough = (p: Pt[]) => p.some((x) => x.y !== null);
  return (
    <>
      <div className="card"><div className="stats">
        <Stat v={lv.level} l="nivel de XP" />
        <Stat v={agg.n.toLocaleString('es-MX')} l="respuestas" />
        <Stat v={pct(agg.ok / agg.n)} l="aciertos" />
        <Stat v={st.current} l={`días de racha, mejor ${st.best}`} />
        <Stat v={m.mastered.size} l="técnicas dominadas" />
      </div></div>
      <div className="cols">
        <div className="stack lg">
          <Section title="Evolución">
            <div className="row wrap between">
              <Seg label="Periodo" value={span} onChange={setSpan} options={[{ v: 14 as Span, l: 'Diaria' }, { v: 84 as Span, l: 'Semanal' }, { v: 365 as Span, l: 'Mensual' }]} />
              <select value={cat} onChange={(e) => setCat(e.target.value as Category | '')} aria-label="Categoría" style={{ width: 'auto' }}>
                <option value="">Todas las categorías</option>
                {CATS.map((c) => <option key={c} value={c}>{CAT_NAME[c]}</option>)}
              </select>
            </div>
            <div className="card stack">
              <h3>Precisión</h3>
              {enough(acc) ? <Lines label="Precisión por periodo" dom={[0, 1]} fmt={pct} series={[{ name: 'Precisión', color: 'var(--mark)', pts: acc }]} /> : <p className="small muted">Se necesitan al menos {MIN_POINT} respuestas en un periodo para mostrar un punto.</p>}
            </div>
            <div className="card stack">
              <h3>Ritmo</h3>
              <p className="small muted">Tu tiempo dividido entre el tiempo objetivo de cada ejercicio. Menos es mejor.</p>
              {enough(pace) ? <Lines label="Ritmo por periodo" dom={[0, Math.max(2, Math.ceil(Math.max(...pace.map((p) => p.y ?? 0)) * 2) / 2)]} fmt={(y) => `${y.toFixed(1)}×`} target={{ y: 1, name: 'objetivo' }} series={[{ name: 'Ritmo', color: 'var(--mark)', pts: pace }]} /> : <p className="small muted">Aún no hay suficientes tiempos medidos en este periodo.</p>}
            </div>
            <div className="card stack">
              <h3>Volumen</h3>
              <Columns name="Respuestas" label="Respuestas por periodo" fmt={(y) => String(Math.round(y))} pts={bs.map(({ x, d }) => ({ x, y: cat ? (pick(d)?.n ?? 0) : d.n, note: `${Math.round(d.ms / 60000)} min en total` }))} />
            </div>
          </Section>
        </div>
        <div className="stack lg">
          <Section title="Lo que dicen tus datos">
            {tips.length ? <ul className="list">{tips.map((t) => <li key={t.id} style={{ padding: '12px 0' }}><p>{t.text}</p>{t.action && <a className="link" href={t.action.href}>{t.action.label}<Icon n="next" width={16} /></a>}</li>)}</ul> : <p className="muted">{sampleNote(agg) ?? 'Sin señales relevantes esta semana: tu desempeño es estable.'}</p>}
          </Section>
          <Section title="Habilidad por categoría" action={diag ? <a className="link" href="#/diagnostico/resultado">Diagnóstico</a> : undefined}>
            <p className="small muted">De 0 a 10, según la dificultad que resuelves con soltura.{diag ? ' La marca vertical es tu diagnóstico inicial.' : ''}</p>
            <div>{[...DIAG_CATS, 'finanzas' as const, 'soroban' as const].filter((c) => ratings[c] !== undefined).map((c) => <Row key={c} name={CAT_NAME[c]} v={ratings[c]!} from={diag?.report.ratings[c]} text={Math.min(10, ratings[c]!).toFixed(1)} />)}</div>
          </Section>
          <Errors />
        </div>
      </div>
    </>
  );
}
function Errors() {
  const errs = useStore((s) => s.agg.errs);
  const rows = (Object.entries(errs) as [ErrorKind, number][]).filter(([k]) => k !== 'omision').sort((a, b) => b[1] - a[1]);
  const t = rows.reduce((a, r) => a + r[1], 0);
  if (t < 5) return null;
  return (
    <Section title="Errores frecuentes">
      <p className="small muted">Clasificados comparando lo que respondiste con el resultado. {t} en total.</p>
      <div>{rows.slice(0, 6).map(([k, n]) => <Row key={k} name={ERROR_NAME[k]} v={n} max={rows[0][1]} text={String(n)} />)}</div>
    </Section>
  );
}

function Tecnicas() {
  const agg = useStore((s) => s.agg);
  const m = useMilestones();
  const by = (st: string) => TECHNIQUES.filter((t) => techState(t.id, m, agg) === st);
  const tested = TECHNIQUES.filter((t) => (agg.tech[t.id]?.h.length ?? 0) >= 5);
  const block = (title: string, sub: string, xs: typeof TECHNIQUES) => xs.length > 0 && (
    <Section title={`${title}: ${xs.length}`}>
      <p className="small muted">{sub}</p>
      <ul className="list twocol">
        {xs.map((t) => {
          const h = agg.tech[t.id]?.h ?? [];
          return <li key={t.id}><Go href={`#/tecnica/${t.id}`} title={t.name} sub={h.length ? `${pct(h.filter((x) => x[0]).length / h.length)} en los últimos ${h.length}` : 'Sin práctica reciente'} end={<StateTag s={techState(t.id, m, agg)} />} /></li>;
        })}
      </ul>
    </Section>
  );
  const fresh = by('nueva');
  return (
    <>
      <div className="stack sm" style={{ maxWidth: 480 }}><Bar v={by('dominada').length / TECHNIQUES.length} label="Técnicas dominadas" /><p className="muted">{by('dominada').length} dominadas de {TECHNIQUES.length}. Has practicado {tested.length} lo suficiente para evaluarlas.</p></div>
      {block('Para reforzar', 'Las habías aprendido, pero tus últimas respuestas cayeron por debajo de 70%.', by('refuerzo'))}
      {block('Dominadas', 'Aprobaste su prueba de dominio.', by('dominada'))}
      {block('Aprendidas', 'Terminaste la lección. Falta la prueba de dominio.', by('aprendida'))}
      {block('Por estudiar', 'Todas están abiertas en la biblioteca.', fresh)}
    </>
  );
}

const MED = { bronce: ['#b87b4b', '#8a5527'], plata: ['#b9c2c4', '#859093'], oro: ['#e0a93e', '#9a6a10'] } as const;
function Medal({ kind, on }: { kind: keyof typeof MED; on: boolean }) {
  return (
    <svg viewBox="0 0 44 40" width="44" height="40" aria-hidden="true" style={{ flex: 'none', opacity: on ? 1 : 0.35 }}>
      <path d="M22 0v40" stroke="var(--ink2)" strokeWidth="2.5" />
      <path d="M2 20 14 5h16l12 15-12 15H14z" fill={on ? MED[kind][0] : 'var(--sunk)'} stroke={on ? MED[kind][1] : 'var(--ink2)'} strokeWidth="1.8" strokeLinejoin="round" />
      {on && <path d="M15 20.500 20 25.500 29.500 15" fill="none" stroke="#fff" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />}
    </svg>
  );
}
function Logros() {
  const w = useWorld();
  const got = new Map(w.events.filter((e) => e.type === 'logro').map((e) => [(e as EvOf<'logro'>).aid, e.ts]));
  const rs = records(w);
  return (
    <>
      <Section title="Récords personales">
        {rs.length ? <ul className="list twocol">{rs.map((r) => <li key={r.id} className="item"><span className="grow"><span className="small muted">{r.name}</span><strong style={{ display: 'block' }}>{r.value}</strong></span><span className="small muted">{shortDate(dayKey(r.ts))}</span></li>)}</ul> : <p className="muted">Tus marcas aparecerán después de tu primer contrarreloj, duelo o examen.</p>}
      </Section>
      <Section title={`Medallas: ${got.size} de ${AWARDS.length}`}>
        <ul className="medals">
          {AWARDS.map((a) => {
            const on = got.has(a.id);
            const [x, g] = a.prog(w);
            return (
              <li key={a.id} className="row" data-award={on}>
                <Medal kind={a.medal} on={on} />
                <div className="grow stack" style={{ gap: 3 }}>
                  <strong>{a.name}</strong>
                  <span className="small muted">{a.desc}</span>
                  {on ? <span className="small muted">{longDate(got.get(a.id)!)}</span> : g > 1 ? <div className="row" style={{ gap: 8 }}><div className="grow"><Bar v={x / g} label={a.name} /></div><span className="small muted num">{x.toLocaleString('es-MX')}/{g.toLocaleString('es-MX')}</span></div> : null}
                </div>
              </li>
            );
          })}
        </ul>
      </Section>
    </>
  );
}
function Historial() {
  const n = useStore((s) => s.agg.n);
  const [list, setList] = useState<Attempt[] | null>(null);
  const [only, setOnly] = useState<'todas' | 'errores'>('todas');
  useEffect(() => {
    let on = true;
    void lastAttempts(300).then((x) => on && setList(x));
    return () => {
      on = false;
    };
  }, [n]);
  if (!list) return <p className="muted">Cargando…</p>;
  const xs = list.filter((a) => only === 'todas' || !a.ok);
  return (
    <Section title="Últimas respuestas">
      <Seg label="Filtro" value={only} onChange={setOnly} options={[{ v: 'todas' as const, l: 'Todas' }, { v: 'errores' as const, l: 'Sólo errores' }]} />
      {xs.length ? (
        <ul className="list">
          {xs.slice(0, 150).map((a) => (
            <li key={a.id} className="row" style={{ padding: '10px 0', alignItems: 'start' }}>
              <span className={cx('tag', a.ok ? 'ok' : 'bad')} style={{ marginTop: 2 }} aria-label={a.ok ? 'Correcta' : 'Incorrecta'}><Icon n={a.ok ? 'check' : 'x'} strokeWidth="3" /></span>
              <div className="grow">
                <p style={{ fontWeight: 600 }}><Expr s={a.q} /></p>
                <p className="small muted">{a.ok ? a.right : `Respondiste ${a.given || 'en blanco'}, era ${a.right}${a.err && a.err !== 'otro' && a.err !== 'omision' ? `. ${ERROR_NAME[a.err]}` : ''}`}</p>
                <p className="small muted">{MODE_NAME[a.mode]} · {secs(a.ms)} · {longDate(a.ts)}</p>
              </div>
            </li>
          ))}
        </ul>
      ) : <p className="muted">{only === 'errores' ? 'Sin errores en tus últimas respuestas.' : 'Todavía no hay respuestas.'}</p>}
    </Section>
  );
}
