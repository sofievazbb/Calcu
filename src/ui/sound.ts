import { useStore } from '../store/store';

let ac: AudioContext | null = null;
/** Tonos breves sintetizados: no requieren archivos ni conexión. */
export function beep(kind: 'ok' | 'no' | 'tick' | 'end') {
  if (!useStore.getState().settings.sound) return;
  try {
    ac ??= new AudioContext();
    void ac.resume();
    const seq = { ok: [[660, 0], [880, 0.07]], no: [[220, 0]], tick: [[520, 0]], end: [[523, 0], [659, 0.1], [784, 0.2]] }[kind];
    for (const [f, t] of seq) {
      const o = ac.createOscillator();
      const g = ac.createGain();
      o.frequency.value = f;
      o.type = kind === 'no' ? 'triangle' : 'sine';
      const at = ac.currentTime + t;
      g.gain.setValueAtTime(0.0001, at);
      g.gain.exponentialRampToValueAtTime(0.12, at + 0.01);
      g.gain.exponentialRampToValueAtTime(0.0001, at + 0.14);
      o.connect(g).connect(ac.destination);
      o.start(at);
      o.stop(at + 0.16);
    }
  } catch {
    /* el audio es opcional */
  }
}
