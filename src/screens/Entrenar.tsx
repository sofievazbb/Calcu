import { useMemo, useState } from 'react';
import { TECH } from '../content/techniques';
import { FIN_TECHS } from '../core/finance';
import { MEM_GAMES } from '../core/memory';
import { practiceLevel, ratingOf, type EvOf } from '../core/model';
import { cfgKey, type SessionCfg } from '../core/session';
import { dueCards } from '../core/srs';
import { CAT_NAME, CORE_CATS, type Category, type Mode } from '../core/types';
import { useStore } from '../store/store';
import { Go, Multi, Page, pct, Section, Seg } from '../ui/kit';
import { sesion } from '../core/plan';
import { secs } from '../core/dates';

const PRACTICE: Category[] = [...CORE_CATS, 'estimacion'];
const useDue = () => {
  const cards = useStore((s) => s.cards);
  const today = useStore((s) => s.today);
  return useMemo(() => dueCards(Object.values(cards), today).length, [cards, today]);
};

export function Entrenar() {
  const due = useDue();
  const pending = useStore((s) => Object.keys(s.cards).length);
  return (
    <Page title="Entrenar">
      <div className="grid2">
        <a className="card on" href={sesion({ mode: 'mixto', n: 20 })}>
          <h2>Entrenamiento mixto</h2>
          <p className="muted" style={{ marginTop: 4 }}>20 ejercicios elegidos por el entrenador: repasos pendientes, puntos débiles, tu nivel actual y mantenimiento.</p>
        </a>
        <a className="card" href={due ? sesion({ mode: 'repaso' }) : '#/entrenar/repaso'}>
          <div className="row between"><h2>Repaso</h2>{due > 0 && <span className="tag gold num">{due} hoy</span>}</div>
          <p className="muted" style={{ marginTop: 4 }}>{due ? 'Ejercicios que fallaste o resolviste muy lento y que hoy toca recordar.' : pending ? `Nada pendiente hoy. Hay ${pending} programados para los próximos días.` : 'Lo que falles o resuelvas muy lento volverá aquí en 1, 3, 7, 16 y 35 días.'}</p>
        </a>
      </div>
      <div className="cols even">
        <Section title="A tu ritmo">
          <ul className="list">
            <li><Go href="#/entrenar/libre" title="Entrenamiento libre" sub="Tú eliges categorías y nivel. Sin fin y sin límite." /></li>
            <li><Go href="#/aprender" title="Lecciones guiadas" sub="Aprende una técnica paso a paso." /></li>
            <li><Go href="#/entrenar/precision" title="Modo precisión" sub="Sin reloj. Cada error se corrige antes de seguir." /></li>
            <li><Go href="#/entrenar/financiero" title="Modo financiero" sub="Intereses, tasas, rendimientos y valor presente." /></li>
          </ul>
        </Section>
        <Section title="Bajo presión">
          <ul className="list">
            <li><Go href="#/entrenar/contrarreloj" title="Contrarreloj" sub="Uno, dos o tres minutos. Compite con tu marca." /></li>
            <li><Go href="#/entrenar/supervivencia" title="Supervivencia" sub="Tres vidas y dificultad creciente." /></li>
            <li><Go href="#/competir" title="Duelos contra bots" sub="Cinco rivales, ocho tipos de carrera." /></li>
            <li><Go href="#/retos" title="Retos" sub="Diarios, semanales y del mes." /></li>
          </ul>
        </Section>
        <Section title="Memoria e imagen mental">
          <ul className="list">
            <li><Go href="#/memoria" title="Memoria numérica" sub="Ocho juegos con dificultad adaptable." /></li>
            <li><Go href={sesion({ mode: 'soroban', n: 10 })} title="Soroban mental" sub="Dictado de diez cálculos sin ver el ábaco." /></li>
          </ul>
        </Section>
        <Section title="Medirte">
          <ul className="list">
            <li><Go href="#/examenes" title="Exámenes" sub="Generales, por categoría, de velocidad y de precisión." /></li>
          </ul>
        </Section>
      </div>
    </Page>
  );
}

const LVLS = [{ v: 0, l: 'Según mi nivel' }, ...Array.from({ length: 10 }, (_, i) => ({ v: i + 1, l: String(i + 1) }))];
export function Config({ mode }: { mode: string }) {
  switch (mode) {
    case 'libre': return <Setup mode="libre" title="Entrenamiento libre" lead="Elige qué practicar. La sesión dura lo que quieras: termínala cuando gustes. Hay pistas y solución paso a paso." />;
    case 'contrarreloj': return <Setup mode="contrarreloj" title="Contrarreloj" lead="Suma puntos antes de que se acabe el tiempo. Con el nivel automático, la dificultad sube cada seis aciertos seguidos." secs />;
    case 'precision': return <Setup mode="precision" title="Modo precisión" lead="Sin cronómetro a la vista. Si te equivocas, ves el método y resuelves un ejercicio parecido hasta acertar." count />;
    case 'supervivencia': return <Setup mode="supervivencia" title="Supervivencia" lead="Tres vidas. Cada cinco preguntas sube el nivel y el tiempo por pregunta se acorta." noLevel />;
    case 'financiero': return <Finance />;
    case 'repaso':
      return <Page title="Repaso espaciado" backTo="#/entrenar" narrow><p>Hoy no tienes ejercicios por repasar. Cuando falles uno o tardes más del doble del tiempo objetivo, volverá aquí: primero al día siguiente y luego cada vez más espaciado, hasta que lo resuelvas con soltura.</p><a className="btn" href={sesion({ mode: 'mixto', n: 20 })}>Hacer un entrenamiento mixto</a></Page>;
    default: return <Page title="Modalidad no encontrada" backTo="#/entrenar" narrow><a className="btn" href="#/entrenar">Ver modalidades</a></Page>;
  }
}
function Setup({ mode, title, lead, secs: hasSecs, count, noLevel }: { mode: Mode; title: string; lead: string; secs?: boolean; count?: boolean; noLevel?: boolean }) {
  const agg = useStore((s) => s.agg);
  const events = useStore((s) => s.events);
  const [cats, setCats] = useState<Category[]>([]);
  const [lvl, setLvl] = useState(0);
  const [t, setT] = useState(60);
  const [n, setN] = useState(15);
  const opts = mode === 'libre' || mode === 'precision' ? PRACTICE : CORE_CATS;
  const cfg: SessionCfg = { mode, cats: cats.length ? cats : undefined, lvl: lvl || undefined, secs: hasSecs ? t : undefined, n: count ? n : undefined };
  const past = events.filter((e) => e.type === 'sesion' && e.cfgKey === cfgKey(cfg)) as EvOf<'sesion'>[];
  const best = past.length ? past.reduce((a, b) => (b.score > a.score ? b : a)) : null;
  return (
    <Page title={title} backTo="#/entrenar" narrow>
      <p>{lead}</p>
      <div className="field">
        <span>Categorías</span>
        <Multi label="Categorías" value={cats} onChange={setCats} options={opts.map((c) => ({ v: c, l: CAT_NAME[c] }))} />
        <p className="small muted">{cats.length ? `Tu nivel de práctica: ${cats.map((c) => `${CAT_NAME[c].toLowerCase()} ${practiceLevel(ratingOf(agg, c))}`).join(', ')}.` : 'Sin elegir ninguna se mezclan todas.'}</p>
      </div>
      {!noLevel && <div className="field"><span>Dificultad</span><Seg label="Dificultad" value={lvl} onChange={setLvl} options={LVLS} /></div>}
      {hasSecs && <div className="field"><span>Duración</span><Seg label="Duración" value={t} onChange={setT} options={[{ v: 60, l: '1 minuto' }, { v: 120, l: '2 minutos' }, { v: 180, l: '3 minutos' }]} /></div>}
      {count && <div className="field"><span>Ejercicios</span><Seg label="Ejercicios" value={n} onChange={setN} options={[10, 15, 25].map((v) => ({ v, l: String(v) }))} /></div>}
      {(mode === 'contrarreloj' || mode === 'supervivencia') && (
        <p className="small">{best ? <>Tu récord con esta configuración: <strong>{best.score} {mode === 'contrarreloj' ? 'puntos' : 'operaciones'}</strong> <span className="muted">({pct(best.ok / best.n)} de aciertos, {secs(best.avg)} por respuesta)</span></> : <span className="muted">Aún no tienes marca con esta configuración.</span>}</p>
      )}
      <a className="btn block" href={sesion(cfg)}>Comenzar</a>
    </Page>
  );
}
function Finance() {
  const agg = useStore((s) => s.agg);
  const [tech, setTech] = useState('');
  const [n, setN] = useState(8);
  const ids = [...FIN_TECHS, 'impuestos', 'descuentos', 'pct-variacion'];
  const lvl = practiceLevel(ratingOf(agg, 'finanzas'));
  return (
    <Page title="Modo financiero" backTo="#/entrenar" narrow>
      <p>Casos con pesos mexicanos: intereses, tasas, comisiones, rendimientos y comparación de alternativas. La dificultad se adapta a tus resultados (nivel {lvl}).</p>
      <div className="field"><span>Tema</span><Seg label="Tema" value={tech} onChange={setTech} options={[{ v: '', l: 'Todos' }, ...ids.map((id) => ({ v: id, l: TECH[id].name }))]} /></div>
      <div className="field"><span>Casos</span><Seg label="Casos" value={n} onChange={setN} options={[5, 8, 15].map((v) => ({ v, l: String(v) }))} /></div>
      <div className="stack sm">
        <a className="btn block" href={sesion({ mode: 'financiero', n, tech: tech || undefined })}>Comenzar</a>
        {tech && <a className="btn alt block" href={`#/tecnica/${tech}`}>Ver la explicación</a>}
        <a className="btn alt block" href="#/examen/cat_financiero_2">Examen financiero</a>
      </div>
    </Page>
  );
}

export function Memoria() {
  const mem = useStore((s) => s.agg.mem);
  return (
    <Page title="Memoria numérica" backTo="#/entrenar">
      <p style={{ maxWidth: 640 }} className="muted">Los números aparecen unos segundos y desaparecen. Cada juego sube de nivel tras dos aciertos seguidos y baja con un error, para mantenerte justo en tu límite.</p>
      <div className="grid2">
        {MEM_GAMES.map((g) => {
          const s = mem[g.id];
          return (
            <a key={g.id} className="card" href={sesion({ mode: 'memoria', tech: g.id, n: 10 })}>
              <div className="row between"><h3>{g.name}</h3>{s && <span className="tag num">Nivel {s.lvl}</span>}</div>
              <p className="small" style={{ margin: '4px 0 8px' }}>{g.desc}</p>
              <p className="small muted">{g.tip}</p>
              {s && s.max > 0 && <p className="small muted" style={{ marginTop: 6 }}>Tu máximo: nivel {s.max}</p>}
            </a>
          );
        })}
      </div>
      <a className="btn alt" href="#/examen/cat_memoria_2" style={{ justifySelf: 'start' }}>Examen de memoria</a>
    </Page>
  );
}
