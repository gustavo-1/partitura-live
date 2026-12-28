import { lazy, Suspense, useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { markPracticeActive, usePracticeTime } from '../../lib/usePracticeTime';
import { CoachCard } from '../../components/CoachCard';
import { hardestChange, isCifraId } from '../../guitar/cifra';
import { anyGuitarSong } from '../../state/cifras';
import { GuitarEngine, type GuitarMode } from '../../guitar/engine';
import { getPattern } from '../../guitar/strum';
import { patternFor, type GuitarSong } from '../../guitar/song';
import { strumChord, playNoteNow } from '../../guitar/play';
import { chordLongName } from '../../guitar/chords';
import { usePitch } from '../../guitar/usePitch';
import { recordingExt, useRecorder, type Recording } from '../../guitar/useRecorder';
import { preloadGuitar } from '../../audio/guitar';
import { resumeAudio } from '../../audio/context';
import { ChordDiagram } from '../../components/guitar/ChordDiagram';
import { StrumStrip } from '../../components/guitar/StrumStrip';
import { CifraView } from '../../components/guitar/CifraView';
import { BpmInput, BPM_MAX, BPM_MIN } from '../../components/BpmInput';
import { Icon, LevelDots } from '../../components/Icon';
import { Seg } from '../../components/ui';
import { back, navigate } from '../../lib/router';
import { bumpDay, progress, recordSong } from '../../state/progress';
import { midiName } from '../../music/theory';
import { useStore } from '../../lib/store';
import { settings } from '../../state/settings';

const TabView = lazy(() => import('../../components/guitar/TabView'));
const ChordWait = lazy(() => import('../../components/guitar/ChordWait').then((m) => ({ default: m.ChordWait })));

type Mode = GuitarMode | 'wait' | 'chords';

export default function GuitarSongScreen({ id, query }: { id: string; query?: URLSearchParams }) {
  const p = useStore(progress);
  const song = anyGuitarSong(id, p);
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
  const recorder = useRecorder();
  const [recOn, setRecOn] = useState(false);
  const stopRecRef = useRef(recorder.stop);
  stopRecRef.current = recorder.stop;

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
      stopRecRef.current();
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
    recorder.stop();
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
    else {
      // a gravação começa com a música (e segue nas pausas) até ela acabar ou voltar ao início
      // (se ela foi cancelada enquanto o navegador pedia a permissão, a música também não começa)
      if (mode === 'along' && recOn && recorder.state !== 'rec' && (await recorder.start()) === null) return;
      engine.start();
    }
  };
  const restart = () => {
    engine.stop();
    recorder.stop();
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
          {isCifraId(song.id) && (
            <button className="btn sm" onClick={() => navigate('/cifra/' + encodeURIComponent(song.id))}>
              Editar
            </button>
          )}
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

      {isCifraId(song.id) && <HardChange song={song} />}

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
      {mode === 'along' && recorder.state !== 'unsupported' && (
        <div className="rec-row">
          <button
            className={'chip-btn' + (recOn ? ' on' : '') + (recorder.state === 'rec' ? ' rec' : '')}
            aria-pressed={recOn}
            onClick={() => {
              if (recOn) recorder.stop();
              setRecOn(!recOn);
            }}
          >
            🎙️ Gravar enquanto toco
          </button>
          {recOn && (
            <span className={'tiny ' + (recorder.state === 'rec' ? 'rec-text' : 'muted')} aria-live="polite">
              {recorder.state === 'rec'
                ? '● Gravando até o fim da música (ou até voltar ao início).'
                : recorder.state === 'denied'
                  ? 'Microfone bloqueado: não deu para gravar.'
                  : recorder.state === 'error'
                    ? 'Não deu para gravar neste aparelho.'
                    : 'A gravação começa junto com a música. Com fones de ouvido, fica só o seu violão.'}
            </span>
          )}
        </div>
      )}

      {mode === 'chords' ? (
        <Suspense fallback={<div className="card flat">Carregando…</div>}>
          <ChordWait song={song} embedded={embedded} onDone={(acc) => onFinishRef.current?.('chords', acc)} />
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

          {recorder.recording && (mode === 'along' || mode === 'listen') && (
            <TakeCard
              song={song}
              take={recorder.recording}
              onDiscard={recorder.clear}
              onModel={mode === 'along' ? () => setMode('listen') : undefined}
            />
          )}

          {finished && (
            <Finish
              song={song}
              mode={finished}
              tempo={engine.opts.tempo}
              recorded={!!recorder.recording}
              embedded={embedded}
              onAgain={() => void toggle()}
              onRated={(acc) => onFinishRef.current?.(finished, acc)}
            />
          )}

          <div className="gsong-bar">
            <button className="btn primary" onClick={() => void toggle()} aria-label={playing ? 'Pausar' : 'Tocar'}>
              <Icon name={playing ? 'pause' : 'play'} /> {playing ? 'Pausar' : engine.status === 'paused' ? 'Continuar' : 'Começar'}
            </button>
            <button className="btn icon" onClick={restart} aria-label="Voltar ao início">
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

/** Atalho para treinar sozinha a troca que mais pesa na música da pessoa. */
function HardChange({ song }: { song: GuitarSong }) {
  const pair = useMemo(() => hardestChange(song.bars.flatMap((b) => b.changes.map((c) => c.chord))), [song]);
  if (!pair) return null;
  return (
    <button className="chip-btn" style={{ marginBottom: 12 }} onClick={() => navigate('/treino/trocas?par=' + encodeURIComponent(pair.join(',')))}>
      ⚡ Treinar antes a troca {pair[0]} ↔ {pair[1]}
    </button>
  );
}

/** O que conferir ao ouvir a própria gravação (ou ao lembrar de como foi). */
const CHECKS = [
  'Os acordes soaram limpos (sem corda abafada ou trastejando)',
  'As trocas caíram no tempo, sem parar a batida',
  'A mão direita não parou do começo ao fim',
  'Fui até o fim sem me perder',
];

/** A gravação de agora: ouvir, baixar ou apagar. Fica só no aparelho. */
function TakeCard({ song, take, onDiscard, onModel }: { song: GuitarSong; take: Recording; onDiscard: () => void; onModel?: () => void }) {
  const secs = Math.round(take.seconds);
  return (
    <div className="card flat take-card" style={{ marginTop: 12 }}>
      <div className="row between">
        <b>🎙️ Sua gravação</b>
        <span className="tiny muted">
          {Math.floor(secs / 60)}:{String(secs % 60).padStart(2, '0')}
        </span>
      </div>
      <audio controls src={take.url} preload="metadata" />
      <p className="tiny muted" style={{ margin: 0 }}>
        Ouvir a si mesmo mostra o que passa despercebido enquanto se toca. Compare com o modo “Ouvir”: os acordes soam parecidos? A batida está
        firme? A gravação fica só neste aparelho e some ao sair da página.
      </p>
      <div className="row" style={{ gap: 6, flexWrap: 'wrap' }}>
        {onModel && (
          <button className="btn sm" onClick={onModel}>
            👂 Ouvir o modelo
          </button>
        )}
        <a className="btn sm ghost" href={take.url} download={`${song.id}.${recordingExt(take.mime)}`}>
          Baixar
        </a>
        <button className="btn sm ghost" onClick={onDiscard}>
          Apagar
        </button>
      </div>
    </div>
  );
}

function Finish({
  song,
  mode,
  tempo,
  recorded,
  embedded,
  onAgain,
  onRated,
}: {
  song: GuitarSong;
  mode: 'listen' | 'along' | 'wait' | 'chords';
  tempo: number;
  recorded?: boolean;
  embedded?: boolean;
  onAgain: () => void;
  onRated?: (acc: number) => void;
}) {
  const [rated, setRated] = useState(false);
  const [checked, setChecked] = useState<boolean[]>(CHECKS.map(() => false));
  const pair = useMemo(() => hardestChange(song.bars.flatMap((b) => b.changes.map((c) => c.chord))), [song]);
  const n = checked.filter(Boolean).length;
  const touched = checked.some(Boolean);
  // sugestão a partir do que foi marcado: tudo = consegui; metade ou mais = quase
  const suggest = !touched ? null : n === CHECKS.length ? 1 : n >= 2 ? 0.7 : 0.4;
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
            {recorded && mode === 'along' ? 'Ouça a sua gravação acima e marque o que deu certo:' : 'Marque o que deu certo:'}
          </p>
          <div className="self-checks">
            {CHECKS.map((c, i) => (
              <label key={i} className="self-check">
                <input type="checkbox" checked={checked[i]} onChange={() => setChecked((v) => v.map((x, k) => (k === i ? !x : x)))} />
                <span className="small">{c}</span>
              </label>
            ))}
          </div>
          <div className="row" style={{ gap: 6 }}>
            <button className={'btn sm' + (suggest === 1 ? ' primary' : '')} onClick={() => rate(1)}>
              😃 Consegui
            </button>
            <button className={'btn sm' + (suggest === 0.7 ? ' primary' : '')} onClick={() => rate(0.7)}>
              😐 Quase
            </button>
            <button className={'btn sm' + (suggest === 0.4 ? ' primary' : '')} onClick={() => rate(0.4)}>
              😕 Difícil
            </button>
          </div>
          {touched && n < CHECKS.length && (
            <CoachCard
              comment={{
                topic: 'autoavaliacao',
                tone: 'tip',
                text: !checked[1]
                  ? `Se a troca atrasa, diminua o bpm até a mão direita não parar.${pair ? ` A troca mais difícil desta música é ${pair[0]} ↔ ${pair[1]}: treine só ela.` : ''}`
                  : !checked[2]
                    ? 'Se a mão direita para, diminua o bpm e continue a batida mesmo que o acorde saia errado.'
                    : !checked[0]
                      ? 'Acordes sujos: confira o acorde corda por corda (“Acorde a acorde” ou no dicionário de acordes).'
                      : 'Toque em trechos: clique num compasso da cifra para começar dali.',
              }}
            >
              {!checked[1] && pair && !embedded && (
                <button className="btn sm" onClick={() => navigate('/treino/trocas?par=' + encodeURIComponent(pair.join(',')))}>
                  Treinar {pair[0]} ↔ {pair[1]}
                </button>
              )}
            </CoachCard>
          )}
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
