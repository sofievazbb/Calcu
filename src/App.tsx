import { useEffect, type ReactNode } from 'react';
import { dismiss, useStore } from './store/store';
import { useRoute } from './ui/router';
import { Icon, Logo } from './ui/icons';
import { Page } from './ui/kit';
import { Inicio } from './screens/Inicio';
import { Biblioteca, Mapa, SorobanHub, Tecnica } from './screens/Aprender';
import { Leccion } from './screens/Leccion';
import { Soroban } from './screens/Soroban';
import { Config, Entrenar, Memoria } from './screens/Entrenar';
import { Sesion } from './screens/Sesion';
import { Competir, Duelo, Retos } from './screens/Competir';
import { Examen, Examenes, Reporte } from './screens/Examenes';
import { Diagnostico } from './screens/Diagnostico';
import { Progreso } from './screens/Progreso';
import { Ajustes } from './screens/Ajustes';

const TABS = [
  ['#/', 'Inicio', 'home', ['']],
  ['#/aprender', 'Aprender', 'learn', ['aprender', 'biblioteca', 'tecnica', 'leccion', 'soroban']],
  ['#/entrenar', 'Entrenar', 'train', ['entrenar', 'memoria', 'sesion']],
  ['#/competir', 'Competir', 'compete', ['competir', 'duelo', 'retos']],
  ['#/examenes', 'Exámenes', 'exam', ['examenes', 'examen', 'reporte']],
  ['#/progreso', 'Progreso', 'progress', ['progreso', 'ajustes']],
] as const;

function screen(path: string[]): ReactNode {
  const [a = '', b] = path;
  switch (a) {
    case '': return <Inicio />;
    case 'aprender': return <Mapa />;
    case 'biblioteca': return <Biblioteca />;
    case 'tecnica': return <Tecnica id={b ?? ''} />;
    case 'leccion': return <Leccion id={b ?? ''} />;
    case 'soroban': return b ? <Soroban path={path} /> : <SorobanHub />;
    case 'entrenar': return b ? <Config mode={b} /> : <Entrenar />;
    case 'memoria': return <Memoria />;
    case 'sesion': return <Sesion />;
    case 'competir': return <Competir />;
    case 'retos': return <Retos />;
    case 'duelo': return <Duelo id={b} />;
    case 'examenes': return <Examenes />;
    case 'examen': return <Examen key={b} id={b ?? ''} />;
    case 'reporte': return <Reporte id={b ?? ''} />;
    case 'diagnostico': return <Diagnostico key={b ?? ''} sub={b} />;
    case 'progreso': return <Progreso tab={b} />;
    case 'ajustes': return <Ajustes />;
    default:
      return <Page title="Página no encontrada" narrow><a className="btn" href="#/">Ir al inicio</a></Page>;
  }
}

export function App() {
  const route = useRoute();
  const ready = useStore((s) => s.ready);
  const fatal = useStore((s) => s.fatal);
  const theme = useStore((s) => s.settings.theme);
  useEffect(() => {
    const mq = matchMedia('(prefers-color-scheme: dark)');
    const f = () => {
      const dark = theme === 'oscuro' || (theme === 'auto' && mq.matches);
      document.documentElement.dataset.theme = dark ? 'dark' : 'light';
      document.querySelector('meta[name=theme-color]')?.setAttribute('content', dark ? '#0d1513' : '#f2f5f3');
    };
    f();
    mq.addEventListener('change', f);
    return () => mq.removeEventListener('change', f);
  }, [theme]);
  const key = route.path.join('/');
  useEffect(() => {
    // Con llaves: en navegadores recientes scrollTo devuelve una promesa y React la tomaría por limpieza.
    window.scrollTo(0, 0);
  }, [key]);
  if (fatal)
    return (
      <Page title="No se pudo abrir tu progreso" narrow>
        <p>El navegador no permite guardar datos en este sitio. Suele pasar en ventanas privadas o cuando el almacenamiento está bloqueado.</p>
        <p className="small muted">{fatal}</p>
        <button className="btn" onClick={() => location.reload()}>Reintentar</button>
      </Page>
    );
  if (!ready) return <div className="boot"><Logo size={64} /></div>;
  const a = route.path[0] ?? '';
  return (
    <div className="app">
      <nav className="tabs" aria-label="Principal">
        <a className="brand" href="#/"><Logo size={32} />Numa</a>
        {TABS.map(([href, label, icon, own]) => (
          <a key={href} href={href} aria-current={(own as readonly string[]).includes(a) ? 'page' : undefined}><Icon n={icon} />{label}</a>
        ))}
      </nav>
      {screen(route.path)}
      <Toasts />
    </div>
  );
}
function Toasts() {
  const ts = useStore((s) => s.toasts);
  return (
    <div className="toasts" role="status" aria-live="polite">
      {ts.map((t) => (
        <div key={t.id} className="toast" data-kind={t.kind}>
          <Icon n={t.kind === 'error' ? 'x' : t.kind === 'aviso' ? 'check' : 'star'} style={{ flex: 'none' }} />
          <div className="grow"><b>{t.title}</b>{t.body && <p>{t.body}</p>}</div>
          {t.action && <button onClick={() => { t.action!.run(); dismiss(t.id); }}>{t.action.label}</button>}
          <button aria-label="Cerrar aviso" onClick={() => dismiss(t.id)}><Icon n="x" width={18} /></button>
        </div>
      ))}
    </div>
  );
}
