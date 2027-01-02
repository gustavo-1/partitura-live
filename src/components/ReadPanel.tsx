import { useEffect, useRef, useState } from 'react';
import { GuideStaff, CLEF_SPACES, type GNote } from './GuideStaff';
import type { KeyMark } from './Keyboard';
import { BOTTOM_LINE, diatonic } from '../music/landmarks';
import { accidentalSymbol, midiName, type NamingStyle } from '../music/theory';
import type { PracticeEngine } from '../practice/engine';
import { HINT_MS, pickTarget, readHint, type ReadEntry, type ReadHint, type ReadTarget } from '../practice/reading';
import { recordNoteRead } from '../state/progress';
import type { PlayEvent } from '../music/types';

/** 0 = lendo sozinho · 1 = de onde partir · 2 = a resposta */
export type HintLevel = 0 | 1 | 2;

export interface Reading {
  target: ReadTarget;
  hint: ReadHint;
  level: HintLevel;
  more: () => void;
}

/**
 * Acompanha a nota da vez no modo "Ler": solta as dicas quando a pessoa para ou erra
 * e registra cada nota lida (a Revisão do dia e o treino usam esses dados).
 */
export function useReading(engine: PracticeEngine, on: boolean, naming: NamingStyle, onRead: (e: ReadEntry) => void): Reading | null {
  const target = on && engine.status !== 'finished' ? pickTarget(engine.song, engine.expected()) : null;
  const key = target ? `${engine.pending}:${target.ev.elId}:${target.ev.keyIndex}` : '';
  const wrong = engine.stats.wrong;
  const [shown, setShown] = useState<{ key: string; level: HintLevel }>({ key: '', level: 0 });
  const level = shown.key === key ? shown.level : 0;
  const cur = useRef<{ key: string; target: ReadTarget; at: number; level: HintLevel; wrong: boolean } | null>(null);
  const last = useRef<{ ev: PlayEvent; natural: number } | null>(null);

  const raise = (to: HintLevel) => {
    if (cur.current) cur.current.level = Math.max(cur.current.level, to) as HintLevel;
    setShown((s) => ({ key, level: Math.max(s.key === key ? s.level : 0, to) as HintLevel }));
  };

  // mudou a nota da vez: fecha a conta da anterior
  const live = useRef(onRead);
  live.current = onRead;
  useEffect(() => {
    const c = cur.current;
    if (c && c.key !== key && engine.eventState(c.target.ev) === 'ok') {
      const { clef, natural, ev } = c.target;
      // a mesma nota repetida não é uma leitura nova
      if (!(last.current && last.current.ev.staff === ev.staff && last.current.natural === natural)) {
        const ok = !c.wrong && c.level < 2;
        // com a 1ª dica a nota conta como lida, mas não como fluente
        const ms = Math.min(15000, Math.max(performance.now() - c.at, c.level ? 3000 : 0));
        recordNoteRead(`${clef}:${natural}`, ok, ms);
        live.current({ clef, natural, ok });
      }
      last.current = { ev, natural };
    }
    if (!target) cur.current = null;
    else if (c?.key !== key) cur.current = { key, target, at: performance.now(), level: 0, wrong: false };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);

  // parou na nota: as dicas aparecem sozinhas
  const paused = engine.status === 'paused';
  useEffect(() => {
    if (!key || paused) return;
    const timers = HINT_MS.map((ms, i) => setTimeout(() => raise((i + 1) as HintLevel), ms));
    return () => timers.forEach(clearTimeout);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, paused]);

  // errou: 1º erro mostra de onde partir; 2º, a resposta
  const wrongSeen = useRef(wrong);
  useEffect(() => {
    if (wrong > wrongSeen.current && cur.current) {
      raise(cur.current.wrong ? 2 : 1);
      cur.current.wrong = true;
    }
    wrongSeen.current = wrong;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [wrong]);

  if (!target) return null;
  return {
    target,
    hint: readHint(engine.song, target, engine.steps[engine.pending], engine.steps[engine.pending - 1], naming),
    level,
    more: () => raise(level === 0 ? 1 : 2),
  };
}

/** Marcas no teclado: primeiro só o ponto de partida; a tecla certa apenas na 2ª dica. */
export function readKeyMarks(r: Reading, naming: NamingStyle): Map<number, KeyMark> {
  const marks = new Map<number, KeyMark>();
  if (r.level === 0) return marks;
  const { from, path } = r.hint;
  marks.set(from, { hint: 'var(--accent)', label: midiName(from, naming) });
  if (r.level === 2) {
    path.slice(1, -1).forEach((m, i) => marks.set(m, { hint: 'var(--accent)', label: String(i + 1) }));
    marks.set(r.target.ev.midi, { hint: '#22c55e', label: midiName(r.target.ev.midi, naming, false, r.target.pitch.alter < 0 ? -7 : 0) });
  }
  return marks;
}

const W = 168;
const S = 9;

export function ReadPanel({ reading, chord }: { reading: Reading; chord: { n: number; total: number } | null }) {
  const { target, hint, level, more } = reading;
  const d = diatonic(target.natural);
  const bottom = BOTTOM_LINE[target.clef];
  const ds = [d, diatonic(hint.from)];
  const range: [number, number] = [Math.min(bottom - 2, ...ds.map((x) => x - 1)), Math.max(bottom + 10, ...ds.map((x) => x + 1))];
  const x0 = S * (CLEF_SPACES + 1.8);
  const x1 = W - S * 1.8;
  const notes: GNote[] = [
    { midi: target.natural, x: x1, tone: level === 2 ? 'ok' : 'ink', acc: accidentalSymbol(target.pitch.alter) || undefined },
  ];
  let steps: { midi: number; x: number; n: number }[] | undefined;
  if (level > 0 && hint.path.length > 1) {
    notes.push({ midi: hint.from, x: x0, tone: 'guide' });
    steps = hint.path.slice(1, -1).map((m, i, arr) => ({ midi: m, x: x0 + ((x1 - x0) * (i + 1)) / (arr.length + 1), n: i + 1 }));
  }
  return (
    <div className="read-panel" data-level={level} data-midi={target.ev.midi}>
      <div className="read-staff">
        <GuideStaff clef={target.clef} width={W} space={S} range={range} notes={notes} steps={steps} />
      </div>
      <div className="read-text">
        <div aria-live="polite">
          {chord && <div className="read-chord">{`Nota ${chord.n} de ${chord.total}, de baixo para cima`}</div>}
          {level === 0 ? <b>Que tecla é esta? Leia e toque.</b> : level === 1 ? hint.start : hint.full}
        </div>
        {level < 2 && (
          <button className="btn sm" onClick={more}>
            {level === 0 ? 'Me dê uma dica' : 'Mostrar a tecla'}
          </button>
        )}
      </div>
    </div>
  );
}
