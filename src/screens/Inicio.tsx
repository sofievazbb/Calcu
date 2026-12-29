import { useMemo } from 'react';
import { RANKS } from '../content/path';
import { insights, sampleNote } from '../core/coach';
import { addDays, shortDate, weekKey } from '../core/dates';
import type { PlanTask } from '../core/diagnostic';
import { activeDays, levelInfo, STREAK_MIN, sumDays, type DayAgg } from '../core/model';
import { nextStep, rankProgress } from '../core/progress';
import { lastDiag, saveSettings, useMilestones, useMissions, useStore, useStreak } from '../store/store';
import { Bead, Icon, Logo } from '../ui/icons';
import { Bar, cx, Page, pct, Section, Stat } from '../ui/kit';
import { sesion, stepLink, taskDone } from '../core/plan';
import { isIOS, standalone } from '../ui/pwa';
import { MissionItem } from './Competir';
import { InstallHelp } from './Ajustes';

const DOW = ['L', 'M', 'M', 'J', 'V', 'S', 'D'];

export function Inicio() {
  const { agg, days, events, today, cards, settings } = useStore();
  const m = useMilestones();
  const st = useStreak();
  const ms = useMissions();
  const diag = lastDiag(events);
  const lv = levelInfo(agg.xp);
  const rank = RANKS[m.rank - 1];
  const rp = rankProgress(m);
  const next = stepLink(nextStep(m));
  const wk = weekKey(today);
  const active = useMemo(() => activeDays(days), [days]);
  const week = sumDays(days, wk, today);
  const now = sumDays(days, addDays(today, -6), today);
  const prev = sumDays(days, addDays(today, -13), addDays(today, -7));
  const tip = useMemo(() => insights({ agg, days, cards: Object.values(cards), ms: m, today, hasDiag: !!diag })[0], [agg, days, cards, m, today, diag]);
  const tasks = useStore((s) => s.plan?.tasks) ?? [];
  const done = tasks.map((t) => taskDone(t, today, events));
  const cta = tasks[done.indexOf(false)] as PlanTask | undefined;
  const wd = Array.from({ length: 7 }, (_, i) => addDays(wk, i));
  const trained = wd.filter((d) => active.has(d)).length;
  const mins = Math.floor(week.ms / 60000);
  return (
    <Page>
      <header className="head brandbar">
        <Logo size={36} />
        <h1 style={{ fontStretch: '118%', fontWeight: 800 }}>Numa</h1>
        <a className="iconbtn" href="#/ajustes" aria-label="Ajustes"><Icon n="gear" /></a>
      </header>
      <section className="band hero" aria-label="Tu nivel">
        <div className="stack" style={{ alignContent: 'start' }}>
          <div>
            <p className="muted">Categoría</p>
            <p style={{ fontSize: 30, fontWeight: 750, fontStretch: '112%', lineHeight: 1.08 }} data-rank>{rank.name}</p>
          </div>
          <div className="stack sm">
            <div className="row between small num"><span>Nivel {lv.level}</span><span className="muted" data-xp={agg.xp}>{lv.into.toLocaleString('es-MX')} / {lv.need.toLocaleString('es-MX')} XP</span></div>
            <Bar v={lv.frac} label={`Nivel ${lv.level}`} />
            <p className="small muted">{m.crown ? 'Completaste las seis categorías.' : `${rp.done} de ${rp.total} pasos para ${m.rank < 6 ? RANKS[m.rank].name : 'el examen final'}`}</p>
          </div>
          {!diag ? (
            <a className="btn gold" href="#/diagnostico">Hacer el diagnóstico (10 a 15 min)</a>
          ) : cta ? (
            <a className="btn gold" href={cta.href} data-cta>{done.some(Boolean) ? 'Seguir' : 'Empezar'}: {cta.title.replace(/^(Técnica|Dominar): /, '')}</a>
          ) : (
            <a className="btn gold" href={next.href} data-cta>Seguir en el mapa: {next.title}</a>
          )}
        </div>
        <div className="stack">
          <div className="row between" style={{ alignItems: 'end' }}>
            <div><p className="muted">Racha</p><p style={{ fontSize: 30, fontWeight: 750, fontStretch: '112%', lineHeight: 1.08 }} data-streak={st.current}>{st.current} {st.current === 1 ? 'día' : 'días'}</p></div>
            <p className="small muted" style={{ textAlign: 'right' }}>Mejor: {st.best}</p>
          </div>
          <ol className="week">
            {wd.map((d, i) => (
              <li key={d} data-on={active.has(d)} data-today={d === today}>
                <Bead fill="#e9b355" edge="#7a4f12" />
                <span>{DOW[i]}</span>
                <span className="sr">{shortDate(d)}: {active.has(d) ? 'entrenaste' : d > today ? 'por venir' : 'sin entrenar'}</span>
              </li>
            ))}
          </ol>
          <p className="small muted">{st.doneToday ? `Hoy ya cuenta. Meta semanal: ${trained} de ${settings.weekDays} días y ${mins} de ${settings.weekMinutes} min.` : `${STREAK_MIN - (days[today]?.ok ?? 0)} aciertos y hoy cuenta. Meta semanal: ${trained} de ${settings.weekDays} días y ${mins} de ${settings.weekMinutes} min.`}</p>
        </div>
      </section>

      <div className="cols">
        <div className="stack lg">
          {diag ? (
            <Section title="Plan de hoy">
              <ol className="list">
                {tasks.map((t, i) => (
                  <li key={t.id}>
                    <a className="item" href={t.href} data-task={done[i]}>
                      <span className={cx('tick', done[i] && 'on')}>{done[i] && <Icon n="check" strokeWidth="3.2" width={16} />}</span>
                      <span className="grow"><strong style={{ fontWeight: 650 }}>{t.title}</strong><span className="small muted" style={{ display: 'block' }}>{t.why}</span></span>
                      <span className="small muted nowrap">{t.mins} min</span><Icon n="next" width={18} />
                    </a>
                  </li>
                ))}
              </ol>
            </Section>
          ) : (
            <Section title="Mientras tanto">
              <p>El diagnóstico define tu punto de partida y tu plan diario. También puedes empezar por donde quieras:</p>
              <ul className="list">
                <li><a className="item" href={next.href}><span className="grow"><strong>{next.title}</strong><span className="small muted" style={{ display: 'block' }}>Primera lección del mapa</span></span><Icon n="next" width={18} /></a></li>
                <li><a className="item" href={sesion({ mode: 'mixto', n: 20 })}><span className="grow"><strong>Entrenamiento mixto</strong><span className="small muted" style={{ display: 'block' }}>20 ejercicios que se ajustan a ti</span></span><Icon n="next" width={18} /></a></li>
              </ul>
            </Section>
          )}
          <Section title="Reto diario" action={<a className="link" href="#/retos">Ver todos</a>}>
            <ul className="list">{ms.dia.slice(0, 1).map((x) => <MissionItem key={x.id} m={x} />)}</ul>
          </Section>
        </div>
        <div className="stack lg">
          <Section title="Tu entrenador">
            <div className="card stack sm" data-coach>
              <p>{tip?.text ?? sampleNote(agg) ?? (diag ? 'Tu desempeño es estable. Sigue con el plan de hoy para generar datos nuevos.' : 'Todavía no veo un patrón claro. Con el diagnóstico tendré un punto de partida para cada categoría.')}</p>
              {tip?.action && <a className="link" href={tip.action.href}>{tip.action.label}<Icon n="next" width={16} /></a>}
            </div>
          </Section>
          <Section title="Últimos 7 días" action={agg.n ? <a className="link" href="#/progreso">Detalle</a> : undefined}>
            {now.n ? <Recent now={now} prev={prev} /> : <p className="muted">Sin respuestas todavía. Aquí verás tu precisión, tu ritmo y tu tiempo.</p>}
          </Section>
          <nav className="quick" aria-label="Accesos">
            <a className="card" href="#/entrenar"><Icon n="train" />Entrenar</a>
            <a className="card" href="#/competir"><Icon n="compete" />Duelos</a>
            <a className="card" href="#/examenes"><Icon n="exam" />Exámenes</a>
          </nav>
          {isIOS() && !standalone() && settings.installHint && (
            <section className="card stack">
              <div className="row between"><h3>Instala Numa en tu iPhone</h3><button className="iconbtn" aria-label="Cerrar aviso" onClick={() => saveSettings({ installHint: false })}><Icon n="x" /></button></div>
              <InstallHelp />
            </section>
          )}
        </div>
      </div>
    </Page>
  );
}
function Recent({ now, prev }: { now: DayAgg; prev: DayAgg }) {
  const pace = (d: DayAgg) => {
    const c = Object.values(d.cats);
    const t = c.reduce((a, x) => a + x!.t, 0);
    return t ? c.reduce((a, x) => a + x!.ratio, 0) / t : 0;
  };
  const cmp = prev.n >= 20;
  const [a, b] = [now.ok / now.n, prev.n ? prev.ok / prev.n : 0];
  const [p, q] = [pace(now), pace(prev)];
  return (
    <div className="card"><div className="stats">
      <Stat v={pct(a)} l="aciertos" d={cmp && Math.round(Math.abs(a - b) * 100) ? { v: a - b, text: `${a > b ? '+' : '−'}${Math.round(Math.abs(a - b) * 100)} puntos` } : null} />
      <Stat v={now.n} l="respuestas" />
      {p > 0 && <Stat v={`${p.toFixed(1)}×`} l="del tiempo objetivo" goodUp={false} d={cmp && q ? { v: p - q, text: `${p > q ? '+' : '−'}${Math.abs(p - q).toFixed(1)}` } : null} />}
      <Stat v={`${Math.round(now.ms / 60000)} min`} l="respondiendo" />
    </div></div>
  );
}
