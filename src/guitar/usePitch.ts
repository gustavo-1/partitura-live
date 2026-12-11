import { useEffect, useRef, useState } from 'react';
import { markPracticeActive } from '../lib/usePracticeTime';
import { mic, type MicState } from '../audio/mic';
import { PitchDetector, PitchSmoother, type PitchResult } from '../audio/pitch';

export interface PitchOptions {
  /** faixa de frequências (Hz) */
  range?: [number, number];
  /** nota estável detectada (mesma nota em algumas leituras seguidas, som limpo): um aviso por ataque */
  onNote?: (midi: number, cents: number) => void;
  /** clareza mínima para considerar uma nota (0..1) */
  minClarity?: number;
}

/**
 * Altura da nota tocada no microfone, para o afinador e para conferir notas soltas
 * (corda por corda, melodia na tablatura). Liga o microfone ao ativar.
 */
export function usePitch(active: boolean, opts: PitchOptions = {}): { pitch: PitchResult | null; state: MicState; level: number } {
  const [pitch, setPitch] = useState<PitchResult | null>(null);
  const [state, setState] = useState<MicState>(mic.state);
  const [level, setLevel] = useState(0);
  const optsRef = useRef(opts);
  optsRef.current = opts;

  useEffect(() => mic.onState(setState), []);

  useEffect(() => {
    if (!active) return;
    void mic.start();
    const resume = mic.pauseNotes();
    let det: PitchDetector | null = null;
    const smooth = new PitchSmoother(5);
    let tick = 0;
    let stableMidi = -1;
    let stableCount = 0;
    let emitted = -1;
    let quiet = 0;
    let lastRms = 0;
    let lastUi = 0;
    const off = mic.onSamples((buf, sr) => {
      if (tick++ % 2) return; // ~30 leituras por segundo bastam
      if (!det || det.sampleRate !== sr) det = new PitchDetector(sr, 4096);
      const raw = det.detect(buf, optsRef.current.range ?? [70, 1200]);
      const rms = raw?.rms ?? 0;
      const clear = raw && raw.clarity >= (optsRef.current.minClarity ?? 0.85) && raw.rms > 0.004 ? raw : null;
      const r = smooth.push(clear);
      // novo ataque: volume sobe de repente (mesma nota tocada de novo)
      const attack = rms > lastRms * 1.8 && rms > 0.01;
      if (rms > 0.01) markPracticeActive();
      lastRms = rms * 0.7 + lastRms * 0.3;
      if (!r) {
        quiet++;
        if (quiet > 3) {
          stableMidi = -1;
          emitted = -1;
        }
      } else {
        quiet = 0;
        if (attack && r.midi === emitted) emitted = -1;
        if (r.midi === stableMidi) stableCount++;
        else {
          stableMidi = r.midi;
          stableCount = 1;
        }
        if (stableCount >= 3 && emitted !== r.midi) {
          emitted = r.midi;
          optsRef.current.onNote?.(r.midi, r.cents);
        }
      }
      const now = performance.now();
      if (now - lastUi > 50) {
        lastUi = now;
        setPitch(r);
        setLevel(Math.min(1, rms * 8));
      }
    });
    return () => {
      off();
      resume();
      setPitch(null);
    };
  }, [active]);

  return { pitch, state, level };
}
