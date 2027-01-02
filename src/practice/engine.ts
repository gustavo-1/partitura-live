import { now } from '../audio/context';
import type { NoteEvent } from '../audio/input';
import { mic } from '../audio/mic';
import { click } from '../audio/metronome';
import { playNote, type Voice } from '../audio/piano';
import { isHarmonicOf } from '../audio/detector';
import { beatTicks, measureTicks, midiName, type NamingStyle } from '../music/theory';
import { buildEvents, buildSteps, measureAt, qpmAt, secsToTick, songEnd, tempoSegs, tickToSecs, type TempoSeg } from '../music/timeline';
import { PPQ, type Hand, type PlayEvent, type PracticeStep, type Song } from '../music/types';
import type { Ghost, NoteMark } from '../components/score/Score';

export type PracticeMode = 'wait' | 'tempo' | 'listen';

export interface EngineOptions {
  hands: Hand[];
  mode: PracticeMode;
  tempoFactor: number;
  loop: [number, number] | null;
  repeat: boolean; // repetir o trecho continuamente
  metronome: boolean;
  playOtherHand: boolean;
  autoSpeedUp: boolean;
  naming: NamingStyle;
  /** modo "Ler": ao errar, diz a direção mas não entrega qual era a nota */
  hideAnswer?: boolean;
}

export interface Feedback {
  id: number;
  kind: 'ok' | 'bad' | 'info';
  text: string;
}

export interface EngineStats {
  steps: number; // passos avaliados
  clean: number; // passos acertados de primeira (espera) / notas no tempo (tempo)
  hits: number;
  wrong: number;
  missed: number;
  streak: number;
  bestStreak: number;
  timing: number[]; // desvios (s) no modo tempo
}

/** Um erro da passada: nota errada (com o que se ouviu) ou nota que faltou. */
export interface Mistake {
  step: number;
  measure: number;
  hand: Hand;
  /** nota esperada, quando não há dúvida de qual era */
  want?: number;
  got?: number;
}

export interface PassResult {
  accuracy: number;
  stats: EngineStats;
  tempoFactor: number;
  mode: PracticeMode;
  hands: Hand[];
  loop: [number, number] | null;
  measureErrors: Record<number, number>;
  mistakes: Mistake[];
  /** quantas notas cada mão tinha para tocar */
  handNotes: Record<Hand, number>;
  full: boolean;
}

/** dois toques da mesma tecla mais próximos que isto (s), pelo microfone, são o mesmo toque */
const SAME_ATTACK = 0.13;
/** notas mais juntas que isto (s) são do mesmo acorde, não de dois passos seguidos */
const CHORD_SPREAD = 0.05;

/** uma nota longa pode oscilar e parecer tocada de novo por este tempo (s) */
const STILL_SOUNDING = 1.5;
/** quanto esperar pela nota certa antes de avisar que a oitava está errada (s) */
const SUSPECT_HOLD = 0.2;
/** tempo à espera de uma nota dobrada na oitava antes de aceitar o acorde sem ela (s) */
const OCTAVE_HOLD = 0.3;
/** harmônicos de uma nota certa aparecem junto com o ataque dela (s) */
const HARMONIC_ECHO = 0.5;
/** mesma tecla, ou uma é harmônico da outra (o microfone pode confundir) */
const related = (a: number, b: number) => a === b || isHarmonicOf(a, b) || isHarmonicOf(b, a);

type Status = 'idle' | 'playing' | 'paused' | 'finished';

const emptyStats = (): EngineStats => ({ steps: 0, clean: 0, hits: 0, wrong: 0, missed: 0, streak: 0, bestStreak: 0, timing: [] });

export class PracticeEngine {
  readonly song: Song;
  opts: EngineOptions;
  events: PlayEvent[];
  steps: PracticeStep[] = [];
  status: Status = 'idle';
  /** posição atual em ticks */
  tick = 0;
  pending = 0; // índice do próximo passo esperado (modo espera)
  stats = emptyStats();
  marks = new Map<number, NoteMark>();
  ghosts: Ghost[] = [];
  feedback: Feedback | null = null;
  measureErrors: Record<number, number> = {};
  private mistakes: Mistake[] = [];
  passes: PassResult[] = [];
  onFinish?: (r: PassResult) => void;
  onPass?: (r: PassResult) => void;

  private listeners = new Set<() => void>();
  private lastCtx = 0;
  /**
   * Âncora do relógio nos modos "no tempo" e "ouvir": a posição vem do relógio de áudio,
   * então um quadro lento (celular ocupado desenhando) não atrasa a música.
   */
  private anchor: { ctx: number; sec: number; factor: number } | null = null;
  /** mapa de andamento (a música pode acelerar/desacelerar) */
  private segs: TempoSeg[];
  /** sons já agendados para o futuro (cancelados ao pausar, mudar andamento etc.) */
  private scheduled: { v: Voice; at: number }[] = [];
  private startTick = 0;
  private endTick = 0;
  private hitEvents = new Set<PlayEvent>();
  private stepHit = new Map<number, Set<number>>(); // passo -> midis acertados
  private stepWrong = new Set<number>(); // passos com erro
  private scheduledUntil = 0;
  private metroUntil = 0;
  private ghostId = 0;
  private fbId = 0;
  /** notas acertadas há pouco; `until`: até quando a nota ainda deve estar soando */
  private recentOk: { midi: number; time: number; step: number; until: number }[] = [];
  /** nota que pode ser só um harmônico da certa: vira erro se a certa não aparecer logo */
  private suspect: { e: NoteEvent; step: number; got: number; at: number } | null = null;
  private asked = '';
  private evalIndex = 0; // modo tempo: próximo evento a verificar como perdido

  constructor(song: Song, opts: EngineOptions) {
    this.song = song;
    this.opts = { ...opts };
    this.events = buildEvents(song);
    this.segs = tempoSegs(song);
    this.rebuild();
  }

  // ---- assinatura (React) ----
  subscribe = (fn: () => void) => {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  };
  private version = 0;
  getVersion = () => this.version;
  private emit() {
    this.version++;
    this.listeners.forEach((fn) => fn());
  }

  /** andamento em vigor agora (já com o ajuste de velocidade) */
  get qpm(): number {
    return qpmAt(this.segs, this.tick) * this.opts.tempoFactor;
  }
  get ticksPerSec(): number {
    return (this.qpm * PPQ) / 60;
  }
  /** segundos do início da música até o tick, no andamento escolhido (segue as mudanças de andamento) */
  secAt(t: number): number {
    return tickToSecs(this.segs, t) / this.opts.tempoFactor;
  }
  tickAt(sec: number): number {
    return secsToTick(this.segs, sec * this.opts.tempoFactor);
  }
  get range(): [number, number] {
    return [this.startTick, this.endTick];
  }

  private rebuild() {
    const { loop } = this.opts;
    const ms = this.song.measures;
    if (loop) {
      const a = Math.max(0, Math.min(loop[0], ms.length - 1));
      const b = Math.max(a, Math.min(loop[1], ms.length - 1));
      this.startTick = ms[a].start;
      this.endTick = ms[b].start + ms[b].length;
    } else {
      this.startTick = 0;
      this.endTick = songEnd(this.song);
    }
    const hands = this.opts.mode === 'listen' ? (['R', 'L'] as Hand[]) : this.opts.hands;
    this.steps = buildSteps(this.events, hands).filter((s) => s.t >= this.startTick && s.t < this.endTick);
    this.resetPass();
  }

  setOptions(p: Partial<EngineOptions>) {
    const structural = p.hands !== undefined || p.loop !== undefined || p.mode !== undefined;
    this.opts = { ...this.opts, ...p };
    // o que já estava agendado seria tocado de novo (ou no andamento antigo)
    this.cancelScheduled();
    this.anchor = null;
    if (structural) {
      this.status = 'idle';
      this.rebuild();
    }
    this.scheduledUntil = this.tick;
    this.metroUntil = this.tick;
    this.emit();
  }

  private resetPass() {
    this.pending = 0;
    this.stats = emptyStats();
    this.hitEvents.clear();
    this.stepHit.clear();
    this.stepWrong.clear();
    this.ghosts = [];
    this.measureErrors = {};
    this.mistakes = [];
    this.suspect = null;
    this.octaveWait = null;
    this.wrongAt = -1e9;
    this.faint = [];
    this.recentOk = [];
    this.evalIndex = 0;
    this.tick = this.startTick - this.preRoll();
    this.scheduledUntil = this.tick;
    this.metroUntil = this.tick - 1; // inclui a primeira batida da contagem
    this.anchor = null;
    this.refreshMarks();
  }

  /** Silencia o que estava agendado para depois de agora. */
  private cancelScheduled() {
    const t = now();
    for (const s of this.scheduled) if (s.at > t + 0.005) s.v.stop(t);
    this.scheduled = [];
  }

  private preRoll(): number {
    const ts = this.song.measures[measureAt(this.song, this.startTick)]?.timeSig ?? [4, 4];
    if (this.opts.mode === 'wait') return beatTicks(ts);
    // contagem de um compasso
    return measureTicks(ts);
  }

  start() {
    if (this.status === 'finished' || this.status === 'idle') this.resetPass();
    this.status = 'playing';
    this.lastCtx = now();
    this.emit();
  }

  pause() {
    if (this.status !== 'playing') return;
    this.status = 'paused';
    this.cancelScheduled();
    // ao continuar, reagenda a partir de onde parou
    this.scheduledUntil = this.tick;
    this.metroUntil = this.tick;
    this.anchor = null;
    this.emit();
  }

  restart() {
    this.status = 'idle';
    this.cancelScheduled();
    this.resetPass();
    this.start();
  }

  stop() {
    this.status = 'idle';
    this.cancelScheduled();
    this.resetPass();
    this.emit();
  }

  /** Avança o relógio. Chamar a cada quadro. */
  update() {
    this.tellMic();
    if (this.status !== 'playing') return;
    this.checkSuspect();
    this.checkOctaves();
    const t = now();
    let next: number;
    if (this.opts.mode === 'wait') {
      const dt = Math.min(0.1, Math.max(0, t - this.lastCtx));
      next = this.tickAt(this.secAt(this.tick) + dt);
      const step = this.steps[this.pending];
      if (step && next > step.t) next = step.t; // espera o aluno
      this.anchor = null;
    } else {
      const factor = this.opts.tempoFactor;
      // aba em segundo plano por muito tempo: retoma de onde estava em vez de pular a música
      if (!this.anchor || this.anchor.factor !== factor || t - this.lastCtx > 1.0) this.anchor = { ctx: t, sec: this.secAt(this.tick), factor };
      next = this.tickAt(this.anchor.sec + (t - this.anchor.ctx));
    }
    this.lastCtx = t;
    this.tick = next;

    this.scheduleAudio(t);

    if (this.opts.mode === 'tempo') this.checkMissed();
    if (this.opts.mode !== 'wait') {
      // passo "atual" para o cursor
      let idx = this.pending;
      while (idx < this.steps.length && this.steps[idx].t <= this.tick + 2) idx++;
      if (idx !== this.pending) {
        this.pending = idx;
        this.refreshMarks();
        this.emit();
      }
    }
    if (this.tick >= this.endTick || (this.opts.mode === 'wait' && this.pending >= this.steps.length && this.tick >= this.lastStepEnd())) {
      this.finishPass();
    }
  }

  /** Conta ao microfone quais notas a partitura pede agora. */
  private tellMic() {
    const asked = this.opts.mode === 'listen' || this.status === 'finished' || this.status === 'paused' ? [] : this.askedNow();
    const key = asked.join();
    if (key === this.asked) return;
    this.asked = key;
    mic.expect(asked);
  }

  private askedNow(): number[] {
    // o acorde inteiro, mesmo as que já soaram: senão o detector estranharia as notas certas
    if (this.opts.mode === 'wait') return [...new Set(this.steps[this.pending]?.events.map((e) => e.midi) ?? [])];
    // no tempo: o que está dentro da janela de acerto, mais o tempo que o som leva para ser analisado
    const before = this.tempoWindow() + 0.25 * this.ticksPerSec;
    const after = this.tempoWindow();
    const out = new Set<number>();
    for (const s of this.steps) {
      if (s.t > this.tick + after) break;
      if (s.t < this.tick - before) continue;
      for (const ev of s.events) if (!this.hitEvents.has(ev)) out.add(ev.midi);
    }
    return [...out];
  }

  /** Quanto uma nota pode adiantar ou atrasar no modo "no tempo" (ticks). */
  private tempoWindow(): number {
    return Math.max(0.16, Math.min(0.32, (0.45 * 60) / this.qpm)) * this.ticksPerSec;
  }

  /** A tela fechou: o microfone volta a ouvir sem esperar notas desta música. */
  dispose() {
    this.asked = '';
    mic.expect([]);
  }

  private lastStepEnd(): number {
    const last = this.steps[this.steps.length - 1];
    if (!last) return this.startTick;
    const d = Math.max(...last.events.map((e) => e.d));
    return Math.min(this.endTick, last.t + Math.min(d, PPQ));
  }

  private finishPass() {
    const r = this.result();
    this.passes.push(r);
    if (this.opts.repeat && this.opts.loop) {
      this.onPass?.(r);
      if (this.opts.autoSpeedUp && r.accuracy >= 0.9 && this.opts.tempoFactor < 1.5) {
        this.opts.tempoFactor = Math.min(1.5, Math.round((this.opts.tempoFactor + 0.05) * 100) / 100);
        this.toast('info', `Ótimo! Andamento: ${Math.round(this.opts.tempoFactor * 100)}%`);
      } else {
        this.toast(r.accuracy >= 0.9 ? 'ok' : 'info', `Rodada: ${Math.round(r.accuracy * 100)}% — de novo!`);
      }
      const fb = this.feedback;
      this.resetPass();
      this.feedback = fb;
      this.lastCtx = now();
      this.anchor = null;
      this.emit();
      return;
    }
    this.status = 'finished';
    this.emit();
    this.onFinish?.(r);
  }

  result(): PassResult {
    const s = this.stats;
    let accuracy: number;
    if (this.opts.mode === 'wait') accuracy = s.steps ? s.clean / s.steps : 0;
    else {
      const total = s.hits + s.missed + s.wrong;
      accuracy = total ? s.hits / total : 0;
    }
    return {
      accuracy,
      stats: { ...s },
      tempoFactor: this.opts.tempoFactor,
      mode: this.opts.mode,
      hands: [...this.opts.hands],
      loop: this.opts.loop,
      measureErrors: { ...this.measureErrors },
      mistakes: [...this.mistakes],
      handNotes: {
        R: this.steps.reduce((n, st) => n + st.events.filter((e) => e.hand === 'R').length, 0),
        L: this.steps.reduce((n, st) => n + st.events.filter((e) => e.hand === 'L').length, 0),
      },
      full: !this.opts.loop,
    };
  }

  // ---- áudio agendado (metrônomo, acompanhamento, modo ouvir) ----
  private scheduleAudio(ctxNow: number) {
    // margem maior nos modos com som contínuo: aguenta quadros lentos sem buracos
    const nowSec = this.secAt(this.tick);
    const horizon = this.tickAt(nowSec + (this.opts.mode === 'wait' ? 0.15 : 0.3));
    const toCtx = (tk: number) => ctxNow + this.secAt(tk) - nowSec;
    const blocked = this.opts.mode === 'wait';

    // metrônomo (e contagem inicial)
    if (!blocked) {
      for (const b of this.beats(this.metroUntil, horizon)) {
        if (b.t < this.tick - 1) continue;
        if (this.opts.metronome || b.count) {
          const at = toCtx(b.t);
          this.scheduled.push({ v: click(at, b.accent), at });
        }
      }
      this.metroUntil = Math.max(this.metroUntil, horizon);
    }

    // notas tocadas pelo app
    const playAll = this.opts.mode === 'listen';
    const playOther = this.opts.mode === 'tempo' && this.opts.playOtherHand;
    if (!playAll && !playOther) {
      this.scheduledUntil = horizon;
      return;
    }
    for (const e of this.events) {
      if (e.t < this.startTick || e.t >= this.endTick || e.dup) continue;
      if (e.t <= this.scheduledUntil || e.t > horizon) continue;
      if (!playAll && this.opts.hands.includes(e.hand)) continue;
      // ficou para trás (quadro muito lento): pular é melhor do que tocar tudo de uma vez
      if (toCtx(e.t) < ctxNow - 0.03) continue;
      // a nota soa onde soava no arquivo (interpretação), que pode ser um pouco antes ou depois da escrita
      const s0 = e.st ?? e.t;
      const when = Math.max(ctxNow, toCtx(s0));
      const dur = this.secAt(s0 + (e.sd ?? e.d)) - this.secAt(s0);
      const vel = e.vel !== undefined ? 0.25 + 0.75 * e.vel : 0.7;
      this.scheduled.push({ v: playNote(e.midi, when, dur * (e.sd ? 1 : 0.95), vel), at: when });
      mic.ignoreNotes([e.midi], when + dur + 0.3);
    }
    if (this.scheduled.length > 64) this.scheduled = this.scheduled.filter((x) => x.at > ctxNow - 0.05);
    this.scheduledUntil = horizon;
  }

  /** Batidas do metrônomo em (de, até]: contagem antes do início e tempos de cada compasso (segue mudanças de compasso). */
  private beats(from: number, to: number): { t: number; accent: boolean; count: boolean }[] {
    const out: { t: number; accent: boolean; count: boolean }[] = [];
    const cs = this.startTick - this.preRoll();
    if (from < this.startTick) {
      const ts = this.song.measures[measureAt(this.song, this.startTick)]?.timeSig ?? [4, 4];
      const bt = beatTicks(ts);
      for (let b = cs; b < this.startTick - 1 && b <= to; b += bt) if (b > from) out.push({ t: b, accent: b === cs, count: true });
    }
    const ms = this.song.measures;
    for (let i = Math.max(0, measureAt(this.song, Math.max(from, this.startTick))); i < ms.length && ms[i].start <= to; i++) {
      const m = ms[i];
      const bt = beatTicks(m.timeSig);
      for (let b = m.start; b < m.start + m.length - 1; b += bt) {
        if (b > from && b <= to && b >= this.startTick && b < this.endTick) out.push({ t: b, accent: b === m.start, count: false });
      }
    }
    return out;
  }

  // ---- entrada ----
  handleInput(e: NoteEvent) {
    if (e.type !== 'on') return;
    if (this.status !== 'playing') {
      // aceitar a primeira nota como "começar" no modo espera
      if (this.status === 'idle' && this.opts.mode === 'wait' && this.steps[0]?.events.some((x) => x.midi === e.midi)) {
        this.start();
      } else return;
    }
    if (this.opts.mode === 'listen') return;
    if (this.opts.mode === 'wait') this.inputWait(e);
    else this.inputTempo(e);
  }

  private soundsUntil(e: NoteEvent, evs: PlayEvent[]): number {
    return e.time + Math.max(STILL_SOUNDING, this.secAt(Math.max(...evs.map((x) => x.t + x.d))) - this.secAt(evs[0].t) + 0.5);
  }

  /** Som que o microfone ouviu, mas que é só sobra de uma nota certa (eco, harmônico). */
  private isArtifact(e: NoteEvent): boolean {
    if (e.source !== 'mic') return false;
    return this.recentOk.some((r) => {
      const dt = e.time - r.time;
      if (r.midi === e.midi) return e.time < r.until;
      // brilho agudo que nasce junto com o ataque de uma nota certa
      if (e.midi - r.midi > 12 && Math.abs(dt) < SAME_ATTACK) return true;
      return dt < HARMONIC_ECHO && related(r.midi, e.midi);
    });
  }

  /** O microfone acusa esta tecla, mas ela é só um harmônico de uma nota certa que está soando? (para não pintar de vermelho) */
  isGhost(midi: number): boolean {
    const t = now();
    return this.recentOk.some((r) => t < r.until && related(r.midi, midi)) || (this.opts.mode === 'wait' && this.suspect?.e.midi === midi);
  }

  /** O passo atual já teve erro? (a tela mostra a tecla certa) */
  get stuck(): boolean {
    const step = this.steps[this.pending];
    return this.opts.mode === 'wait' && !!step && this.stepWrong.has(step.index);
  }

  /** última nota certa do passo, à espera das oitavas que o microfone pode não separar */
  private octaveWait: { e: NoteEvent; step: number; at: number } | null = null;

  /** sons do passo atual descartados por parecerem brilho de uma nota certa */
  private faint: { e: NoteEvent; step: number }[] = [];
  /** quando se ouviu o último erro: no mesmo acorde, a oitava que falta não é perdoada */
  private wrongAt = -1e9;

  private checkSuspect() {
    const s = this.suspect;
    if (!s) return;
    const step = this.steps[this.pending];
    if (this.opts.mode !== 'wait' || step?.index !== s.step || (this.stepHit.get(s.step)?.size ?? 0) > s.got) this.suspect = null;
    else if (now() - s.at > SUSPECT_HOLD) {
      this.suspect = null;
      this.wrongWait(s.e, step);
    }
  }

  private markHit(step: PracticeStep, got: Set<number>, midi: number, e: NoteEvent) {
    got.add(midi);
    this.recentOk.push({ midi, time: e.time, step: step.index, until: this.soundsUntil(e, step.events) });
    for (const ev of step.events) if (ev.midi === midi) this.hitEvents.add(ev);
  }

  /**
   * Nota dobrada uma oitava acima de outra do mesmo acorde: todo o som dela coincide com o da grave, e o
   * microfone às vezes não a separa. Se só faltar isso e nada errado foi ouvido, o acorde vale.
   */
  private checkOctaves() {
    const w = this.octaveWait;
    if (!w || now() - w.at < OCTAVE_HOLD) return;
    this.octaveWait = null;
    const step = this.steps[this.pending];
    const got = this.stepHit.get(w.step);
    if (this.opts.mode !== 'wait' || step?.index !== w.step || !got || this.suspect) return;
    const left = step.events.map((x) => x.midi).filter((m) => !got.has(m));
    // um som descartado como brilho das outras notas, mas bem ao lado da que falta: era a tecla vizinha
    const near = this.faint.find((f) => f.step === w.step && w.at - f.e.time < 0.6 && left.some((m) => Math.abs(m - f.e.midi) <= 2));
    if (near) return this.wrongWait(near.e, step);
    if (!left.length || !left.every((m) => got.has(m - 12) || got.has(m - 24))) return;
    for (const m of left) this.markHit(step, got, m, w.e);
    this.completeStep(step);
  }

  private inputWait(e: NoteEvent) {
    const step = this.steps[this.pending];
    if (!step) return;
    const got = this.stepHit.get(step.index) ?? new Set<number>();
    const expected = step.events.map((x) => x.midi);
    if (expected.includes(e.midi)) {
      if (got.has(e.midi)) return;
      // o mesmo toque não vale duas vezes (nota repetida, ou oitava, no passo seguinte)
      if (e.source === 'mic' && this.recentOk.some((r) => r.step !== step.index && e.time - r.time < (related(r.midi, e.midi) ? SAME_ATTACK : CHORD_SPREAD))) return;
      this.markHit(step, got, e.midi, e);
      if (e.source === 'mic' && now() - this.wrongAt > OCTAVE_HOLD) this.octaveWait = { e, step: step.index, at: now() };
      this.stepHit.set(step.index, got);
      while (this.recentOk.length > 12) this.recentOk.shift();
      if (expected.every((m) => got.has(m))) this.completeStep(step);
      else {
        this.refreshMarks();
        this.emit();
      }
      return;
    }
    // nota diferente
    if (this.isArtifact(e)) {
      if (got.size) this.faint.push({ e, step: step.index });
      if (this.faint.length > 8) this.faint.shift();
      return;
    }
    // nota do próximo passo tocada antes? (ex.: aluno adiantou) — ignora sem punir
    const nextStep = this.steps[this.pending + 1];
    if (got.size > 0 && nextStep?.events.some((x) => x.midi === e.midi)) return;
    if (e.source === 'mic' && expected.some((m) => related(m, e.midi))) {
      // oitava trocada ou só um harmônico da nota certa? espera um instante para ver se ela aparece
      this.suspect ??= { e, step: step.index, got: got.size, at: now() };
      return;
    }
    this.wrongWait(e, step);
  }

  private wrongWait(e: NoteEvent, step: PracticeStep) {
    this.octaveWait = null;
    this.wrongAt = now();
    const got = this.stepHit.get(step.index) ?? new Set<number>();
    this.registerWrong(e.midi, step);
    const want = step.events
      .filter((x) => !got.has(x.midi))
      .map((x) => midiName(x.midi, this.opts.naming, true, this.song.keySig));
    const played = midiName(e.midi, this.opts.naming, true, this.song.keySig);
    const dir = step.events.some((x) => x.midi > e.midi) && !step.events.some((x) => x.midi < e.midi) ? ' (mais agudo →)' : step.events.every((x) => x.midi < e.midi) ? ' (← mais grave)' : '';
    const octave = step.events.some((x) => !got.has(x.midi) && (x.midi - e.midi) % 12 === 0);
    if (this.opts.hideAnswer) {
      const where = dir.includes('→') ? 'é mais para a direita →' : dir ? '← é mais para a esquerda' : 'ainda não é essa';
      this.toast('bad', `Você tocou ${played}: ${where}`);
    } else this.toast('bad', octave ? `Oitava errada: procure ${want.join(' + ')}${dir}` : `Você tocou ${played} — procure ${want.join(' + ')}${dir}`);
    this.emit();
  }

  private registerWrong(midi: number, step: PracticeStep) {
    this.stats.wrong++;
    this.stats.streak = 0;
    this.stepWrong.add(step.index);
    this.measureErrors[step.measure] = (this.measureErrors[step.measure] ?? 0) + 1;
    // nota fantasma na pauta mais próxima
    const near = step.events.reduce((a, b) => (Math.abs(b.midi - midi) < Math.abs(a.midi - midi) ? b : a));
    // só no modo espera, e com uma nota só faltando, dá para saber o que a pessoa queria tocar
    const left = this.opts.mode === 'wait' ? step.events.filter((e) => !this.stepHit.get(step.index)?.has(e.midi)) : [];
    this.mistakes.push({ step: step.index, measure: step.measure, hand: near.hand, got: midi, want: left.length === 1 ? left[0].midi : undefined });
    this.ghosts = [
      ...this.ghosts.filter((g) => g.nearElId !== near.elId).slice(-6),
      { id: ++this.ghostId, midi, staff: near.staff, nearElId: near.elId, kind: 'wrong' },
    ];
    this.refreshMarks();
  }

  private completeStep(step: PracticeStep) {
    this.stats.steps++;
    this.stats.hits += step.events.length;
    const clean = !this.stepWrong.has(step.index);
    if (clean) {
      this.stats.clean++;
      this.stats.streak++;
      this.stats.bestStreak = Math.max(this.stats.bestStreak, this.stats.streak);
    }
    this.ghosts = this.ghosts.filter((g) => !step.events.some((ev) => ev.elId === g.nearElId));
    // acompanhamento da outra mão
    if (this.opts.playOtherHand) {
      for (const ev of this.events) {
        if (ev.t === step.t && !this.opts.hands.includes(ev.hand) && !ev.dup) {
          const s0 = ev.st ?? ev.t;
          playNote(ev.midi, undefined, Math.min(1.5, this.secAt(s0 + (ev.sd ?? ev.d)) - this.secAt(s0)), ev.vel !== undefined ? 0.2 + 0.6 * ev.vel : 0.6);
          mic.ignoreNotes([ev.midi], now() + 1.2);
        }
      }
    }
    this.pending++;
    if (this.tick < step.t) this.tick = step.t;
    if (this.stats.streak > 0 && this.stats.streak % 10 === 0) this.toast('ok', `${this.stats.streak} seguidas! 🔥`);
    this.refreshMarks();
    this.emit();
  }

  private inputTempo(e: NoteEvent) {
    const tps = this.ticksPerSec;
    const inputTick = this.tick - (now() - e.time) * tps;
    const beatSec = 60 / this.qpm;
    const win = Math.max(0.16, Math.min(0.32, 0.45 * beatSec)) * tps;
    let best: PlayEvent | null = null;
    let bestD = Infinity;
    for (const step of this.steps) {
      // margem: a nota pode soar um pouco antes/depois de onde está escrita
      if (step.t < inputTick - win - PPQ / 4) continue;
      if (step.t > inputTick + win + PPQ / 4) break;
      for (const ev of step.events) {
        if (ev.midi !== e.midi || this.hitEvents.has(ev)) continue;
        const d = Math.abs((ev.st ?? ev.t) - inputTick);
        if (d > win) continue;
        if (d < bestD) {
          bestD = d;
          best = ev;
        }
      }
    }
    if (best) {
      this.hitEvents.add(best);
      if (e.source === 'mic') {
        const step = this.steps.find((s) => s.events.includes(best!));
        for (const ev of step?.events ?? []) {
          if (ev !== best && !this.hitEvents.has(ev) && (isHarmonicOf(ev.midi, best.midi) || isHarmonicOf(best.midi, ev.midi))) {
            this.hitEvents.add(ev);
            this.stats.hits++;
          }
        }
      }
      this.stats.hits++;
      this.stats.streak++;
      this.stats.bestStreak = Math.max(this.stats.bestStreak, this.stats.streak);
      const dev = (inputTick - (best.st ?? best.t)) / tps;
      this.stats.timing.push(dev);
      this.recentOk.push({ midi: e.midi, time: e.time, step: -1, until: this.soundsUntil(e, [best]) });
      if (this.recentOk.length > 12) this.recentOk.shift();
      if (Math.abs(dev) < 0.07) this.toast('ok', 'Perfeito!');
      else this.toast('ok', dev < 0 ? 'Um pouco adiantado' : 'Um pouco atrasado');
      this.refreshMarks();
      this.emit();
      return;
    }
    // nota errada
    const nearby = this.steps.filter((s) => Math.abs(s.t - inputTick) < win * 2).flatMap((s) => s.events.map((x) => x.midi));
    if (this.isArtifact(e) || (e.source === 'mic' && nearby.some((m) => m !== e.midi && related(m, e.midi)))) return;
    const step = this.steps.find((s) => s.t >= inputTick - win) ?? this.steps[this.steps.length - 1];
    if (!step) return;
    this.registerWrong(e.midi, step);
    const name = (m: number) => midiName(m, this.opts.naming, true, this.song.keySig);
    const want = Math.abs(step.t - inputTick) <= win ? step.events.filter((x) => !this.hitEvents.has(x)).map((x) => name(x.midi)) : [];
    this.toast('bad', want.length ? `Você tocou ${name(e.midi)} — aqui era ${want.join(' + ')}` : `${name(e.midi)} não estava na partitura aqui`);
    this.emit();
  }

  private checkMissed() {
    const tps = this.ticksPerSec;
    const beatSec = 60 / this.qpm;
    const win = Math.max(0.16, Math.min(0.32, 0.45 * beatSec)) * tps;
    let changed = false;
    const lastSound = (st: PracticeStep) => Math.max(st.t, ...st.events.map((e) => e.st ?? e.t));
    while (this.evalIndex < this.steps.length && lastSound(this.steps[this.evalIndex]) + win < this.tick) {
      const step = this.steps[this.evalIndex];
      for (const ev of step.events) {
        if (!this.hitEvents.has(ev)) {
          this.stats.missed++;
          this.mistakes.push({ step: step.index, measure: step.measure, hand: ev.hand, want: ev.midi });
          this.stats.streak = 0;
          this.measureErrors[step.measure] = (this.measureErrors[step.measure] ?? 0) + 1;
          changed = true;
        }
      }
      this.stats.steps++;
      this.evalIndex++;
    }
    if (changed) {
      this.refreshMarks();
      this.emit();
    }
  }

  private toast(kind: Feedback['kind'], text: string) {
    this.feedback = { id: ++this.fbId, kind, text };
  }

  /** Notas esperadas agora (para as dicas no teclado). */
  expected(): PlayEvent[] {
    if (this.opts.mode === 'wait') {
      const step = this.steps[this.pending];
      if (!step) return [];
      const got = this.stepHit.get(step.index);
      return step.events.filter((e) => !got?.has(e.midi));
    }
    const tps = this.ticksPerSec;
    const out: PlayEvent[] = [];
    for (const s of this.steps) {
      if (s.t > this.tick + 0.25 * tps) break;
      for (const ev of s.events) if (ev.t + ev.d > this.tick && !this.hitEvents.has(ev) && ev.t <= this.tick + 0.25 * tps) out.push(ev);
    }
    return out;
  }

  /** Elementos do passo atual (para o cursor). */
  cursorEls(): number[] {
    const idx = this.opts.mode === 'wait' ? this.pending : this.pending - 1;
    const step = this.steps[Math.max(0, Math.min(idx, this.steps.length - 1))];
    return step ? [...new Set(step.events.map((e) => e.elId))] : [];
  }

  eventState(ev: PlayEvent): 'ok' | 'missed' | undefined {
    if (this.hitEvents.has(ev)) return 'ok';
    if (this.opts.mode === 'tempo') {
      const idx = this.steps.findIndex((s) => s.events.includes(ev));
      if (idx >= 0 && idx < this.evalIndex) return 'missed';
    }
    return undefined;
  }

  private refreshMarks() {
    const marks = new Map<number, NoteMark>();
    const practiced = new Set<number>();
    for (const s of this.steps) for (const ev of s.events) practiced.add(ev.elId);
    for (const n of this.song.notes) {
      if (!n.keys.length) continue;
      if (!practiced.has(n.id) && this.opts.mode !== 'listen') {
        const inRange = n.t >= this.startTick && n.t < this.endTick;
        if (inRange) marks.set(n.id, 'dim');
      }
    }
    // estado por elemento
    const byEl = new Map<number, PlayEvent[]>();
    for (const s of this.steps) for (const ev of s.events) {
      if (!byEl.has(ev.elId)) byEl.set(ev.elId, []);
      byEl.get(ev.elId)!.push(ev);
    }
    const stepOfEl = new Map<number, number>();
    for (const s of this.steps) for (const ev of s.events) stepOfEl.set(ev.elId, s.index);
    for (const [elId, evs] of byEl) {
      const allHit = evs.every((e) => this.hitEvents.has(e));
      const stepIdx = stepOfEl.get(elId)!;
      const hadWrong = this.stepWrong.has(stepIdx);
      if (this.opts.mode === 'listen') continue;
      if (allHit) marks.set(elId, hadWrong ? 'bad' : 'ok');
      else if (this.opts.mode === 'tempo' && evs.some((e) => this.eventState(e) === 'missed')) marks.set(elId, 'missed');
    }
    if (this.opts.mode === 'wait') {
      for (const elId of this.cursorEls()) if (!marks.has(elId) || marks.get(elId) === 'dim') marks.set(elId, 'current');
    }
    this.marks = marks;
  }
}
