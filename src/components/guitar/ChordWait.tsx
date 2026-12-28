import { useEffect, useMemo, useRef, useState } from 'react';
import type { GuitarSong } from '../../guitar/song';
import { chordLongName, chordShape } from '../../guitar/chords';
import { strumChord } from '../../guitar/play';
import { holdChordCheck, useChordCheck } from '../../guitar/useChordCheck';
import { quietHint, wrongHint } from '../../guitar/chordHints';
import { resumeAudio } from '../../audio/context';
import { bumpDay, recordSong } from '../../state/progress';
import { chordsComment, type ChordTry } from '../../coach/guitar';
import { navigate } from '../../lib/router';
import { CoachCard } from '../CoachCard';
import { ChordDiagram, type StringState } from './ChordDiagram';
import { CifraView } from './CifraView';
import { MicLevel } from './MicLevel';
import { Icon } from '../Icon';

export interface ChordStep {
  chord: string;
  bar: number;
}

/** As trocas de acorde da música, na ordem (acordes repetidos em seguida contam uma vez só). */
export function chordSteps(song: GuitarSong): ChordStep[] {
  const out: ChordStep[] = [];
  for (const b of song.bars)
    for (const ch of b.changes) if (chordShape(ch.chord) && out[out.length - 1]?.chord !== ch.chord) out.push({ chord: ch.chord, bar: b.index });
  return out;
}

/**
 * Modo Espera para músicas com cifra: o app mostra o acorde da vez e só segue quando ouve
 * esse acorde pelo microfone. Sem pressa de andamento — primeiro acertar as formas e as
 * trocas, depois tocar no tempo (prática em blocos antes da prática no tempo).
 */
export function ChordWait({ song, embedded, onDone }: { song: GuitarSong; embedded?: boolean; onDone: (acc: number) => void }) {
  const steps = useMemo(() => chordSteps(song), [song]);
  const [idx, setIdx] = useState(0);
  const [msg, setMsg] = useState<{ text: string; tone: '' | 'ok' | 'bad' } | null>(null);
  const [states, setStates] = useState<StringState[] | undefined>(undefined);
  const [result, setResult] = useState<{ first: number; total: number } | null>(null);
  const missed = useRef(new Set<number>());
  const skipped = useRef(new Set<number>());
  // o que aconteceu em cada acorde, para o comentário do fim
  const tries = useRef(new Map<number, ChordTry>());
  const cur0 = useRef({ since: performance.now(), clean: false, misses: 0 });
  const startStep = (clean: boolean) => (cur0.current = { since: performance.now(), clean, misses: 0 });
  const idxRef = useRef(0);
  idxRef.current = idx;
  const comment = result && chordsComment([...tries.current.values()]);
  const cur = steps[idx];
  const next = steps[idx + 1];
  const onDoneRef = useRef(onDone);
  onDoneRef.current = onDone;

  useEffect(() => {
    if (idx < steps.length || result || !steps.length) return;
    const total = steps.length;
    const first = steps.filter((_, i) => !missed.current.has(i) && !skipped.current.has(i)).length;
    const acc = first / total;
    recordSong(song.id, 'acordes', acc, 0, false, song.title);
    bumpDay('gsongs');
    setResult({ first, total });
    onDoneRef.current(acc);
  }, [idx, steps, result, song]);

  const { state, level, listening } = useChordCheck(idx < steps.length, cur?.chord ?? null, {
    continuous: true,
    onCheck: (c) => {
      const i = idxRef.current;
      if (c.ok) {
        const hint = quietHint(c.chord, c.quiet);
        setMsg(hint ? { text: `${c.chord} ✓ — ${hint}`, tone: 'ok' } : { text: `${c.chord} ✓`, tone: 'ok' });
        setStates(undefined);
        const s = cur0.current;
        tries.current.set(i, {
          chord: c.chord,
          from: s.clean ? steps[i - 1].chord : null,
          seconds: s.clean ? (performance.now() - s.since) / 1000 : null,
          misses: s.misses,
          quiet: c.quiet,
        });
        startStep(true);
        setIdx(i + 1);
      } else {
        missed.current.add(i);
        if (c.confident) cur0.current.misses++;
        setMsg({ text: wrongHint(c), tone: 'bad' });
      }
    },
  });

  const restart = () => {
    missed.current.clear();
    skipped.current.clear();
    tries.current.clear();
    startStep(false);
    setResult(null);
    setMsg(null);
    setIdx(0);
  };

  if (!steps.length) return <p className="small muted">Esta música não tem acordes para conferir.</p>;

  return (
    <div className="stack">
      {cur ? (
        <>
          <div className="chordwait">
            <div className="chordwait-now">
              <ChordDiagram chord={cur.chord} size={150} states={states} />
              <span className="small muted">{chordLongName(cur.chord)}</span>
            </div>
            {next && (
              <div className="chordwait-next" aria-label={`Depois: ${next.chord}`}>
                <span className="tiny muted">Depois</span>
                <ChordDiagram chord={next.chord} size={76} />
              </div>
            )}
          </div>
          <div className="card flat" aria-live="polite">
            <div className="row between">
              <b>
                Acorde {idx + 1} de {steps.length}
              </b>
              <MicLevel level={level} on={state === 'on'} listening={listening} />
            </div>
            <div className={'feedback-line ' + (msg?.tone ?? '')} style={{ marginTop: 4 }}>
              {msg?.text ??
                (state === 'on'
                  ? `Monte o ${cur.chord} e toque uma batida. O app segue quando ouvir o acorde.`
                  : state === 'denied'
                    ? 'Microfone bloqueado: libere nas configurações do navegador, ou use “Pular”.'
                    : state === 'unsupported' || state === 'error'
                      ? 'Não deu para usar o microfone aqui. Use “Pular”.'
                      : 'Ligando o microfone…')}
            </div>
            <div className="row" style={{ gap: 6, marginTop: 8 }}>
              <button
                className="btn sm"
                onClick={async () => {
                  await resumeAudio();
                  cur0.current.clean = false; // parou para ouvir: o tempo desta troca não vale
                  holdChordCheck(2.5);
                  void strumChord(cur.chord);
                }}
              >
                <Icon name="ear" size={14} /> Ouvir o acorde
              </button>
              <button
                className="btn sm ghost"
                onClick={() => {
                  skipped.current.add(idx);
                  // tentou e desistiu: conta como acorde difícil; pulou sem tentar: não diz nada
                  const { misses, clean } = cur0.current;
                  if (misses) tries.current.set(idx, { chord: cur.chord, from: clean ? steps[idx - 1].chord : null, seconds: null, misses, quiet: [] });
                  else tries.current.delete(idx);
                  startStep(false);
                  setMsg(null);
                  setIdx(idx + 1);
                }}
              >
                Pular
              </button>
            </div>
          </div>
        </>
      ) : (
        result && (
          <div className="card guide-card" aria-live="polite">
            <b>Música completa! 🎉</b>
            <p className="small" style={{ margin: 0 }}>
              Acertou de primeira {result.first} de {result.total} acordes.
            </p>
            {comment && (
              <CoachCard comment={comment}>
                {comment.pair && !embedded && (
                  <button className="btn sm" onClick={() => navigate('/treino/trocas?par=' + encodeURIComponent(comment.pair!.join(',')))}>
                    Treinar {comment.pair[0]} ↔ {comment.pair[1]}
                  </button>
                )}
              </CoachCard>
            )}
            <p className="small muted" style={{ margin: 0 }} hidden={!!comment}>
              {result.first === result.total
                ? 'Formas e trocas no lugar. Agora experimente “Tocar junto”, começando devagar.'
                : 'Repita as trocas que pediram mais de uma tentativa no “Minuto de trocas”, depois toque a música de novo.'}
            </p>
            <button className="btn sm" onClick={restart}>
              <Icon name="restart" size={14} /> De novo
            </button>
          </div>
        )
      )}
      <CifraView
        song={song}
        current={cur ? cur.bar : -1}
        onBar={(b) => {
          const i = steps.findIndex((s) => s.bar >= b);
          if (i >= 0) {
            setMsg(null);
            setResult(null);
            for (let k = idx; k < i; k++) skipped.current.add(k); // o que foi pulado não conta como acerto
            startStep(false);
            setIdx(i);
          }
        }}
        onChord={(c) => {
          cur0.current.clean = false;
          holdChordCheck(2.5);
          void strumChord(c);
        }}
      />
    </div>
  );
}
