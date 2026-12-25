import { audioCtx } from './context';
import type { Voice } from './piano';

/**
 * Violão de nylon amostrado (FluidR3_GM, CC BY 3.0 — mesma fonte do piano).
 * Uma amostra a cada 3 semitons, de Mi2 a Mi6; as notas intermediárias são transpostas.
 */
const FIRST = 40;
const LAST = 88;
const STEP = 3;

const buffers = new Map<number, AudioBuffer>();
const loading = new Map<number, Promise<AudioBuffer | null>>();
let master: GainNode | null = null;
let volume = 0.9;

function out(): GainNode {
  const ctx = audioCtx();
  if (!master) {
    master = ctx.createGain();
    master.gain.value = volume;
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -14;
    comp.ratio.value = 3;
    master.connect(comp).connect(ctx.destination);
  }
  return master;
}

export function setGuitarVolume(v: number) {
  volume = v;
  if (master) master.gain.value = v;
}

function nearest(midi: number): number {
  const m = Math.max(FIRST, Math.min(LAST, midi));
  return FIRST + Math.round((m - FIRST) / STEP) * STEP;
}

function load(s: number): Promise<AudioBuffer | null> {
  if (buffers.has(s)) return Promise.resolve(buffers.get(s)!);
  if (loading.has(s)) return loading.get(s)!;
  const p = fetch(`${import.meta.env.BASE_URL}samples/guitar-nylon/${s}.mp3`)
    .then((r) => {
      if (!r.ok) throw new Error(String(r.status));
      return r.arrayBuffer();
    })
    .then((ab) => audioCtx().decodeAudioData(ab))
    .then((buf) => {
      buffers.set(s, buf);
      return buf;
    })
    .catch(() => null);
  loading.set(s, p);
  return p;
}

/** Carrega as amostras do violão (toda a extensão: são só 17 arquivos pequenos). */
export async function preloadGuitar(): Promise<void> {
  const all: Promise<unknown>[] = [];
  for (let s = FIRST; s <= LAST; s += STEP) all.push(load(s));
  await Promise.all(all);
}

/** Corda dedilhada sintetizada (enquanto as amostras carregam). */
function pluckFallback(midi: number, when: number, dur: number, vel: number): Voice {
  const ctx = audioCtx();
  const f = 440 * Math.pow(2, (midi - 69) / 12);
  const g = ctx.createGain();
  g.gain.setValueAtTime(0, when);
  g.gain.linearRampToValueAtTime(0.3 * vel, when + 0.004);
  g.gain.exponentialRampToValueAtTime(0.001 + 0.01 * vel, when + Math.max(0.3, Math.min(dur, 2.5)));
  const lp = ctx.createBiquadFilter();
  lp.type = 'lowpass';
  lp.frequency.value = Math.min(6000, f * 6);
  g.connect(lp).connect(out());
  const o = ctx.createOscillator();
  o.type = 'triangle';
  o.frequency.value = f;
  o.connect(g);
  o.start(when);
  o.stop(when + dur + 0.4);
  return {
    stop(t = ctx.currentTime) {
      g.gain.cancelScheduledValues(t);
      g.gain.setTargetAtTime(0, t, 0.04);
      try {
        o.stop(t + 0.2);
      } catch {
        /* já parado */
      }
    },
  };
}

/** Toca uma nota de violão. `when` no relógio do AudioContext; `dur` em segundos. */
export function playGuitarNote(midi: number, when?: number, dur = 1.5, velocity = 0.7): Voice {
  const ctx = audioCtx();
  const t = when ?? ctx.currentTime;
  const s = nearest(midi);
  const buf = buffers.get(s);
  if (!buf) {
    void load(s);
    return pluckFallback(midi, t, dur, velocity);
  }
  const src = ctx.createBufferSource();
  src.buffer = buf;
  src.playbackRate.value = Math.pow(2, (midi - s) / 12);
  const g = ctx.createGain();
  const peak = 0.25 + 0.75 * velocity;
  g.gain.setValueAtTime(peak, t);
  const release = t + Math.max(0.06, dur);
  g.gain.setValueAtTime(peak, release);
  g.gain.setTargetAtTime(0, release, 0.06);
  src.connect(g).connect(out());
  src.start(t);
  src.stop(release + 0.6);
  return {
    stop(at = ctx.currentTime) {
      g.gain.cancelScheduledValues(at);
      g.gain.setTargetAtTime(0, at, 0.05);
      try {
        src.stop(at + 0.4);
      } catch {
        /* já parado */
      }
    },
  };
}

let noise: AudioBuffer | null = null;

/** Batida abafada ("chuck"): estalo curto das cordas abafadas pela mão. */
export function playMute(when?: number, velocity = 0.7): Voice {
  const ctx = audioCtx();
  const t = when ?? ctx.currentTime;
  if (!noise) {
    noise = ctx.createBuffer(1, Math.round(ctx.sampleRate * 0.12), ctx.sampleRate);
    const d = noise.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * Math.exp(-i / (ctx.sampleRate * 0.018));
  }
  const src = ctx.createBufferSource();
  src.buffer = noise;
  const bp = ctx.createBiquadFilter();
  bp.type = 'bandpass';
  bp.frequency.value = 1800;
  bp.Q.value = 0.8;
  const g = ctx.createGain();
  g.gain.value = 0.9 * velocity;
  src.connect(bp).connect(g).connect(out());
  src.start(t);
  return {
    stop(at = ctx.currentTime) {
      try {
        src.stop(at);
      } catch {
        /* já parado */
      }
    },
  };
}
