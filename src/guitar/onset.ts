import { FFT } from '../audio/fft';

/**
 * Detecta ataques (batidas e cordas dedilhadas) no som do microfone, com o instante de cada um
 * no relógio de áudio. Fluxo espectral em bandas logarítmicas com compressão logarítmica e
 * comparação com dois quadros atrás (Dixon 2006; Böck & Widmer 2013, "SuperFlux"), limiar
 * adaptativo (mediana recente + uma fração da força típica dos ataques) e pico local.
 *
 * Só olha de 80 Hz a 4 kHz: um clique de metrônomo agudo (acima de 6 kHz, com ataque suave)
 * não conta como batida. Recebe as últimas amostras do microfone a cada leitura (que se
 * sobrepõem) e processa só as novas. É puro (sem Web Audio) para poder ser testado no Node.
 */

const FRAME = 1024;
const HOP = 256;
const LO = 80;
const HI = 4000;
const BANDS_PER_OCTAVE = 6;
/** quadros somados para ver uma batida inteira (6 × 5,3 ms) */
const SUM = 6;
/** soma mínima do fluxo para contar como batida */
const MIN_SUM = 0.3;
/** quadros guardados para hitNear (~3 s) */
const HISTORY = 600;
/** soma de magnitudes de uma banda para um som bem baixo (seno de amplitude ~0,002) */
const QUIET = 0.5;

export interface OnsetOptions {
  /** multiplica o limiar (mais alto = menos sensível) */
  sensitivity?: number;
  /** intervalo mínimo entre dois ataques (s) */
  refractory?: number;
}

interface FluxFrame {
  v: number;
  t: number;
  rms: number;
}

export class OnsetTracker {
  private fft = new FFT(FRAME);
  private win = new Float64Array(FRAME).map((_, i) => 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / (FRAME - 1)));
  private mag = new Float64Array(FRAME / 2);
  /** primeiro bin de cada banda (a última entrada fecha a última banda) */
  private edges: number[] = [];
  private hist: Float64Array[] = [];
  private tail = new Float32Array(0);
  /** índice absoluto da primeira amostra de `tail` */
  private tailStart = 0;
  private total = 0;
  private lastTime: number | null = null;
  private flux: FluxFrame[] = [];
  private lastOnset = -Infinity;
  /** nível recente do som (para a compressão não depender do volume do microfone) */
  private level = 0;
  /** força típica das últimas batidas */
  private strength = 0;
  private sums: number[] = [];
  private history: { t: number; s: number; med: number; rms: number }[] = [];
  private floor: Float64Array | null = null;
  private burst = false;
  private burstPeak = 0;
  readonly sensitivity: number;
  readonly refractory: number;

  constructor(
    readonly sampleRate: number,
    opts: OnsetOptions = {},
  ) {
    const binHz = sampleRate / FRAME;
    const n = Math.ceil(Math.log2(HI / LO) * BANDS_PER_OCTAVE);
    let prev = -1;
    for (let b = 0; b <= n; b++) {
      const k = Math.round((LO * 2 ** (b / BANDS_PER_OCTAVE)) / binHz);
      if (k > prev) this.edges.push(k);
      prev = k;
    }
    this.sensitivity = opts.sensitivity ?? 1;
    this.refractory = opts.refractory ?? 0.09;
  }

  reset() {
    this.tail = new Float32Array(0);
    this.lastTime = null;
    this.flux = [];
    this.hist = [];
    this.sums = [];
  }

  /**
   * @param buf as últimas amostras do microfone (a mais nova no fim)
   * @param time instante (relógio de áudio) da amostra mais nova
   * @returns instantes dos ataques encontrados nesta leitura
   */
  process(buf: ArrayLike<number>, time: number): number[] {
    const sr = this.sampleRate;
    let fresh = this.lastTime === null ? Math.min(buf.length, FRAME) : Math.round((time - this.lastTime) * sr);
    if (fresh <= 0) return [];
    if (fresh > buf.length) {
      // perdemos amostras (aba em segundo plano): recomeça a análise
      fresh = buf.length;
      this.tail = new Float32Array(0);
      this.hist = [];
      this.flux = [];
      this.sums = [];
    }
    this.lastTime = time;
    if (this.tail.length === 0) this.tailStart = this.total;
    const next = new Float32Array(this.tail.length + fresh);
    next.set(this.tail);
    for (let i = 0; i < fresh; i++) next[this.tail.length + i] = buf[buf.length - fresh + i];
    this.tail = next;
    this.total += fresh;

    const out: number[] = [];
    let pos = 0;
    while (pos + FRAME <= this.tail.length) {
      const t = time - (this.total - (this.tailStart + pos + FRAME / 2)) / sr;
      const onset = this.frame(this.tail, pos, t);
      if (onset !== null) out.push(onset);
      pos += HOP;
    }
    this.tail = this.tail.slice(pos);
    this.tailStart += pos;
    return out;
  }

  private frame(x: Float32Array, pos: number, t: number): number | null {
    const { mag, edges } = this;
    let v = 0;
    this.fft.magnitudes(x, this.win, mag, pos);
    let e = 0;
    for (let i = pos; i < pos + FRAME; i++) e += x[i] * x[i];
    const rms = Math.sqrt(e / FRAME);

    const nb = edges.length - 1;
    const band = new Float64Array(nb);
    let top = 0;
    for (let b = 0; b < nb; b++) {
      let s = 0;
      for (let k = edges[b]; k < Math.max(edges[b + 1], edges[b] + 1); k++) s += mag[k];
      band[b] = s;
      top = Math.max(top, s);
    }
    // nível que sobe na hora e desce devagar (~1 s); a compressão ignora o que estiver 40 dB
    // abaixo dele ou abaixo de um som bem baixo (senão ruído e vazamentos viram "ataques")
    this.level = Math.max(top, this.level * 0.995);
    if (!this.floor || this.floor.length !== nb) this.floor = Float64Array.from(band);
    for (let b = 0; b < nb; b++) {
      // ruído de fundo de cada banda: segue o mínimo e sobe devagar (~30%/s)
      const fl = (this.floor[b] = Math.min(band[b], this.floor[b] * 1.0015) || band[b]);
      const eps = Math.max(this.level * 0.01, fl * 3, QUIET);
      band[b] = Math.log(eps + band[b]) - Math.log(eps);
    }

    const ref = this.hist.length >= 2 ? this.hist[this.hist.length - 2] : null;
    if (ref) {
      for (let b = 0; b < nb; b++) {
        // compara com o vizinho mais forte do quadro de referência (SuperFlux): tolera vibrato
        const r = Math.max(ref[b], b > 0 ? ref[b - 1] : 0, b < nb - 1 ? ref[b + 1] : 0);
        v += Math.max(0, band[b] - r);
      }
      v /= nb;
    }
    this.hist.push(band);
    if (this.hist.length > 3) this.hist.shift();

    if (!ref) return null;

    this.strength *= 0.999; // esquece aos poucos (meia-vida ~3,5 s)
    this.flux.push({ v, t, rms });
    if (this.flux.length > 80) this.flux.shift();
    return this.pick();
  }

  /** Primeira corda da janela que termina no quadro n: o quadro mais antigo com fluxo relevante. */
  private firstOf(n: number): number {
    const F = this.flux;
    let top = 0;
    for (let i = n - SUM + 1; i <= n; i++) top = Math.max(top, F[i].v);
    for (let i = n - SUM + 1; i <= n; i++) if (F[i].v >= top * 0.35) return F[i].t;
    return F[n].t;
  }

  /**
   * Procura a batida mais forte entre t0 e t1 (s), com um limiar mais baixo que o da detecção
   * livre: serve quando já se sabe quando a batida deveria vir (treino de batida no tempo).
   * Assim pega a batida para cima fraca logo depois de uma para baixo, sem inventar batidas
   * no resto do tempo. Devolve o instante da primeira corda, ou null.
   * `strict`: usa o limiar da detecção livre (para conferir se tocou onde não devia — o som que
   * continua de uma batida anterior não pode virar uma batida a mais).
   */
  hitNear(t0: number, t1: number, strict = false): { t: number; strength: number } | null {
    let best: { t: number; s: number; med: number; rms: number } | null = null;
    for (const h of this.history) if (h.t >= t0 && h.t <= t1 && (!best || h.s - h.med > best.s - best.med)) best = h;
    if (!best || best.rms < 0.003) return null;
    const thr = strict ? best.med * 1.5 + Math.max(MIN_SUM, this.strength * 0.3) : best.med * 1.3 + Math.max(MIN_SUM * 0.6, this.strength * 0.12);
    if (best.s < thr) return null;
    return { t: best.t, strength: this.strength ? best.s / this.strength : 1 };
  }

  /**
   * Uma batida dura de 20 a 120 ms (uma corda depois da outra), então o fluxo é somado em
   * janelas de ~32 ms. Dispara quando essa soma passa do limiar (mediana recente × 1,5 + uma
   * fração da força típica das batidas) e marca o instante na primeira corda do rasgueado.
   */
  private pick(): number | null {
    const F = this.flux;
    const n = F.length - 1;
    if (n < SUM) return null;
    let s = 0;
    for (let i = n - SUM + 1; i <= n; i++) s += F[i].v;
    this.sums.push(s);
    if (this.sums.length > 60) this.sums.shift();
    const prevSums = this.sums.slice(0, Math.max(0, this.sums.length - SUM)).sort((a, b) => a - b);
    const med = prevSums.length ? prevSums[Math.floor(prevSums.length / 2)] : 0;
    this.history.push({ t: this.firstOf(n), s, med, rms: F[n].rms });
    if (this.history.length > HISTORY) this.history.shift();
    if (F[n].t - this.lastOnset < this.refractory) {
      // ainda dentro da mesma batida: acompanha o pico para medir a força
      if (this.burst) this.burstPeak = Math.max(this.burstPeak, s);
      return null;
    }
    if (this.burst) {
      this.burst = false;
      this.strength = this.strength ? this.strength * 0.8 + Math.min(this.burstPeak, this.strength * 2) * 0.2 : Math.min(this.burstPeak, 2);
    }
    const thr = (med * 1.5 + Math.max(MIN_SUM, this.strength * 0.3)) * this.sensitivity;
    if (s < thr) return null;
    let rms = 0;
    for (let i = n - SUM + 1; i <= n; i++) rms = Math.max(rms, F[i].rms);
    if (rms < 0.003) return null;
    const t = this.firstOf(n);
    this.lastOnset = t;
    this.burst = true;
    this.burstPeak = s;
    return t;
  }
}
