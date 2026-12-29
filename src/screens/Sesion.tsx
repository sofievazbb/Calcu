import { useCallback, useEffect, useMemo, useReducer, useRef, useState } from 'react';
import { UNIT_BY_ID, RETO_BY_ID, TECH_RANK } from '../content/path';
import { TECH, techName } from '../content/techniques';
import { isRecord } from '../core/awards';
import { mmss, secs } from '../core/dates';
import { reportItem } from '../core/exams';
import { MEM_BY_ID } from '../core/memory';
import { milestones, nextStep } from '../core/progress';
import { cfgFromQuery, cfgKey, MASTERY, PENALTY_MS, Session, SURVIVAL_LIVES, UNIT_TEST, type SessionCfg } from '../core/session';
import { CAT_NAME, MODE_NAME, type Mode } from '../core/types';
import { addEvents, newSid, record, sessionCtx, useMilestones, useStore } from '../store/store';
import { Prompt, Solve, type Reply } from '../ui/ask';
import { Icon } from '../ui/icons';
import { Bar, Confirm, cx, Page, pct, Section, Stat } from '../ui/kit';
import { sesion, stepLink } from '../core/plan';
import { back, go, useRoute } from '../ui/router';
import { LastLine, MissList, missOf, Solution, TechAdvice, type Last } from '../ui/result';
import { beep } from '../ui/sound';

const INTRO: Partial<Record<Mode, (c: SessionCfg) => string[]>> = {
  contrarreloj: (c) => [`Tienes ${human(c.secs ?? 60)}. Responde todas las que puedas.`, 'Cada acierto suma 10 puntos por nivel, más un bono por aciertos seguidos.', `Cada error descuenta ${PENALTY_MS / 1000} segundos del reloj.`],
  supervivencia: () => [`Empiezas con ${SURVIVAL_LIVES} vidas. Un error o quedarte sin tiempo cuesta una.`, 'La dificultad sube cada cinco preguntas y el tiempo se acorta poco a poco.', 'Las vidas sólo existen aquí: el resto del entrenamiento es ilimitado.'],
  dominio: () => [`${MASTERY.n} ejercicios nuevos, sin pistas.`, `Apruebas con ${Math.round(MASTERY.acc * 100)}% de aciertos y un ritmo promedio de hasta ${MASTERY.ratio} veces el tiempo objetivo.`, 'Puedes repetirla cuantas veces quieras.'],
  unidad: () => [`${UNIT_TEST.n} ejercicios de todas las lecciones de la unidad, sin pistas.`, `Apruebas con ${Math.round(UNIT_TEST.acc * 100)}% de aciertos y un ritmo promedio de hasta ${UNIT_TEST.ratio} veces el tiempo objetivo.`],
  reto: (c) => [`${c.n ?? 20} operaciones${c.secs ? ` en ${human(c.secs)}` : ', sin límite de tiempo'}.`, c.maxErr === 0 ? 'Un solo error termina el intento.' : c.maxErr !== undefined ? `Se permiten ${c.maxErr} errores.` : 'Responde con calma.'],
};
export const human = (s: number) => (s % 60 === 0 ? `${s / 60} ${s === 60 ? 'minuto' : 'minutos'}` : s < 60 ? `${s} segundos` : `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')} minutos`);

export function titleOf(c: SessionCfg): string {
  if (c.title) return c.title;
  if (c.mode === 'unidad') return UNIT_BY_ID[c.unit!].name;
  if (c.mode === 'memoria') return MEM_BY_ID[c.tech!].name;
  if (c.tech) return techName(c.tech);
  if (c.mode === 'libre' && c.cats?.length) return c.cats.length < 3 ? c.cats.map((x) => CAT_NAME[x]).join(' y ') : `${c.cats.length} categorías`;
  return MODE_NAME[c.mode];
}
function usable(c: SessionCfg | null): c is SessionCfg {
  if (!c) return false;
  if (c.mode === 'memoria') return !!MEM_BY_ID[c.tech ?? ''];
  if (c.mode === 'unidad') return !!UNIT_BY_ID[c.unit ?? ''];
  if (c.mode === 'dominio') return !!TECH[c.tech ?? ''];
  if (c.cats) return c.cats.length > 0 && c.cats.every((x) => x in CAT_NAME);
  return !c.tech || !!TECH[c.tech] || !!RETO_BY_ID[c.tech] || c.tech.startsWith('soro-');
}
const home = (c: SessionCfg) =>
  c.mode === 'memoria' ? '#/memoria' : c.mode === 'dominio' ? `#/tecnica/${c.tech}` : c.mode === 'unidad' || (c.mode === 'reto' && c.tech) ? '#/aprender' : c.mission ? '#/retos' : '#/entrenar';

export function Sesion() {
  const { query, raw } = useRoute();
  const [run, setRun] = useState(0);
  const cfg = useMemo(() => cfgFromQuery(query), [raw]);
  if (!usable(cfg))
    return (
      <Page title="Sesión no disponible" backTo="#/entrenar" narrow>
        <p>El enlace no corresponde a ningún entrenamiento.</p>
        <a className="btn" href="#/entrenar">Ir a Entrenar</a>
      </Page>
    );
  return <Runner key={raw + run} cfg={cfg} again={() => setRun((r) => r + 1)} />;
}

interface End {
  sum: ReturnType<Session['summary']>;
  over: Session['over'];
  xp: number;
  rec: boolean;
}
function Runner({ cfg, again }: { cfg: SessionCfg; again: () => void }) {
  const make = () => new Session(cfg, sessionCtx({ unitTechs: cfg.unit ? UNIT_BY_ID[cfg.unit].nodes.map((n) => n.id) : undefined }));
  const intro = INTRO[cfg.mode];
  const [s, setS] = useState<Session | null>(() => (intro ? null : make()));
  const [, bump] = useReducer((x: number) => x + 1, 0);
  const [last, setLast] = useState<Last | null>(null);
  const [sheet, setSheet] = useState(false);
  const [hint, setHint] = useState(false);
  const [ask, setAsk] = useState(false);
  const [end, setEnd] = useState<End | null>(null);
  const sid = useRef(newSid());
  const xp = useRef(0);
  const closed = useRef(false);

  const finish = useCallback(() => {
    if (!s || closed.current) return;
    closed.current = true;
    const sum = s.summary();
    let rec = false;
    if (sum.n) {
      const st = useStore.getState();
      const ms = milestones(st.events);
      const key = cfgKey(cfg);
      rec = (cfg.mode === 'contrarreloj' || cfg.mode === 'supervivencia') && isRecord(st.events, key, sum.score);
      const evs: Parameters<typeof addEvents>[0] = [
        { type: 'sesion', xp: 0, mode: cfg.mode, n: sum.n, ok: sum.ok, ms: sum.ms, avg: sum.avg, best: sum.best, score: sum.score, level: s.level, cfgKey: key, mission: cfg.mission, pass: sum.pass, record: rec },
      ];
      const node = cfg.mode === 'dominio' ? `dominio:${cfg.tech}` : cfg.mode === 'unidad' ? `unidad:${cfg.unit}` : cfg.mode === 'reto' && RETO_BY_ID[cfg.tech ?? ''] ? `reto:${cfg.tech}` : null;
      if (node && (sum.pass || sum.n >= (s.total ?? 1))) {
        const first = cfg.mode === 'dominio' ? !ms.mastered.has(cfg.tech!) : cfg.mode === 'unidad' ? !ms.units.has(cfg.unit!) : !ms.retos.has(cfg.tech!);
        const gain = sum.pass && first ? (cfg.mode === 'unidad' ? 100 : 60) : 0;
        evs.push({ type: 'nodo', xp: gain, node, pass: !!sum.pass, acc: sum.acc, ratio: sum.ratio });
        xp.current += gain;
      }
      addEvents(evs);
    }
    beep('end');
    setEnd({ sum, over: s.over, xp: xp.current, rec });
  }, [s, cfg]);

  const timed = !!cfg.secs;
  useEffect(() => {
    if (!s || !timed || end) return;
    const t = setInterval(() => {
      if (s.checkClock(Date.now())) finish();
      bump();
    }, 200);
    return () => clearInterval(t);
  }, [s, timed, end, finish]);

  const onAnswer = useCallback(
    (r: Reply) => {
      if (!s?.item || s.over) return;
      if (s.checkClock(Date.now())) return finish();
      const item = s.item;
      const v = s.answer(r.given, r.ms, hint);
      xp.current += record({ e: item.e, given: r.given, ok: v.ok, ms: r.ms, mode: cfg.mode, sid: sid.current, hint: hint || item.retry, noTime: r.hidden, card: item.card, retry: item.retry });
      beep(v.ok ? 'ok' : 'no');
      setLast({ e: item.e, given: r.given, v, ms: r.ms });
      setHint(false);
      if (!v.ok && s.rules.feedback === 'pasos') setSheet(true);
      else if (s.over) finish();
      bump();
    },
    [s, hint, cfg, finish],
  );

  if (end && s) return <Summary cfg={cfg} s={s} end={end} again={again} />;
  if (!s)
    return (
      <main className="play">
        <div className="top">
          <button className="iconbtn" aria-label="Cerrar" onClick={() => back(home(cfg))}><Icon n="x" /></button>
        </div>
        <div className="stage" style={{ textAlign: 'left', justifyItems: 'stretch', gap: 20 }}>
          <div>
            {titleOf(cfg) !== MODE_NAME[cfg.mode] && <p className="muted">{MODE_NAME[cfg.mode]}</p>}
            <h1>{titleOf(cfg)}</h1>
          </div>
          <ul className="stack">
            {intro!(cfg).map((t) => (
              <li key={t} className="row" style={{ alignItems: 'start' }}><Icon n="check" style={{ color: 'var(--mark)', flex: 'none', marginTop: 2 }} />{t}</li>
            ))}
          </ul>
        </div>
        <button className="btn block" onClick={() => setS(make())} autoFocus>Comenzar</button>
      </main>
    );
  const g = s.graded;
  const left = s.remaining(Date.now());
  const quit = () => {
    if (!s.answers.length) return back(home(cfg));
    if (s.total === null && cfg.mode === 'libre') {
      s.quit();
      return finish();
    }
    setAsk(true);
  };
  const ok = g.filter((a) => a.ok).length;
  const steps = s.item?.e.steps;
  return (
    <main className="play">
      <div className="top">
        <button className="iconbtn" aria-label="Terminar sesión" onClick={quit}><Icon n="x" /></button>
        {s.total !== null ? <Bar v={g.length / s.total} label="Avance de la sesión" /> : <span className="grow small muted">{titleOf(cfg)}</span>}
        {cfg.mode === 'supervivencia' && (
          <span className="row" style={{ gap: 2, color: 'var(--bad)' }} aria-label={`${s.lives} ${s.lives === 1 ? 'vida' : 'vidas'}`}>
            {Array.from({ length: SURVIVAL_LIVES }, (_, i) => <Icon key={i} n="heart" width={20} fill={i < s.lives ? 'currentColor' : 'none'} />)}
          </span>
        )}
        {(cfg.mode === 'contrarreloj' || cfg.mode === 'supervivencia') && <span className="tag gold num" data-score>{s.score} {cfg.mode === 'contrarreloj' ? 'pts' : 'resueltas'}</span>}
        {cfg.mode === 'precision' && g.length > 0 && <span className="tag num">{pct(ok / g.length)}</span>}
        {(cfg.mode === 'memoria' || cfg.mode === 'soroban') && <span className="tag num">Nivel {s.level}</span>}
        {s.total !== null && <span className="small muted num nowrap">{sheet ? g.length : Math.min(g.length + 1, s.total)}/{s.total}</span>}
        {left !== null && <span className={cx('clock', left < 10000 && 'low')} role="timer">{mmss(left)}</span>}
        {s.rules.hints && steps?.length ? (
          <button className="iconbtn" aria-label="Pedir una pista" disabled={hint || sheet} onClick={() => setHint(true)}><Icon n="bulb" /></button>
        ) : null}
      </div>
      {sheet && last ? (
        <>
          <div className="stage"><Prompt e={last.e} done /></div>
          <Solution last={last} label={s.over ? 'Ver resultados' : 'Siguiente'} onNext={() => { setSheet(false); if (s.over) finish(); }} />
        </>
      ) : s.item ? (
        <Solve
          key={s.answers.length}
          e={s.item.e}
          onAnswer={onAnswer}
          limitMs={s.questionLimit()}
          below={
            <>
              {s.item.tag && <p className="center small muted">{s.item.tag}</p>}
              {hint && steps ? (
                <p className="center small" style={{ minHeight: 40, padding: '4px 0 8px' }} data-hint><strong>Pista:</strong> {steps[0].t}{steps[0].q ? `: ${steps[0].q}` : ''}</p>
              ) : (
                <LastLine last={last} onOpen={s.rules.feedback === 'pasos' ? () => setSheet(true) : undefined} />
              )}
            </>
          }
        />
      ) : null}
      <Confirm open={ask} title="¿Terminar la sesión?" body={cfg.mode === 'dominio' || cfg.mode === 'unidad' || cfg.mode === 'reto' ? 'Tus respuestas quedan guardadas, pero esta prueba no contará como aprobada.' : 'Verás tus resultados hasta aquí.'} yes="Terminar" no="Seguir" onNo={() => setAsk(false)} onYes={() => { setAsk(false); s.quit(); finish(); }} />
    </main>
  );
}

function Summary({ cfg, s, end, again }: { cfg: SessionCfg; s: Session; end: End; again: () => void }) {
  const { sum } = end;
  const ms = useMilestones();
  const items = s.answers.map((a) => reportItem(a.item.e, a));
  const misses = s.graded.filter((a) => !a.ok).map((a) => missOf(a.item.e, a.given, a.ms));
  const test = cfg.mode === 'dominio' || cfg.mode === 'unidad' || cfg.mode === 'reto';
  const need = cfg.mode === 'unidad' ? UNIT_TEST : MASTERY;
  const next = stepLink(nextStep(ms));
  const title = !sum.n ? 'Sin respuestas' : test ? (sum.pass ? (cfg.mode === 'dominio' ? 'Técnica dominada' : cfg.mode === 'unidad' ? 'Unidad aprobada' : 'Reto superado') : 'Todavía no') : end.rec ? 'Nuevo récord' : end.over === 'vidas' ? 'Fin de la partida' : end.over === 'tiempo' ? 'Se acabó el tiempo' : 'Sesión terminada';
  return (
    <Page narrow>
      <header className="stack sm" data-summary>
        <p className="muted">{[...new Set([MODE_NAME[cfg.mode], titleOf(cfg)])].join(' · ')}</p>
        <h1>{title}</h1>
        {test && !sum.pass && sum.n > 0 && (
          <p>
            {cfg.mode === 'reto'
              ? end.over === 'errores' ? `Superaste el máximo de ${cfg.maxErr} ${cfg.maxErr === 1 ? 'error' : 'errores'}.` : end.over === 'tiempo' ? `Llegaste a ${sum.n} de ${s.total} antes de que terminara el tiempo.` : 'El intento quedó incompleto.'
              : sum.n < need.n ? 'La prueba quedó incompleta.' : sum.acc < need.acc ? `Necesitas ${pct(need.acc)} de aciertos y obtuviste ${pct(sum.acc)}.` : `Aciertos suficientes, pero tu ritmo fue ${sum.ratio.toFixed(1)}× el objetivo y se pide hasta ${need.ratio}×.`}
          </p>
        )}
      </header>
      {sum.n > 0 && (
        <div className="card">
          <div className="stats">
            {(cfg.mode === 'contrarreloj' || cfg.mode === 'supervivencia') && <Stat v={sum.score} l={cfg.mode === 'contrarreloj' ? 'puntos' : 'resueltas'} />}
            {(cfg.mode === 'memoria' || cfg.mode === 'soroban') && <Stat v={sum.score} l="nivel más alto" />}
            <Stat v={pct(sum.acc)} l={`${sum.ok} de ${sum.n}`} />
            <Stat v={secs(sum.avg)} l="por respuesta" />
            <Stat v={sum.best} l="seguidas" />
            <Stat v={`+${end.xp}`} l="XP" />
          </div>
          {!['memoria', 'soroban'].includes(cfg.mode) && (
            <p className="small muted" style={{ marginTop: 14 }}>
              Tu ritmo fue {sum.ratio.toFixed(1)} veces el tiempo objetivo{sum.ratio <= 1 ? ': rápido y con margen.' : sum.ratio <= 1.5 ? ': buen ritmo.' : '. Primero afianza el método; la velocidad llega con la repetición.'}
            </p>
          )}
        </div>
      )}
      <div className="stack sm">
        {sum.pass && cfg.mode !== 'reto' ? (
          <a className="btn block" href={next.href}>Continuar: {next.title}</a>
        ) : (
          <button className="btn block" onClick={again}>{test ? 'Intentar de nuevo' : 'Otra vez'}</button>
        )}
        {cfg.mode === 'dominio' && !sum.pass && <a className="btn alt block" href={sesion({ mode: 'libre', tech: cfg.tech })}>Practicar la técnica</a>}
        <button className="btn alt block" onClick={() => go(sum.pass && cfg.mode === 'reto' && cfg.tech ? '#/aprender' : home(cfg))}>
          {cfg.mode === 'dominio' ? 'Ver la técnica' : cfg.mode === 'unidad' || (cfg.mode === 'reto' && cfg.tech) ? 'Volver al mapa' : cfg.mode === 'memoria' ? 'Otros juegos de memoria' : cfg.mission ? 'Ver los retos' : 'Volver a Entrenar'}
        </button>
      </div>
      {misses.length > 0 && (
        <Section title={misses.length === 1 ? 'Un error' : `${misses.length} errores`}>
          <MissList items={misses} />
        </Section>
      )}
      {items.some((x) => TECH_RANK[x.tech]) && !['memoria', 'soroban'].includes(cfg.mode) && <Advice items={items} />}
    </Page>
  );
}
function Advice({ items }: { items: Parameters<typeof TechAdvice>[0]['items'] }) {
  const el = TechAdvice({ items });
  return el ? <Section title="Para reforzar">{el}</Section> : null;
}
