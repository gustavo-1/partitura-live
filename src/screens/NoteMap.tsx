import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { GuideStaff, CLEF_SPACES, type GNote } from '../components/GuideStaff';
import { Keyboard, type KeyMark } from '../components/Keyboard';
import { keyboardLayout } from '../components/keyboardLayout';
import { Icon } from '../components/Icon';
import { MicButton, MicHelp, Seg } from '../components/ui';
import { input } from '../audio/input';
import { playNote, preloadPiano } from '../audio/piano';
import { resumeAudio } from '../audio/context';
import { back, navigate } from '../lib/router';
import { useStore } from '../lib/store';
import { usePracticeTime } from '../lib/usePracticeTime';
import { settings } from '../state/settings';
import { addXp, completeGuideStage, progress, recordNoteRead } from '../state/progress';
import { isBlackKey, midiName, pitchClass } from '../music/theory';
import {
  diatonic,
  explain,
  landmarkAt,
  landmarkName,
  landmarksOf,
  LANDMARKS,
  MASTERY,
  mastered,
  stagePool,
  stageRange,
  staffPlace,
  STAGES,
  type Attempt,
  type GuideClef,
} from '../music/landmarks';

function useWidth<T extends HTMLElement>(): [React.RefObject<T | null>, number] {
  const ref = useRef<T>(null);
  const [w, setW] = useState(360);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setW(el.clientWidth || 360));
    ro.observe(el);
    setW(el.clientWidth || 360);
    return () => ro.disconnect();
  }, []);
  return [ref, w];
}

const sound = (m: number) => {
  void resumeAudio();
  playNote(m, undefined, 1.2, 0.75);
};

export default function NoteMap({ query }: { query?: URLSearchParams }) {
  usePracticeTime();
  const p = useStore(progress);
  const [tab, setTab] = useState<'mapa' | 'treino'>(
    (query?.get('aba') as 'mapa' | 'treino') || (p.guide?.treble || p.guide?.bass ? 'treino' : 'mapa'),
  );
  useEffect(() => {
    void preloadPiano(36, 86);
  }, []);
  return (
    <div>
      <div className="page-header">
        <button className="btn ghost icon" onClick={() => back('/treino')} aria-label="Voltar">
          <Icon name="back" />
        </button>
        <h1 style={{ flex: 1 }}>Notas-guia</h1>
        {tab === 'treino' && <MicButton compact />}
      </div>
      <p className="muted" style={{ marginTop: 0 }}>
        Para ler sem decorar nota por nota: grave poucas notas que têm uma “marca” na pauta e ache as outras contando degraus a partir delas.
      </p>
      <div style={{ margin: '10px 0 14px' }}>
        <Seg<'mapa' | 'treino'>
          value={tab}
          onChange={setTab}
          options={[
            { value: 'mapa', label: '🗺️ Mapa' },
            { value: 'treino', label: '🎯 Treino' },
          ]}
        />
      </div>
      {tab === 'mapa' ? <MapView onTrain={() => setTab('treino')} /> : <Trainer />}
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Mapa: a pauta de 11 linhas alinhada às teclas brancas              */
/* ------------------------------------------------------------------ */

const MAP_LO = 41; // Fá2
const MAP_HI = 79; // Sol5

function MapView({ onTrain }: { onTrain: () => void }) {
  const st = useStore(settings);
  const [wrapRef, width] = useWidth<HTMLDivElement>();
  const [sel, setSel] = useState<number | null>(null);
  const [names, setNames] = useState<'guias' | 'todas' | 'nenhum'>('guias');
  const S = 10;
  const clefW = S * CLEF_SPACES + S;
  const whites = useMemo(() => Array.from({ length: MAP_HI - MAP_LO + 1 }, (_, i) => MAP_LO + i).filter((m) => !isBlackKey(m)), []);
  const keysW = Math.max(width - clefW, whites.length * 22);
  const centers = useMemo(() => {
    const out = new Map<number, number>();
    for (const k of keyboardLayout(MAP_LO, MAP_HI, keysW)) if (!k.black) out.set(k.midi, clefW + k.x + k.w / 2);
    return out;
  }, [keysW, clefW]);

  const choose = (m: number) => {
    setSel(m);
    sound(m);
  };
  const notes: GNote[] = whites.map((m) => {
    const lm = landmarkAt(m);
    return {
      midi: m,
      x: centers.get(m) ?? 0,
      tone: m === sel ? 'ok' : lm ? 'guide' : 'ink',
      label: names === 'todas' || (names === 'guias' && lm) || m === sel ? midiName(m, st.naming) : undefined,
    };
  });
  const marks = new Map<number, KeyMark>();
  for (const l of LANDMARKS) marks.set(l.midi, { hint: 'var(--accent)' });
  if (sel !== null) marks.set(sel, { fill: '#4ade80', label: midiName(sel, st.naming) });

  const info = sel === null ? null : describe(sel, st.naming);
  return (
    <div className="stack">
      <div className="card flat guide-steps">
        <b>Como ler qualquer nota em 3 passos</b>
        <ol className="small">
          <li>
            <b>A pauta é uma escada de teclas brancas.</b> De uma linha para o espaço logo acima é a tecla branca seguinte; de uma linha para a
            próxima linha, pula uma tecla.
          </li>
          <li>
            <b>Grave só as notas-guia</b> (em <span style={{ color: 'var(--accent)', fontWeight: 700 }}>roxo</span>): cada uma tem uma marca na pauta.
            Toque nelas para ver por quê.
          </li>
          <li>
            <b>Para as outras, parta da nota-guia mais perto e conte os degraus</b> — subindo na pauta, vá para a direita no teclado.
          </li>
        </ol>
      </div>

      <div className="row between" style={{ gap: 8 }}>
        <span className="small muted">Toque numa nota da pauta ou numa tecla.</span>
        <Seg<'guias' | 'todas' | 'nenhum'>
          value={names}
          onChange={setNames}
          options={[
            { value: 'guias', label: 'Nomes: guias' },
            { value: 'todas', label: 'Todas' },
            { value: 'nenhum', label: 'Nenhum' },
          ]}
        />
      </div>

      <div ref={wrapRef} className="guide-map-wrap">
        <div style={{ width: clefW + keysW }}>
          <GuideStaff
            clef="grand"
            width={clefW + keysW}
            space={S}
            notes={notes}
            middleLine
            pick={{ range: [diatonic(MAP_LO), diatonic(MAP_HI)], x: -100, onPick: choose }}
          />
          <div style={{ marginLeft: clefW, width: keysW }}>
            <Keyboard
              lo={MAP_LO}
              hi={MAP_HI}
              marks={marks}
              labels="none"
              naming={st.naming}
              height={92}
              onDown={(m) => {
                setSel(m);
                input.press(m);
              }}
              onUp={(m) => input.release(m)}
            />
          </div>
        </div>
      </div>

      {info ? (
        <div className="card guide-info" aria-live="polite">
          <div className="row" style={{ gap: 10, alignItems: 'baseline' }}>
            <b className="guide-big">{info.title}</b>
            <span className="small muted">{info.place}</span>
          </div>
          <p className="small" style={{ margin: '6px 0 0' }}>
            {info.text}
          </p>
        </div>
      ) : (
        <div className="card flat small muted">Dica: comece pelos três Dós (grave, central e agudo) — eles ficam à mesma distância um do outro.</div>
      )}

      <div className="card flat">
        <b>O mapa é um espelho em volta do Dó central</b>
        <ul className="small" style={{ margin: '6px 0 0', paddingLeft: 18 }}>
          <li>
            O <b>Sol da clave de Sol</b> e o <b>Fá da clave de Fá</b> ficam a 4 degraus do Dó central, um para cima e outro para baixo.
          </li>
          <li>
            Os <b>Dós</b>: o grave no 2º espaço da clave de Fá, o central entre as pautas, o agudo no 3º espaço da clave de Sol — um a cada 7 teclas
            brancas.
          </li>
          <li>
            As <b>linhas de fora</b>: Fá em cima (5ª linha da clave de Sol) e Sol embaixo (1ª linha da clave de Fá).
          </li>
          <li>Mão esquerda: não tente “converter” da clave de Sol — a mesma linha é outra nota. Use as notas-guia da própria clave de Fá.</li>
        </ul>
      </div>
      <button className="btn primary lg" onClick={onTrain}>
        <Icon name="target" /> Treinar as notas-guia
      </button>
    </div>
  );
}

function describe(m: number, naming: 'solfege' | 'letters') {
  const lm = landmarkAt(m);
  const clef: GuideClef = m >= 60 ? 'treble' : 'bass';
  const place = m === 60 ? 'linha suplementar entre as duas pautas' : `${staffPlace(m, clef)} da clave de ${clef === 'treble' ? 'Sol' : 'Fá'}`;
  if (lm) return { title: landmarkName(lm, naming), place, text: `${lm.tip}` };
  return { title: midiName(m, naming), place, text: explain(m, clef, naming).text };
}

/* ------------------------------------------------------------------ */
/* Treino guiado em etapas                                            */
/* ------------------------------------------------------------------ */

interface Question {
  kind: 'read' | 'place';
  midi: number;
  id: number;
}

const KB: Record<GuideClef, [number, number]> = { treble: [55, 84], bass: [36, 65] };
const fmtS = (ms: number) => `${(ms / 1000).toLocaleString('pt-BR', { maximumFractionDigits: 1 })} s`;

function Trainer() {
  const p = useStore(progress);
  const st = useStore(settings);
  const [clef, setClef] = useState<GuideClef>('treble');
  const done = p.guide?.[clef] ?? 0; // etapas dominadas
  const [stage, setStage] = useState(() => Math.min(done, STAGES.length - 1));
  const [attempts, setAttempts] = useState<Attempt[]>([]);
  const [streak, setStreak] = useState(0);
  const [q, setQ] = useState<Question | null>(null);
  const [answer, setAnswer] = useState<null | { ok: boolean; picked?: number; text?: string }>(null);
  const [celebrate, setCelebrate] = useState<number | null>(null);
  const [crutch, setCrutch] = useState(false);
  const started = useRef(performance.now());
  const [wrapRef, width] = useWidth<HTMLDivElement>();
  const qid = useRef(0);

  const pool = useMemo(() => stagePool(clef, stage), [clef, stage]);
  const prevPool = useMemo(() => new Set(stage > 0 ? stagePool(clef, stage - 1) : []), [clef, stage]);

  const nextQuestion = useCallback(
    (prev?: number) => {
      // mais peso para as notas novas da etapa e para as que você erra ou demora
      const weights = pool.map((m) => {
        if (m === prev) return 0;
        const s = p.noteStats[`${clef}:${m}`];
        const rate = s ? s.correct / Math.max(1, s.seen) : 0.5;
        const slow = s && s.ms > 3000 ? 0.5 : 0;
        return (1 + 2 * (1 - rate) + slow) * (prevPool.has(m) ? 1 : 1.6);
      });
      const total = weights.reduce((a, b) => a + b, 0);
      let r = Math.random() * total;
      let i = 0;
      for (; i < pool.length - 1; i++) {
        r -= weights[i];
        if (r <= 0) break;
      }
      const midi = pool[i];
      const kind: Question['kind'] = stage >= 1 && Math.random() < 0.25 ? 'place' : 'read';
      setQ({ kind, midi, id: ++qid.current });
      setAnswer(null);
      started.current = performance.now();
      if (kind === 'place') setTimeout(() => sound(midi), 150);
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [pool, prevPool, clef, stage],
  );

  // trocou de clave ou de etapa: recomeça a contagem de domínio
  useEffect(() => {
    setAttempts([]);
    setStreak(0);
    setCelebrate(null);
    nextQuestion();
  }, [clef, stage, nextQuestion]);
  useEffect(() => {
    setStage(Math.min(p.guide?.[clef] ?? 0, STAGES.length - 1));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [clef]);

  const register = (ok: boolean) => {
    if (!q) return;
    const ms = performance.now() - started.current;
    if (q.kind === 'read') recordNoteRead(`${clef}:${q.midi}`, ok, ms);
    const next = [...attempts, { ok, ms }];
    setAttempts(next);
    setStreak((s) => (ok ? s + 1 : 0));
    if (ok && stage >= done && mastered(next)) {
      completeGuideStage(clef, stage);
      addXp(15);
      setCelebrate(stage);
    }
  };

  // resposta tocando (teclado na tela, teclado do computador, MIDI ou microfone)
  const live = useRef({ q, answer, register, nextQuestion });
  live.current = { q, answer, register, nextQuestion };
  useEffect(
    () =>
      input.on((e) => {
        const { q: cq, answer: ca } = live.current;
        if (e.type !== 'on' || !cq || cq.kind !== 'read') return;
        if (ca && !ca.ok) {
          // depois de errar: tocar a certa para seguir (fixa a resposta certa)
          if (e.midi === cq.midi) setTimeout(() => live.current.nextQuestion(cq.midi), 450);
          return;
        }
        if (ca) return;
        if (e.midi === cq.midi) {
          live.current.register(true);
          setAnswer({ ok: true });
          setTimeout(() => live.current.nextQuestion(cq.midi), 650);
        } else {
          live.current.register(false);
          const octave = pitchClass(e.midi) === pitchClass(cq.midi);
          setAnswer({
            ok: false,
            picked: e.midi,
            text: octave
              ? `Nome certo, mas outra altura: você tocou um ${midiName(e.midi, st.naming)} ${e.midi > cq.midi ? 'mais agudo' : 'mais grave'}.`
              : `Você tocou ${midiName(e.midi, st.naming)}.`,
          });
        }
      }),
    [st.naming],
  );

  const pickOnStaff = (m: number) => {
    if (!q || q.kind !== 'place' || answer) return;
    const ok = m === q.midi;
    register(ok);
    sound(m);
    setAnswer({ ok, picked: m });
    if (ok) setTimeout(() => nextQuestion(q.midi), 750);
  };

  if (!q) return null;
  const S = 13;
  const clefW = S * CLEF_SPACES + S * 0.6;
  const targetX = clefW + (width - clefW) * 0.68;
  const range = stageRange(clef, stage);
  // apoio que some sozinho: as notas-guia aparecem até você acertar 5 seguidas (ou quando pedir)
  const showGuides = crutch || (stage >= 1 && streak < 5);
  const exp = explain(q.midi, clef, st.naming);
  const wrong = !!answer && !answer.ok;

  // pauta
  const notes: GNote[] = [];
  if (showGuides || wrong)
    landmarksOf(clef).forEach((l) =>
      notes.push({
        midi: l.midi,
        x: clefW + S * 1.3,
        tone: wrong && l.midi === exp.landmark.midi ? 'guide' : 'ghost',
        label: midiName(l.midi, st.naming),
        labelPos: 'right',
      }),
    );
  let steps: { midi: number; x: number; n: number }[] | undefined;
  if (q.kind === 'read') notes.push({ midi: q.midi, x: targetX, tone: answer ? 'ok' : 'ink' });
  else if (answer) {
    if (!answer.ok && answer.picked !== undefined) notes.push({ midi: answer.picked, x: targetX - S * 2.2, tone: 'bad' });
    notes.push({ midi: q.midi, x: targetX, tone: 'ok' });
  }
  if (wrong && exp.path.length > 1) {
    // escadinha: da nota-guia (à esquerda) até a nota, um degrau por vez
    const x1 = clefW + S * 5.5;
    const x2 = targetX - S * 1.6;
    steps = exp.path.slice(1, -1).map((m, i, arr) => ({ midi: m, x: x1 + ((x2 - x1) * (i + 1)) / (arr.length + 1), n: i + 1 }));
    notes.push({ midi: exp.landmark.midi, x: x1, tone: 'guide' });
  }

  // teclado
  const marks = new Map<number, KeyMark>();
  if (q.kind === 'place' && !answer) marks.set(q.midi, { hint: 'var(--lh)', label: '?' });
  if (wrong) {
    marks.set(exp.landmark.midi, { hint: 'var(--accent)', label: midiName(exp.landmark.midi, st.naming) });
    exp.path.slice(1, -1).forEach((m, i) => marks.set(m, { hint: 'var(--accent)', label: String(i + 1) }));
    if (answer?.picked !== undefined && q.kind === 'read') marks.set(answer.picked, { fill: '#f87171' });
    marks.set(q.midi, { hint: '#22c55e', label: midiName(q.midi, st.naming) });
  }
  if (answer?.ok) marks.set(q.midi, { fill: '#4ade80', label: midiName(q.midi, st.naming) });

  const last = attempts.slice(-MASTERY.window);
  const okCount = last.filter((a) => a.ok).length;
  const avgMs = last.length ? last.reduce((a, b) => a + b.ms, 0) / last.length : 0;

  return (
    <div className="stack">
      <div className="row between" style={{ gap: 8 }}>
        <Seg<GuideClef>
          value={clef}
          onChange={setClef}
          options={[
            { value: 'treble', label: 'Clave de Sol (MD)' },
            { value: 'bass', label: 'Clave de Fá (ME)' },
          ]}
        />
      </div>
      <div className="chip-choices guide-stages" role="radiogroup" aria-label="Etapa">
        {STAGES.map((s, i) => {
          const locked = i > done;
          return (
            <button
              key={s.id}
              role="radio"
              aria-checked={stage === i}
              disabled={locked}
              className={'chip-btn' + (stage === i ? ' on' : '') + (i < done ? ' done' : '')}
              onClick={() => setStage(i)}
              title={locked ? 'Domine a etapa anterior para liberar' : s.desc}
            >
              {i < done ? '✓ ' : locked ? '🔒 ' : ''}
              {i + 1}. {s.title}
            </button>
          );
        })}
      </div>

      <div className="card guide-card" ref={wrapRef} data-kind={q.kind} data-midi={q.midi}>
        <div className="row between small muted" style={{ gap: 8, alignItems: 'center' }}>
          <span style={{ flex: 1, minWidth: 0 }}>{STAGES[stage].desc}</span>
          <button className={'chip-btn' + (crutch ? ' on' : '')} aria-pressed={crutch} onClick={() => setCrutch((c) => !c)}>
            👁 Notas-guia
          </button>
        </div>
        {celebrate !== null && (
          <div className="banner ok small" style={{ margin: '8px 0' }}>
            <span style={{ fontSize: 20 }}>🎉</span>
            <div style={{ flex: 1 }}>
              <b>Etapa “{STAGES[celebrate].title}” dominada!</b>{' '}
              {celebrate + 1 < STAGES.length ? `Próxima: ${STAGES[celebrate + 1].title}.` : 'Você completou o mapa desta clave.'}
            </div>
            {celebrate + 1 < STAGES.length && (
              <button className="btn sm primary" onClick={() => setStage(celebrate + 1)}>
                Ir
              </button>
            )}
          </div>
        )}
        <GuideStaff
          clef={clef}
          width={width}
          space={S}
          notes={notes}
          steps={steps}
          range={[range[0] - 1, range[1] + 1]}
          pick={q.kind === 'place' && !answer ? { range, x: targetX, onPick: pickOnStaff } : undefined}
        />
        <div className={'feedback-line ' + (answer ? (answer.ok ? 'ok' : 'bad') : '')} aria-live="polite">
          {!answer
            ? q.kind === 'read'
              ? 'Toque esta nota no teclado (ou no seu piano).'
              : 'Onde fica a tecla marcada? Toque na linha ou no espaço certo da pauta.'
            : answer.ok
              ? `Certo! ${midiName(q.midi, st.naming)} — ${staffPlace(q.midi, clef)}.`
              : `Era ${midiName(q.midi, st.naming)} (${staffPlace(q.midi, clef)}).`}
        </div>
        {wrong && (
          <div className="guide-explain small">
            {answer?.text && <p style={{ margin: '0 0 4px' }}>{answer.text}</p>}
            <p style={{ margin: 0 }}>{exp.text}</p>
            <div className="row" style={{ marginTop: 8, gap: 8 }}>
              {q.kind === 'read' ? (
                <span className="muted">Toque a nota certa (verde) para continuar.</span>
              ) : (
                <button className="btn sm primary" onClick={() => nextQuestion(q.midi)}>
                  Continuar
                </button>
              )}
              {q.kind === 'read' && (
                <button className="btn sm ghost" onClick={() => nextQuestion(q.midi)}>
                  Pular
                </button>
              )}
            </div>
          </div>
        )}
        <Keyboard
          lo={KB[clef][0]}
          hi={KB[clef][1]}
          marks={marks}
          labels="none"
          naming={st.naming}
          onDown={(m) => (q.kind === 'place' ? sound(m) : input.press(m))}
          onUp={(m) => q.kind === 'read' && input.release(m)}
        />
        <div className="guide-meter" aria-label={`${okCount} certas nas últimas ${last.length}`}>
          <span className="dots">
            {Array.from({ length: MASTERY.window }, (_, i) => (
              <i key={i} className={i < last.length ? (last[i].ok ? 'on' : 'miss') : ''} />
            ))}
          </span>
          <span className="tiny muted">
            {stage < done || celebrate !== null
              ? 'Etapa dominada — continue praticando ou avance.'
              : `Meta: ${MASTERY.minCorrect} de ${MASTERY.window} certas, até ~${fmtS(MASTERY.maxMedianMs)} cada${last.length ? ` · média ${fmtS(avgMs)}` : ''}`}
          </span>
        </div>
      </div>
      <MicHelp />
      <p className="tiny muted">
        As notas que você erra ou demora voltam mais vezes, aqui e na Revisão do dia. Prefere cartões aleatórios?{' '}
        <a href="#/treino/leitura" onClick={(e) => (e.preventDefault(), navigate('/treino/leitura'))}>
          Leitura de notas
        </a>
        .
      </p>
    </div>
  );
}
