import { FFT } from './fft';

/**
 * Altura de uma nota só (afinador, melodia na tablatura): Método de McLeod (MPM, "A Smarter Way
 * to Find Pitch", 2005). Usa a autocorrelação normalizada (NSDF) no tempo do sinal — bem mais
 * precisa que o pico da FFT nas cordas graves (Mi2 = 82 Hz) — com interpolação parabólica.
 * É puro (sem Web Audio) para poder ser testado no Node.
 */

export interface PitchResult {
  freq: number;
  /** 0..1: quão periódico é o som (baixo = ruído, acorde ou nota morrendo) */
  clarity: number;
  midi: number;
  /** desvio em cents em relação à nota mais próxima */
  cents: number;
  rms: number;
}

export const freqToMidiFloat = (f: number, a4 = 440) => 69 + 12 * Math.log2(f / a4);

export class PitchDetector {
  readonly size: number;
  private fft: FFT;
  private nsdf: Float64Array;

  constructor(
    readonly sampleRate: number,
    size = 4096,
  ) {
    this.size = size;
    this.fft = new FFT(size * 2);
    this.nsdf = new Float64Array(size);
  }

  /**
   * Analisa as últimas `size` amostras de `buf`.
   * @param range faixa de frequências procurada (Hz)
   */
  detect(buf: ArrayLike<number>, range: [number, number] = [70, 1200], a4 = 440): PitchResult | null {
    const W = this.size;
    const off = buf.length - W;
    if (off < 0) return null;
    const { re, im } = this.fft;
    let energy = 0;
    let mean = 0;
    for (let i = 0; i < W; i++) mean += buf[off + i];
    mean /= W;
    for (let i = 0; i < W; i++) {
      const x = buf[off + i] - mean;
      re[i] = x;
      im[i] = 0;
      energy += x * x;
    }
    const rms = Math.sqrt(energy / W);
    if (rms < 1e-4) return null;
    for (let i = W; i < 2 * W; i++) {
      re[i] = 0;
      im[i] = 0;
    }
    // autocorrelação pela FFT: |X|² → transformada inversa
    this.fft.transform();
    for (let k = 0; k < 2 * W; k++) {
      re[k] = re[k] * re[k] + im[k] * im[k];
      im[k] = 0;
    }
    this.fft.transform(true);
    const n = 2 * W;
    // NSDF: 2 r(τ) / m(τ), com m(τ) = Σ x_j² + x_{j+τ}² (calculado de forma incremental)
    const nsdf = this.nsdf;
    let m = 2 * energy;
    const xAt = (i: number) => buf[off + i] - mean;
    const tauMax = Math.min(W - 1, Math.floor(this.sampleRate / range[0]));
    for (let tau = 0; tau <= tauMax; tau++) {
      if (tau > 0) {
        const a = xAt(tau - 1);
        const b = xAt(W - tau);
        m -= a * a + b * b;
      }
      nsdf[tau] = m > 1e-12 ? (2 * re[tau]) / n / m : 0;
    }
    // máximos-chave: o maior valor entre cada cruzamento positivo do zero e o próximo negativo
    const tauMin = Math.max(2, Math.floor(this.sampleRate / range[1]));
    const peaks: number[] = [];
    let tau = 1;
    while (tau < tauMax && nsdf[tau] > 0) tau++; // sai do lóbulo do τ=0
    while (tau < tauMax) {
      while (tau < tauMax && nsdf[tau] <= 0) tau++;
      let best = -1;
      while (tau < tauMax && nsdf[tau] > 0) {
        if (best < 0 || nsdf[tau] > nsdf[best]) best = tau;
        tau++;
      }
      if (best > 0 && best >= tauMin) peaks.push(best);
    }
    if (!peaks.length) return null;
    const highest = Math.max(...peaks.map((p) => nsdf[p]));
    const pick = peaks.find((p) => nsdf[p] >= 0.9 * highest)!;
    // interpolação parabólica
    const y0 = nsdf[pick - 1];
    const y1 = nsdf[pick];
    const y2 = nsdf[pick + 1] ?? y1;
    const den = y0 - 2 * y1 + y2;
    const shift = den !== 0 ? (0.5 * (y0 - y2)) / den : 0;
    const period = pick + Math.max(-0.5, Math.min(0.5, shift));
    const clarity = Math.min(1, y1 - 0.25 * (y0 - y2) * shift);
    const freq = this.sampleRate / period;
    const mf = freqToMidiFloat(freq, a4);
    const midi = Math.round(mf);
    return { freq, clarity, midi, cents: (mf - midi) * 100, rms };
  }
}

/** Mediana das últimas leituras (o ponteiro do afinador não pula). */
export class PitchSmoother {
  private hist: PitchResult[] = [];
  constructor(private readonly n = 5) {}
  push(r: PitchResult | null): PitchResult | null {
    if (!r) {
      this.hist = [];
      return null;
    }
    // mudou de nota: recomeça
    if (this.hist.length && Math.abs(this.hist[this.hist.length - 1].midi - r.midi) > 0) this.hist = [];
    this.hist.push(r);
    if (this.hist.length > this.n) this.hist.shift();
    const freqs = this.hist.map((h) => h.freq).sort((a, b) => a - b);
    const f = freqs[Math.floor(freqs.length / 2)];
    const mf = freqToMidiFloat(f);
    return { ...r, freq: f, midi: Math.round(mf), cents: (mf - Math.round(mf)) * 100 };
  }
}
