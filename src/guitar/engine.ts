import { now } from '../audio/context';
import { click } from '../audio/metronome';
import { playGuitarNote, playMute } from '../audio/guitar';
import type { Voice } from '../audio/piano';
import { buildStrokes, chordAt, patternFor, type GuitarSong, type StrokeEvent } from './song';
import type { StrumPattern } from './strum';

export type GuitarMode = 'listen' | 'along';

export interface GuitarEngineOptions {
  /** batidas por minuto (unidade de tempo da música) */
  tempo: number;
  pattern?: string;
  /** ouvir: o app toca; tocar junto: você toca (o app só marca o tempo, e pode tocar baixinho) */
  mode: GuitarMode;
  metronome: boolean;
  /** volume do violão do app no modo "tocar junto" (0 = mudo) */
  accompaniment: number;
  /** repetir um trecho [compasso inicial, final] */
  loop: [number, number] | null;
  variants?: Record<string, number>;
  /** músicas com tablatura: tocar a melodia (e a batida mais baixa, de acompanhamento) */
  melody: boolean;
  /** tocar a batida dos acordes */
  chords: boolean;
}

type Status = 'idle' | 'playing' | 'paused' | 'finished';

const LOOKAHEAD = 0.3; // s

/**
 * Motor da tela de tocar do violão: posição no tempo pelo relógio de áudio (como no piano),
 * golpes da batida agendados um pouco antes, metrônomo e contagem de um compasso.
 */
export class GuitarEngine {
  readonly song: GuitarSong;
  opts: GuitarEngineOptions;
  pattern: StrumPattern;
  strokes: StrokeEvent[] = [];
  status: Status = 'idle';
  /** posição em tempos (negativa na contagem) */
  beat = 0;
  onEnd?: () => void;
  onLoop?: () => void;

  private anchor: { ctx: number; beat: number } | null = null;
  private scheduledUntil = 0;
  private scheduled: { v: Voice; at: number }[] = [];
  private listeners = new Set<() => void>();
  private version = 0;
  private lastSlot = -1;

  constructor(song: GuitarSong, opts: Partial<GuitarEngineOptions> = {}) {
    this.song = song;
    this.opts = { tempo: song.spec.tempo, mode: 'listen', metronome: false, accompaniment: 0.35, loop: null, melody: true, chords: true, ...opts };
    this.pattern = patternFor(song, this.opts.pattern);
    this.rebuild();
    this.reset();
  }

  subscribe = (fn: () => void) => {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  };
  getVersion = () => this.version;
  private emit() {
    this.version++;
    this.listeners.forEach((fn) => fn());
  }

  get bpb(): number {
    return this.song.beatsPerBar;
  }
  get range(): [number, number] {
    const [a, b] = this.opts.loop ?? [0, this.song.bars.length - 1];
    return [a * this.bpb, (b + 1) * this.bpb];
  }
  /** segundos por tempo */
  get spb(): number {
    return 60 / this.opts.tempo;
  }

  private rebuild() {
    this.pattern = patternFor(this.song, this.opts.pattern);
    this.strokes = buildStrokes(this.song, this.pattern, { variants: this.opts.variants });
  }

  private reset() {
    const [a] = this.range;
    this.beat = a - this.bpb; // um compasso de contagem
    this.scheduledUntil = this.beat - 1e-6;
    this.anchor = null;
    this.lastSlot = -1;
  }

  setOptions(p: Partial<GuitarEngineOptions>) {
    const rebuild = p.pattern !== undefined || p.variants !== undefined;
    this.opts = { ...this.opts, ...p };
    if (rebuild) this.rebuild();
    this.cancelScheduled();
    this.anchor = null;
    this.scheduledUntil = this.beat;
    if (p.loop !== undefined) {
      this.status = 'idle';
      this.reset();
    }
    this.emit();
  }

  start() {
    if (this.status === 'finished' || this.status === 'idle') this.reset();
    this.status = 'playing';
    this.anchor = null;
    this.emit();
  }

  pause() {
    if (this.status !== 'playing') return;
    this.status = 'paused';
    this.cancelScheduled();
    this.scheduledUntil = this.beat;
    this.anchor = null;
    this.emit();
  }

  stop() {
    this.status = 'idle';
    this.cancelScheduled();
    this.reset();
    this.emit();
  }

  /** Vai para um compasso (pausado, com contagem ao continuar). */
  seekBar(bar: number) {
    this.cancelScheduled();
    const b = Math.max(0, Math.min(bar, this.song.bars.length - 1));
    this.beat = b * this.bpb;
    this.scheduledUntil = this.beat - 1e-6;
    this.anchor = null;
    if (this.status === 'playing') this.status = 'paused';
    this.emit();
  }

  private cancelScheduled() {
    const t = now();
    for (const s of this.scheduled) if (s.at > t + 0.005) s.v.stop(t);
    this.scheduled = [];
  }

  /** Chamar a cada quadro. */
  update() {
    if (this.status !== 'playing') return;
    const t = now();
    if (!this.anchor || t - (this.anchor.ctx + (this.beat - this.anchor.beat) * this.spb) > 1) this.anchor = { ctx: t + 0.05, beat: this.beat };
    this.beat = this.anchor.beat + Math.max(0, t - this.anchor.ctx) / this.spb;
    const [, end] = this.range;
    if (this.beat >= end) {
      if (this.opts.loop) {
        const [a] = this.range;
        this.anchor = { ctx: this.anchor.ctx + (end - this.anchor.beat) * this.spb, beat: a };
        this.beat = a + (this.beat - end);
        this.scheduledUntil = a - 1e-6;
        this.onLoop?.();
      } else {
        this.status = 'finished';
        this.emit();
        this.onEnd?.();
        return;
      }
    }
    this.schedule(t);
    const slot = Math.floor(this.beat * this.pattern.perBeat + 1e-6);
    if (slot !== this.lastSlot) {
      this.lastSlot = slot;
      this.emit();
    }
  }

  private toCtx(beat: number): number {
    return this.anchor!.ctx + (beat - this.anchor!.beat) * this.spb;
  }

  private schedule(ctxNow: number) {
    const horizon = this.beat + LOOKAHEAD / this.spb;
    const [start, end] = this.range;
    // metrônomo e contagem
    for (let b = Math.floor(this.scheduledUntil) + 1; b <= horizon && b < end; b++) {
      const counting = b < start;
      if (!counting && !this.opts.metronome) continue;
      const at = this.toCtx(b);
      if (at < ctxNow - 0.02) continue;
      const accent = (((b - start) % this.bpb) + this.bpb) % this.bpb === 0;
      this.scheduled.push({ v: click(at, accent), at });
    }
    // violão
    const vol = this.opts.mode === 'listen' ? 1 : this.opts.accompaniment;
    const melody = this.opts.melody && this.song.tab.length > 0;
    if (vol > 0.01 && melody) {
      for (const n of this.song.tab) {
        if (n.rest || n.beat <= this.scheduledUntil || n.beat > horizon || n.beat < start || n.beat >= end) continue;
        const at = this.toCtx(n.beat);
        if (at < ctxNow - 0.03) continue;
        this.scheduled.push({ v: playGuitarNote(n.midi, at, n.beats * this.spb * 0.95, 0.8 * vol), at });
      }
    }
    const chordVol = vol * (melody ? 0.4 : 1);
    if (chordVol > 0.01 && this.opts.chords) {
      for (const ev of this.strokes) {
        if (ev.beat <= this.scheduledUntil || ev.beat > horizon || ev.beat < start || ev.beat >= end) continue;
        const at = this.toCtx(ev.beat);
        if (at < ctxNow - 0.03) continue;
        if (ev.mute) this.scheduled.push({ v: playMute(at, 0.7 * chordVol), at });
        for (const n of ev.notes) {
          const when = at + n.delayMs / 1000;
          this.scheduled.push({ v: playGuitarNote(n.midi, when, n.beats * this.spb, n.vel * chordVol), at: when });
        }
      }
    }
    if (this.scheduled.length > 120) this.scheduled = this.scheduled.filter((s) => s.at > ctxNow - 0.1);
    this.scheduledUntil = horizon;
  }

  /** Nota da tablatura que soa agora (índice), ou -1. */
  tabIndex(): number {
    const b = this.beat;
    return this.song.tab.findIndex((n) => b >= n.beat - 1e-6 && b < n.beat + n.beats);
  }

  /** Onde estamos: compasso, casa da batida, acorde atual e o próximo. */
  position(): { bar: number; slot: number; beatInBar: number; chord: string; next: string | null; counting: boolean; countBeat: number } {
    const [start] = this.range;
    const counting = this.beat < start;
    const b = Math.max(start, this.beat);
    const bar = Math.min(this.song.bars.length - 1, Math.floor(b / this.bpb + 1e-9));
    const beatInBar = b - bar * this.bpb;
    const slot = Math.min(this.pattern.slots.length - 1, Math.floor(beatInBar * this.pattern.perBeat + 1e-6));
    const chord = chordAt(this.song, bar, beatInBar);
    let next: string | null = null;
    for (const ev of this.strokes) {
      if (ev.beat > b && ev.chord !== chord) {
        next = ev.chord;
        break;
      }
    }
    return { bar, slot, beatInBar, chord, next, counting, countBeat: counting ? Math.floor(this.beat - (start - this.bpb)) + 1 : 0 };
  }
}
