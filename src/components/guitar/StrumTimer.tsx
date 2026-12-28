import { useEffect, useRef, useState } from 'react';
import { mic, type MicState } from '../../audio/mic';
import { audioCtx, resumeAudio } from '../../audio/context';
import { markPracticeActive } from '../../lib/usePracticeTime';
import { useStore } from '../../lib/store';
import { settings } from '../../state/settings';
import { recordStrumTiming } from '../../state/progress';
import { OnsetTracker } from '../../guitar/onset';
import type { StrumPattern } from '../../guitar/strum';
import {
  calibrate,
  searchWindow,
  slotSeconds,
  summarize,
  timeline,
  timingTips,
  verdictFor,
  type Expected,
  type Judged,
  type TimingSummary,
} from '../../guitar/timing';
import { strumSpot } from '../../coach/guitar';
import { CoachCard } from '../CoachCard';
import { StrumStrip } from './StrumStrip';
import { MicLevel } from './MicLevel';
import { Icon } from '../Icon';

/** Ouve o microfone e mantém um detector de batidas atualizado. */
function useOnsets(active: boolean) {
  const tracker = useRef<OnsetTracker | null>(null);
  const [state, setState] = useState<MicState>(mic.state);
  const [level, setLevel] = useState(0);
  useEffect(() => mic.onState(setState), []);
  useEffect(() => {
    if (!active) return;
    void mic.start();
    const resume = mic.pauseNotes();
    let lastUi = 0;
    const off = mic.onSamples((buf, sr, time) => {
      if (!tracker.current || tracker.current.sampleRate !== sr) tracker.current = new OnsetTracker(sr);
      tracker.current.process(buf, time);
      const now = performance.now();
      if (now - lastUi > 80) {
        lastUi = now;
        let e = 0;
        for (let i = buf.length - 1024; i < buf.length; i++) e += buf[i] * buf[i];
        const rms = Math.sqrt(e / 1024);
        if (rms > 0.01) markPracticeActive();
        setLevel(Math.min(1, rms * 8));
      }
    });
    return () => {
      off();
      resume();
    };
  }, [active]);
  return { tracker, state, level };
}

/**
 * Clique agudo (acima de 6 kHz, ataque suave): o detector de batidas só olha abaixo de 4 kHz,
 * então o clique que sai do alto-falante não conta como batida.
 */
function hiClick(when: number, accent: boolean, volume: number): OscillatorNode {
  const ctx = audioCtx();
  const o = ctx.createOscillator();
  o.type = 'sine';
  o.frequency.value = accent ? 7400 : 6400;
  const g = ctx.createGain();
  const v = Math.max(0.0001, 0.5 * volume * (accent ? 1 : 0.7));
  g.gain.setValueAtTime(0.0001, when);
  g.gain.exponentialRampToValueAtTime(v, when + 0.003);
  g.gain.exponentialRampToValueAtTime(0.0001, when + 0.06);
  o.connect(g).connect(ctx.destination);
  o.start(when);
  o.stop(when + 0.07);
  return o;
}

type Phase = 'idle' | 'cal' | 'run' | 'done';
const CAL_CLICKS = 8;
const CAL_BPM = 70;

const MARK: Record<Judged['verdict'], string> = { ok: '✓', early: '‹', late: '›', miss: '○', extra: '•', quiet: '' };
const MARK_LABEL: Record<Judged['verdict'], string> = {
  ok: 'no tempo',
  early: 'adiantou',
  late: 'atrasou',
  miss: 'não ouvida',
  extra: 'tocou no ar',
  quiet: 'no ar',
};

/**
 * Treino de batida no tempo: o app marca o tempo com um clique agudo, você toca a batida
 * (segurando qualquer acorde) e o microfone mostra, batida por batida, se caiu no tempo,
 * adiantou ou atrasou. Na primeira vez mede o atraso do áudio do aparelho.
 */
export function StrumTimer({
  pattern,
  bpm,
  bars = 4,
  onResult,
}: {
  pattern: StrumPattern;
  bpm: number;
  bars?: number;
  onResult?: (s: TimingSummary) => void;
}) {
  const st = useStore(settings);
  const [phase, setPhase] = useState<Phase>('idle');
  const [micOn, setMicOn] = useState(false);
  const { tracker, state, level } = useOnsets(micOn);
  const [judged, setJudged] = useState<Judged[]>([]);
  const [slot, setSlot] = useState(-1);
  const [count, setCount] = useState<number | null>(null);
  const [calMsg, setCalMsg] = useState<{ text: string; ok: boolean } | null>(null);
  const [calHits, setCalHits] = useState<(number | null)[]>([]);
  const [summary, setSummary] = useState<TimingSummary | null>(null);
  const clicks = useRef<OscillatorNode[]>([]);
  const raf = useRef(0);
  const onResultRef = useRef(onResult);
  onResultRef.current = onResult;

  const stopAll = () => {
    cancelAnimationFrame(raf.current);
    const t = audioCtx().currentTime;
    for (const o of clicks.current)
      try {
        o.stop(t);
      } catch {
        /* já parou */
      }
    clicks.current = [];
    setSlot(-1);
    setCount(null);
  };
  useEffect(() => () => stopAll(), []);
  // trocar de batida ou bpm no meio cancela o treino
  useEffect(() => {
    stopAll();
    setPhase('idle');
    setJudged([]);
    setSummary(null);
  }, [pattern.id, bpm, bars]);

  const ensureMic = async () => {
    await resumeAudio();
    setMicOn(true);
    return mic.start();
  };

  const runCalibration = async () => {
    if (!(await ensureMic())) return;
    stopAll();
    setCalMsg(null);
    setCalHits([]);
    setPhase('cal');
    const ctx = audioCtx();
    const vol = settings.get().metronomeVolume || 0.6;
    const start = ctx.currentTime + 1;
    const beat = 60 / CAL_BPM;
    const times = Array.from({ length: CAL_CLICKS }, (_, i) => start + i * beat);
    clicks.current = times.map((t, i) => hiClick(t, i % 4 === 0, vol));
    const offs: (number | null)[] = [];
    const loop = () => {
      const now = ctx.currentTime;
      while (offs.length < times.length && now >= times[offs.length] + 0.32) {
        const T = times[offs.length];
        const h = tracker.current?.hitNear(T - 0.25, T + 0.3) ?? null;
        offs.push(h ? h.t - T : null);
        setCalHits([...offs]);
      }
      setCount(now < start ? null : Math.min(CAL_CLICKS, Math.floor((now - start) / beat) + 1));
      if (offs.length < times.length) {
        raf.current = requestAnimationFrame(loop);
        return;
      }
      setCount(null);
      const lat = calibrate(offs);
      if (lat === null) {
        setCalMsg({ text: 'Não consegui medir: dê uma batida firme para baixo junto com cada clique, perto do microfone.', ok: false });
        setPhase('idle');
        return;
      }
      const ms = Math.max(0, Math.min(250, Math.round(lat * 1000)));
      settings.set({ latencyMs: ms, latencyCalibrated: true });
      setCalMsg({ text: `Pronto: o som do seu aparelho chega com ${ms} ms de atraso. O app desconta isso.`, ok: true });
      setPhase('idle');
    };
    raf.current = requestAnimationFrame(loop);
  };

  const run = async () => {
    if (!(await ensureMic())) return;
    if (!settings.get().latencyCalibrated) return runCalibration();
    stopAll();
    setSummary(null);
    setJudged([]);
    setPhase('run');
    const ctx = audioCtx();
    const vol = settings.get().metronomeVolume || 0.6;
    const d = slotSeconds(pattern, bpm);
    const beatsPerBar = pattern.slots.length / pattern.perBeat;
    const beat = d * pattern.perBeat;
    const countStart = ctx.currentTime + 0.8;
    const start = countStart + beatsPerBar * beat;
    const exp = timeline(pattern, bpm, bars, start);
    const clickTimes = Array.from({ length: beatsPerBar * (bars + 1) }, (_, i) => countStart + i * beat);
    clicks.current = clickTimes.map((t, i) => hiClick(t, i % beatsPerBar === 0, vol));
    const lat = settings.get().latencyMs / 1000;
    const out: Judged[] = [];
    const judge = (e: Expected) => {
      const w = searchWindow(pattern, bpm, e.play);
      const h = tracker.current?.hitNear(e.t + lat - w, e.t + lat + w, !e.play) ?? null;
      const offset = h ? h.t - lat - e.t : null;
      out.push({ ...e, offset, verdict: verdictFor(e, offset) });
    };
    const loop = () => {
      const now = ctx.currentTime;
      while (out.length < exp.length) {
        const e = exp[out.length];
        if (now < e.t + lat + searchWindow(pattern, bpm, e.play) + 0.1) break;
        judge(e);
        setJudged([...out]);
      }
      if (now < start) setCount(Math.floor((now - countStart) / beat) + 1);
      else setCount(null);
      setSlot(now >= start && now < start + bars * pattern.slots.length * d ? Math.floor((now - start) / d) : -1);
      if (out.length < exp.length) {
        raf.current = requestAnimationFrame(loop);
        return;
      }
      setSlot(-1);
      const s = summarize(out);
      setSummary(s);
      setPhase('done');
      recordStrumTiming(pattern.id, s.score, bpm);
      onResultRef.current?.(s);
    };
    raf.current = requestAnimationFrame(loop);
  };

  const n = pattern.slots.length;
  // comentário curto: o lugar que falha sempre, ou as duas dicas mais importantes do resumo
  const comment = summary && (strumSpot(judged, pattern) ?? { topic: 'batida', tone: summary.score >= 0.9 ? ('ok' as const) : ('tip' as const), text: timingTips(summary).slice(0, 2).join(' ') });
  const curSlot = slot >= 0 ? slot % n : -1;
  const curBar = slot >= 0 ? Math.floor(slot / n) : -1;
  const micProblem = state === 'denied' || state === 'unsupported' || state === 'error';

  return (
    <div className="stack strum-timer">
      <StrumStrip pattern={pattern} active={curSlot} />
      {count !== null && (phase === 'run' || phase === 'cal') && <div className="gsong-count">{count}</div>}

      {phase === 'cal' && (
        <div className="card flat" aria-live="polite">
          <b>Medindo o atraso do som</b>
          <p className="small muted" style={{ margin: '4px 0 6px' }}>
            Segure qualquer acorde e dê uma batida para baixo junto com cada clique ({CAL_CLICKS} cliques).
          </p>
          <div className="cal-dots" aria-label={`${calHits.length} de ${CAL_CLICKS} cliques`}>
            {Array.from({ length: CAL_CLICKS }, (_, i) => (
              <i key={i} className={i < calHits.length ? (calHits[i] === null ? 'miss' : 'hit') : ''} />
            ))}
          </div>
        </div>
      )}

      {(phase === 'run' || phase === 'done') && (
        <div className="timing-grid" style={{ gridTemplateColumns: `repeat(${n}, minmax(0, 1fr))` }} aria-label="Resultado batida por batida">
          {Array.from({ length: bars * n }, (_, i) => {
            const j = judged[i];
            const live = Math.floor(i / n) === curBar && i % n === curSlot;
            return (
              <span
                key={i}
                className={'tg ' + (j ? j.verdict : pattern.slots[i % n].kind === 'ghost' ? 'ghost' : '') + (live ? ' live' : '')}
                title={j ? MARK_LABEL[j.verdict] : undefined}
              >
                {j ? MARK[j.verdict] : ''}
              </span>
            );
          })}
        </div>
      )}

      {phase === 'done' && summary && (
        <div className="card guide-card" aria-live="polite">
          <b>
            {summary.ok} de {summary.total} batidas no tempo ({Math.round(summary.score * 100)}%)
          </b>
          <div className="small muted">
            {summary.early} adiantadas · {summary.late} atrasadas · {summary.miss} não ouvidas{summary.extra ? ` · ${summary.extra} no ar` : ''}
          </div>
          {comment && <CoachCard comment={comment} />}
        </div>
      )}

      {phase === 'idle' || phase === 'done' ? (
        <div className="row" style={{ gap: 6, flexWrap: 'wrap', alignItems: 'center' }}>
          <button className="btn primary" onClick={() => void run()} disabled={micProblem}>
            <Icon name={phase === 'done' ? 'restart' : 'mic'} />{' '}
            {phase === 'done' ? 'De novo' : st.latencyCalibrated ? 'Começar' : 'Medir o atraso e começar'}
          </button>
          {st.latencyCalibrated && (
            <button className="btn sm ghost" onClick={() => void runCalibration()} disabled={micProblem}>
              Medir o atraso de novo
            </button>
          )}
          {micOn && <MicLevel level={level} on={state === 'on'} />}
        </div>
      ) : (
        <div className="row" style={{ gap: 6, alignItems: 'center' }}>
          <button
            className="btn"
            onClick={() => {
              stopAll();
              setPhase('idle');
            }}
          >
            <Icon name="pause" /> Parar
          </button>
          <MicLevel level={level} on={state === 'on'} />
        </div>
      )}
      {calMsg && phase === 'idle' && <div className={'small ' + (calMsg.ok ? 'ok-text' : 'bad-text')}>{calMsg.text}</div>}
      {micProblem && (
        <div className="small bad-text">
          {state === 'denied'
            ? 'Microfone bloqueado: libere o microfone para este site nas configurações do navegador.'
            : 'Não deu para usar o microfone aqui.'}
        </div>
      )}
      <p className="tiny muted" style={{ margin: 0 }}>
        Use fone de ouvido se puder: assim o microfone só ouve o violão. Legenda: ✓ no tempo · ‹ adiantou · › atrasou · ○ não ouvida · • tocou no ar.
      </p>
    </div>
  );
}
