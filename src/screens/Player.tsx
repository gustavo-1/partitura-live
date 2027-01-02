import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { getSong } from '../data/library';
import type { Hand, Song } from '../music/types';
import { handsInSong, songRange, tempoRange } from '../music/timeline';
import { PracticeEngine, type PassResult, type PracticeMode } from '../practice/engine';
import { studyPlan, stepUrl, handsKey } from '../practice/plan';
import { input } from '../audio/input';
import { mic } from '../audio/mic';
import { preloadPiano } from '../audio/piano';
import { resumeAudio } from '../audio/context';
import { Score } from '../components/score/Score';
import { Keyboard, type KeyMark } from '../components/Keyboard';
import { Waterfall, type FallingNote, type FallState } from '../components/Waterfall';
import { Icon, Stars } from '../components/Icon';
import { BpmInput, BPM_MAX, BPM_MIN } from '../components/BpmInput';
import { MicButton, MicHelp, Seg, Sheet, Toggle } from '../components/ui';
import { midiName } from '../music/theory';
import { useStore } from '../lib/store';
import { back, navigate } from '../lib/router';
import { keyboardRange, settings } from '../state/settings';
import { logPractice, recordActivity, recordSong, starsFor } from '../state/progress';
import { normalizeRange } from '../components/keyboardLayout';
import { account } from '../lib/account';
import { sendChallenge, social } from '../lib/social';
import { sendChatResult } from '../lib/chat';
import { CoachCard } from '../components/CoachCard';
import { pianoComment, type PianoAction } from '../coach/piano';
import { ReadPanel, readKeyMarks, useReading } from '../components/ReadPanel';
import { drillUrl, summarize, type ReadEntry, type ReadSummary } from '../practice/reading';
import { Confetti } from '../components/Celebration';
import { FriendPicker } from '../components/FriendPicker';

interface Challenge {
  songId: string;
  from: string;
  fromName: string;
  score: number;
}

function readChallenge(songId: string, query: URLSearchParams): Challenge | null {
  if (query.get('desafio') !== '1') return null;
  try {
    const c = JSON.parse(sessionStorage.getItem('pl.challenge') ?? 'null') as Challenge | null;
    return c && c.songId === songId ? c : null;
  } catch {
    return null;
  }
}

type View = 'sheet' | 'fall' | 'both';

export default function Player({ id, query }: { id: string; query: URLSearchParams }) {
  const [song, setSong] = useState<Song | null | undefined>(undefined);
  useEffect(() => {
    let alive = true;
    getSong(id).then((s) => alive && setSong(s ?? null));
    return () => {
      alive = false;
    };
  }, [id]);
  if (song === undefined) return <div className="empty">Carregando…</div>;
  if (song === null)
    return (
      <div className="empty">
        <p>Música não encontrada.</p>
        <a className="btn" href="#/musicas">
          Ver músicas
        </a>
      </div>
    );
  return <PlayerInner key={id + query.toString()} song={song} query={query} />;
}

function parseHands(q: string | null, avail: Hand[]): Hand[] {
  if (!q) return avail;
  const hs = (q === 'RL' ? ['R', 'L'] : [q]) as Hand[];
  const ok = hs.filter((h) => avail.includes(h));
  return ok.length ? ok : avail;
}

function PlayerInner({ song, query }: { song: Song; query: URLSearchParams }) {
  const st = useStore(settings);
  const avail = useMemo(() => handsInSong(song), [song]);
  const stepKey = query.get('step');
  const lessonReturn = query.get('voltar');
  const loopQ = query.get('loop');
  const initialLoop: [number, number] | null = loopQ ? (loopQ.split('-').map(Number) as [number, number]) : null;

  const engine = useMemo(
    () =>
      new PracticeEngine(song, {
        hands: parseHands(query.get('hands'), avail),
        mode: (query.get('mode') as PracticeMode) || 'wait',
        tempoFactor: Number(query.get('tempo')) || (song.source === 'lesson' ? 0.8 : 1),
        loop: initialLoop,
        repeat: query.get('repeat') === '1',
        metronome: true,
        playOtherHand: false,
        autoSpeedUp: false,
        naming: st.naming,
      }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [song],
  );
  useSyncExternalStore(engine.subscribe, engine.getVersion);
  useSyncExternalStore(input.subscribe, input.getVersion);

  const [view, setView] = useState<View>(() => (query.get('view') as View) || (localStorage.getItem('pl.view') as View) || 'sheet');
  // "Ler": modo espera só com a partitura; a ajuda aparece em etapas quando a pessoa trava
  const [reading, setReading] = useState(query.get('ler') === '1');
  const readLog = useRef<ReadEntry[]>([]);
  const [readSum, setReadSum] = useState<ReadSummary | null>(null);
  const [showOpts, setShowOpts] = useState(false);
  const [result, setResult] = useState<PassResult | null>(null);
  const [selecting, setSelecting] = useState<number | null | 'start'>(null);
  const [challenge] = useState(() => readChallenge(song.id, query));
  // etapas finais do plano: sem dicas no teclado, para ler a partitura de verdade
  const [hideHints, setHideHints] = useState(query.get('dicas') === '0');
  // prática focada (trecho em repetição): 3 rodadas seguidas limpas firmam o trecho
  const focusRef = useRef({ streak: 0, done: false });
  const [focus, setFocus] = useState({ streak: 0, done: false });
  const timeRef = useRef(0);
  const fallState = useRef(new Map<string, FallState>());

  useEffect(() => {
    try {
      localStorage.setItem('pl.view', view);
    } catch {
      /* ignora */
    }
  }, [view]);

  useEffect(() => {
    engine.opts.naming = st.naming;
  }, [engine, st.naming]);

  const readingOn = reading && engine.opts.mode === 'wait';
  useEffect(() => {
    engine.opts.hideAnswer = readingOn;
    readLog.current = [];
  }, [engine, readingOn]);
  const read = useReading(engine, readingOn, st.naming, (e) => readLog.current.push(e));

  // entrada -> motor
  useEffect(() => input.on((e) => engine.handleInput(e)), [engine]);
  useEffect(() => () => engine.dispose(), [engine]);

  // microfone: liga automaticamente se a permissão já foi concedida
  useEffect(() => {
    const [lo, hi] = songRange(song);
    void preloadPiano(lo - 2, hi + 2);
    const perms = (navigator as Navigator & { permissions?: Permissions }).permissions;
    perms
      ?.query({ name: 'microphone' as PermissionName })
      .then((p) => {
        if (p.state === 'granted' && mic.state !== 'on') void mic.start();
      })
      .catch(() => undefined);
  }, [song]);

  // laço de animação
  useEffect(() => {
    let raf = 0;
    let lastLog = performance.now();
    let acc = 0;
    const loop = () => {
      engine.update();
      timeRef.current = engine.secAt(engine.tick);
      const t = performance.now();
      if (engine.status === 'playing') acc += (t - lastLog) / 1000;
      lastLog = t;
      if (acc > 15) {
        logPractice(Math.round(acc));
        acc = 0;
      }
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => {
      cancelAnimationFrame(raf);
      if (acc > 1) logPractice(Math.round(acc));
    };
  }, [engine]);

  // cada rodada de um trecho em repetição
  useEffect(() => {
    engine.onPass = (r) => {
      if (r.mode === 'listen') return;
      const f = focusRef.current;
      const streak = r.accuracy >= 0.95 ? f.streak + 1 : 0;
      let done = f.done;
      if (streak >= 3 && !done) {
        done = true;
        recordActivity('focus', 10);
      }
      focusRef.current = { streak, done };
      setFocus(focusRef.current);
    };
    return () => {
      engine.onPass = undefined;
    };
  }, [engine]);
  const resetFocus = () => {
    focusRef.current = { streak: 0, done: false };
    setFocus(focusRef.current);
  };

  // fim da música
  useEffect(() => {
    engine.onFinish = (r) => {
      if (r.mode !== 'listen') recordSong(song.id, stepKey, r.accuracy, Math.round(r.tempoFactor * 100), r.full && r.hands.length === avail.length, song.title);
      else if (stepKey) recordSong(song.id, stepKey, 1, Math.round(r.tempoFactor * 100), false, song.title, { listen: true });
      setReadSum(readLog.current.length ? summarize(readLog.current) : null);
      readLog.current = [];
      setResult(r);
    };
    return () => {
      engine.onFinish = undefined;
    };
  }, [engine, song.id, song.title, stepKey, avail.length]);

  // estado das notas na cascata
  for (const ev of engine.events) {
    const s = engine.eventState(ev);
    const k = `${ev.elId}:${ev.keyIndex}`;
    if (s) fallState.current.set(k, s);
    else fallState.current.delete(k);
  }

  const [lo, hi] = useMemo(() => {
    const [a, b] = songRange(song);
    const [kl, kh] = keyboardRange(st.keyboardSize);
    const span = Math.max(b - a, 22);
    const mid = Math.round((a + b) / 2);
    let l = Math.min(a - 2, mid - Math.ceil(span / 2) - 2);
    let h = Math.max(b + 2, mid + Math.ceil(span / 2) + 2);
    l = Math.max(kl, l);
    h = Math.min(kh, h);
    return normalizeRange(l, h);
  }, [song, st.keyboardSize]);

  const fallingNotes: FallingNote[] = useMemo(() => {
    const [a, b] = engine.range;
    return engine.events
      .filter((e) => e.t >= a && e.t < b)
      .map((e) => ({
        id: `${e.elId}:${e.keyIndex}`,
        midi: e.midi,
        // a cascata mostra a nota onde ela soa (interpretação do arquivo), com o tamanho da figura escrita
        start: engine.secAt(e.st ?? e.t),
        dur: engine.secAt(e.t + e.d) - engine.secAt(e.t),
        hand: e.hand,
        finger: e.finger,
        active: engine.opts.mode === 'listen' || engine.opts.hands.includes(e.hand),
      }));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [engine, engine.opts.tempoFactor, engine.opts.hands, engine.opts.loop, engine.opts.mode]);

  const barTimes = useMemo(
    () => song.measures.map((m) => engine.secAt(m.start)),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [song, engine.opts.tempoFactor],
  );

  // marcas no teclado
  const keyMarks = new Map<number, KeyMark>();
  const expected = engine.status === 'finished' ? [] : engine.expected();
  if (readingOn) {
    // no modo Ler, quem decide quando mostrar a resposta são as dicas em etapas
    if (read) for (const [m, k] of readKeyMarks(read, st.naming)) keyMarks.set(m, k);
  } else if ((st.showKeyHints && !hideHints) || engine.stuck) {
    // depois de um erro, a tecla certa aparece (com o nome) mesmo sem as dicas ligadas
    for (const e of expected)
      keyMarks.set(e.midi, {
        hint: e.hand === 'R' ? 'var(--rh)' : 'var(--lh)',
        label: engine.stuck ? midiName(e.midi, st.naming, false, song.keySig) : e.finger ? String(e.finger) : undefined,
      });
  }
  const expSet = new Set(expected.map((e) => e.midi));
  for (const [m, src] of input.sounding) {
    const okNow = expSet.has(m) || engine.events.some((e) => e.midi === m && engine.eventState(e) === 'ok' && Math.abs(engine.tick - e.t) < 960);
    // harmônico de uma nota certa: o microfone ouve, mas ninguém tocou essa tecla
    if (!okNow && src === 'mic' && engine.opts.mode !== 'listen' && engine.isGhost(m)) continue;
    keyMarks.set(m, { fill: okNow ? '#4ade80' : engine.opts.mode === 'listen' ? '#a5b4fc' : '#f87171', label: keyMarks.get(m)?.label });
  }

  const opts = engine.opts;
  const setMode = (m: PracticeMode | 'read') => {
    setReading(m === 'read');
    engine.setOptions({ mode: m === 'read' ? 'wait' : m });
    setResult(null);
  };
  const setHands = (h: Hand[]) => {
    engine.setOptions({ hands: h });
    setResult(null);
  };

  // andamento em bpm (o fator é relativo ao andamento principal da música; mudanças de andamento acompanham)
  const bpm = Math.round(song.tempo * opts.tempoFactor);
  const setBpmTo = (target: number) => {
    const b = Math.max(BPM_MIN, Math.min(BPM_MAX, target));
    if (b === bpm) return;
    engine.setOptions({ tempoFactor: Math.round((b / song.tempo) * 10000) / 10000 });
  };
  // botões − / +: de 5 em 5 bpm
  const setBpm = (delta: number) => setBpmTo(Math.round((bpm + delta) / 5) * 5 || bpm + delta);
  const [tLo, tHi] = tempoRange(song);
  const tempoVaries = Math.round(tHi) - Math.round(tLo) >= 1;

  const playPause = async () => {
    await resumeAudio();
    if (engine.status === 'playing') engine.pause();
    else {
      setResult(null);
      engine.start();
    }
  };

  const onMeasureClick = useCallback(
    (m: number) => {
      if (selecting === null) return;
      if (selecting === 'start') setSelecting(m);
      else {
        const a = Math.min(selecting, m);
        const b = Math.max(selecting, m);
        engine.setOptions({ loop: [a, b], repeat: true });
        resetFocus();
        setSelecting(null);
      }
    },
    [selecting, engine],
  );

  const acc = engine.result().accuracy;
  const plan = stepKey ? studyPlan(song) : null;
  const planIdx = plan ? plan.steps.findIndex((s) => s.key === stepKey) : -1;
  const planStep = plan && planIdx >= 0 ? plan.steps[planIdx] : null;
  const nextStep = plan && planIdx >= 0 ? plan.steps[planIdx + 1] : null;
  const fb = engine.feedback;
  const stepNotes = engine.steps[engine.pending]?.events ?? [];
  const chordPos = read && stepNotes.length > 1 ? { n: stepNotes.length - expected.length + 1, total: stepNotes.length } : null;
  const scoreView = (
    <div className="player-score">
      <Score
        song={song}
        options={{ showNames: st.showNoteNames && !readingOn, naming: st.naming }}
        marks={engine.marks}
        cursorEls={engine.status === 'idle' && opts.mode !== 'wait' ? null : engine.cursorEls()}
        ghosts={engine.ghosts}
        loop={opts.loop}
        onMeasureClick={selecting !== null ? onMeasureClick : undefined}
      />
    </div>
  );

  return (
    <div className="player">
      <div className="player-top">
        <button className="btn ghost icon" onClick={() => (lessonReturn ? navigate(lessonReturn) : back('/musicas'))} aria-label="Voltar">
          <Icon name="back" />
        </button>
        <div className="player-title">
          {song.title}
          {planStep && <div className="tiny muted">Etapa: {planStep.title}</div>}
        </div>
        <Seg<PracticeMode | 'read'>
          value={readingOn ? 'read' : opts.mode}
          onChange={setMode}
          options={[
            { value: 'read', label: 'Ler' },
            { value: 'wait', label: 'Espera' },
            { value: 'tempo', label: 'No tempo' },
            { value: 'listen', label: 'Ouvir' },
          ]}
        />
        {!readingOn && (
          <Seg<View>
            value={view}
            onChange={setView}
            options={[
              { value: 'sheet', label: <Icon name="sheet" size={18} /> },
              { value: 'both', label: 'Ambos' },
              { value: 'fall', label: <Icon name="waterfall" size={18} /> },
            ]}
          />
        )}
        <MicButton compact />
        <button className="btn ghost icon" onClick={() => setShowOpts(true)} aria-label="Opções">
          <Icon name="sliders" />
        </button>
      </div>

      {challenge && (
        <div className="banner small challenge-banner">
          <span style={{ fontSize: 18 }}>⚔️</span>
          <div>
            Desafio de <b>{challenge.fromName}</b>: supere <b>{Math.round(challenge.score * 100)}%</b> tocando a música inteira, com todas as partes
            (no andamento que quiser).
          </div>
        </div>
      )}
      <div className="player-body">
        <div className="player-feedback" aria-live="polite">
          {fb && (
            <div key={fb.id} className={'toast ' + fb.kind}>
              {fb.text}
            </div>
          )}
        </div>
        {(readingOn || view === 'sheet' || view === 'both') && scoreView}
        {!readingOn && (view === 'fall' || view === 'both') && (
          <div className="player-fall" style={view === 'both' ? { flex: '0 0 38%' } : undefined}>
            <Waterfall
              lo={lo}
              hi={hi}
              notes={fallingNotes}
              timeRef={timeRef}
              stateRef={fallState}
              lookahead={view === 'both' ? 2.2 : 3.2}
              showNames={st.showNoteNames}
              naming={st.naming}
              barTimes={barTimes}
            />
          </div>
        )}
      </div>

      <div className="player-bottom">
        <div style={{ padding: '0 12px' }}>
          <MicHelp />
        </div>
        {opts.loop && opts.repeat && opts.mode !== 'listen' && selecting === null && (
          <div className={'focus-panel' + (focus.done ? ' done' : '')}>
            {focus.done && <Confetti pieces={24} />}
            <span className="focus-ic">{focus.done ? '✅' : '🎯'}</span>
            <div style={{ flex: 1, minWidth: 0 }}>
              <b>{focus.done ? 'Trecho firme!' : 'Prática focada'}</b>
              <div className="tiny muted">
                {focus.done
                  ? `3 rodadas seguidas com 95%+ a ${Math.round(opts.tempoFactor * 100)}% do andamento.`
                  : 'Repita até acertar 3 rodadas seguidas (95%+). Errou? Vá mais devagar.'}
              </div>
            </div>
            {!focus.done ? (
              <span className="focus-dots" aria-label={`${Math.min(focus.streak, 3)} de 3 rodadas limpas`}>
                {[0, 1, 2].map((i) => (
                  <i key={i} className={i < focus.streak ? 'on' : ''} />
                ))}
              </span>
            ) : (
              <div className="row nowrap" style={{ gap: 6 }}>
                {opts.tempoFactor < 1.5 && (
                  <button
                    className="btn sm primary"
                    onClick={() => {
                      engine.setOptions({ tempoFactor: Math.min(1.5, Math.round((opts.tempoFactor + 0.1) * 10) / 10) });
                      resetFocus();
                    }}
                  >
                    +10% andamento
                  </button>
                )}
                <button
                  className="btn sm"
                  onClick={() => {
                    engine.setOptions({ loop: null, repeat: false });
                    resetFocus();
                  }}
                >
                  Música inteira
                </button>
              </div>
            )}
          </div>
        )}
        {read && <ReadPanel reading={read} chord={chordPos} />}
        {hideHints && st.showKeyHints && !readingOn && (
          <div className="hint-off small">
            👀 Sem dicas no teclado: leia a partitura.
            <button className="btn ghost sm" onClick={() => setHideHints(false)}>
              Mostrar dicas
            </button>
          </div>
        )}
        {selecting !== null && (
          <div className="banner small" style={{ margin: '8px 12px' }}>
            <Icon name="loop" size={18} />
            <div>{selecting === 'start' ? 'Toque no compasso onde o trecho começa.' : 'Agora toque no compasso onde o trecho termina.'}</div>
            <button className="btn sm" onClick={() => setSelecting(null)}>
              Cancelar
            </button>
          </div>
        )}
        <Keyboard
          lo={lo}
          hi={hi}
          marks={keyMarks}
          labels={st.keyLabels}
          naming={st.naming}
          onDown={(m) => input.press(m, 'screen')}
          onUp={(m) => input.release(m, 'screen')}
        />
        <div className="player-controls">
          <button className="btn primary" onClick={playPause} aria-label={engine.status === 'playing' ? 'Pausar' : 'Tocar'}>
            <Icon name={engine.status === 'playing' ? 'pause' : 'play'} />
            {engine.status === 'playing' ? 'Pausar' : engine.status === 'paused' ? 'Continuar' : 'Começar'}
          </button>
          <button className="btn icon" onClick={() => engine.restart()} aria-label="Recomeçar">
            <Icon name="restart" />
          </button>
          {avail.length > 1 && (
            <Seg<string>
              value={handsKey(opts.hands)}
              onChange={(v) => setHands(v === 'RL' ? ['R', 'L'] : [v as Hand])}
              options={[
                { value: 'R', label: 'MD' },
                { value: 'L', label: 'ME' },
                { value: 'RL', label: 'Juntas' },
              ]}
            />
          )}
          {/* no "Ler" não há tempo para seguir: menos botões, mais partitura */}
          {!readingOn && (
            <div className="row nowrap" style={{ gap: 4 }}>
              <button className="btn sm icon" aria-label="5 bpm mais devagar" onClick={() => setBpm(-5)}>
                −
              </button>
              <BpmInput bpm={bpm} onSet={setBpmTo} className="chip" />
              <button className="btn sm icon" aria-label="5 bpm mais rápido" onClick={() => setBpm(5)}>
                +
              </button>
            </div>
          )}
          {opts.loop ? (
            <span className="chip accent">
              <Icon name="loop" size={14} /> Compassos {opts.loop[0] + 1}–{opts.loop[1] + 1}
              <button className="btn ghost sm icon" style={{ minHeight: 0, padding: 0, minWidth: 0 }} aria-label="Remover trecho" onClick={() => engine.setOptions({ loop: null, repeat: false })}>
                <Icon name="x" size={14} />
              </button>
            </span>
          ) : (
            <button className="btn sm" onClick={() => setSelecting('start')}>
              <Icon name="loop" /> Trecho
            </button>
          )}
          <div className="spacer" />
          {opts.mode !== 'listen' && (
            <>
              <div className="stat">
                <b>{engine.stats.steps ? Math.round(acc * 100) + '%' : '—'}</b>
                <span>precisão</span>
              </div>
              <div className="stat hide-narrow">
                <b>{engine.stats.streak}</b>
                <span>sequência</span>
              </div>
            </>
          )}
        </div>
      </div>

      <Sheet open={showOpts} onClose={() => setShowOpts(false)} title="Opções de prática">
        <div className="field">
          <div className="row" style={{ justifyContent: 'space-between', gap: 8 }}>
            <span className="label" style={{ margin: 0 }}>
              Andamento ({Math.round(opts.tempoFactor * 100)}% do original, {Math.round(song.tempo)} bpm)
            </span>
            <div className="row nowrap" style={{ gap: 6 }}>
              <BpmInput bpm={bpm} onSet={setBpmTo} className="field-like" />
              {Math.abs(opts.tempoFactor - 1) > 0.001 && (
                <button className="btn sm ghost" onClick={() => engine.setOptions({ tempoFactor: 1 })}>
                  Original
                </button>
              )}
            </div>
          </div>
          <input
            type="range"
            min={Math.max(BPM_MIN, Math.min(bpm, Math.round(song.tempo * 0.3)))}
            max={Math.min(BPM_MAX, Math.max(bpm, Math.round(song.tempo * 1.5)))}
            step={1}
            value={bpm}
            aria-label="Andamento"
            onChange={(e) => setBpmTo(Number(e.target.value))}
          />
          {tempoVaries && (
            <span className="tiny muted">
              Esta música muda de andamento ({Math.round(tLo)}–{Math.round(tHi)} bpm no original). O valor acima é o andamento principal; as mudanças
              acompanham na mesma proporção.
            </span>
          )}
        </div>
        <Toggle label="Metrônomo" hint="Nos modos 'No tempo' e 'Ouvir'" checked={opts.metronome} onChange={(v) => engine.setOptions({ metronome: v })} />
        {avail.length > 1 && (
          <Toggle
            label="Tocar a outra mão"
            hint="O app toca a parte da mão que você não está praticando (use fones para o microfone não confundir)"
            checked={opts.playOtherHand}
            onChange={(v) => engine.setOptions({ playOtherHand: v })}
          />
        )}
        <Toggle label="Repetir o trecho" hint="Recomeça automaticamente ao chegar no fim do trecho" checked={opts.repeat} onChange={(v) => engine.setOptions({ repeat: v })} />
        <Toggle
          label="Acelerar aos poucos"
          hint="Ao repetir um trecho com 90% ou mais, aumenta o andamento em 5%"
          checked={opts.autoSpeedUp}
          onChange={(v) => engine.setOptions({ autoSpeedUp: v })}
        />
        <div className="divider" />
        <Toggle label="Nomes das notas na partitura" checked={st.showNoteNames} onChange={(v) => settings.set({ showNoteNames: v })} />
        <Toggle label="Mostrar a tecla certa no teclado" checked={st.showKeyHints} onChange={(v) => settings.set({ showKeyHints: v })} />
        <div className="field">
          <span className="label">Nomes no teclado</span>
          <Seg
            value={st.keyLabels}
            onChange={(v) => settings.set({ keyLabels: v })}
            options={[
              { value: 'none', label: 'Nenhum' },
              { value: 'c', label: 'Só os Dós' },
              { value: 'all', label: 'Todos' },
            ]}
          />
        </div>
        <p className="small muted">
          Dica: sem teclado por perto? Use o teclado na tela ou as teclas <kbd>A</kbd> <kbd>S</kbd> <kbd>D</kbd> <kbd>F</kbd>… do computador (
          <kbd>Z</kbd>/<kbd>X</kbd> mudam a oitava).
        </p>
      </Sheet>

      <Sheet open={!!result} onClose={() => setResult(null)}>
        {result && (
          <ResultView
            result={result}
            song={song}
            reading={readSum}
            onRetry={() => {
              setResult(null);
              engine.restart();
            }}
            onPracticeMeasures={(ms) => {
              setResult(null);
              engine.setOptions({ loop: [ms[0], ms[ms.length - 1]], repeat: true, mode: 'wait', tempoFactor: Math.min(opts.tempoFactor, 0.7) });
              resetFocus();
            }}
            onAction={
              // numa etapa do plano ou numa lição, mudar mão, modo ou andamento contaria como outra coisa
              stepKey || lessonReturn
                ? null
                : (a) => {
                    setResult(null);
                    if (a.kind === 'hand') engine.setOptions({ hands: [a.hand] });
                    else if (a.kind === 'mode') engine.setOptions({ mode: a.mode });
                    else if (a.kind === 'tempo') engine.setOptions({ tempoFactor: a.factor });
                    engine.restart();
                  }
            }
            next={
              nextStep && (result.mode === 'listen' || result.accuracy >= (planStep?.target ?? 0.8))
                ? { label: nextStep.title, href: stepUrl(song.id, nextStep) }
                : null
            }
            planHref={stepKey ? `/musica/${encodeURIComponent(song.id)}` : null}
            lessonReturn={lessonReturn}
            challenge={challenge}
          />
        )}
      </Sheet>
    </div>
  );
}

function ResultView({
  result,
  song,
  reading,
  onRetry,
  onPracticeMeasures,
  onAction,
  next,
  planHref,
  lessonReturn,
  challenge,
}: {
  result: PassResult;
  song: Song;
  reading: ReadSummary | null;
  onRetry: () => void;
  onPracticeMeasures: (ms: number[]) => void;
  onAction: ((a: Exclude<PianoAction, { kind: 'measures' }>) => void) | null;
  next: { label: string; href: string } | null;
  planHref: string | null;
  lessonReturn: string | null;
  challenge: Challenge | null;
}) {
  const acc = useStore(account);
  const soc = useStore(social);
  const [picker, setPicker] = useState(false);
  const [sentMsg, setSentMsg] = useState<string | null>(null);
  const complete = result.full && result.hands.length === handsInSong(song).length;
  const canSocial = acc.status === 'signed-in' && result.mode !== 'listen' && complete;
  const beat = challenge && complete ? result.accuracy > challenge.score : false;
  const stars = result.mode === 'listen' ? 3 : starsFor(result.accuracy);
  const st = useStore(settings);
  const comment = pianoComment(result, { naming: st.naming, keySig: song.keySig });
  const action = comment?.action;
  const timing = result.stats.timing;
  const avgDev = timing.length ? timing.reduce((a, b) => a + b, 0) / timing.length : 0;
  const msg =
    result.mode === 'listen'
      ? 'Agora é sua vez!'
      : result.accuracy >= 0.95
        ? 'Excelente!'
        : result.accuracy >= 0.8
          ? 'Muito bem!'
          : result.accuracy >= 0.6
            ? 'Está chegando lá!'
            : 'Continue praticando — devagar se vai longe.';
  return (
    <div className="result-hero">
      <Stars n={stars} />
      <div className="big">{result.mode === 'listen' ? '♪' : Math.round(result.accuracy * 100) + '%'}</div>
      <h2>{msg}</h2>
      {result.mode !== 'listen' && (
        <p className="muted">
          {result.mode === 'wait'
            ? `${result.stats.clean} de ${result.stats.steps} acertadas de primeira · ${result.stats.wrong} notas erradas`
            : `${result.stats.hits} notas certas · ${result.stats.missed} perdidas · ${result.stats.wrong} erradas`}
          {result.mode === 'tempo' && timing.length > 3 && comment?.topic !== 'ritmo' && (
            <>
              <br />
              {Math.abs(avgDev) < 0.04
                ? 'Seu ritmo está bem no tempo.'
                : avgDev < 0
                  ? `Você tende a se adiantar (~${Math.round(-avgDev * 1000)} ms).`
                  : `Você tende a se atrasar (~${Math.round(avgDev * 1000)} ms).`}
            </>
          )}
          <br />
          Melhor sequência: {result.stats.bestStreak}
        </p>
      )}
      {comment && (
        <CoachCard comment={comment}>
          {action?.kind === 'measures' ? (
            <button className="btn sm" onClick={() => onPracticeMeasures(action.measures)}>
              {action.label}
            </button>
          ) : (
            action &&
            onAction && (
              <button className="btn sm" onClick={() => onAction(action)}>
                {action.label}
              </button>
            )
          )}
        </CoachCard>
      )}
      {reading && (
        <div className="read-result">
          <b>
            Leitura: {reading.ok} de {reading.total} {reading.total === 1 ? 'nota' : 'notas'} sem ver a resposta
          </b>
          {reading.hard ? (
            <>
              <span>
                Ainda travam na clave de {reading.hard.clef === 'treble' ? 'Sol' : 'Fá'}: {reading.hard.notes.map((m) => midiName(m, st.naming)).join(', ')}.
              </span>
              <button
                className="btn sm"
                onClick={() => navigate(drillUrl(song.id, reading.hard!.clef, reading.hard!.notes, handsKey(result.hands)))}
              >
                Treinar só essas notas
              </button>
            </>
          ) : (
            <span>Você leu tudo sozinho. Agora tente no tempo.</span>
          )}
        </div>
      )}
      {challenge && result.mode !== 'listen' && (
        <div className={'banner small' + (beat ? '' : ' warn')} style={{ textAlign: 'left', margin: '10px 0' }}>
          <span style={{ fontSize: 20 }}>{beat ? '🏆' : '⚔️'}</span>
          <div style={{ flex: 1 }}>
            {!complete
              ? `Para valer o desafio, toque a música inteira com todas as partes (sem escolher trecho nem só uma mão).`
              : beat
                ? `Você superou o desafio de ${challenge.fromName} (${Math.round(challenge.score * 100)}%)!`
                : `Faltou pouco: ${challenge.fromName} fez ${Math.round(challenge.score * 100)}%. Tente de novo!`}
          </div>
          {complete && (
            <button
              className="btn sm"
              disabled={!!sentMsg}
              onClick={() => {
                void sendChatResult(
                  challenge.from,
                  song,
                  result.accuracy,
                  beat
                    ? `Topei seu desafio em “${song.title}” e fiz ${Math.round(result.accuracy * 100)}%! 🏆`
                    : `Tentei seu desafio em “${song.title}”: fiz ${Math.round(result.accuracy * 100)}%. Vou tentar de novo! 💪`,
                ).catch(() => undefined);
                setSentMsg('Resultado enviado!');
              }}
            >
              {sentMsg ?? `Contar para ${challenge.fromName.split(' ')[0]}`}
            </button>
          )}
        </div>
      )}
      <div className="stack" style={{ marginTop: 16 }}>
        {canSocial && soc.friendIds.length > 0 && (
          <button className="btn block" onClick={() => setPicker(true)}>
            ⚔️ Desafiar um amigo a superar {Math.round(result.accuracy * 100)}%
          </button>
        )}
        {sentMsg && !challenge && <p className="small" style={{ color: 'var(--ok)', margin: 0 }}>{sentMsg}</p>}
        {next && (
          <button className="btn primary lg block" onClick={() => navigate(next.href)}>
            Próxima etapa: {next.label} <Icon name="next" />
          </button>
        )}
        {lessonReturn && (
          <button className="btn primary lg block" onClick={() => navigate(lessonReturn)}>
            Continuar a lição <Icon name="next" />
          </button>
        )}
        <button className={'btn block' + (next || lessonReturn ? '' : ' primary lg')} onClick={onRetry}>
          <Icon name="restart" /> Tocar de novo
        </button>
        {planHref && (
          <button className="btn ghost block" onClick={() => navigate(planHref)}>
            Ver plano de estudo
          </button>
        )}
      </div>
      <FriendPicker
        open={picker}
        title="Desafiar qual amigo?"
        onClose={() => setPicker(false)}
        onPick={(uid) => {
          setPicker(false);
          void sendChallenge(uid, song, result.accuracy).then(() => setSentMsg(`Desafio enviado para ${soc.friends[uid]?.name ?? 'seu amigo'}! ⚔️`));
        }}
      />
    </div>
  );
}
