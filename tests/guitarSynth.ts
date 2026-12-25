/**
 * Som de violão para os testes: amostras reais de nylon (public/samples) afinadas por
 * reamostragem até a nota exata e somadas em rasgueado (uma corda após a outra).
 */
import { execFileSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { chordShape, shapeNotes } from '../src/guitar/chords';

export const SR = 48000;
const DIR = 'public/samples/guitar-nylon';
const ROOTS = [40, 43, 46, 49, 52, 55, 58, 61, 64, 67, 70, 73, 76, 79, 82, 85, 88];

export const hasFfmpeg = (() => {
  try {
    execFileSync('ffmpeg', ['-version'], { stdio: 'ignore' });
    return existsSync(`${DIR}/40.mp3`);
  } catch {
    return false;
  }
})();

const cache = new Map<number, Float32Array>();
function sample(root: number): Float32Array {
  if (!cache.has(root)) {
    const raw = execFileSync('ffmpeg', ['-v', 'quiet', '-i', `${DIR}/${root}.mp3`, '-ac', '1', '-ar', String(SR), '-f', 'f32le', '-']);
    cache.set(root, new Float32Array(raw.buffer, raw.byteOffset, raw.byteLength / 4));
  }
  return cache.get(root)!;
}

/** Uma nota (MIDI) a partir da amostra mais próxima, reamostrada até a altura exata. */
export function note(midi: number, seconds = 2): Float32Array {
  const root = ROOTS.reduce((a, b) => (Math.abs(b - midi) < Math.abs(a - midi) ? b : a));
  const src = sample(root);
  const ratio = 2 ** ((midi - root) / 12);
  const n = Math.min(Math.round(SR * seconds), Math.floor((src.length - 2) / ratio));
  const out = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const x = i * ratio;
    const j = Math.floor(x);
    const f = x - j;
    out[i] = src[j] * (1 - f) + src[j + 1] * f;
  }
  // termina com 30 ms de abafamento (um corte seco viraria um "ataque" falso)
  const fade = Math.min(n, Math.round(0.03 * SR));
  for (let i = 0; i < fade; i++) out[n - 1 - i] *= i / fade;
  return out;
}

export interface StrumOpts {
  /** intervalo entre cordas (s) */
  spread?: number;
  /** 'down' = da 6ª para a 1ª */
  dir?: 'down' | 'up';
  gain?: number;
  seconds?: number;
}

/** Notas de um acorde do dicionário (sem as cordas que não soam). */
export function chordMidis(name: string, variant = 0): number[] {
  const s = chordShape(name, variant);
  if (!s) throw new Error('acorde desconhecido: ' + name);
  return shapeNotes(s).filter((m): m is number => m !== null);
}

/** Soma `midis` em `out` a partir de `at` (s), uma corda após a outra. */
export function strumInto(out: Float32Array, at: number, midis: number[], opts: StrumOpts = {}) {
  const spread = opts.spread ?? 0.012;
  const order = opts.dir === 'up' ? [...midis].reverse() : midis;
  const g = (opts.gain ?? 0.5) / Math.sqrt(midis.length);
  order.forEach((m, k) => {
    const s = note(m, opts.seconds ?? 2);
    const start = Math.round((at + k * spread) * SR);
    for (let i = 0; i < s.length && start + i < out.length; i++) {
      out[start + i] += s[i] * g;
    }
  });
}

/** Um rasgueado isolado de um acorde. */
export function strum(name: string, opts: StrumOpts & { variant?: number } = {}): Float32Array {
  const out = new Float32Array(Math.round(SR * (opts.seconds ?? 2)));
  strumInto(out, 0.02, chordMidis(name, opts.variant), opts);
  return out;
}

/** Ruído pseudoaleatório reprodutível. */
export function noise(n: number, amp: number, seed = 1): Float32Array {
  let s = seed >>> 0 || 1;
  const out = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    s ^= s << 13;
    s ^= s >>> 17;
    s ^= s << 5;
    out[i] = ((s >>> 0) / 4294967296 - 0.5) * 2 * amp;
  }
  return out;
}

/** Clique de metrônomo agudo (como o do treino de batida). */
export function clickInto(out: Float32Array, at: number, freq = 6500, gain = 0.4) {
  const start = Math.round(at * SR);
  const n = Math.round(0.03 * SR);
  const att = 0.002 * SR;
  for (let i = 0; i < n && start + i < out.length; i++) {
    const t = i / SR;
    const env = i < att ? 0.5 - 0.5 * Math.cos((Math.PI * i) / att) : Math.exp(-(t - 0.002) / 0.006);
    out[start + i] += gain * Math.sin(2 * Math.PI * freq * t) * env;
  }
}

export function mix(a: Float32Array, b: Float32Array): Float32Array {
  const out = new Float32Array(Math.max(a.length, b.length));
  for (let i = 0; i < out.length; i++) out[i] = (a[i] ?? 0) + (b[i] ?? 0);
  return out;
}

export interface StrumEvent {
  /** instante da batida (s): quando a primeira corda é tocada */
  t: number;
  chord: string;
  dir?: 'down' | 'up';
  /** quais cordas a mão pega: todas, só as 4 agudas ou só as 3 graves */
  strings?: 'all' | 'treble' | 'bass';
  gain?: number;
  spread?: number;
}

/**
 * Uma levada inteira, como num violão de verdade: cada corda é um oscilador só — quando é
 * tocada de novo (ou o acorde muda), o som anterior daquela corda para.
 */
export function renderStrums(events: StrumEvent[], seconds: number): Float32Array {
  const out = new Float32Array(Math.round(SR * seconds));
  type Hit = { s: number; at: number; midi: number; gain: number };
  const hits: Hit[] = [];
  for (const ev of [...events].sort((a, b) => a.t - b.t)) {
    const shape = chordShape(ev.chord);
    if (!shape) throw new Error('acorde desconhecido: ' + ev.chord);
    const notes = shapeNotes(shape);
    let idx = notes.flatMap((m, i) => (m === null ? [] : [i]));
    if (ev.strings === 'treble') idx = idx.filter((i) => i >= 2);
    if (ev.strings === 'bass') idx = idx.slice(0, 3);
    if (ev.dir === 'up') idx.reverse();
    const spread = ev.spread ?? (ev.dir === 'up' ? 0.008 : 0.012);
    const g = (ev.gain ?? 0.5) / Math.sqrt(idx.length);
    idx.forEach((s, k) => hits.push({ s, at: ev.t + k * spread, midi: notes[s]!, gain: g }));
    // as cordas que o acorde novo não toca (ou abafa) param quando a mão muda de acorde
    notes.forEach((m, s) => {
      if (m === null) hits.push({ s, at: ev.t, midi: -1, gain: 0 });
    });
  }
  hits.sort((a, b) => a.at - b.at);
  hits.forEach((h, n) => {
    if (h.midi < 0) return;
    const next = hits.slice(n + 1).find((o) => o.s === h.s);
    const len = next ? next.at - h.at : seconds - h.at;
    const s = note(h.midi, Math.min(len + 0.01, 3));
    const start = Math.round(h.at * SR);
    const end = Math.min(s.length, Math.round(len * SR));
    const fade = Math.round(0.004 * SR);
    for (let i = 0; i < end && start + i < out.length; i++) {
      const tailGain = i > end - fade ? (end - i) / fade : 1;
      out[start + i] += s[i] * h.gain * tailGain;
    }
  });
  return out;
}

/** Dedilhado: cada evento toca uma corda só (índice 0 = 6ª corda) do acorde; a corda anterior para quando é tocada de novo. */
export function renderPlucks(events: { t: number; chord: string; string: number; gain?: number }[], seconds: number): Float32Array {
  const out = new Float32Array(Math.round(SR * seconds));
  const hits = events
    .map((ev) => {
      const m = shapeNotes(chordShape(ev.chord)!)[ev.string];
      if (m === null) throw new Error(`corda ${ev.string} não soa em ${ev.chord}`);
      return { s: ev.string, at: ev.t, midi: m, gain: ev.gain ?? 0.35 };
    })
    .sort((a, b) => a.at - b.at);
  hits.forEach((h, n) => {
    const next = hits.slice(n + 1).find((o) => o.s === h.s);
    const len = next ? next.at - h.at : seconds - h.at;
    const s = note(h.midi, Math.min(len + 0.01, 3));
    const start = Math.round(h.at * SR);
    const end = Math.min(s.length, Math.round(len * SR));
    const fade = Math.round(0.004 * SR);
    for (let i = 0; i < end && start + i < out.length; i++) out[start + i] += s[i] * h.gain * (i > end - fade ? (end - i) / fade : 1);
  });
  return out;
}
