import { useCallback, useEffect, useMemo, useReducer, useRef, useState } from 'react';
import { check, givenText } from '../core/answer';
import { benchmark, BOT_BY_ID, BOTS, botUntil, DUEL_BY_ID, DUELS, finishBonus, makeDuel, settleDuel, sideOf, tierOf, type Given } from '../core/bots';
import { diffDays, longDate, mmss, secs, weekKey } from '../core/dates';
import { STREAK_MIN, type DuelReport, type EvOf } from '../core/model';
import { DIV_REQ, DIVISIONS, league } from '../core/progress';
import { Rng } from '../core/rng';
import { CAT_NAME } from '../core/types';
import { addEvents, newSid, record, useLeague, useMilestones, useMissions, useStore, useStreak, type MissionView } from '../store/store';
import { Solve, type Reply } from '../ui/ask';
import { Icon } from '../ui/icons';
import { Bar, Confirm, cx, Go, Page, pct, Section, Seg } from '../ui/kit';
import { Expr } from '../ui/math';
import { go, replace, useRoute } from '../ui/router';
import { LastLine, TechAdvice, type Last } from '../ui/result';
import { beep } from '../ui/sound';

type DuelEv = EvOf<'duelo'>;
const pts = (n: number) => String(n).replace('-', '−');
function CompTabs({ on }: { on: string }) {
  return (
    <nav className="seg" aria-label="Secciones de Competir">
      {[['#/competir', 'Duelos'], ['#/retos', 'Retos']].map(([h, l]) => <a key={h} href={h} className={cx('tabpill', on === h && 'on')} aria-current={on === h ? 'page' : undefined}>{l}</a>)}
    </nav>
  );
}
export function Competir() {
  const lg = useLeague();
  const m = useMilestones();
  const events = useStore((s) => s.events);
  const duels = useMemo(() => (events.filter((e) => e.type === 'duelo') as DuelEv[]).reverse(), [events]);
  const [bot, setBot] = useState(() => duels[0]?.duel.bot ?? BOTS[Math.min(4, Math.max(0, m.rank - 1))].id);
  const [kind, setKind] = useState(() => duels[0]?.duel.kind ?? 'carrera10');
  const b = BOT_BY_ID[bot];
  const k = DUEL_BY_ID[kind];
  const wins = (id: string) => duels.filter((d) => d.duel.bot === id && d.duel.result === 'gana').length;
  const all = (id: string) => duels.filter((d) => d.duel.bot === id).length;
  const perf = useMemo(() => benchmark(b), [b]);
  return (
    <Page title="Competir">
      <CompTabs on="#/competir" />
      <LeagueCard lg={lg} />
      <div className="cols">
        <div className="stack lg">
          <Section title="Rival">
            <div className="bots" role="radiogroup" aria-label="Rival">
              {BOTS.map((x) => (
                <button key={x.id} role="radio" aria-checked={x.id === bot} className={cx('card', x.id === bot && 'on')} onClick={() => setBot(x.id)}>
                  <strong style={{ fontSize: 18 }}>{x.name}</strong>
                  <span className="small muted" style={{ display: 'block' }}>{x.level}</span>
                  <span className="small muted num" style={{ display: 'block' }}>{all(x.id) ? `${wins(x.id)} de ${all(x.id)} ganados` : 'Sin duelos'}</span>
                </button>
              ))}
            </div>
            <div className="card stack sm">
              <p>{b.bio}</p>
              <p className="small muted">
                {b.strong.length > 0 && <>Fuerte en {b.strong.map((c) => CAT_NAME[c].toLowerCase()).join(', ')}. </>}
                {b.weak.length > 0 && <>Le cuestan {b.weak.map((c) => CAT_NAME[c].toLowerCase()).join(', ')}. </>}
                Ejercicios de nivel {b.lvls[0]} a {b.lvls[1]}.
              </p>
              <p className="small muted">En 200 operaciones reales de su nivel: {pct(perf.acc)} de aciertos y {secs(perf.avgMs)} por respuesta.</p>
            </div>
          </Section>
          <Section title="Tipo de duelo">
            <Seg label="Tipo de duelo" value={kind} onChange={setKind} options={DUELS.map((x) => ({ v: x.id, l: x.name }))} />
            <p className="small muted">{k.desc}</p>
          </Section>
          <a className="btn" href={`#/duelo?bot=${bot}&tipo=${kind}`}>Retar a {b.name}</a>
        </div>
        <div className="stack lg">
          <Section title="Últimos duelos">
            {duels.length ? (
              <ul className="list">
                {duels.slice(0, 8).map((e) => <li key={e.id}><Go href={`#/duelo/${e.id}`} title={`${BOT_BY_ID[e.duel.bot].name} · ${DUEL_BY_ID[e.duel.kind].name}`} sub={longDate(e.ts)} end={<span className={cx('tag num', e.duel.result === 'gana' ? 'ok' : e.duel.result === 'pierde' ? 'bad' : '')}>{pts(e.duel.me.points)} a {pts(e.duel.foe.points)}</span>} /></li>)}
              </ul>
            ) : <p className="small muted">Los rivales resuelven las mismas operaciones que tú, cifra por cifra y con sus propios errores. Nadie decide el resultado de antemano.</p>}
          </Section>
        </div>
      </div>
    </Page>
  );
}
function LeagueCard({ lg }: { lg: ReturnType<typeof useLeague> }) {
  const top = lg.div === 5;
  const req = DIV_REQ[lg.div];
  return (
    <div className="band stack">
      <div className="row between" style={{ alignItems: 'end' }}>
        <div>
          <p className="muted">Liga</p>
          <p style={{ fontSize: 34, fontWeight: 750, fontStretch: '112%', lineHeight: 1.05 }} data-league>{DIVISIONS[lg.div]}</p>
        </div>
        <p className="num" style={{ textAlign: 'right' }}><strong style={{ fontSize: 22 }}>{lg.lp}{top ? '' : ' / 100'}</strong><br /><span className="small muted">{lg.duels ? `${lg.wins} de ${lg.duels} ganados` : 'Sin duelos aún'}</span></p>
      </div>
      {!top && <Bar v={lg.lp / 100} label="Puntos de liga" />}
      <p className="small muted">
        {top ? 'La división más alta. Cada duelo sigue sumando o restando puntos.' : lg.hold ? `Para ascender a ${DIVISIONS[lg.div + 1]} falta: ${lg.hold.toLowerCase()}.` : `Para subir a ${DIVISIONS[lg.div + 1]}: 100 puntos, ${pct(req.acc)} de precisión en tus últimos 3 duelos${req.tier ? ` y vencer a ${BOTS[req.tier].name} o a un rival superior` : ''}.`}
      </p>
    </div>
  );
}

/* ───────────── duelo ───────────── */
export function Duelo({ id }: { id?: string }) {
  const { query, raw } = useRoute();
  const events = useStore((s) => s.events);
  if (id) {
    const e = events.find((x) => x.id === id && x.type === 'duelo') as DuelEv | undefined;
    return e ? <DuelResult ev={e} /> : <Page title="Duelo no encontrado" backTo="#/competir" narrow><a className="btn" href="#/competir">Ver rivales</a></Page>;
  }
  const bot = query.get('bot') ?? '';
  const kind = query.get('tipo') ?? '';
  if (!BOT_BY_ID[bot] || !DUEL_BY_ID[kind]) return <Page title="Duelo no disponible" backTo="#/competir" narrow><a className="btn" href="#/competir">Elegir rival</a></Page>;
  return <Match key={raw} bot={bot} kind={kind} />;
}
function Match({ bot, kind }: { bot: string; kind: string }) {
  const d = useMemo(() => makeDuel(bot, kind, new Rng().int(1, 2 ** 31)), [bot, kind]);
  const lg = useLeague();
  const [count, setCount] = useState(3);
  const t0 = useRef(0);
  const mine = useRef<Given[]>([]);
  const hid = useRef<boolean[]>([]);
  const sid = useRef(newSid());
  const closed = useRef(false);
  const [, bump] = useReducer((x: number) => x + 1, 0);
  const [last, setLast] = useState<Last | null>(null);
  const [quit, setQuit] = useState(false);
  const live = count === 0;

  useEffect(() => {
    if (count === 0) {
      t0.current = performance.now();
      return;
    }
    beep('tick');
    const t = setTimeout(() => setCount(count - 1), 750);
    return () => clearTimeout(t);
  }, [count]);

  const finish = useCallback(
    (left = false) => {
      if (closed.current) return;
      closed.current = true;
      mine.current.forEach((a, i) => record({ e: d.exercises[i], given: a.given, ok: a.ok, ms: a.ms, mode: 'duelo', sid: sid.current, noTime: hid.current[i] }));
      let duel: DuelReport = settleDuel(d, mine.current, lg.div);
      if (left) duel = { ...duel, result: 'pierde', lp: Math.min(duel.lp, -16) };
      const xp = duel.result === 'gana' ? 20 + 10 * d.bot.tier : Math.min(10, duel.me.ok);
      const [e] = addEvents([{ type: 'duelo', xp, duel }]);
      beep('end');
      replace(`#/duelo/${e.id}`);
    },
    [d, lg.div],
  );
  const now = live ? performance.now() - t0.current : 0;
  const limit = d.kind.secs ? d.kind.secs * 1000 : null;
  useEffect(() => {
    if (!live) return;
    const t = setInterval(() => {
      if (limit && performance.now() - t0.current >= limit) finish();
      else bump();
    }, 250);
    return () => clearInterval(t);
  }, [live, limit, finish]);

  const onAnswer = useCallback(
    (r: Reply) => {
      const e = d.exercises[mine.current.length];
      const v = check(e.ans, r.given);
      mine.current.push({ given: r.given, ms: r.ms, ok: v.ok });
      hid.current.push(r.hidden);
      beep(v.ok ? 'ok' : 'no');
      setLast({ e, given: r.given, v, ms: r.ms });
      if (mine.current.length === d.exercises.length) finish();
      else bump();
    },
    [d, finish],
  );
  const foeAs = live ? botUntil(d, now) : [];
  const foe = sideOf(d.kind, d.exercises, foeAs);
  const me = sideOf(d.kind, d.exercises, mine.current);
  const i = mine.current.length;
  const goal = d.kind.secs ? Math.max(1, me.n, foe.n, 20) : d.exercises.length;
  return (
    <main className="play">
      <div className="top">
        <button className="iconbtn" aria-label="Abandonar el duelo" onClick={() => setQuit(true)}><Icon n="x" /></button>
        <span className="grow small muted">{d.kind.name}</span>
        <span className={cx('clock', limit !== null && limit - now < 10000 && 'low')} role="timer">{mmss(limit !== null ? limit - now : now)}</span>
      </div>
      <div className="stack sm" style={{ flex: 'none', padding: '4px 2px' }}>
        <div className="track"><span>Tú</span><Bar v={me.n / goal} label="Tu avance" /><span className="num" style={{ textAlign: 'right' }} data-me>{pts(me.points)}</span></div>
        <div className="track"><span>{d.bot.name}</span><Bar v={foe.n / goal} gold label={`Avance de ${d.bot.name}`} /><span className="num" style={{ textAlign: 'right' }} data-foe>{pts(foe.points)}</span></div>
      </div>
      {!live ? (
        <div className="stage"><p className="flash pop" key={count}>{count}</p><p className="muted">{d.kind.precision ? 'Aquí no puntúa la rapidez: cada error resta 100.' : 'Cada acierto vale 100 puntos, más hasta 50 por rapidez.'}{finishBonus(d.kind) ? ` Llegar primero con 70% de aciertos suma ${finishBonus(d.kind)}.` : ''}</p></div>
      ) : (
        <Solve key={i} e={d.exercises[i]} onAnswer={onAnswer} below={<LastLine last={last} />} />
      )}
      <Confirm open={quit} title="¿Abandonar el duelo?" body={i ? 'Cuenta como derrota en tu liga.' : 'Todavía no respondes nada: no afecta tu liga.'} danger yes="Abandonar" no="Seguir" onNo={() => setQuit(false)} onYes={() => { setQuit(false); if (i) finish(true); else go('#/competir'); }} />
    </main>
  );
}
function DuelResult({ ev }: { ev: DuelEv }) {
  const d = ev.duel;
  const b = BOT_BY_ID[d.bot];
  const k = DUEL_BY_ID[d.kind];
  const events = useStore((s) => s.events);
  const before = useMemo(() => league(events.filter((e) => e.ts < ev.ts), tierOf), [events, ev]);
  const after = useMemo(() => league(events.filter((e) => e.ts <= ev.ts), tierOf), [events, ev]);
  const acc = (s: DuelReport['me']) => (s.n ? s.ok / s.n : 0);
  const wrong = d.items.filter((x) => !x.ok);
  const faster = d.items.filter((x) => x.ms < x.botMs).length;
  const row = (l: string, a: string, c: string, win: boolean | null) => (
    <tr><td>{l}</td><td className="r">{win === true ? <strong>{a}</strong> : a}</td><td className="r">{win === false ? <strong>{c}</strong> : c}</td></tr>
  );
  return (
    <Page narrow>
      <header className="stack sm" data-duel={d.result}>
        <p className="muted">{k.name} contra {b.name} ({b.level})</p>
        <h1>{d.result === 'gana' ? 'Ganaste' : d.result === 'pierde' ? `Ganó ${b.name}` : 'Empate'}</h1>
      </header>
      <div className="band">
        <div className="row between" style={{ textAlign: 'center' }}>
          <div className="grow"><p style={{ fontSize: 46, fontWeight: 750, lineHeight: 1 }} className="num">{pts(d.me.points)}</p><p className="muted">Tú</p></div>
          <div className="grow"><p style={{ fontSize: 46, fontWeight: 750, lineHeight: 1 }} className="num">{pts(d.foe.points)}</p><p className="muted">{b.name}</p></div>
        </div>
        <p className="center" style={{ marginTop: 14 }}>
          {after.div !== before.div ? (after.div > before.div ? `Asciendes a ${DIVISIONS[after.div]}` : `Bajas a ${DIVISIONS[after.div]}`) : `Liga ${DIVISIONS[after.div]}: ${d.lp >= 0 ? '+' : '−'}${Math.abs(d.lp)} puntos (${after.lp})`}
          {after.hold ? `. Falta: ${after.hold.toLowerCase()}.` : ''}
        </p>
      </div>
      <Section title="Comparación">
        <table>
          <thead><tr><th></th><th className="r">Tú</th><th className="r">{b.name}</th></tr></thead>
          <tbody>
            {row('Precisión', `${pct(acc(d.me))} (${d.me.ok}/${d.me.n})`, `${pct(acc(d.foe))} (${d.foe.ok}/${d.foe.n})`, acc(d.me) === acc(d.foe) ? null : acc(d.me) > acc(d.foe))}
            {row('Tiempo promedio', secs(d.me.avgMs), secs(d.foe.avgMs), d.me.n ? d.me.avgMs < d.foe.avgMs : null)}
            {row('Tiempo total', mmss(d.me.totalMs), mmss(d.foe.totalMs), null)}
          </tbody>
        </table>
        {d.items.length > 0 && <p className="small muted">Respondiste antes que {b.name} en {faster} de {d.items.length} operaciones.</p>}
      </Section>
      <div className="stack sm">
        <a className="btn block" href={`#/duelo?bot=${d.bot}&tipo=${d.kind}`}>Revancha</a>
        <a className="btn alt block" href="#/competir">Cambiar de rival o de duelo</a>
      </div>
      {wrong.length > 0 && (
        <Section title={`Operaciones equivocadas: ${wrong.length}`}>
          <ul className="list">
            {wrong.map((x, i) => <li key={i} style={{ padding: '10px 0' }}><p style={{ fontWeight: 600 }}><Expr s={x.q} /></p><p className="small muted">Respondiste <span style={{ color: 'var(--bad)' }}>{givenText({ k: 'num', v: '0' }, x.given)}</span>, era <strong style={{ color: 'var(--ink)' }}>{x.right}</strong>. {b.name}: {x.botGiven}{x.botOk ? '' : ' (también falló)'}</p></li>)}
          </ul>
        </Section>
      )}
      {(wrong.length > 0 || d.items.some((x) => x.ms > x.target * 1.8)) && <Section title="Técnicas recomendadas"><TechAdvice items={d.items} /></Section>}
      {d.items.length > 0 && (
        <details>
          <summary><Icon n="next" /> Operación por operación</summary>
          <table>
            <thead><tr><th>Operación</th><th className="r">Tú</th><th className="r">{b.name}</th></tr></thead>
            <tbody>{d.items.map((x, i) => <tr key={i}><td><Expr s={x.q} /></td><td className="r nowrap">{x.ok ? '✓' : '✗'} {secs(x.ms)}</td><td className="r nowrap">{x.botOk ? '✓' : '✗'} {secs(x.botMs)}</td></tr>)}</tbody>
          </table>
        </details>
      )}
    </Page>
  );
}

/* ───────────── retos ───────────── */
export function MissionItem({ m }: { m: MissionView }) {
  return (
    <li>
      <div className="item" style={{ alignItems: 'start' }} data-mission={m.claimed ? 'done' : 'open'}>
        <span className={cx('tick', m.claimed && 'on')}>{m.claimed && <Icon n="check" strokeWidth="3.2" width={16} />}</span>
        <div className="grow stack sm">
          <div className="row between" style={{ alignItems: 'start' }}><strong style={{ fontWeight: 650 }}>{m.title}</strong><span className="tag gold num">{m.claimed ? 'Ganaste' : ''} {m.xp} XP</span></div>
          <p className="small muted">{m.desc}</p>
          {m.of > 1 && <div className="row"><div className="grow"><Bar v={m.done / m.of} label={m.title} /></div><span className="small muted num">{m.done}/{m.of}</span></div>}
          {!m.claimed && <a className="link" style={{ minHeight: 40 }} href={m.href}>{m.done > 0 && m.of > 1 ? 'Continuar' : 'Empezar'}<Icon n="next" width={16} /></a>}
        </div>
      </div>
    </li>
  );
}
export function Retos() {
  const ms = useMissions();
  const st = useStreak();
  const today = useStore((s) => s.today);
  const days = useStore((s) => s.days);
  const daysLeft = 7 - diffDays(weekKey(today), today);
  const left = STREAK_MIN - (days[today]?.ok ?? 0);
  return (
    <Page title="Competir">
      <CompTabs on="#/retos" />
      <p>
        {st.current > 0 ? `Llevas ${st.current} ${st.current === 1 ? 'día seguido' : 'días seguidos'}. ` : ''}
        {st.doneToday ? 'Tu día ya cuenta para la racha.' : `${left === STREAK_MIN ? `Con ${STREAK_MIN} respuestas correctas` : `Con ${left} ${left === 1 ? 'acierto' : 'aciertos'} más`}, hoy cuenta para tu racha.`}
      </p>
      <div className="cols">
        <div className="stack lg">
          <Section title="Hoy"><p className="small muted">Cambian a medianoche, hora de tu dispositivo.</p><ul className="list">{ms.dia.map((m) => <MissionItem key={m.id} m={m} />)}</ul></Section>
          <Section title="Esta semana"><p className="small muted">{daysLeft === 1 ? 'Último día.' : `Quedan ${daysLeft} días.`}</p><ul className="list">{ms.semana.map((m) => <MissionItem key={m.id} m={m} />)}</ul></Section>
        </div>
        <Section title="Especiales del mes"><ul className="list">{ms.mes.map((m) => <MissionItem key={m.id} m={m} />)}</ul></Section>
      </div>
    </Page>
  );
}
