import { useEffect, useRef, useState } from 'react';
import { markPracticeActive } from '../lib/usePracticeTime';
import { mic, type MicState } from '../audio/mic';
import { audioCtx } from '../audio/context';
import { chordShape } from './chords';
import { ChromaAccumulator, ChromaAnalyzer, StringAccumulator, judgeChord } from './chordDetect';
import { OnsetTracker } from './onset';

export interface ChordCheck {
  /** o acorde esperado */
  chord: string;
  ok: boolean;
  /** semelhança com o esperado (0..1) */
  score: number;
  /** o acorde do dicionário que mais se parece com o som */
  heard: string;
  /** o som parecia mesmo um acorde (não ruído nem nota solta) */
  confident: boolean;
  /** cordas que parecem não ter soado (0 = 6ª corda) */
  quiet: number[];
  /** violão inteiro fora do lá 440 (semitons) */
  tuning: number;
  /** veio de uma batida detectada (true) ou do som que continuava (false) */
  strummed: boolean;
}

export interface ChordCheckOptions {
  /** veredito de cada batida (e, com `continuous`, também do som contínuo quando acerta) */
  onCheck?: (c: ChordCheck) => void;
  /** cada batida detectada (instante no relógio de áudio) */
  onStrum?: (time: number) => void;
  /** também confere o som que continua soando (sem batida detectada), só para acertos */
  continuous?: boolean;
}

/** Janela depois da batida: começa quando a janela de análise (170 ms) já não pega o som anterior. */
const FROM = 0.19;
const TO = 0.42;

let quietUntil = 0;
/** O próprio app vai tocar (ex.: "Ouvir o acorde"): não conferir o que o microfone ouvir por um tempo. */
export function holdChordCheck(seconds = 2.5) {
  try {
    quietUntil = Math.max(quietUntil, audioCtx().currentTime + seconds);
  } catch {
    /* sem áudio */
  }
}

/**
 * Confere pelo microfone se o acorde tocado é `chord`. Liga o microfone ao ativar.
 * A cada batida, junta ~230 ms de som e dá um veredito (acorde certo, o que pareceu, cordas
 * que não soaram).
 */
export function useChordCheck(
  active: boolean,
  chord: string | null,
  opts: ChordCheckOptions = {},
): { state: MicState; level: number; listening: boolean } {
  const [state, setState] = useState<MicState>(mic.state);
  const [level, setLevel] = useState(0);
  const [listening, setListening] = useState(false);
  const optsRef = useRef(opts);
  optsRef.current = opts;
  const chordRef = useRef(chord);
  chordRef.current = chord;

  useEffect(() => mic.onState(setState), []);

  useEffect(() => {
    if (!active) return;
    void mic.start();
    const resume = mic.pauseNotes();
    let tracker: OnsetTracker | null = null;
    let analyzer: ChromaAnalyzer | null = null;
    let col: { at: number; strummed: boolean; chord: string; acc: ChromaAccumulator; strings: StringAccumulator | null; tuning: number } | null =
      null;
    let lastVerdict = -Infinity;
    let lastUi = 0;
    const off = mic.onSamples((buf, sr, time) => {
      if (!tracker || tracker.sampleRate !== sr) tracker = new OnsetTracker(sr);
      const size = buf.length >= 8192 ? 8192 : 4096;
      if (!analyzer || analyzer.sampleRate !== sr || analyzer.size !== size) analyzer = new ChromaAnalyzer(sr, size);
      const onsets = tracker.process(buf, time);
      let e = 0;
      for (let i = buf.length - 1024; i < buf.length; i++) e += buf[i] * buf[i];
      const rms = Math.sqrt(e / 1024);
      if (rms > 0.01) markPracticeActive();
      const target = chordRef.current;
      const held = time < quietUntil;
      const start = (at: number, strummed: boolean) => {
        const shape = target ? chordShape(target) : undefined;
        col = target
          ? { at, strummed, chord: target, acc: new ChromaAccumulator(), strings: shape ? new StringAccumulator(shape) : null, tuning: 0 }
          : null;
      };
      for (const t of onsets) {
        if (held) continue;
        optsRef.current.onStrum?.(t);
        start(t, true); // uma batida nova recomeça a escuta
      }
      if (!col && !held && optsRef.current.continuous && rms > 0.008 && time - lastVerdict > 0.5) start(time - FROM, false);
      const c = col as typeof col;
      if (c && (held || c.chord !== target)) col = null;
      else if (c && time >= c.at + FROM) {
        const a = analyzer.analyze(buf);
        if (a) {
          c.acc.add(a.chroma);
          c.strings?.add(a);
          c.tuning += a.tuning;
        }
        if (time >= c.at + TO) {
          col = null;
          lastVerdict = time;
          if (c.acc.frames >= 3) {
            const v = judgeChord(c.acc.chroma, c.chord);
            const check: ChordCheck = {
              chord: c.chord,
              ok: v.ok,
              score: v.score,
              heard: v.heard,
              confident: v.confident,
              quiet: v.ok ? (c.strings?.quiet() ?? []) : [],
              tuning: c.tuning / c.acc.frames,
              strummed: c.strummed,
            };
            if (c.strummed || v.ok) optsRef.current.onCheck?.(check);
          }
        }
      }
      const now = performance.now();
      if (now - lastUi > 80) {
        lastUi = now;
        setLevel(Math.min(1, rms * 8));
        setListening(!!col);
      }
    });
    return () => {
      off();
      resume();
      setListening(false);
      setLevel(0);
    };
  }, [active]);

  return { state, level, listening };
}
