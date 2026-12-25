import { useEffect, useMemo, useRef, useState } from 'react';
import { buildSession, dueItems, nextDue, nextState, reviewItems, type GItem, type GReviewState } from '../../guitar/review';
import { chordLongName, chordShape } from '../../guitar/chords';
import { getPattern } from '../../guitar/strum';
import { holdChordCheck, useChordCheck } from '../../guitar/useChordCheck';
import { quietHint, wrongHint } from '../../guitar/chordHints';
import { strumChord } from '../../guitar/play';
import { preloadGuitar } from '../../audio/guitar';
import type { MicState } from '../../audio/mic';
import { ChordDiagram } from '../../components/guitar/ChordDiagram';
import { MicLevel } from '../../components/guitar/MicLevel';
import { StrumTimer } from '../../components/guitar/StrumTimer';
import { Confetti } from '../../components/Celebration';
import { ProgressBar } from '../../components/ui';
import { Icon } from '../../components/Icon';
import { navigate } from '../../lib/router';
import { useStore } from '../../lib/store';
import { dayCount, finishGuitarReview, progress, recordGuitarReview, today, type Progress } from '../../state/progress';

/** Itens de revisão das lições já concluídas. */
export function guitarReviewItems(p: Progress): GItem[] {
  return reviewItems((id) => (p.lessons[id]?.stars ?? 0) > 0);
}

/** Quantos itens estão no ponto de revisar hoje. */
export function guitarDueCount(p: Progress): number {
  return dueItems(guitarReviewItems(p), p.greview, today()).length;
}

/** Troca média de até 3 s (5 acordes em ~12 s) já cabe numa música lenta. */
const PAIR_MAX_AVG = 3;
const PAIR_GIVE_UP = 30;
const PATTERN_MIN = 0.75;

const micBroken = (s: MicState) => s === 'denied' || s === 'unsupported' || s === 'error';

const label = (it: GItem) =>
  it.kind === 'chord'
    ? `Acorde ${it.chord}`
    : it.kind === 'pair'
      ? `Troca ${it.a} ↔ ${it.b}`
      : `Batida: ${getPattern(it.pattern!)?.name ?? it.pattern}`;

function daysFrom(day: string, due: string): number {
  const [y1, m1, d1] = day.split('-').map(Number);
  const [y2, m2, d2] = due.split('-').map(Number);
  return Math.round((new Date(y2, m2 - 1, d2).getTime() - new Date(y1, m1 - 1, d1).getTime()) / 86400000);
}

const inDays = (n: number) => (n <= 0 ? 'hoje' : n === 1 ? 'amanhã' : `em ${n} dias`);

function formatDay(d: string): string {
  const n = daysFrom(today(), d);
  if (n <= 1) return inDays(n);
  const [y, m, dd] = d.split('-').map(Number);
  return new Date(y, m - 1, dd).toLocaleDateString('pt-BR', { weekday: 'long', day: 'numeric', month: 'long' });
}

/**
 * Revisão espaçada do violão: acordes de memória (conferidos pelo microfone), trocas
 * cronometradas e batidas no tempo, misturados e no ponto de revisar.
 */
export default function GuitarReview() {
  const p = useStore(progress);
  const [phase, setPhase] = useState<'intro' | 'run' | 'done'>('intro');
  const [session, setSession] = useState<GItem[]>([]);
  const [early, setEarly] = useState(false);
  const [idx, setIdx] = useState(0);
  const [results, setResults] = useState<{ item: GItem; correct: boolean; next: GReviewState }[]>([]);
  const [answer, setAnswer] = useState<boolean | null>(null);
  const items = useMemo(() => guitarReviewItems(p), [p.lessons]); // eslint-disable-line react-hooks/exhaustive-deps
  const due = useMemo(() => dueItems(items, p.greview, today()), [items, p.greview]);
  const doneToday = dayCount(p, 'greviews');

  useEffect(() => {
    void preloadGuitar();
  }, []);

  const start = (extra: boolean) => {
    const d = today();
    const st = progress.get().greview ?? {};
    // revisão extra (nada vencido): os itens revisados há mais tempo
    const pool = extra ? [...items].sort((x, y) => (st[x.key]?.last ?? 0) - (st[y.key]?.last ?? 0)) : dueItems(items, st, d);
    setSession(buildSession(pool, 6));
    setEarly(extra);
    setIdx(0);
    setResults([]);
    setAnswer(null);
    setPhase('run');
  };

  const answerItem = (correct: boolean) => {
    if (answer !== null) return;
    const it = session[idx];
    const d = today();
    const prev = progress.get().greview?.[it.key];
    // antes da hora, um acerto não adianta a caixa (só um erro a reinicia)
    const next = early && prev && correct ? { ...prev, n: prev.n + 1, last: Date.now() } : nextState(prev, correct, d);
    recordGuitarReview(it.key, next);
    setResults((r) => [...r, { item: it, correct, next }]);
    setAnswer(correct);
  };

  const goNext = () => {
    if (idx + 1 >= session.length) {
      finishGuitarReview(results.filter((r) => r.correct).length);
      setPhase('done');
    } else {
      setIdx(idx + 1);
      setAnswer(null);
    }
  };

  if (phase === 'done') {
    const ok = results.filter((r) => r.correct).length;
    return (
      <div className="lesson-shell">
        {ok === results.length && <Confetti />}
        <div className="result-hero">
          <div className="big">
            {ok}/{results.length}
          </div>
          <h2>Revisão feita!</h2>
          <p className="muted" style={{ maxWidth: 440, margin: '0 auto' }}>
            O que você acertou volta daqui a mais dias; o que errou volta amanhã. Lembrar o acorde sem olhar, em dias diferentes, é o que leva o
            desenho para a memória dos dedos.
          </p>
          <ul className="greview-list">
            {results.map((r) => (
              <li key={r.item.key}>
                <span className={r.correct ? 'ok-text' : 'bad-text'}>{r.correct ? '✓' : '✗'}</span> {label(r.item)}
                <span className="tiny muted"> · volta {inDays(daysFrom(today(), r.next.due))}</span>
              </li>
            ))}
          </ul>
          <div className="stack" style={{ maxWidth: 360, margin: '20px auto 0' }}>
            <button className="btn primary lg block" onClick={() => navigate('/')}>
              Voltar ao início <Icon name="next" />
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (phase === 'run') {
    const it = session[idx];
    return (
      <div className="lesson-shell">
        <div className="lesson-top">
          <button className="btn ghost icon" onClick={() => navigate('/treino')} aria-label="Sair">
            <Icon name="x" />
          </button>
          <ProgressBar value={(idx + (answer !== null ? 1 : 0)) / session.length} />
          <span className="tiny muted">
            {idx + 1}/{session.length}
          </span>
        </div>
        <div className="lesson-body">
          {it.kind === 'chord' && <ChordRecall key={it.key} chord={it.chord!} answered={answer !== null} onAnswer={answerItem} />}
          {it.kind === 'pair' && <PairRecall key={it.key} a={it.a!} b={it.b!} answered={answer !== null} onAnswer={answerItem} />}
          {it.kind === 'pattern' && (
            <PatternRecall
              key={it.key}
              pattern={it.pattern!}
              bpm={p.strums?.[it.pattern!]?.bpm || 70}
              answered={answer !== null}
              onAnswer={answerItem}
            />
          )}
        </div>
        {answer !== null && (
          <div className={'greview-foot ' + (answer ? 'ok' : 'bad')} aria-live="polite">
            <b>{answer ? 'Acertou! ✓' : 'Volta amanhã para mais uma rodada.'}</b>
            <button className="btn primary lg" onClick={goNext}>
              {idx + 1 >= session.length ? 'Ver resultado' : 'Próximo'} <Icon name="next" />
            </button>
          </div>
        )}
      </div>
    );
  }

  const nd = nextDue(items, p.greview);
  return (
    <div className="lesson-shell">
      <div className="lesson-top">
        <button className="btn ghost icon" onClick={() => navigate('/treino')} aria-label="Voltar">
          <Icon name="back" />
        </button>
      </div>
      <div className="review-intro">
        <div className="review-ic">🔁</div>
        <h1>Revisão do violão</h1>
        {items.length === 0 ? (
          <>
            <p className="muted">
              Aqui voltam, no dia certo, os acordes, as trocas e as batidas que você já aprendeu. Conclua as primeiras lições da trilha (a partir da
              unidade 2) para ter o que revisar.
            </p>
            <button className="btn primary lg" onClick={() => navigate('/trilha')}>
              <Icon name="play" /> Ir para a trilha
            </button>
          </>
        ) : (
          <>
            <p className="muted">
              {due.length > 0
                ? `${due.length} ${due.length === 1 ? 'item está' : 'itens estão'} no ponto de revisar. Uma rodada tem até 6, misturados: cerca de 4 minutos.`
                : `Tudo em dia! A próxima revisão é ${nd ? formatDay(nd) : 'hoje'}.`}
            </p>
            {due.length > 0 && (
              <div className="greview-chips">
                {buildSession(due, 6).map((it) => (
                  <span key={it.key} className="chip">
                    {label(it)}
                  </span>
                ))}
              </div>
            )}
            <ul className="small muted review-why">
              <li>
                <b>Montar o acorde sem olhar</b> (prática de recuperação) fixa mais do que olhar o desenho de novo.
              </li>
              <li>
                <b>Espaçar</b>: cada acerto empurra a próxima revisão (1, 2, 4, 8, 16 dias); um erro traz o item de volta amanhã.
              </li>
              <li>
                <b>Misturar</b> acordes, trocas e batidas parece mais difícil, mas rende mais no longo prazo.
              </li>
            </ul>
            {doneToday > 0 && (
              <p className="small" style={{ color: 'var(--ok)' }}>
                ✓ Você já revisou hoje.
              </p>
            )}
            {due.length > 0 ? (
              <button className="btn primary lg" onClick={() => start(false)}>
                <Icon name="play" /> Começar revisão
              </button>
            ) : (
              <button className="btn lg" onClick={() => start(true)}>
                <Icon name="restart" /> Revisar mesmo assim
              </button>
            )}
          </>
        )}
      </div>
    </div>
  );
}

interface ItemProps {
  answered: boolean;
  onAnswer: (correct: boolean) => void;
}

function SelfCheck({ onAnswer, yes, no }: { onAnswer: (c: boolean) => void; yes: string; no: string }) {
  return (
    <div className="row" style={{ justifyContent: 'center', flexWrap: 'wrap' }}>
      <button className="btn" onClick={() => onAnswer(true)}>
        {yes}
      </button>
      <button className="btn ghost" onClick={() => onAnswer(false)}>
        {no}
      </button>
    </div>
  );
}

function micLine(state: MicState, idle: string) {
  if (micBroken(state)) return 'Sem microfone: confira você mesmo e responda nos botões abaixo.';
  return state === 'on' ? idle : 'Ligando o microfone…';
}

/** Acorde de memória: só o nome; o microfone confere. Olhar o desenho conta como erro. */
function ChordRecall({ chord, answered, onAnswer }: ItemProps & { chord: string }) {
  const shape = chordShape(chord)!;
  const [peek, setPeek] = useState(false);
  const [tries, setTries] = useState(0);
  const [msg, setMsg] = useState<{ text: string; tone: 'ok' | 'bad' } | null>(null);
  const { state, level, listening } = useChordCheck(!answered, chord, {
    onCheck: (c) => {
      const n = tries + 1;
      setTries(n);
      if (c.ok && !c.quiet.length) {
        setMsg({ text: `Soou como ${chord}! ✓`, tone: 'ok' });
        onAnswer(!peek);
        return;
      }
      setMsg({ text: c.ok ? (quietHint(chord, c.quiet) ?? '') : wrongHint(c), tone: 'bad' });
      if (n >= 3 && !peek) setPeek(true);
    },
  });
  // três tentativas sem acertar mostram o desenho (e contam como erro)
  useEffect(() => {
    if (peek && tries >= 3 && !answered) onAnswer(false);
  }, [peek, tries, answered, onAnswer]);
  return (
    <div className="stack" style={{ alignItems: 'center', textAlign: 'center' }}>
      <span className="small muted">Monte de memória e toque uma batida</span>
      <div className="greview-name">{chord}</div>
      <span className="small muted">{chordLongName(chord)}</span>
      {peek || answered ? (
        <ChordDiagram chord={chord} size={140} title={false} onClick={() => void (holdChordCheck(), strumChord(chord))} />
      ) : (
        <button className="btn ghost sm" onClick={() => setPeek(true)}>
          Ver o desenho (conta como erro)
        </button>
      )}
      {!answered && <MicLevel level={level} on={state === 'on'} listening={listening} />}
      {(!answered || msg) && (
        <div className={'feedback-line ' + (msg?.tone ?? '')} aria-live="polite">
          {msg?.text ?? micLine(state, 'Ouvindo…')}
        </div>
      )}
      {!answered && (micBroken(state) || peek || tries >= 2) && (
        <SelfCheck onAnswer={(c) => onAnswer(c && !peek)} yes="Montei certo" no="Não lembrei" />
      )}
      {answered && shape.fingers.some((f) => f !== null) && <span className="tiny muted">Toque no desenho para ouvir.</span>}
    </div>
  );
}

/** Troca cronometrada: A → B → A → B → A, cada acorde com uma batida. */
function PairRecall({ a, b, answered, onAnswer }: ItemProps & { a: string; b: string }) {
  const seq = [a, b, a, b, a];
  const [step, setStep] = useState(0);
  const [peek, setPeek] = useState(false);
  const [wrong, setWrong] = useState<string | null>(null);
  const [elapsed, setElapsed] = useState(0);
  const times = useRef<number[]>([]);
  const target = seq[Math.min(step, seq.length - 1)];
  const advance = () => {
    times.current.push(performance.now());
    const n = step + 1;
    setStep(n);
    setWrong(null);
    if (n >= seq.length) {
      const avg = (times.current[seq.length - 1] - times.current[0]) / 1000 / (seq.length - 1);
      onAnswer(avg <= PAIR_MAX_AVG && !peek);
    }
  };
  // relógio a partir do primeiro acorde; desiste depois de 30 s
  useEffect(() => {
    if (step === 0 || answered) return;
    const id = window.setInterval(() => {
      const s = (performance.now() - times.current[0]) / 1000;
      setElapsed(s);
      if (s > PAIR_GIVE_UP) onAnswer(false);
    }, 200);
    return () => window.clearInterval(id);
  }, [step, answered, onAnswer]);
  const { state, level, listening } = useChordCheck(!answered && step < seq.length, target, {
    continuous: true,
    onCheck: (c) => {
      if (c.ok) advance();
      else if (c.confident && c.heard === (target === a ? b : a)) setWrong(`Ainda ${c.heard}: troque para ${target}.`);
      else setWrong(`Não soou como ${target}.`);
    },
  });
  const avg = step >= seq.length ? (times.current[seq.length - 1] - times.current[0]) / 1000 / (seq.length - 1) : null;
  return (
    <div className="stack" style={{ alignItems: 'center', textAlign: 'center' }}>
      <span className="small muted">Troque sem parar, uma batida em cada acorde</span>
      <div className="greview-seq" aria-label={seq.join(', ')}>
        {seq.map((c, i) => (
          <span key={i} className={i < step ? 'done' : i === step && !answered ? 'now' : ''}>
            {c}
          </span>
        ))}
      </div>
      {peek || answered ? (
        <div className="changes-pair">
          <ChordDiagram chord={a} size={104} onClick={() => void (holdChordCheck(), strumChord(a))} />
          <span className="changes-arrow">⇄</span>
          <ChordDiagram chord={b} size={104} onClick={() => void (holdChordCheck(), strumChord(b))} />
        </div>
      ) : (
        <button className="btn ghost sm" onClick={() => setPeek(true)}>
          Ver os desenhos (conta como erro)
        </button>
      )}
      {avg !== null ? (
        <b>
          {avg.toFixed(1).replace('.', ',')} s por troca{avg <= PAIR_MAX_AVG ? '' : ' — passe um minuto de trocas neste par'}
        </b>
      ) : (
        !answered && (
          <>
            <span className="tiny muted">{step === 0 ? 'O relógio começa no primeiro acorde.' : `${elapsed.toFixed(0)} s`}</span>
            <MicLevel level={level} on={state === 'on'} listening={listening} />
            <div className={'feedback-line ' + (wrong ? 'bad' : '')} aria-live="polite">
              {wrong ?? micLine(state, `Agora: ${target}`)}
            </div>
            {micBroken(state) ? (
              <SelfCheck onAnswer={(c) => onAnswer(c && !peek)} yes="Troquei sem travar" no="Travei" />
            ) : (
              <button className="btn sm ghost" onClick={advance}>
                +1 (se o app não ouvir)
              </button>
            )}
          </>
        )
      )}
    </div>
  );
}

/** Batida de memória: o nome do padrão e o clique; o microfone confere o tempo. */
function PatternRecall({ pattern, bpm, answered, onAnswer }: ItemProps & { pattern: string; bpm: number }) {
  const p = getPattern(pattern)!;
  const [score, setScore] = useState<number | null>(null);
  return (
    <div className="stack">
      <div style={{ textAlign: 'center' }}>
        <span className="small muted">Toque a batida no tempo, com qualquer acorde</span>
        <div className="greview-name" style={{ fontSize: 28 }}>
          {p.name}
        </div>
        <span className="small muted">{bpm} bpm · 2 compassos</span>
      </div>
      <StrumTimer
        pattern={p}
        bpm={bpm}
        bars={2}
        onResult={(s) => {
          setScore(s.score);
          if (!answered) onAnswer(s.score >= PATTERN_MIN);
        }}
      />
      {!answered && score === null && (
        <>
          <p className="tiny muted" style={{ textAlign: 'center', margin: 0 }}>
            Sem microfone? Toque junto com o clique e avalie você mesmo:
          </p>
          <SelfCheck onAnswer={onAnswer} yes="Saiu no tempo" no="Me perdi" />
        </>
      )}
    </div>
  );
}
