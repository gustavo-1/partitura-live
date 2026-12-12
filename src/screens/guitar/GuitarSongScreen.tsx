import { lazy, Suspense, useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { markPracticeActive, usePracticeTime } from '../../lib/usePracticeTime';
import { guitarSong } from '../../guitar/songs';
import { GuitarEngine, type GuitarMode } from '../../guitar/engine';
import { getPattern } from '../../guitar/strum';
import { patternFor, type GuitarSong } from '../../guitar/song';
import { strumChord, playNoteNow } from '../../guitar/play';
import { chordLongName } from '../../guitar/chords';
import { usePitch } from '../../guitar/usePitch';
import { preloadGuitar } from '../../audio/guitar';
import { resumeAudio } from '../../audio/context';
import { ChordDiagram } from '../../components/guitar/ChordDiagram';
import { StrumStrip } from '../../components/guitar/StrumStrip';
import { CifraView } from '../../components/guitar/CifraView';
import { BpmInput, BPM_MAX, BPM_MIN } from '../../components/BpmInput';
import { Icon, LevelDots } from '../../components/Icon';
import { Seg } from '../../components/ui';
import { back } from '../../lib/router';
import { bumpDay, recordSong } from '../../state/progress';
import { midiName } from '../../music/theory';
import { useStore } from '../../lib/store';
import { settings } from '../../state/settings';

const TabView = lazy(() => import('../../components/guitar/TabView'));
const ChordWait = lazy(() => import('../../components/guitar/ChordWait').then((m) => ({ default: m.ChordWait })));

type Mode = GuitarMode | 'wait' | 'chords';

export default function GuitarSongScreen({ id, query }: { id: string; query?: URLSearchParams }) {
  const song = guitarSong(id);
  if (!song) return <div className="empty">Música não encontrada.</div>;
  return <SongPanel key={song.id} song={song} query={query} />;
}

/** A tela de tocar; `embedded` (dentro de uma lição) esconde o cabeçalho. */
export function SongPanel({
  song,
  query,
  embedded,
  onFinish,
}: {
  song: GuitarSong;
  query?: URLSearchParams;
  embedded?: boolean;
  onFinish?: (mode: Mode, acc: number) => void;
}) {
  const hasTab = song.tab.length > 0;
  usePracticeTime(!embedded);
  const [mode, setModeState] = useState<Mode>((query?.get('modo') as Mode) || 'listen');
  const engine = useMemo(
    () =>
      new GuitarEngine(song, {
        pattern: query?.get('batida') ?? undefined,
        tempo: Number(query?.get('bpm')) || song.spec.tempo,
        mode: mode === 'along' ? 'along' : 'listen',
        metronome: mode === 'along',
      }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [song],
  );
  useSyncExternalStore(engine.subscribe, engine.getVersion);
  const [finished, setFinished] = useState<null | 'listen' | 'along' | 'wait' | 'chords'>(null);
  const onFinishRef = useRef(onFinish);
  onFinishRef.current = onFinish;

  useEffect(() => {
    void preloadGuitar();
  }, []);
  useEffect(() => {
    let raf = 0;
    const loop = () => {
      engine.update();
      if (engine.status === 'playing') markPracticeActive();
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    engine.onEnd = () => {
      setFinished(engine.opts.mode);
      if (engine.opts.mode === 'listen') onFinishRef.current?.('listen', 1);
    };
    return () => {
      cancelAnimationFrame(raf);
      engine.stop();
    };
  }, [engine]);

  const setMode = (m: Mode) => {
    setModeState(m);
    setFinished(null);
    engine.stop();
    if (m === 'listen' || m === 'along') engine.setOptions({ mode: m, metronome: m === 'along' });
  };

  const pos = engine.position();
  const playing = engine.status === 'playing';
  const pattern = engine.pattern;
  const options = (song.spec.patterns ?? [song.spec.pattern]).map((pid) => getPattern(pid)!).filter((p) => p && patternFor(song, p.id).id === p.id);

  const toggle = async () => {
    await resumeAudio();
    setFinished(null);
    if (playing) engine.pause();
    else engine.start();
  };

  return (
    <div className={'gsong' + (embedded ? ' embedded' : '')}>
      {!embedded && (
        <div className="page-header">
          <button className="btn ghost icon" onClick={() => back('/musicas')} aria-label="Voltar">
            <Icon name="back" />
          </button>
          <div style={{ flex: 1, minWidth: 0 }}>
            <h1 style={{ marginBottom: 2 }}>{song.title}</h1>
            <div className="small muted">{song.spec.composer}</div>
          </div>
        </div>
      )}
      {embedded && (
        <div className="row between" style={{ marginBottom: 6 }}>
          <b>{song.title}</b>
          <span className="small muted">{song.spec.composer}</span>
        </div>
      )}
      <div className="row" style={{ gap: 6, marginBottom: 10 }}>
        <LevelDots level={song.spec.level} />
        <span className="chip">{song.spec.time}</span>
        {song.spec.key && <span className="chip">Tom: {song.spec.key}</span>}
        <span className="chip">{song.chords.length} acordes</span>
      </div>
      <p className="small muted" style={{ marginTop: 0 }}>
        {song.spec.description}
      </p>

      <Seg<Mode>
        value={mode}
        onChange={setMode}
        options={[
          { value: 'listen', label: '👂 Ouvir' },
          { value: 'along', label: '🎸 Tocar junto' },
          { value: 'chords', label: '🎯 Acorde a acorde' },
          ...(hasTab ? [{ value: 'wait' as Mode, label: '🎵 Nota a nota' }] : []),
        ]}
      />
      <p className="tiny muted" style={{ margin: '6px 0 12px' }}>
        {mode === 'listen'
          ? 'Ouça e acompanhe com os olhos: o acorde atual e a batida acendem no tempo. Ouvir antes de tocar ajuda a aprender.'
          : mode === 'along'
            ? 'Você toca, o app marca o tempo (e toca baixinho junto). Comece devagar: diminua o bpm até conseguir trocar sem parar.'
            : mode === 'chords'
              ? 'Sem pressa: o app mostra o acorde da vez e só segue quando ouvir você tocá-lo (pelo microfone). Bom para firmar as formas antes de tocar no tempo.'
              : 'O app espera você tocar cada nota da tablatura (pelo microfone) antes de seguir.'}
      </p>

      {mode === 'chords' ? (
        <Suspense fallback={<div className="card flat">Carregando…</div>}>
          <ChordWait song={song} onDone={(acc) => onFinishRef.current?.('chords', acc)} />
        </Suspense>
      ) : mode === 'wait' ? (
        <TabWait
          song={song}
          onDone={() => {
            setFinished('wait');
            onFinishRef.current?.('wait', 1);
          }}
        />
      ) : (
        <>
          <div className="gsong-chords" role="list" aria-label="Acordes da música">
            {song.chords.map((c) => (
              <div
                key={c}
                role="listitem"
                className={'gsong-chord' + (c === pos.chord && (playing || pos.bar > 0) ? ' on' : c === pos.next && playing ? ' next' : '')}
              >
                <ChordDiagram chord={c} size={78} onClick={() => void strumChord(c)} />
              </div>
            ))}
          </div>
          <p className="tiny muted" style={{ marginTop: -4 }}>
            Toque num acorde para ouvir. {chordLongName(pos.chord)}
            {pos.next ? ` → depois ${pos.next}` : ''}.
          </p>

          <div className="card flat gsong-strum">
            <div className="row between" style={{ gap: 6, marginBottom: 6 }}>
              <b className="small">Batida: {pattern.name}</b>
              {options.length > 1 && (
                <div className="chip-choices" role="radiogroup" aria-label="Batida">
                  {options.map((p) => (
                    <button
                      key={p.id}
                      role="radio"
                      aria-checked={p.id === pattern.id}
                      className={'chip-btn' + (p.id === pattern.id ? ' on' : '')}
                      onClick={() => engine.setOptions({ pattern: p.id })}
                    >
                      {p.name}
                    </button>
                  ))}
                </div>
              )}
            </div>
            <StrumStrip pattern={pattern} active={playing && !pos.counting ? pos.slot : -1} />
            <p className="tiny muted" style={{ margin: '6px 0 0' }}>
              {pattern.desc}
            </p>
          </div>

          {pos.counting && playing && <div className="gsong-count">{pos.countBeat}</div>}

          {hasTab && (
            <Suspense fallback={<div className="tab-view" />}>
              <TabView notes={song.tab} beatsPerBar={song.beatsPerBar} current={playing ? engine.tabIndex() : -1} />
            </Suspense>
          )}
          <CifraView
            song={song}
            current={playing || engine.status === 'paused' ? pos.bar : -1}
            onBar={(b) => engine.seekBar(b)}
            onChord={(c) => void strumChord(c)}
          />

          {finished && (
            <Finish
              song={song}
              mode={finished}
              tempo={engine.opts.tempo}
              onAgain={() => void toggle()}
              onRated={(acc) => onFinishRef.current?.(finished, acc)}
            />
          )}

          <div className="gsong-bar">
            <button className="btn primary" onClick={() => void toggle()} aria-label={playing ? 'Pausar' : 'Tocar'}>
              <Icon name={playing ? 'pause' : 'play'} /> {playing ? 'Pausar' : engine.status === 'paused' ? 'Continuar' : 'Começar'}
            </button>
            <button className="btn icon" onClick={() => engine.stop()} aria-label="Voltar ao início">
              <Icon name="restart" />
            </button>
            <BpmInput
              bpm={Math.round(engine.opts.tempo)}
              onSet={(b) => engine.setOptions({ tempo: Math.max(BPM_MIN, Math.min(BPM_MAX, b)) })}
              className="chip"
            />
            <button
              className={'btn icon' + (engine.opts.metronome ? ' active' : '')}
              aria-pressed={engine.opts.metronome}
              onClick={() => engine.setOptions({ metronome: !engine.opts.metronome })}
              aria-label="Metrônomo"
              title="Metrônomo"
            >
              <Icon name="metronome" />
            </button>
          </div>
        </>
      )}
    </div>
  );
}

function Finish({
  song,
  mode,
  tempo,
  onAgain,
  onRated,
}: {
  song: GuitarSong;
  mode: 'listen' | 'along' | 'wait' | 'chords';
  tempo: number;
  onAgain: () => void;
  onRated?: (acc: number) => void;
}) {
  const [rated, setRated] = useState(false);
  const pct = Math.round((tempo / song.spec.tempo) * 100);
  const rate = (acc: number) => {
    recordSong(song.id, null, acc, pct, true, song.title, { listen: mode === 'listen' });
    if (mode !== 'listen') bumpDay('gsongs');
    setRated(true);
    onRated?.(acc);
  };
  return (
    <div className="card guide-card" style={{ marginTop: 12 }} aria-live="polite">
      {mode === 'listen' ? (
        <>
          <b>Pronto, você ouviu a música inteira.</b>
          <p className="small muted" style={{ margin: 0 }}>
            Agora tente “Tocar junto”, começando devagar ({Math.round(song.spec.tempo * 0.7)} bpm, por exemplo).
          </p>
          {!rated && (
            <button className="btn sm" onClick={() => rate(1)}>
              Marcar como ouvida
            </button>
          )}
        </>
      ) : rated ? (
        <b>Registrado! Repetir amanhã fixa mais do que repetir agora muitas vezes.</b>
      ) : (
        <>
          <b>Como foi? (a {pct}% do andamento)</b>
          <p className="small muted" style={{ margin: 0 }}>
            Compare com o que ouviu no modo “Ouvir”: os acordes soaram limpos e as trocas caíram no tempo?
          </p>
          <div className="row" style={{ gap: 6 }}>
            <button className="btn sm" onClick={() => rate(1)}>
              😃 Consegui
            </button>
            <button className="btn sm" onClick={() => rate(0.7)}>
              😐 Quase
            </button>
            <button className="btn sm" onClick={() => rate(0.4)}>
              😕 Difícil
            </button>
          </div>
        </>
      )}
      <button className="btn sm ghost" onClick={onAgain}>
        <Icon name="restart" /> De novo
      </button>
    </div>
  );
}

/** Melodia na tablatura, nota a nota: o app espera ouvir a nota certa pelo microfone. */
function TabWait({ song, onDone }: { song: GuitarSong; onDone: () => void }) {
  const st = useStore(settings);
  const notes = useMemo(() => song.tab.filter((n) => !n.rest), [song]);
  const [idx, setIdx] = useState(0);
  const [msg, setMsg] = useState<string | null>(null);
  const idxRef = useRef(0);
  idxRef.current = idx;
  const cur = notes[idx];
  useEffect(() => {
    if (idx >= notes.length) onDone();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [idx >= notes.length]);
  const { state } = usePitch(idx < notes.length, {
    range: [70, 1000],
    onNote: (m) => {
      const want = notes[idxRef.current];
      if (!want) return;
      if (m === want.midi) {
        setMsg(null);
        setIdx((i) => i + 1);
      } else
        setMsg(
          `Você tocou ${midiName(m, st.naming, true)}; a nota é ${midiName(want.midi, st.naming, true)} (corda ${want.string}, casa ${want.fret}).`,
        );
    },
  });
  return (
    <div className="stack">
      <Suspense fallback={<div className="tab-view" />}>
        <TabView notes={song.tab} beatsPerBar={song.beatsPerBar} current={song.tab.indexOf(cur)} done={song.tab.indexOf(cur)} />
      </Suspense>
      {cur ? (
        <div className="card flat" aria-live="polite">
          <b>
            Nota {idx + 1} de {notes.length}: corda {cur.string}, {cur.fret === 0 ? 'solta' : `casa ${cur.fret}`}
          </b>
          <div className={'feedback-line ' + (msg ? 'bad' : '')} style={{ marginTop: 4 }}>
            {msg ??
              (state === 'on' ? 'Toque a nota destacada.' : state === 'denied' ? 'Microfone bloqueado: use “Próxima”.' : 'Ligando o microfone…')}
          </div>
          <div className="row" style={{ gap: 6, marginTop: 8 }}>
            <button className="btn sm" onClick={() => void playNoteNow(cur.midi)}>
              <Icon name="ear" /> Ouvir a nota
            </button>
            <button className="btn sm ghost" onClick={() => setIdx((i) => i + 1)}>
              Próxima
            </button>
          </div>
        </div>
      ) : (
        <div className="card flat">
          <b>Melodia completa! 🎉</b>
          <button className="btn sm" style={{ marginTop: 8 }} onClick={() => setIdx(0)}>
            <Icon name="restart" /> De novo
          </button>
        </div>
      )}
    </div>
  );
}
