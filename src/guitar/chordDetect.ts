import { FFT } from '../audio/fft';
import { CHORDS, chordShape, chordShapes, shapeNotes, type ChordShape } from './chords';

/**
 * Conferir se o acorde tocado é o esperado, pelo microfone.
 *
 * Não tenta adivinhar "qualquer acorde": compara o som com o acorde esperado e com os
 * acordes parecidos do dicionário (perfil de classes de altura, "chroma"; Fujishima 1999).
 * O modelo de cada acorde usa as notas exatas da forma no braço e os harmônicos de cada
 * corda — por isso Dó × Lá menor ou Sol × Mi menor, que dividem duas notas, ainda se separam.
 * É puro (sem Web Audio) para poder ser testado no Node.
 */

const LO = 75;
const HI = 2600;
/** peso dos harmônicos de uma corda de nylon (o 1º é a fundamental) */
const HARM = [1, 0.85, 0.6, 0.45, 0.32, 0.24, 0, 0.14];

export type Chroma = Float64Array;

function norm(v: Float64Array): Float64Array {
  let s = 0;
  for (const x of v) s += x * x;
  const n = Math.sqrt(s) || 1;
  return v.map((x) => x / n);
}

/**
 * Tolerância (em semitons) para um pico contar para uma nota. Estreita de propósito: o 7º
 * harmônico de uma corda soa ~31 cents abaixo da 7ª menor e não pode virar "nota do acorde"
 * (senão Sol parece Sol com sétima e Mi parece Mi com sétima).
 */
const TOL = 0.28;

function addPeak(chroma: Float64Array, freq: number, weight: number, tuning = 0) {
  const m = 69 + 12 * Math.log2(freq / 440) - tuning;
  const r = Math.round(m);
  const d = Math.abs(m - r);
  const w = Math.max(0, 1 - (d / TOL) ** 2);
  if (w > 0) chroma[((r % 12) + 12) % 12] += w * weight;
}

/** Perfil esperado de um acorde tocado com esta forma (notas de cada corda + harmônicos). */
export function expectedChroma(shape: ChordShape): Chroma {
  const c = new Float64Array(12);
  for (const midi of shapeNotes(shape)) {
    if (midi === null) continue;
    const f0 = 440 * 2 ** ((midi - 69) / 12);
    HARM.forEach((a, k) => {
      const f = f0 * (k + 1);
      if (a > 0 && f >= LO && f <= HI) addPeak(c, f, Math.log1p(8 * a));
    });
  }
  return norm(c);
}

const models = new Map<string, Chroma>();
function model(name: string, variant = 0): Chroma | null {
  const key = name + '#' + variant;
  if (!models.has(key)) {
    const s = chordShape(name, variant);
    if (!s) return null;
    models.set(key, expectedChroma(s));
  }
  return models.get(key)!;
}

export const cosine = (a: ArrayLike<number>, b: ArrayLike<number>) => {
  let s = 0;
  for (let i = 0; i < 12; i++) s += a[i] * b[i];
  return s;
};

/** Um pico do espectro: frequência (Hz) e intensidade em relação ao ruído de fundo. */
export interface Peak {
  f: number;
  m: number;
}

export interface Analysis {
  chroma: Chroma;
  rms: number;
  tuning: number;
  peaks: Peak[];
}

export class ChromaAnalyzer {
  readonly size: number;
  private fft: FFT;
  private win: Float64Array;
  private mag: Float64Array;

  constructor(
    readonly sampleRate: number,
    size = 8192,
  ) {
    this.size = size;
    this.fft = new FFT(size);
    this.win = new Float64Array(size).map((_, i) => 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / (size - 1)));
    this.mag = new Float64Array(size / 2);
  }

  /**
   * Perfil (não normalizado) das últimas `size` amostras, a partir dos picos do espectro.
   * `tuning`: quanto o violão todo está fora do lá 440, em semitons (−0,5..0,5).
   * Devolve null se o som estiver baixo demais.
   */
  analyze(buf: ArrayLike<number>): Analysis | null {
    const { size, mag, sampleRate } = this;
    const off = buf.length - size;
    if (off < 0) return null;
    let e = 0;
    for (let i = off; i < buf.length; i++) e += buf[i] * buf[i];
    const rms = Math.sqrt(e / size);
    if (rms < 0.003) return null;
    this.fft.magnitudes(buf, this.win, mag, off);
    const binHz = sampleRate / size;
    const k0 = Math.max(2, Math.floor(LO / binHz));
    const k1 = Math.min(mag.length - 2, Math.ceil(HI / binHz));
    // piso de ruído: mediana da banda
    const band = Array.from(mag.subarray(k0, k1)).sort((a, b) => a - b);
    const floor = band[Math.floor(band.length / 2)] || 1e-9;
    let peak = 0;
    for (let k = k0; k <= k1; k++) peak = Math.max(peak, mag[k]);
    const minMag = Math.max(floor * 4, peak * 0.015);
    const peaks: { f: number; w: number; m: number }[] = [];
    for (let k = k0; k <= k1; k++) {
      const m = mag[k];
      if (m < minMag || m < mag[k - 1] || m < mag[k + 1]) continue;
      // interpolação parabólica (em log) da frequência do pico
      const a = Math.log(mag[k - 1] + 1e-12);
      const b = Math.log(m + 1e-12);
      const c = Math.log(mag[k + 1] + 1e-12);
      const den = a - 2 * b + c;
      const p = den !== 0 ? (0.5 * (a - c)) / den : 0;
      peaks.push({ f: (k + p) * binHz, w: Math.log1p(m / floor), m: m / floor });
    }
    // afinação geral do violão (todas as cordas um pouco baixas, por exemplo): média circular
    // do desvio de cada pico em relação ao semitom mais próximo
    let sx = 0;
    let sy = 0;
    for (const { f, w } of peaks) {
      const m = 12 * Math.log2(f / 440);
      const ang = 2 * Math.PI * (m - Math.round(m));
      sx += w * Math.cos(ang);
      sy += w * Math.sin(ang);
    }
    const tuning = peaks.length ? Math.atan2(sy, sx) / (2 * Math.PI) : 0;
    const chroma = new Float64Array(12);
    for (const { f, w } of peaks) addPeak(chroma, f, w, tuning);
    return { chroma, rms, tuning, peaks: peaks.map((p) => ({ f: p.f, m: p.m })) };
  }
}

export interface ChordMatch {
  chord: string;
  score: number;
}

/** Acordes com que o esperado pode ser confundido: todo o dicionário (forma principal). */
function candidates(target: string): string[] {
  return [target, ...Object.keys(CHORDS).filter((c) => c !== target)];
}

/**
 * Ordena os candidatos pela semelhança com o som. O esperado entra com a forma mostrada
 * (`variant`) ou, sem ela, com a melhor das suas formas (Sol com o Ré em cima também é Sol).
 */
export function rankChords(chroma: Chroma, target: string, variant?: number): ChordMatch[] {
  const obs = norm(chroma);
  const out: ChordMatch[] = [];
  for (const c of candidates(target)) {
    if (c === target) {
      const vs = variant !== undefined ? [variant] : (chordShapes(c) ?? []).map((_, i) => i);
      let best = -1;
      for (const v of vs) {
        const m = model(c, v);
        if (m) best = Math.max(best, cosine(obs, m));
      }
      if (best >= 0) out.push({ chord: c, score: best });
    } else {
      const m = model(c, 0);
      if (m) out.push({ chord: c, score: cosine(obs, m) });
    }
  }
  return out.sort((a, b) => b.score - a.score);
}

export interface ChordVerdict {
  ok: boolean;
  /** semelhança com o esperado (0..1) */
  score: number;
  /** o acorde do dicionário que mais se parece com o som */
  heard: string;
  /** o som parecia um acorde (e não ruído ou uma nota solta) */
  confident: boolean;
}

export const MIN_SCORE = 0.8;
/** empate técnico com um acorde vizinho (ex.: Fá e Fá com sétima maior num ambiente ruidoso) */
const TIE = 0.006;

/**
 * Veredito sobre o acorde esperado. Aceita quando o esperado é o mais parecido (ou empata
 * com um acorde quase igual, como Dó e Dó com nona) e a semelhança passa do mínimo.
 */
export function judgeChord(chroma: Chroma, target: string, variant?: number): ChordVerdict {
  const ranked = rankChords(chroma, target, variant);
  const t = ranked.find((r) => r.chord === target);
  if (!t) return { ok: false, score: 0, heard: ranked[0]?.chord ?? '', confident: false };
  const best = ranked[0];
  const ok = t.score >= MIN_SCORE && (best.chord === target || best.score - t.score < TIE);
  return { ok, score: t.score, heard: best.chord, confident: best.score >= 0.7 };
}

const cents = (a: number, b: number) => Math.abs(1200 * Math.log2(a / b));

/**
 * Quanto cada corda do acorde aparece no som: a intensidade do maior pico perto da
 * fundamental ou do 2º/3º harmônico daquela corda. Só usa parciais que nenhuma outra corda
 * produz (no Dó, o Dó da 2ª corda é a oitava do Dó da 5ª — não dá para separar); a corda
 * sem nenhum parcial só dela fica `undefined` (não dá para saber). `null` = corda que não se toca.
 */
export function stringEvidence(peaks: Peak[], tuning: number, shape: ChordShape): (number | null | undefined)[] {
  const freqs = shapeNotes(shape).map((m) => (m === null ? null : 440 * 2 ** ((m - 69 + tuning) / 12)));
  return freqs.map((f, i) => {
    if (f === null) return null;
    let best: number | undefined;
    for (let k = 1; k <= 3; k++) {
      const fk = f * k;
      if (fk > HI) break;
      const shared = freqs.some((g, j) => {
        if (j === i || g === null) return false;
        for (let h = 1; h <= 8; h++) if (cents(g * h, fk) < 45) return true;
        return false;
      });
      if (shared) continue;
      let m = 0;
      for (const p of peaks) if (cents(p.f, fk) < 45) m = Math.max(m, p.m);
      best = Math.max(best ?? 0, m);
    }
    return best;
  });
}

/** Soma a evidência de cada corda ao longo de vários quadros. */
export class StringAccumulator {
  private sum: (number | null | undefined)[];
  constructor(readonly shape: ChordShape) {
    this.sum = shape.frets.map((f) => (f === null ? null : undefined));
  }
  add(a: Pick<Analysis, 'peaks' | 'tuning'>) {
    stringEvidence(a.peaks, a.tuning, this.shape).forEach((e, i) => {
      if (typeof e === 'number') this.sum[i] = ((this.sum[i] as number | undefined) ?? 0) + e;
    });
  }
  /**
   * Cordas que parecem não ter soado (índices, 0 = 6ª corda): bem mais fracas que as outras.
   * As duas mais graves só contam se soarem quase nada (microfones de celular e notebook
   * captam mal os graves).
   */
  quiet(): number[] {
    const known = this.sum.flatMap((v, i) => (typeof v === 'number' ? [{ v, i }] : []));
    if (known.length < 2) return [];
    const sorted = known.map((k) => k.v).sort((a, b) => a - b);
    const ref = sorted[Math.floor(sorted.length / 2)];
    if (ref <= 0) return [];
    return known.filter(({ v, i }) => v < ref * (i <= 1 ? 0.03 : 0.1)).map((k) => k.i);
  }
  reset() {
    this.sum = this.shape.frets.map((f) => (f === null ? null : undefined));
  }
}

/** Soma perfis de vários quadros (ex.: os 300 ms depois de uma batida). */
export class ChromaAccumulator {
  private sum = new Float64Array(12);
  frames = 0;
  add(c: Chroma) {
    for (let i = 0; i < 12; i++) this.sum[i] += c[i];
    this.frames++;
  }
  get chroma(): Chroma {
    return this.sum;
  }
  reset() {
    this.sum.fill(0);
    this.frames = 0;
  }
}
