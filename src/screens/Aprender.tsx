import { useState } from 'react';
import { RANKS } from '../content/path';
import { GROUPS, TECH, TECHNIQUES, type Group } from '../content/techniques';
import { nodeDone, nodeGold, nodeOpen, rankReady, techState, unitOpen, type TechState } from '../core/progress';
import { answerText } from '../core/answer';
import { secs } from '../core/dates';
import { SORO_SKILLS } from '../core/soroban';
import { TECH_RANK } from '../content/path';
import { useMilestones, useStore } from '../store/store';
import { Bead, Icon } from '../ui/icons';
import { Bar, cx, Go, Page, pct, Section, Stat } from '../ui/kit';
import { nodeHref, nodeName, sesion, unitHref } from '../core/plan';
import { Expr, Steps } from '../ui/math';
import { useRoute } from '../ui/router';

const TABS = [['#/aprender', 'Mapa'], ['#/biblioteca', 'Biblioteca'], ['#/soroban', 'Soroban']] as const;
export function LearnTabs({ on }: { on: string }) {
  return (
    <nav className="seg" aria-label="Secciones de Aprender">
      {TABS.map(([h, l]) => (
        <a key={h} href={h} aria-current={on === h ? 'page' : undefined} className={cx('tabpill', on === h && 'on')}>{l}</a>
      ))}
    </nav>
  );
}

export function Mapa() {
  const m = useMilestones();
  const { query } = useRoute();
  const [r, setR] = useState(Number(query.get('cat')) || m.rank);
  const rank = RANKS[Math.min(6, Math.max(1, r)) - 1];
  const locked = rank.n > m.rank;
  const passed = rank.n < m.rank || (rank.n === 6 && m.crown);
  const units = rank.units.map((u) => ({ ...u, rank: rank.n }));
  const doneUnits = units.filter((u) => m.units.has(u.id)).length;
  const ready = rankReady(rank.n, m) && !passed && !locked;
  return (
    <Page title="Aprender">
      <LearnTabs on="#/aprender" />
      <div className="seg scroll" role="radiogroup" aria-label="Categoría">
        {RANKS.map((x) => (
          <button key={x.n} role="radio" aria-checked={x.n === r} onClick={() => setR(x.n)} ref={x.n === r ? (el) => { el?.scrollIntoView({ inline: 'center', block: 'nearest' }); } : undefined}>
            {x.n < m.rank || (x.n === 6 && m.crown) ? '✓ ' : ''}{x.name}
          </button>
        ))}
      </div>
      <header className="stack sm">
        <h2 style={{ fontSize: 26 }}>{rank.name}</h2>
        <p className="muted">{rank.motto}</p>
        {locked ? (
          <p className="small">Se abre al aprobar el examen de ascenso de {RANKS[rank.n - 2].name}. Las técnicas ya están disponibles en la <a className="link" style={{ minHeight: 0 }} href="#/biblioteca">biblioteca</a>.</p>
        ) : passed ? (
          <p className="small">Categoría superada. Puedes repasar cualquier lección.</p>
        ) : (
          <div className="stack sm" style={{ maxWidth: 420 }}>
            <Bar v={doneUnits / units.length} label="Unidades aprobadas" />
            <p className="small muted">{doneUnits} de {units.length} unidades aprobadas</p>
          </div>
        )}
      </header>
      <div className="mapgrid">
        {units.map((u) => {
          const open = unitOpen(u, m);
          const done = m.units.has(u.id);
          const lessons = u.nodes.filter((n) => nodeDone(n, m)).length;
          const nowI = open && !done ? u.nodes.findIndex((n) => !nodeDone(n, m)) : -1;
          return (
            <section key={u.id} className="stack sm" aria-label={u.name}>
              <div className="row between">
                <h3>{u.name}</h3>
                {done ? <span className="tag ok"><Icon n="check" strokeWidth="3" />Aprobada</span> : open ? <span className="small muted">{lessons}/{u.nodes.length}</span> : <Icon n="lock" style={{ color: 'var(--ink2)' }} />}
              </div>
              <ol className="rodmap">
                {u.nodes.map((n, i) => {
                  const isOpen = nodeOpen(u, i, m);
                  const ok = nodeDone(n, m);
                  const gold = nodeGold(n, m);
                  return (
                    <li key={n.id} className={cx(i === nowI && 'now')}>
                      <Bead className="bead" fill={gold ? 'var(--gold)' : ok ? 'var(--mark)' : 'var(--surface)'} edge={gold ? 'var(--gold-ink)' : ok ? 'var(--pri)' : 'var(--line)'}>
                        {ok && <path d="M12 15.500 16 19.500 23 11" fill="none" stroke="#fff" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" />}
                      </Bead>
                      {isOpen ? (
                        <a href={nodeHref(n, ok)}>
                          <span className="grow">
                            <strong style={{ fontWeight: 650 }}>{nodeName(n)}</strong>
                            <span className="small muted" style={{ display: 'block' }}>
                              {gold ? (n.k === 'reto' ? 'Superado' : n.k === 'soro' ? 'Dominada sin ábaco' : 'Dominada') : ok ? (n.k === 'soro' ? 'Falta la modalidad mental' : 'Aprendida, falta la prueba de dominio') : n.k === 'reto' ? '12 ejercicios, máximo 2 errores' : n.k === 'soro' ? 'Soroban interactivo' : TECH[n.id].short}
                            </span>
                          </span>
                          <Icon n="next" width={18} style={{ color: 'var(--ink2)', flex: 'none' }} />
                        </a>
                      ) : (
                        <span className="locked"><span className="grow">{nodeName(n)}</span><Icon n="lock" width={18} /></span>
                      )}
                    </li>
                  );
                })}
              </ol>
              {open && !done && (
                <a className={cx('btn sm', lessons < u.nodes.length && 'alt')} href={unitHref(u.id)}>
                  {lessons < u.nodes.length ? 'Ya lo domino: ir a la evaluación' : 'Evaluación de la unidad'}
                </a>
              )}
            </section>
          );
        })}
      </div>
      {!passed && !locked && (
        <section className="card stack">
          <h3>{rank.n === 6 ? 'Examen final' : `Examen de ascenso a ${RANKS[rank.n].name}`}</h3>
          <p className="small muted">{rank.exam.n} preguntas. Se aprueba con {pct(rank.exam.acc)} de aciertos y un ritmo de hasta {rank.exam.ratio} veces el tiempo objetivo. La experiencia no basta para subir.</p>
          {ready ? <a className="btn" href={`#/examen/ascenso_${rank.n}`}>Presentar examen</a> : <button className="btn" disabled>Aprueba las {units.length} unidades para presentarlo</button>}
        </section>
      )}
    </Page>
  );
}

const STATE: Record<TechState, [string, string]> = { nueva: ['Nueva', ''], aprendida: ['Aprendida', 'ok'], dominada: ['Dominada', 'gold'], refuerzo: ['Reforzar', 'bad'] };
export const StateTag = ({ s }: { s: TechState }) => <span className={cx('tag', STATE[s][1])}>{STATE[s][0]}</span>;

export function Biblioteca() {
  const m = useMilestones();
  const agg = useStore((s) => s.agg);
  const [g, setG] = useState<Group | 'todas'>('todas');
  const [q, setQ] = useState('');
  const norm = (x: string) => x.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  const hit = (t: (typeof TECHNIQUES)[number]) => !q || norm(`${t.name} ${t.short} ${t.idea}`).includes(norm(q));
  const mastered = TECHNIQUES.filter((t) => techState(t.id, m, agg) === 'dominada').length;
  return (
    <Page title="Aprender">
      <LearnTabs on="#/biblioteca" />
      <p className="muted">{TECHNIQUES.length} técnicas explicadas. Dominas {mastered}. Todas están abiertas: no necesitas desbloquear nada para estudiarlas.</p>
      <div className="stack">
        <input type="text" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Buscar técnica" aria-label="Buscar técnica" />
        <div className="seg scroll" role="radiogroup" aria-label="Tema">
          {[{ id: 'todas' as const, name: 'Todas' }, ...GROUPS].map((x) => (
            <button key={x.id} role="radio" aria-checked={g === x.id} onClick={() => setG(x.id)}>{x.name}</button>
          ))}
        </div>
      </div>
      {GROUPS.filter((x) => g === 'todas' || g === x.id).map((x) => {
        const ts = TECHNIQUES.filter((t) => t.group === x.id && hit(t));
        return ts.length ? (
          <Section key={x.id} title={x.name}>
            <p className="small muted">{x.desc}</p>
            <ul className="list twocol">
              {ts.map((t) => (
                <li key={t.id}><Go href={`#/tecnica/${t.id}`} title={t.name} sub={t.short} end={techState(t.id, m, agg) !== 'nueva' ? <StateTag s={techState(t.id, m, agg)} /> : undefined} /></li>
              ))}
            </ul>
          </Section>
        ) : null;
      })}
      {!TECHNIQUES.some((t) => hit(t) && (g === 'todas' || g === t.group)) && <p>Ninguna técnica coincide con «{q}».</p>}
    </Page>
  );
}

export function Tecnica({ id }: { id: string }) {
  const t = TECH[id];
  const m = useMilestones();
  const agg = useStore((s) => s.agg);
  if (!t) return <Page title="Técnica no encontrada" backTo="#/biblioteca" narrow><a className="btn" href="#/biblioteca">Ver la biblioteca</a></Page>;
  const e = t.ex();
  const st = techState(id, m, agg);
  const h = agg.tech[id]?.h ?? [];
  const timed = h.filter((x) => x[0] && x[1] >= 0);
  const learned = m.lessons.has(id);
  return (
    <Page title={t.name} backTo="#/biblioteca" narrow>
      <div className="stack sm" style={{ marginTop: -16 }}>
        <p style={{ fontSize: 18 }}>{t.short}</p>
        <div className="row wrap" style={{ gap: 8 }}>
          <StateTag s={st} />
          {TECH_RANK[id] && <span className="small muted">Mapa: {RANKS[TECH_RANK[id] - 1].name}</span>}
        </div>
      </div>
      <div className="stack sm">
        <a className={cx('btn block', learned && 'alt')} href={`#/leccion/${id}`}>{learned ? 'Repetir la lección guiada' : 'Empezar lección guiada'}</a>
        <div className="duo">
          <a className="btn alt" href={sesion({ mode: 'libre', tech: id })}>Practicar</a>
          <a className={cx('btn', learned && st !== 'dominada' ? '' : 'alt')} href={sesion({ mode: 'dominio', tech: id })}>Prueba de dominio</a>
        </div>
      </div>
      {h.length > 0 && (
        <div className="card">
          <div className="stats">
            <Stat v={pct(h.filter((x) => x[0]).length / h.length)} l={`aciertos, últimos ${h.length}`} />
            {timed.length >= 3 && <Stat v={`${(timed.reduce((a, x) => a + x[1], 0) / timed.length).toFixed(1)}×`} l="del tiempo objetivo" />}
            <Stat v={agg.tech[id].n} l="ejercicios en total" />
          </div>
        </div>
      )}
      <Section title="La idea">
        <p>{t.idea}</p>
      </Section>
      <Section title="Ejemplo paso a paso">
        <div className="card stack">
          {e.text ? <p className="word" style={{ maxWidth: 'none' }}>{e.text}</p> : <p className="expr long"><Expr s={e.expr} /></p>}
          <Steps steps={e.steps} />
          <p>Resultado: <strong>{answerText(e)}</strong> <span className="small muted">· tiempo objetivo {secs(e.ms)}</span></p>
        </div>
      </Section>
      <Section title="Por qué funciona">
        <p>{t.why}</p>
        <p className="rule">{t.rule}</p>
      </Section>
      <Section title="Tradicional y mental">
        <dl className="versus">
          <div><dt>En papel</dt><dd>{t.trad}</dd></div>
          <div className="me"><dt>De cabeza</dt><dd>{t.mental}</dd></div>
        </dl>
      </Section>
      <Section title="Cuándo usarla">
        <ul className="bul">{t.when.map((x) => <li key={x}>{x}</li>)}</ul>
      </Section>
      <Section title="Errores comunes">
        <ul className="bul">{t.errors.map((x) => <li key={x}>{x}</li>)}</ul>
      </Section>
    </Page>
  );
}

const MODES = ['visual', 'transicion', 'mental'] as const;
export function SorobanHub() {
  const m = useMilestones();
  const mem = useStore((s) => s.agg.mem['soro-mental']);
  const units = [...new Set(SORO_SKILLS.map((s) => s.unit))];
  const order = SORO_SKILLS.map((s) => s.id);
  const next = SORO_SKILLS.find((s) => !m.soro[s.id]?.mental);
  return (
    <Page title="Aprender">
      <LearnTabs on="#/soroban" />
      <p className="muted" style={{ maxWidth: 640 }}>El soroban es un ábaco japonés. Cada habilidad se aprende en tres etapas: moviendo las cuentas, con las cuentas ocultas y, al final, sólo en tu mente.</p>
      <div className="grid2">
        {next && (
          <a className="card on" href={`#/soroban/${next.id}`}>
            <span className="small muted">Continuar</span>
            <h3>{next.name}</h3>
            <span className="small muted">{next.goal}</span>
          </a>
        )}
        <a className="card" href={sesion({ mode: 'soroban', n: 10 })}>
          <span className="small muted">Dictado{mem ? ` · nivel ${mem.lvl}` : ''}</span>
          <h3>Soroban mental</h3>
          <span className="small muted">Suma, resta, multiplica y divide sin ver el ábaco. La dificultad se adapta.</span>
        </a>
        <a className="card" href="#/soroban/libre">
          <span className="small muted">Sin reglas</span>
          <h3>Ábaco libre</h3>
          <span className="small muted">Mueve cuentas, forma números y experimenta.</span>
        </a>
      </div>
      {units.map((u) => (
        <Section key={u} title={u}>
          <ul className="list">
            {SORO_SKILLS.filter((s) => s.unit === u).map((s) => (
              <li key={s.id}>
                <Go href={`#/soroban/${s.id}`} title={`${order.indexOf(s.id) + 1}. ${s.name}`} sub={s.goal} end={
                  <span className="row" style={{ gap: 3 }} aria-label={`${MODES.filter((k) => m.soro[s.id]?.[k]).length} de 3 etapas`}>
                    {MODES.map((k) => <Bead key={k} className="mini" fill={m.soro[s.id]?.[k] ? 'var(--mark)' : 'var(--sunk)'} edge={m.soro[s.id]?.[k] ? 'var(--pri)' : 'var(--line)'} />)}
                  </span>
                } />
              </li>
            ))}
          </ul>
        </Section>
      ))}
    </Page>
  );
}
