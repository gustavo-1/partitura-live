import { lazy, Suspense, useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { markPracticeActive } from '../../lib/usePracticeTime';
import type { GActivity } from '../../guitar/curriculum';
import { chordShape, shapeNotes, STANDARD_TUNING, STRING_NAMES, stringNumber, chordLongName } from '../../guitar/chords';
import { getPattern } from '../../guitar/strum';
import { parseSong, parseTab, type GuitarSong } from '../../guitar/song';
import { guitarSong } from '../../guitar/songs';
import { GuitarEngine } from '../../guitar/engine';
import { strumChord, arpeggiateChord, playNoteNow } from '../../guitar/play';
import { usePitch } from '../../guitar/usePitch';
import { holdChordCheck, useChordCheck } from '../../guitar/useChordCheck';
import { quietHint, wrongHint } from '../../guitar/chordHints';
import { changesComment, type Change } from '../../coach/guitar';
import { CoachCard } from '../../components/CoachCard';
import { MicLevel } from '../../components/guitar/MicLevel';
import { StrumTimer } from '../../components/guitar/StrumTimer';
import { preloadGuitar } from '../../audio/guitar';
import { resumeAudio } from '../../audio/context';
import { ChordDiagram, type StringState } from '../../components/guitar/ChordDiagram';
import { StrumStrip } from '../../components/guitar/StrumStrip';
import { TunerPanel } from '../../components/guitar/TunerPanel';
import { BpmInput } from '../../components/BpmInput';
import { RichText } from '../../components/RichText';
import { Icon } from '../../components/Icon';
import { midiName } from '../../music/theory';
import { useStore } from '../../lib/store';
import { settings } from '../../state/settings';
import { changeKey, progress, recordChanges } from '../../state/progress';
import { SongPanel } from './GuitarSongScreen';

const TabView = lazy(() => import('../../components/guitar/TabView'));

export interface GActProps<T extends GActivity = GActivity> {
  activity: T;
  /** nota da atividade (0..1) ou null (sem nota); chamar habilita o "Continuar" */
  onComplete: (score: number | null) => void;
}

export function GuitarActivityView({ activity, onComplete }: GActProps) {
  useEffect(() => {
    void preloadGuitar();
  }, []);
  switch (activity.type) {
    case 'info':
      return <InfoAct activity={activity} onComplete={onComplete} />;
    case 'quiz':
      return <QuizAct activity={activity} onComplete={onComplete} />;
    case 'tune':
      return <TuneAct activity={activity} onComplete={onComplete} />;
    case 'chord':
      return <ChordAct activity={activity} onComplete={onComplete} />;
    case 'changes':
      return <ChangesAct activity={activity} onComplete={onComplete} />;
    case 'strum':
      return <StrumAct activity={activity} onComplete={onComplete} />;
    case 'song':
      return <SongAct activity={activity} onComplete={onComplete} />;
  }
}

/** As 6 cordas soltas, tocáveis. */
export function StringsRow() {
  return (
    <div className="strings-row" role="group" aria-label="Cordas soltas">
      {STANDARD_TUNING.map((m, i) => (
        <button key={i} className="tuner-string" onClick={() => void playNoteNow(m)} title={`Ouvir a ${stringNumber(i)}ª corda`}>
          <b>{STRING_NAMES[i]}</b>
          <span>{stringNumber(i)}ª</span>
        </button>
      ))}
    </div>
  );
}

function PatternDemo({ pattern, chord }: { pattern: string; chord: string }) {
  const p = getPattern(pattern)!;
  const song = useMemo(() => exerciseSong([chord, chord], pattern, 72), [chord, pattern]);
  const engine = useMemo(() => new GuitarEngine(song, { tempo: 72, pattern }), [song, pattern]);
  useSyncExternalStore(engine.subscribe, engine.getVersion);
  useEngineLoop(engine);
  const pos = engine.position();
  const playing = engine.status === 'playing';
  return (
    <div className="card flat">
      <div className="row between" style={{ marginBottom: 6 }}>
        <b className="small">{p.name}</b>
        <button
          className="btn sm"
          onClick={async () => {
            await resumeAudio();
            if (playing) engine.stop();
            else engine.start();
          }}
        >
          <Icon name={playing ? 'pause' : 'play'} size={14} /> {playing ? 'Parar' : 'Ouvir a batida'}
        </button>
      </div>
      <StrumStrip pattern={p} active={playing && !pos.counting ? pos.slot : -1} />
      <p className="tiny muted" style={{ margin: '6px 0 0' }}>
        {p.desc}
      </p>
    </div>
  );
}

function InfoAct({ activity, onComplete }: GActProps<Extract<GActivity, { type: 'info' }>>) {
  useEffect(() => onComplete(null), [onComplete]);
  return (
    <div className="stack">
      {activity.title && <h2 style={{ margin: 0 }}>{activity.title}</h2>}
      <RichText text={activity.text} />
      {activity.strings && <StringsRow />}
      {activity.chords && (
        <div className="gsong-chords">
          {activity.chords.map((c) => (
            <ChordDiagram key={c} chord={c} size={96} onClick={() => void strumChord(c)} />
          ))}
        </div>
      )}
      {activity.chords && <p className="tiny muted">Toque num desenho para ouvir o acorde.</p>}
      {activity.pattern && <PatternDemo pattern={activity.pattern} chord={activity.chords?.[0] ?? 'Em'} />}
      {activity.tab && (
        <Suspense fallback={<div className="tab-view" />}>
          <TabView notes={parseTab(activity.tab)} beatsPerBar={4} />
        </Suspense>
      )}
    </div>
  );
}

function QuizAct({ activity, onComplete }: GActProps<Extract<GActivity, { type: 'quiz' }>>) {
  const [picked, setPicked] = useState<number | null>(null);
  const ok = picked === activity.answer;
  return (
    <div className="stack">
      <h2 style={{ margin: 0 }}>{activity.question}</h2>
      {activity.chord && (
        <div style={{ display: 'flex', justifyContent: 'center' }}>
          <ChordDiagram chord={activity.chord} size={130} title={false} onClick={() => void strumChord(activity.chord!)} />
        </div>
      )}
      {activity.pattern && <StrumStrip pattern={getPattern(activity.pattern)!} />}
      {activity.tab && (
        <Suspense fallback={<div className="tab-view" />}>
          <TabView notes={parseTab(activity.tab)} beatsPerBar={4} />
        </Suspense>
      )}
      <div className="answer-grid">
        {activity.options.map((o, i) => (
          <button
            key={i}
            className={'btn' + (picked !== null && i === activity.answer ? ' right' : picked === i ? ' wrong' : '')}
            disabled={picked !== null}
            onClick={() => {
              setPicked(i);
              onComplete(i === activity.answer ? 1 : 0);
            }}
          >
            {o}
          </button>
        ))}
      </div>
      {picked !== null && (
        <div className={'feedback-line ' + (ok ? 'ok' : 'bad')}>
          {ok ? 'Certo!' : `A resposta é: ${activity.options[activity.answer]}.`} {activity.explain ?? ''}
        </div>
      )}
    </div>
  );
}

function TuneAct({ activity, onComplete }: GActProps<Extract<GActivity, { type: 'tune' }>>) {
  useEffect(() => onComplete(null), [onComplete]);
  return (
    <div className="stack">
      <h2 style={{ margin: 0 }}>Afine o violão</h2>
      {activity.text && <p className="small muted">{activity.text}</p>}
      <TunerPanel />
      <p className="tiny muted">Sem microfone? Pode continuar — o afinador fica sempre em Treino → Afinador.</p>
    </div>
  );
}

/** Aprender um acorde: ouvir, montar e conferir corda por corda pelo microfone. */
function ChordAct({ activity, onComplete }: GActProps<Extract<GActivity, { type: 'chord' }>>) {
  const [check, setCheck] = useState<null | 'whole' | 'strings'>(null);
  const misses = useRef(0);
  const [states, setStates] = useState<StringState[]>(Array(6).fill(undefined));
  const [done, setDone] = useState(false);
  useEffect(() => {
    if (done) onComplete(Math.max(0.4, 1 - misses.current * 0.15));
  }, [done, onComplete]);
  // o próprio app vai tocar: o microfone não deve conferir esse som
  const listen = (fn: () => Promise<void>) => {
    holdChordCheck(2.5);
    void fn();
  };
  return (
    <div className="stack">
      <h2 style={{ margin: 0 }}>
        {activity.chord} — {chordLongName(activity.chord)}
      </h2>
      {activity.text && <p className="small">{activity.text}</p>}
      <div style={{ display: 'flex', justifyContent: 'center' }}>
        <ChordDiagram chord={activity.chord} size={150} states={check ? states : undefined} />
      </div>
      <div className="row" style={{ justifyContent: 'center', gap: 6 }}>
        <button className="btn sm" onClick={() => listen(() => strumChord(activity.chord))}>
          <Icon name="play" size={14} /> Ouvir o acorde
        </button>
        <button className="btn sm" onClick={() => listen(() => arpeggiateChord(activity.chord))}>
          <Icon name="ear" size={14} /> Corda por corda
        </button>
      </div>
      {done ? (
        <div className="feedback-line ok">Todas as cordas soaram certas! ✓</div>
      ) : check === 'whole' ? (
        <WholeChordCheck
          chord={activity.chord}
          onStates={setStates}
          onMiss={() => misses.current++}
          onDone={() => setDone(true)}
          onStrings={() => {
            setStates(Array(6).fill(undefined));
            setCheck('strings');
          }}
        />
      ) : check === 'strings' ? (
        <StringByStringCheck chord={activity.chord} onStates={setStates} onMiss={() => misses.current++} onDone={() => setDone(true)} />
      ) : (
        <div className="card flat">
          <b>Monte o acorde e confira</b>
          <p className="small muted" style={{ margin: '4px 0 8px' }}>
            Toque o acorde inteiro numa batida: o app ouve se é o {activity.chord} e se alguma corda ficou abafada. Se algo não soar, confira corda por
            corda, da mais grossa para a mais fina.
          </p>
          <div className="row" style={{ gap: 6 }}>
            <button
              className="btn primary sm"
              onClick={async () => {
                await resumeAudio();
                setCheck('whole');
              }}
            >
              <Icon name="mic" size={14} /> Conferir o acorde
            </button>
            <button
              className="btn sm"
              onClick={async () => {
                await resumeAudio();
                setCheck('strings');
              }}
            >
              Corda por corda
            </button>
            <button className="btn sm ghost" onClick={() => onComplete(1)}>
              Soou limpo
            </button>
            <button className="btn sm ghost" onClick={() => onComplete(0.5)}>
              Ainda não
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

/** O acorde inteiro numa batida: reconhece o acorde e aponta a corda que não soou. */
function WholeChordCheck({
  chord,
  onStates,
  onMiss,
  onDone,
  onStrings,
}: {
  chord: string;
  onStates: (s: StringState[]) => void;
  onMiss: () => void;
  onDone: () => void;
  onStrings: () => void;
}) {
  const shape = chordShape(chord)!;
  const [msg, setMsg] = useState<{ text: string; tone: '' | 'ok' | 'bad' } | null>(null);
  const [tries, setTries] = useState(0);
  const { state, level, listening } = useChordCheck(true, chord, {
    onCheck: (c) => {
      setTries((t) => t + 1);
      if (c.ok && !c.quiet.length) {
        onStates(shape.frets.map((f) => (f === null ? undefined : 'ok')));
        setMsg({ text: `Soou como ${chord}! ✓`, tone: 'ok' });
        window.setTimeout(onDone, 900);
        return;
      }
      onMiss();
      if (c.ok) {
        onStates(shape.frets.map((f, i) => (f === null ? undefined : c.quiet.includes(i) ? 'bad' : 'ok')));
        setMsg({ text: quietHint(chord, c.quiet) ?? '', tone: 'bad' });
      } else {
        onStates(Array(6).fill(undefined));
        setMsg({ text: wrongHint(c), tone: 'bad' });
      }
    },
  });
  return (
    <div className="card flat" aria-live="polite">
      <div className="row between">
        <b>Toque o {chord} inteiro, uma batida, e deixe soar</b>
        <MicLevel level={level} on={state === 'on'} listening={listening} />
      </div>
      <div className={'feedback-line ' + (msg?.tone ?? '')} style={{ marginTop: 4 }}>
        {msg?.text ??
          (state === 'on'
            ? 'Ouvindo…'
            : state === 'denied'
              ? 'Microfone bloqueado: use “Soou limpo” ou “Ainda não”.'
              : state === 'unsupported' || state === 'error'
                ? 'Não deu para usar o microfone aqui.'
                : 'Ligando o microfone…')}
      </div>
      {tries >= 2 && msg?.tone === 'bad' && (
        <button className="btn sm" style={{ marginTop: 6 }} onClick={onStrings}>
          Conferir corda por corda
        </button>
      )}
    </div>
  );
}

/** Uma corda de cada vez, da mais grossa para a mais fina: diz qual casa ou corda está errada. */
function StringByStringCheck({
  chord,
  onStates,
  onMiss,
  onDone,
}: {
  chord: string;
  onStates: (fn: (s: StringState[]) => StringState[]) => void;
  onMiss: () => void;
  onDone: () => void;
}) {
  const st = useStore(settings);
  const shape = chordShape(chord)!;
  const expected = shapeNotes(shape);
  const order = expected.map((m, i) => (m === null ? -1 : i)).filter((i) => i >= 0);
  const [k, setK] = useState(0);
  const [hint, setHint] = useState<string | null>(null);
  const kRef = useRef(0);
  kRef.current = k;
  const finished = k >= order.length;
  useEffect(() => {
    if (finished) onDone();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [finished]);
  const { state } = usePitch(!finished, {
    range: [70, 700],
    onNote: (m) => {
      const s = order[kRef.current];
      if (s === undefined) return;
      const want = expected[s]!;
      if (m === want) {
        onStates((x) => x.map((v, i) => (i === s ? 'ok' : v)));
        setHint(null);
        setK((v) => v + 1);
        return;
      }
      onMiss();
      onStates((x) => x.map((v, i) => (i === s ? 'bad' : v)));
      const fret = shape.frets[s]!;
      if (fret > 0 && m === STANDARD_TUNING[s])
        setHint(`A ${stringNumber(s)}ª corda soou solta: o dedo ${shape.fingers[s]} não está prendendo a casa ${fret}. Aperte logo atrás do traste.`);
      else if (Math.abs(m - want) <= 2)
        setHint(`Saiu ${midiName(m, st.naming, true)} em vez de ${midiName(want, st.naming, true)}: confira a casa (${fret === 0 ? 'corda solta' : `casa ${fret}`}).`);
      else if (STANDARD_TUNING.some((t, i) => i !== s && Math.abs(m - (t + (shape.frets[i] ?? 0))) === 0))
        setHint(`Parece outra corda. Toque só a ${stringNumber(s)}ª.`);
      else setHint(`Ouvi ${midiName(m, st.naming, true)}. Toque só a ${stringNumber(s)}ª corda e deixe soar.`);
    },
  });
  const cur = order[k];
  if (cur === undefined) return null;
  return (
    <div className="card flat" aria-live="polite">
      <b>
        Toque a {stringNumber(cur)}ª corda ({shape.frets[cur] === 0 ? 'solta' : `casa ${shape.frets[cur]}, dedo ${shape.fingers[cur]}`})
      </b>
      <div className={'feedback-line ' + (hint ? 'bad' : '')} style={{ marginTop: 4 }}>
        {hint ?? (state === 'on' ? 'Ouvindo…' : state === 'denied' ? 'Microfone bloqueado: use os botões acima.' : 'Ligando o microfone…')}
      </div>
      <div className="row" style={{ gap: 6, marginTop: 6 }}>
        <button className="btn sm" onClick={() => void playNoteNow(expected[cur]!)}>
          <Icon name="ear" size={14} /> Como deve soar
        </button>
        <button className="btn sm ghost" onClick={() => setK((v) => v + 1)}>
          Pular corda
        </button>
      </div>
    </div>
  );
}

/** Minuto de trocas: quantas trocas limpas você faz entre dois acordes. */
export function ChangesAct({ activity, onComplete }: GActProps<Extract<GActivity, { type: 'changes' }>>) {
  const { a, b } = activity;
  const seconds = activity.seconds ?? 60;
  const p = useStore(progress);
  const prevBest = p.changes?.[changeKey(a, b)]?.best ?? 0;
  const [phase, setPhase] = useState<'ready' | 'run' | 'done'>('ready');
  const [byMic, setByMic] = useState(false);
  const [count, setCount] = useState(0);
  const [wrong, setWrong] = useState<string | null>(null);
  const [left, setLeft] = useState(seconds);
  const [result, setResult] = useState<{ count: number; prev: number } | null>(null);
  const countRef = useRef(0);
  countRef.current = count;
  // cada troca (para que lado e quanto levou), para o comentário do fim
  const log = useRef<Change[]>([]);
  const last = useRef<number | null>(null);
  const t0Ref = useRef(0);
  /** `fix`: correção à mão enquanto o app conta — vale a troca, mas não o tempo dela. */
  const addChange = (quiet: number[] = [], fix = false) => {
    const now = performance.now() / 1000;
    const to = log.current.length % 2 === 0 ? b : a;
    log.current.push({ to, t: now - t0Ref.current, gap: fix || last.current === null ? null : now - last.current, quiet });
    last.current = fix ? null : now;
    setCount((c) => c + 1);
  };
  // o pai pode re-renderizar (ex.: tempo de prática salvo) com outro onComplete: não pode reiniciar o relógio
  const onCompleteRef = useRef(onComplete);
  onCompleteRef.current = onComplete;
  useEffect(() => {
    if (phase !== 'run') return;
    const t0 = performance.now();
    t0Ref.current = t0 / 1000;
    log.current = [];
    last.current = null;
    const id = window.setInterval(() => {
      const l = Math.max(0, seconds - Math.floor((performance.now() - t0) / 1000));
      setLeft(l);
      if (l <= 0) {
        window.clearInterval(id);
        const prev = recordChanges(a, b, countRef.current);
        setResult({ count: countRef.current, prev });
        setPhase('done');
        onCompleteRef.current(Math.min(1, 0.6 + countRef.current / 60));
      }
    }, 200);
    return () => window.clearInterval(id);
  }, [phase, seconds, a, b]);
  useEffect(() => {
    if (phase !== 'run') return;
    const key = (e: KeyboardEvent) => {
      if (e.code === 'Space' || e.code === 'Enter') {
        e.preventDefault();
        addChange([], byMic);
      }
    };
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase, byMic]);
  // dedos que não mudam de lugar (mesma corda e casa nos dois acordes)
  const sa = chordShape(a)!;
  const sb = chordShape(b)!;
  const anchors = sa.fingers.filter((f, i) => f !== null && sb.fingers[i] === f && sa.frets[i] === sb.frets[i]) as number[];
  const target = count % 2 === 0 ? b : a;
  const { state: micState, level, listening } = useChordCheck(phase === 'run' && byMic, target, {
    continuous: true,
    onCheck: (c) => {
      if (c.ok) {
        setWrong(null);
        addChange(c.quiet);
      } else if (c.confident && c.heard === (target === a ? b : a)) setWrong(`Ainda ${c.heard}: troque para ${target}.`);
      else setWrong(`Não soou como ${target}.`);
    },
  });
  const comment = result && changesComment(a, b, log.current, result.count, seconds, byMic);
  return (
    <div className="stack">
      <h2 style={{ margin: 0 }}>
        Minuto de trocas: {a} ↔ {b}
      </h2>
      {activity.text && <p className="small">{activity.text}</p>}
      <div className="changes-pair">
        <ChordDiagram chord={a} size={104} anchors={anchors} onClick={() => void strumChord(a)} className={phase === 'run' && target === a ? 'target' : ''} />
        <span className="changes-arrow">⇄</span>
        <ChordDiagram chord={b} size={104} anchors={anchors} onClick={() => void strumChord(b)} className={phase === 'run' && target === b ? 'target' : ''} />
      </div>
      {anchors.length > 0 && <p className="tiny muted">Dedo {anchors.join(' e ')} não sai do lugar: use como âncora.</p>}
      {phase === 'ready' && (
        <div className="card flat">
          <p className="small" style={{ marginTop: 0 }}>
            Durante {seconds} segundos, troque entre os dois acordes e toque cada um uma vez (uma batida). O app conta pelo microfone cada troca em que o
            acorde novo soou. Sem microfone, conte você: toque no botão grande (ou na barra de espaço) só quando o acorde soar limpo.
          </p>
          {prevBest > 0 && <p className="small muted">Seu recorde neste par: {prevBest} trocas.</p>}
          <button
            className="btn primary lg block"
            onClick={async () => {
              await resumeAudio();
              setByMic(true);
              setPhase('run');
            }}
          >
            <Icon name="mic" /> Começar (o app conta)
          </button>
          <button
            className="btn ghost block"
            style={{ marginTop: 6 }}
            onClick={() => {
              setByMic(false);
              setPhase('run');
            }}
          >
            Começar contando eu mesmo
          </button>
        </div>
      )}
      {phase === 'run' && (
        <div className="stack" style={{ alignItems: 'center' }}>
          <div className="changes-timer">{left}s</div>
          {byMic ? (
            <>
              <div className="changes-now" aria-live="polite">
                <span className="small muted">Agora</span>
                <b>{target}</b>
                <span className="changes-count">
                  {count} {count === 1 ? 'troca' : 'trocas'}
                </span>
              </div>
              <MicLevel level={level} on={micState === 'on'} listening={listening} />
              <span className={'small ' + (wrong ? 'bad-text' : 'muted')}>
                {micState === 'denied' || micState === 'unsupported' || micState === 'error'
                  ? 'Sem microfone: conte no botão abaixo.'
                  : (wrong ?? 'Troque e dê uma batida.')}
              </span>
              <button className="btn sm ghost" onClick={() => addChange([], true)}>
                +1 (se o app não ouvir)
              </button>
            </>
          ) : (
            <>
              <button className="btn primary changes-tap" onClick={() => addChange()}>
                Troquei! <b>{count}</b>
              </button>
              <span className="small muted">Agora: {target}</span>
            </>
          )}
        </div>
      )}
      {phase === 'done' && result && (
        <div className="card flat" aria-live="polite">
          <b>
            {result.count} trocas em {seconds}s{result.count > result.prev && result.prev > 0 ? ' — novo recorde! 🎉' : ''}
          </b>
          {comment && <CoachCard comment={comment} />}
          <p className="small muted" style={{ marginBottom: 0 }} hidden={result.count === 0}>
            {result.count < 20
              ? 'Ótimo começo. Com 30 trocas por minuto, a troca já cabe numa música lenta. Repetir este minuto em dias diferentes faz o número subir.'
              : result.count < 40
                ? 'Já dá para tocar músicas com essa troca. Continue treinando em dias diferentes.'
                : 'Troca fluente! Este par já está pronto para músicas mais rápidas.'}
          </p>
          <button
            className="btn sm"
            style={{ marginTop: 8 }}
            onClick={() => {
              setCount(0);
              setLeft(seconds);
              setResult(null);
              setWrong(null);
              setPhase('ready');
            }}
          >
            <Icon name="restart" size={14} /> De novo
          </button>
        </div>
      )}
    </div>
  );
}

/** Música curta para exercício: um acorde por compasso. */
export function exerciseSong(chords: string[], patternId: string, tempo: number): GuitarSong {
  const p = getPattern(patternId)!;
  const time = (p.time[1] === 8 ? '6/8' : `${p.time[0]}/4`) as GuitarSong['spec']['time'];
  const bars = chords.map((c) => `[${c}] `);
  const lines: string[] = [];
  for (let i = 0; i < bars.length; i += 4) lines.push('|' + bars.slice(i, i + 4).join('|'));
  return parseSong({ id: 'ex', title: 'Exercício', composer: '', description: '', level: 1, tempo, time, pattern: patternId, collection: 'estudo', sections: [{ lines }] });
}

function useEngineLoop(engine: GuitarEngine) {
  useEffect(() => {
    let raf = 0;
    const loop = () => {
      engine.update();
      if (engine.status === 'playing') markPracticeActive();
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => {
      cancelAnimationFrame(raf);
      engine.stop();
    };
  }, [engine]);
}

/** Batida sobre uma sequência de acordes: ouvir, depois tocar junto com o metrônomo. */
function StrumAct({ activity, onComplete }: GActProps<Extract<GActivity, { type: 'strum' }>>) {
  const song = useMemo(() => exerciseSong(activity.chords, activity.pattern, activity.tempo), [activity]);
  const engine = useMemo(() => new GuitarEngine(song, { tempo: activity.tempo, pattern: activity.pattern }), [song, activity]);
  useSyncExternalStore(engine.subscribe, engine.getVersion);
  useEngineLoop(engine);
  const [ended, setEnded] = useState<null | 'listen' | 'along'>(null);
  const [heard, setHeard] = useState(false);
  const [timing, setTiming] = useState(false);
  useEffect(() => {
    engine.onEnd = () => {
      setEnded(engine.opts.mode);
      if (engine.opts.mode === 'listen') setHeard(true);
    };
  }, [engine]);
  const pos = engine.position();
  const playing = engine.status === 'playing';
  const run = async (mode: 'listen' | 'along') => {
    await resumeAudio();
    setEnded(null);
    engine.setOptions({ mode, metronome: mode === 'along' });
    engine.stop();
    engine.start();
  };
  const unique = [...new Set(activity.chords)];
  return (
    <div className="stack">
      <h2 style={{ margin: 0 }}>Batida: {engine.pattern.name}</h2>
      {activity.text && <p className="small">{activity.text}</p>}
      <div className="gsong-chords">
        {unique.map((c) => (
          <div key={c} className={'gsong-chord' + (playing && !pos.counting && c === pos.chord ? ' on' : '')}>
            <ChordDiagram chord={c} size={84} onClick={() => void strumChord(c)} />
          </div>
        ))}
      </div>
      <StrumStrip pattern={engine.pattern} active={playing && !pos.counting ? pos.slot : -1} />
      <div className="bar-dots" aria-label={`Compasso ${pos.bar + 1} de ${song.bars.length}`}>
        {song.bars.map((b) => (
          <i key={b.index} className={playing && !pos.counting && b.index === pos.bar ? 'on' : b.index < pos.bar ? 'past' : ''}>
            {b.changes[0]?.chord ?? ''}
          </i>
        ))}
      </div>
      {pos.counting && playing && <div className="gsong-count">{pos.countBeat}</div>}
      <div className="row" style={{ gap: 6 }}>
        <button className="btn" onClick={() => (playing ? engine.stop() : void run('listen'))}>
          <Icon name={playing && engine.opts.mode === 'listen' ? 'pause' : 'ear'} /> Ouvir
        </button>
        <button className={'btn' + (heard ? ' primary' : '')} onClick={() => (playing ? engine.stop() : void run('along'))}>
          <Icon name={playing && engine.opts.mode === 'along' ? 'pause' : 'play'} /> Tocar junto
        </button>
        <BpmInput bpm={Math.round(engine.opts.tempo)} onSet={(b) => engine.setOptions({ tempo: b })} className="chip" />
      </div>
      {!timing ? (
        <button
          className="btn sm ghost"
          onClick={() => {
            engine.stop();
            setTiming(true);
          }}
        >
          <Icon name="mic" size={14} /> Conferir no tempo pelo microfone
        </button>
      ) : (
        <div className="card flat">
          <b className="small">No tempo, pelo microfone</b>
          <p className="tiny muted" style={{ margin: '2px 0 8px' }}>
            Segure o {unique[0]} e toque a batida junto com o clique. O app mostra cada batida: no tempo, adiantada ou atrasada.
          </p>
          <StrumTimer pattern={engine.pattern} bpm={Math.round(engine.opts.tempo)} bars={2} onResult={(r) => onComplete(Math.max(0.3, r.score))} />
        </div>
      )}
      {ended === 'along' && (
        <div className="card flat" aria-live="polite">
          <b>Como foi?</b>
          <div className="row" style={{ gap: 6, marginTop: 6 }}>
            <button className="btn sm" onClick={() => onComplete(1)}>
              😃 Firme
            </button>
            <button className="btn sm" onClick={() => onComplete(0.7)}>
              😐 Quase
            </button>
            <button className="btn sm" onClick={() => onComplete(0.4)}>
              😕 Difícil
            </button>
          </div>
          <p className="tiny muted" style={{ marginBottom: 0 }}>
            Difícil? Baixe o bpm e repita — devagar e certo vem antes de rápido.
          </p>
        </div>
      )}
    </div>
  );
}

function SongAct({ activity, onComplete }: GActProps<Extract<GActivity, { type: 'song' }>>) {
  const song = guitarSong(activity.songId);
  useEffect(() => {
    if (!song) onComplete(null);
  }, [song, onComplete]);
  if (!song) return <div className="empty">Música não encontrada.</div>;
  return (
    <div className="stack">
      {activity.text && <p className="small">{activity.text}</p>}
      <SongPanel song={song} embedded onFinish={(mode, acc) => onComplete(mode === 'listen' ? null : acc)} />
      <p className="tiny muted">Ouviu e tocou junto? Pode continuar quando quiser.</p>
    </div>
  );
}
