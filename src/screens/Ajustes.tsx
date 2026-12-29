import { useRef, useState } from 'react';
import { dayKey } from '../core/dates';
import { parseBackup, type Backup } from '../db/backup';
import { askPersist, exportAll, importAll, resetAll, saveSettings, toast, useStore } from '../store/store';
import { Icon } from '../ui/icons';
import { Confirm, Dialog, Page, Section, Seg, Switch } from '../ui/kit';
import { install, isIOS, standalone, useInstall, useOffline } from '../ui/pwa';

async function doExport() {
  const b = await exportAll();
  const name = `numa-respaldo-${dayKey()}.json`;
  const file = new File([JSON.stringify(b)], name, { type: 'application/json' });
  // En iPhone, la hoja de compartir permite guardarlo en Archivos o iCloud Drive.
  if (isIOS() && navigator.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file], title: name });
      return;
    } catch (e) {
      if ((e as Error).name === 'AbortError') return;
    }
  }
  const a = document.createElement('a');
  a.href = URL.createObjectURL(file);
  a.download = name;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 30000);
  toast({ kind: 'aviso', title: 'Respaldo creado', body: `${name}, con ${b.attempts.length.toLocaleString('es-MX')} respuestas.` });
}

export function Ajustes() {
  const { settings: s, persisted, agg } = useStore();
  const input = useRef<HTMLInputElement>(null);
  const [pend, setPend] = useState<Backup | null>(null);
  const [reset, setReset] = useState(false);
  const [busy, setBusy] = useState(false);
  const read = async (f: File | undefined) => {
    if (!f) return;
    try {
      setPend(parseBackup(await f.text()));
    } catch (e) {
      toast({ kind: 'error', title: 'No se importó nada', body: (e as Error).message }, 8000);
    }
  };
  const apply = async (mode: 'fusionar' | 'reemplazar') => {
    if (!pend || busy) return;
    setBusy(true);
    try {
      const r = await importAll(pend, mode);
      toast({ kind: 'aviso', title: 'Respaldo importado', body: mode === 'fusionar' ? `Se agregaron ${r.attempts.toLocaleString('es-MX')} respuestas nuevas.` : 'Tu progreso es ahora el del archivo.' });
      setPend(null);
    } catch (e) {
      toast({ kind: 'error', title: 'No se pudo importar', body: `${(e as Error).message}. Tus datos anteriores siguen intactos.` }, 0);
    } finally {
      setBusy(false);
    }
  };
  return (
    <Page title="Ajustes" backTo="#/progreso" narrow>
      <Section title="Apariencia">
        <div className="field"><span>Tema</span><Seg label="Tema" value={s.theme} onChange={(theme) => saveSettings({ theme })} options={[{ v: 'auto' as const, l: 'Como el sistema' }, { v: 'claro' as const, l: 'Claro' }, { v: 'oscuro' as const, l: 'Oscuro' }]} /></div>
        <div className="field"><span>Teclado numérico</span><Seg label="Teclado numérico" value={s.keypad} onChange={(keypad) => saveSettings({ keypad })} options={[{ v: 'telefono' as const, l: '1-2-3 arriba' }, { v: 'calculadora' as const, l: '7-8-9 arriba' }]} /></div>
        <div className="row between" style={{ minHeight: 48 }}><span className="label">Sonidos</span><Switch label="Sonidos" on={s.sound} onChange={(sound) => saveSettings({ sound })} /></div>
      </Section>
      <Section title="Meta semanal">
        <div className="field"><span>Días de entrenamiento</span><Seg label="Días por semana" value={s.weekDays} onChange={(weekDays) => saveSettings({ weekDays })} options={[2, 3, 4, 5, 6, 7].map((v) => ({ v, l: String(v) }))} /></div>
        <div className="field"><span>Minutos respondiendo</span><Seg label="Minutos por semana" value={s.weekMinutes} onChange={(weekMinutes) => saveSettings({ weekMinutes })} options={[30, 60, 90, 120, 180].map((v) => ({ v, l: `${v} min` }))} /></div>
      </Section>
      <Section title="Respaldo">
        <p>Tu progreso vive sólo en este dispositivo y en este navegador. No se sincroniza: lo que entrenes en la computadora no aparece en el iPhone, a menos que lleves un respaldo de uno a otro.</p>
        <div className="duo">
          <button className="btn" onClick={() => void doExport()}><Icon n="up" width={20} />Exportar</button>
          <button className="btn alt" onClick={() => input.current?.click()}><Icon n="down" width={20} />Importar</button>
        </div>
        <input ref={input} type="file" accept="application/json,.json" hidden data-import onChange={(e) => { void read(e.target.files?.[0]); e.target.value = ''; }} />
        <p className="small muted">
          {persisted === true ? 'El navegador protege estos datos contra la limpieza automática.' : 'El navegador podría borrar estos datos si se queda sin espacio.'} Exporta un respaldo de vez en cuando.
          {persisted === false && <> <button className="link" style={{ minHeight: 0 }} onClick={() => void askPersist().then(() => { if (!useStore.getState().persisted) toast({ kind: 'aviso', title: 'El navegador no lo concedió', body: 'Suele hacerlo cuando la app está instalada o se usa con frecuencia.' }); })}>Pedir protección</button></>}
        </p>
      </Section>
      <Section title="Instalación">
        <InstallHelp />
      </Section>
      <Section title="Privacidad">
        <p>Numa no tiene cuentas, servidores, anuncios ni analítica. No envía nada fuera de tu dispositivo: la app publicada bloquea cualquier conexión a otros sitios.</p>
      </Section>
      <Section title="Empezar de cero">
        <p className="muted">Borra tus {agg.n.toLocaleString('es-MX')} respuestas, exámenes, logros y ajustes de este dispositivo.</p>
        <button className="btn alt" style={{ color: 'var(--bad)', justifySelf: 'start' }} onClick={() => setReset(true)}>Borrar todo mi progreso</button>
      </Section>
      <p className="small muted">Numa {__APP_VERSION__}. Tipografía Archivo, licencia SIL OFL.</p>
      <Dialog open={!!pend} title="Importar respaldo" onClose={() => setPend(null)}>
        {pend && <p>Del {new Date(pend.exportedAt).toLocaleDateString('es-MX', { dateStyle: 'long' })}, con {pend.attempts.length.toLocaleString('es-MX')} respuestas y {pend.events.length} eventos.</p>}
        <div className="stack sm">
          <button className="btn block" disabled={busy} onClick={() => void apply('fusionar')}>Fusionar con mi progreso</button>
          <p className="small muted">Une ambos historiales sin duplicar nada. Es lo indicado para juntar computadora e iPhone.</p>
          <button className="btn alt block" disabled={busy} onClick={() => void apply('reemplazar')}>Reemplazar mi progreso</button>
          <p className="small muted">Borra lo que hay aquí y deja sólo lo del archivo.</p>
          <button className="btn alt block" onClick={() => setPend(null)}>Cancelar</button>
        </div>
      </Dialog>
      <Confirm open={reset} title="¿Borrar todo?" danger body="No se puede deshacer. Si quieres conservar tu historial, exporta antes un respaldo." yes="Borrar todo" onNo={() => setReset(false)} onYes={() => { setReset(false); void resetAll().then(() => toast({ kind: 'aviso', title: 'Progreso borrado' })); }} />
    </Page>
  );
}

export function InstallHelp() {
  const ev = useInstall();
  const off = useOffline();
  if (standalone()) return <p>Numa está instalada{off ? ' y funciona sin conexión' : ''}.</p>;
  if (isIOS())
    return (
      <>
        <ol className="steps">
          <li><span>Abre esta página en Safari.</span></li>
          <li><span>Toca Compartir <Icon n="share" width={18} style={{ verticalAlign: '-3px' }} />.</span></li>
          <li><span>Elige «Agregar a pantalla de inicio» y confirma.</span></li>
        </ol>
        <p className="small muted">Instálala antes de empezar a entrenar: la app instalada guarda sus datos aparte de Safari. Si ya avanzaste aquí, exporta un respaldo e impórtalo en la app.</p>
      </>
    );
  return (
    <>
      <p>{off ? 'Ya funciona sin conexión en este navegador. ' : ''}En Chrome o Edge puedes instalarla como aplicación desde la barra de direcciones.</p>
      {ev && <button className="btn alt" style={{ justifySelf: 'start' }} onClick={() => void install()}>Instalar Numa</button>}
    </>
  );
}
