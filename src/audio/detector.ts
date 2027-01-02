import { FFT, hann } from './fft';
import { ChordFit } from './chordFit';

/**
 * Detector polifônico de notas de piano a partir do microfone.
 *
 * Baseado em "soma de amplitudes harmônicas" com estimação iterativa e cancelamento
 * (Klapuri, ISMIR 2006), com branqueamento espectral, mais:
 *  - normalização pela mediana do espectro (independe do volume do microfone);
 *  - inarmonicidade das cordas do piano (parciais esticados);
 *  - detecção de ataque por nota usando uma janela curta (re-toques da mesma tecla).
 *
 * É puro (sem Web Audio) para poder ser testado no Node.
 */

export interface DetectorOptions {
  sampleRate: number;
  minMidi?: number;
  maxMidi?: number;
  /** 0 (menos sensível, menos falsos positivos) .. 1 (mais sensível) */
  sensitivity?: number;
  maxPolyphony?: number;
  a4?: number;
}

export interface NoteOnset {
  midi: number;
  time: number;
  strength: number;
}

export interface DetectorFrame {
  time: number;
  rms: number;
  gated: boolean;
  active: number[];
  onsets: NoteOnset[];
  /** saliência normalizada por nota (índice = midi - minMidi), para visualização */
  salience: Float64Array;
  /** estimativa monofônica (nota mais forte) com desvio em cents */
  top?: { midi: number; cents: number; freq: number };
}

interface Partial {
  /** bins onde o pico do parcial pode estar (com folga para a afinação) */
  lo: number;
  hi: number;
  /** faixa esperada (Hz): do harmônico exato ao "esticado" pela inarmonicidade */
  fLo: number;
  fHi: number;
  g: number;
  pen: number;
}

interface Candidate {
  midi: number;
  f0: number;
  partials: Partial[];
  gSum: number;
}

const EVID_OFFSET = Math.log(2.2); // picos de ruído ficam ~2x a mediana
const EVID_CAP = 3.2;
const STRONG_PARTIAL = 6; // parcial "forte" (x mediana)
const MAX_PARTIALS = 12;
// um parcial só conta se houver um pico de verdade perto da frequência certa (cents)
const TOL_IN = 22;
const TOL_OUT = 45;
const CENTS = 1200 / Math.LN2;
const MAX_TUNING = 50; // desafinação geral do instrumento que o detector acompanha (cents)
const DYN_FLOOR = Math.pow(10, -50 / 20); // ignora o que está 50 dB abaixo do pico
const CANCEL_SLACK = 1.5;
const HARMONIC_REL = 0.75; // nota em posição de harmônico precisa de 75% da saliência da principal
const SIDE_LOBE = Math.pow(10, -26 / 20);
const RISE_PARTIALS = 4;
const RISE_LOOKBACK: [number, number] = [0.04, 0.2];
const RISE_EPISODE_GAP = 0.1;
const ONSET_DELAY = 0.07; // atraso médio entre o ataque real e a detecção (compensado)
const ONSET_MIN_REL = 0.03; // energia mínima (vs. nota mais forte) para um ataque contar
const RISE_NEW = 2.5; // +4 dB em ~100 ms
const RISE_RESTRIKE = 3.5; // re-toque de nota que já soa
const RESTRIKE_PEAK_FRAC = 0.2; // re-toque precisa atingir 20% (-7 dB) do pico do ataque anterior
const ATTACK_FILL = 0.08; // depois de avisar um ataque, a janela ainda leva este tempo (s) para se encher com ele
const NOISE_RISE = 0.02; // subida do piso de ruído por segundo
// nota pedida pela partitura: limites mais baixos, porque só se confere uma hipótese
/** num acorde: abaixo disso a nota pedida é só harmônico das outras; acima de SURE, soou com certeza */
const SHARE_MIN = 0.1;
const SHARE_SURE = 0.25;
const CHORD_WAIT = 0.05;
/** a divisão do acorde é feita até este tempo depois do último ataque (s) */
const SHARE_FOR = 0.45;
/** parte própria mantida por este tempo: a nota vale mesmo sem ataque nítido (s) */
const SURE_HOLD = 0.1;
/** tempo para a janela separar teclas vizinhas depois de um ataque (s) */
const SETTLE = 0.06;
/** por quanto tempo uma nota já tocada ainda entra na conta do acorde seguinte (s) */
const STILL_RINGING = 2.5;
const RISE_ASKED = 2;
const ONSET_MIN_ASKED = 0.004;
const RESTRIKE_PEAK_ASKED = 0.04;
const ASKED_PARTIAL = 3;
const MISSING_PENALTY_LOW = 0.6; // parcial 1..3 ausente
const MISSING_PENALTY_HIGH = 0.12;
const MIN_PEAK_REL = Math.pow(10, -28 / 20); // nota precisa ter parcial a até 28 dB do pico

/** Intervalos (semitons) dos harmônicos 2..16, já com o "esticamento" típico do piano. */
const HARMONIC_INTERVALS: number[] = [];
for (let h = 2; h <= 16; h++) {
  const B = 0.0003;
  HARMONIC_INTERVALS.push(12 * Math.log2(h) + 12 * Math.log2(Math.sqrt(1 + B * h * h)));
}

/** `upper` está a um intervalo que coincide com um harmônico de `lower`? */
export function isHarmonicOf(upper: number, lower: number): boolean {
  const d = upper - lower;
  if (d < 11) return false;
  return HARMONIC_INTERVALS.some((x) => Math.abs(d - x) <= 0.6);
}

/** Oitavas, quintas, quartas…: notas com parciais graves em comum. */
function sharesPartials(a: number, b: number): boolean {
  const d = Math.abs(a - b);
  return d === 5 || d === 7 || isHarmonicOf(Math.max(a, b), Math.min(a, b));
}

export class NoteDetector {
  readonly sampleRate: number;
  readonly nLong: number;
  readonly nShort: number;
  readonly minMidi: number;
  readonly maxMidi: number;
  sensitivity: number;
  maxPolyphony: number;

  private fftLong: FFT;
  private winLong: Float64Array;
  private magLong: Float64Array;
  private white: Float64Array;
  private resid: Float64Array;
  private gammaK: Float64Array;
  /** frequência (Hz) do pico em cada bin; 0 onde não há pico */
  private peakHz: Float64Array;
  /** por nota e parcial: bin do pico (-1 = ausente) e peso 0..1 (1 = na frequência certa) */
  private pkBin: Int32Array;
  private pkW: Float64Array;
  /** desafinação geral do instrumento, aprendida enquanto a pessoa toca (cents) */
  tuning = 0;
  private tuningRatio = 1;
  private prefix: Float64Array;
  private cands: Candidate[];
  private salience: Float64Array;
  private salNorm: Float64Array;

  // estado temporal
  private hist: { time: number; energy: Float64Array }[] = [];
  private presence: Uint8Array; // contagem de quadros recentes com a nota
  private activeSet = new Set<number>();
  private lastOnset: Float64Array;
  /** quando o último ataque de cada nota foi avisado */
  private reported: Float64Array;
  /** por nota: só vale comparar com quadros a partir deste instante */
  private freshFrom: Float64Array;
  private riseTime: Float64Array;
  private riseRatio: Float64Array;
  private riseLastFrame: Float64Array;
  private onsetPeak: Float64Array;
  lastDetected: number[] = [];
  /** notas que a partitura pede agora (podem ser confirmadas com menos evidência) */
  private expected = new Set<number>();
  /** parte do som do acorde que só esta nota explica (0–1, relativa à mais forte) */
  private share = new Map<number, number>();
  private chordFit: ChordFit;
  /** desde quando cada nota do acorde tem parte própria no som, e o último crescimento da fundamental */
  private sureFrom = new Map<number, number>();
  /** último ataque nítido de cada nota MIDI */
  private attack = new Float64Array(128).fill(-1e9);
  private fundRise = new Float64Array(128).fill(-1e9);
  private askedAt = new Map<number, number>();
  private noiseRms = 0.001;
  private lastTime = 0;
  private suppressUntil = 0;
  private ignored = new Map<number, number>(); // midi -> até quando ignorar

  constructor(opts: DetectorOptions) {
    this.sampleRate = opts.sampleRate;
    this.nLong = opts.sampleRate > 32000 ? 8192 : 4096;
    this.nShort = this.nLong / 4;
    this.minMidi = opts.minMidi ?? 24;
    this.maxMidi = opts.maxMidi ?? 103;
    this.sensitivity = opts.sensitivity ?? 0.5;
    this.maxPolyphony = opts.maxPolyphony ?? 6;
    const a4 = opts.a4 ?? 440;

    this.fftLong = new FFT(this.nLong);
    this.winLong = hann(this.nLong);
    this.magLong = new Float64Array(this.nLong / 2);
    this.white = new Float64Array(this.nLong / 2);
    this.resid = new Float64Array(this.nLong / 2);
    this.gammaK = new Float64Array(this.nLong / 2);
    this.peakHz = new Float64Array(this.nLong / 2);

    this.prefix = new Float64Array(this.nLong / 2 + 1);

    const nm = this.maxMidi - this.minMidi + 1;
    this.salience = new Float64Array(nm);
    this.salNorm = new Float64Array(nm);
    this.pkBin = new Int32Array(nm * MAX_PARTIALS);
    this.pkW = new Float64Array(nm * MAX_PARTIALS);
    this.presence = new Uint8Array(nm);
    this.lastOnset = new Float64Array(nm).fill(-1e9);
    this.reported = new Float64Array(nm).fill(-1e9);
    this.freshFrom = new Float64Array(nm).fill(-1e9);
    this.riseTime = new Float64Array(nm).fill(-1e9);
    this.riseRatio = new Float64Array(nm);
    this.riseLastFrame = new Float64Array(nm).fill(-1e9);
    this.onsetPeak = new Float64Array(nm);

    const binHz = this.sampleRate / this.nLong;
    const maxBin = this.nLong / 2 - 2;
    const fMax = Math.min(8000, this.sampleRate / 2 - 200);
    this.cands = [];
    this.chordFit = new ChordFit(binHz, fMax);
    for (let m = this.minMidi; m <= this.maxMidi; m++) {
      const f0 = a4 * Math.pow(2, (m - 69) / 12);
      const B = Math.max(0.00008, 0.0003 * Math.pow(2, (m - 60) / 18));
      const partials: Partial[] = [];
      let gSum = 0;
      for (let h = 1; h <= MAX_PARTIALS; h++) {
        const stretch = Math.sqrt(1 + B * h * h);
        const fc = h * f0;
        if (fc * stretch > fMax) break;
        const tol = Math.pow(2, (TOL_OUT + MAX_TUNING) / 1200);
        const lo = Math.max(1, Math.floor((fc / tol) / binHz));
        const hi = Math.min(maxBin, Math.ceil((fc * stretch * tol) / binHz));
        const g = 1 / Math.pow(h, 0.25);
        partials.push({ lo, hi: Math.max(lo, hi), fLo: fc, fHi: fc * stretch, g, pen: h <= 3 ? MISSING_PENALTY_LOW : MISSING_PENALTY_HIGH });
        gSum += g;
      }
      this.cands.push({ midi: m, f0, partials, gSum });
    }
  }

  /** Ignora ataques por um tempo (ex.: clique do metrônomo). */
  suppress(until: number): void {
    this.suppressUntil = Math.max(this.suppressUntil, until);
  }

  /**
   * Notas que a partitura pede agora. Em vez de descobrir a nota do zero, o detector confere se
   * ELA soou: basta um ataque com os parciais certos, mesmo fraco ou misturado num acorde.
   */
  setExpected(midis: number[]): void {
    for (const m of midis) if (!this.expected.has(m)) this.askedAt.set(m, this.lastTime);
    this.expected = new Set(midis);
  }

  /** Ignora uma nota específica (ex.: o próprio app está tocando essa nota). */
  ignoreNote(midi: number, until: number): void {
    this.ignored.set(midi, Math.max(this.ignored.get(midi) ?? 0, until));
  }

  reset(): void {
    this.hist = [];
    this.presence.fill(0);
    this.activeSet.clear();
    this.lastOnset.fill(-1e9);
    this.riseTime.fill(-1e9);
    this.reported.fill(-1e9);
    this.fundRise.fill(-1e9);
    this.attack.fill(-1e9);
    this.sureFrom.clear();
    this.share.clear();
  }

  /**
   * Processa um quadro. `buf` deve conter pelo menos nLong amostras; usa as últimas nLong.
   * `time` em segundos.
   */
  process(buf: Float32Array, time: number): DetectorFrame {
    const nL = this.nLong;
    const off = buf.length - nL;
    const offS = buf.length - this.nShort;

    // nível (janela curta)
    let sum = 0;
    for (let i = offS; i < buf.length; i++) sum += buf[i] * buf[i];
    const rms = Math.sqrt(sum / this.nShort);
    // piso de ruído adaptativo
    if (rms < this.noiseRms) this.noiseRms = this.noiseRms * 0.8 + rms * 0.2;
    // sobe devagar (~2%/s): tocando sem parar, o piso não pode subir até esconder as notas suaves
    else this.noiseRms *= 1 + NOISE_RISE * Math.min(0.1, Math.max(0, time - this.lastTime));
    this.lastTime = time;
    this.noiseRms = Math.max(this.noiseRms, 1e-5);

    const gateRatio = 2.2 - this.sensitivity * 1.0;
    const gated = rms < Math.max(this.noiseRms * gateRatio, 0.0006);

    const nc = this.cands.length;
    const onsets: NoteOnset[] = [];
    let detected: number[] = [];
    let top: DetectorFrame['top'];
    // energia por parcial (janela longa, alta resolução) para detectar ataques
    const pEnergy = new Float64Array(nc * RISE_PARTIALS);
    const energy = new Float64Array(nc);

    // a FFT é sempre calculada: o histórico de energia precisa refletir o sinal real,
    // inclusive nos silêncios curtos entre notas (senão todo ataque parece re-toque)
    this.fftLong.magnitudes(buf, this.winLong, this.magLong, off);
    this.findPeaks();
    this.matchPartials();
    const binHz = this.sampleRate / this.nLong;
    for (let i = 0; i < nc; i++) {
      const ps = this.cands[i].partials;
      let e = 0;
      for (let h = 0; h < ps.length && h < 6; h++) {
        // só os bins da própria nota: os vizinhos são de outra tecla
        const a = Math.round((ps[h].fLo * this.tuningRatio) / binHz);
        const b = Math.round((ps[h].fHi * this.tuningRatio) / binHz);
        let mx = 0;
        for (let k = a; k <= b; k++) if (this.magLong[k] > mx) mx = this.magLong[k];
        e += mx * mx;
        if (h < RISE_PARTIALS) pEnergy[i * RISE_PARTIALS + h] = mx * mx;
      }
      energy[i] = e;
    }
    if (!gated) {
      this.whiten();
      detected = this.estimate();
      if (detected.length) top = this.refineTop(detected[0]);
      if (top && top.midi >= 48 && top.midi <= 84) this.learnTuning(top.cents);
    } else {
      this.salNorm.fill(0);
    }
    this.lastDetected = detected;
    this.hist.push({ time, energy: pEnergy });
    while (this.hist.length && time - this.hist[0].time > 0.35) this.hist.shift();

    // persistência temporal: nota precisa aparecer em 2 quadros
    const detSet = new Set(detected);
    for (let i = 0; i < nc; i++) {
      const m = this.cands[i].midi;
      if (detSet.has(m)) this.presence[i] = Math.min(3, this.presence[i] + 1);
      else this.presence[i] = Math.max(0, this.presence[i] - (gated ? 3 : 1));
    }

    for (let i = 0; i < nc; i++) this.freshFrom[i] = this.reported[i] + ATTACK_FILL;
    // nota pedida que é harmônico/oitava de outra tocada há um instante (no passo anterior, ou errada):
    // os parciais em comum ainda estão crescendo por causa daquela, não desta
    for (const m of this.expected) {
      const i = m - this.minMidi;
      if (i < 0 || i >= nc) continue;
      const asked = this.askedAt.get(m) ?? -1e9;
      for (let j = 0; j < nc; j++) {
        const at = this.reported[j];
        const d = this.cands[j].midi;
        if (time - at > 0.4 || j === i || (at > asked && (d > m || this.expected.has(d)))) continue;
        if (sharesPartials(m, d)) this.freshFrom[i] = Math.max(this.freshFrom[i], at + ATTACK_FILL);
      }
    }

    // ataques: energia dos parciais agora vs. mínimo de RISE_LOOKBACK atrás.
    // Usa a mediana entre os parciais para não confundir com parciais
    // compartilhados com outra nota que acabou de começar.
    let eMax = 0;
    for (let i = 0; i < nc; i++) if (energy[i] > eMax) eMax = energy[i];
    for (let i = 0; i < nc; i++) {
      if (gated || energy[i] < eMax * (this.expected.has(this.cands[i].midi) ? ONSET_MIN_ASKED : ONSET_MIN_REL)) continue;
      const np = Math.min(RISE_PARTIALS, this.cands[i].partials.length);
      const ratios: number[] = [];
      const first = this.rise(i, 0, time, pEnergy, eMax);
      for (let h = 0; h < np; h++) {
        const g = this.rise(i, h, time, pEnergy, eMax);
        if (g > 0) ratios.push(g);
      }
      if (!ratios.length) continue;
      ratios.sort((a, b) => a - b);
      let ratio = ratios.length >= 3 ? ratios[Math.floor((ratios.length - 1) / 2)] : ratios[ratios.length - 1];
      // nota que ainda soa: parciais em comum com outras notas "batem" (sobem e descem);
      // num toque novo de verdade a fundamental também cresce
      if (this.cands[i].midi >= 52 && this.activeSet.has(this.cands[i].midi)) ratio = Math.min(ratio, first * 1.6);
      if (ratio < (this.expected.has(this.cands[i].midi) ? RISE_ASKED : RISE_NEW)) continue;
      // a fundamental (ou 2º harmônico nos graves) precisa ser um pico tonal
      const ps = this.cands[i].partials;
      let fundY = 0;
      for (const h of this.cands[i].midi < 52 ? [0, 1] : [0]) {
        if (!ps[h]) continue;
        const k = this.pkBin[i * MAX_PARTIALS + h];
        if (k >= 0 && this.white[k] > fundY) fundY = this.white[k];
      }
      if (fundY < (this.expected.has(this.cands[i].midi) ? ASKED_PARTIAL : STRONG_PARTIAL)) continue;
      if (time - this.riseLastFrame[i] > RISE_EPISODE_GAP || ratio > this.riseRatio[i] * 4) {
        this.riseTime[i] = time;
        this.riseRatio[i] = ratio;
      } else this.riseRatio[i] = Math.max(this.riseRatio[i], ratio);
      this.riseLastFrame[i] = time;
    }

    for (let i = 0; i < nc; i++) {
      if (time - this.lastOnset[i] < 0.3 && energy[i] > this.onsetPeak[i]) this.onsetPeak[i] = energy[i];
    }

    this.share.clear();
    if (!gated && this.expected.size > 1) this.shareOut(time, pEnergy, eMax);

    if (!gated && this.expected.size) {
      for (const m of this.expected) if (!detSet.has(m) && this.confirm(m, time, pEnergy, eMax, detSet)) {
        detSet.add(m);
        const i = m - this.minMidi;
        this.presence[i] = Math.min(3, this.presence[i] + 2); // +1 já descontado acima
      }
    }

    const newActive = new Set<number>();
    for (let i = 0; i < this.cands.length; i++) {
      const m = this.cands[i].midi;
      const wasActive = this.activeSet.has(m);
      const isActive = wasActive ? this.presence[i] > 0 : this.presence[i] >= 2;
      if (isActive) newActive.add(m);
      if (!isActive || !detSet.has(m)) continue;
      // houve ataque recente desta nota que ainda não foi reportado?
      const rise = this.riseTime[i];
      if (time - rise > (this.expected.has(m) ? 0.25 : 0.15) || rise <= this.lastOnset[i]) continue;
      const asked = this.expected.has(m);
      const needed = asked ? RISE_ASKED : wasActive ? RISE_RESTRIKE : RISE_NEW;
      if (this.riseRatio[i] < needed) continue;
      // re-toque precisa chegar perto do nível do ataque anterior (batimentos não contam)
      if (wasActive && energy[i] < this.onsetPeak[i] * (asked ? RESTRIKE_PEAK_ASKED : RESTRIKE_PEAK_FRAC)) continue;
      if (time - this.lastOnset[i] < 0.1) continue;
      if (rise < this.suppressUntil) continue;
      // acorde: os parciais desta nota já se explicam pelas outras? espera a janela encher para decidir
      if (asked && this.share.has(m) && (this.share.get(m)! < SHARE_MIN || time - rise < CHORD_WAIT)) continue;
      if (!asked && this.partOfLower(i, time, pEnergy, eMax)) continue;
      const ign = this.ignored.get(m);
      if (ign && time < ign) continue;
      this.lastOnset[i] = rise;
      this.reported[i] = time;
      this.attack[m] = time;
      this.onsetPeak[i] = energy[i];
      onsets.push({ midi: m, time: rise - ONSET_DELAY, strength: this.salNorm[i] });
    }
    // acorde cheio: a nota (pedida, ou a vizinha tocada no lugar dela) tem parte própria no som há vários quadros, mas os testes acima não a separaram
    // (só completa um acorde que já tem alguma nota reconhecida: ruído sozinho não vira nota)
    const begun = [...this.expected].some((m) => time - (this.attack[m] ?? -1e9) < 0.5);
    for (const [m, v] of this.share) {
      if (!begun) break;
      const i = m - this.minMidi;
      if (v < SHARE_SURE) this.sureFrom.delete(m);
      else if (!this.sureFrom.has(m)) this.sureFrom.set(m, time);
      const since = this.sureFrom.get(m);
      if (since === undefined || time - since < SURE_HOLD || this.fundRise[i] < since - 0.1 || this.fundRise[i] < time - 0.3) continue;
      if (this.reported[i] > this.fundRise[i] - 0.4 || this.fundRise[i] < this.suppressUntil || time < (this.ignored.get(m) ?? 0)) continue;
      this.lastOnset[i] = this.reported[i] = time;
      this.onsetPeak[i] = energy[i];
      onsets.push({ midi: m, time: time - SURE_HOLD - ONSET_DELAY, strength: this.salNorm[i] });
    }
    for (const m of this.sureFrom.keys()) if (!this.share.has(m)) this.sureFrom.delete(m);
    this.activeSet = newActive;

    return {
      time,
      rms,
      gated,
      active: [...newActive].sort((a, b) => a - b),
      onsets,
      salience: this.salNorm,
      top,
    };
  }

  /**
   * Normalização por contraste local: divide cada bin pela média geométrica da vizinhança
   * (excluindo o próprio pico). Parciais tonais ficam >> 1, ruído ~ 1, independente do volume
   * e da resposta de frequência do microfone/sala.
   */
  private whiten(): void {
    const mag = this.magLong;
    const n = mag.length;
    const logm = this.white; // reaproveita buffer
    let mx = 0;
    for (let k = 0; k < n; k++) if (mag[k] > mx) mx = mag[k];
    const eps = mx * DYN_FLOOR + 1e-12;
    const pre = this.prefix;
    pre[0] = 0;
    for (let k = 0; k < n; k++) {
      logm[k] = Math.log(mag[k] + eps);
      pre[k + 1] = pre[k] + logm[k];
    }
    const out = this.gammaK; // buffer temporário
    for (let k = 0; k < n; k++) {
      const W = Math.max(8, Math.round(k * 0.07));
      const a = Math.max(0, k - W);
      const b = Math.min(n - 1, k + W);
      const ia = Math.max(a, k - 2);
      const ib = Math.min(b, k + 2);
      const total = pre[b + 1] - pre[a] - (pre[ib + 1] - pre[ia]);
      const cnt = b - a + 1 - (ib - ia + 1);
      const local = total / Math.max(1, cnt);
      out[k] = Math.exp(logm[k] - local);
    }
    this.white.set(out);
  }

  /**
   * Picos do espectro com a frequência interpolada (precisão de poucos cents, mesmo com bins de ~6 Hz).
   * Sem isso, uma nota grave "vaza" para a tecla vizinha.
   */
  private findPeaks(): void {
    const m = this.magLong;
    const binHz = this.sampleRate / this.nLong;
    this.peakHz.fill(0);
    let top = 0;
    for (let k = 2; k < m.length; k++) if (m[k] > top) top = m[k];
    const floor = top * DYN_FLOOR;
    for (let k = 2; k < m.length - 2; k++) {
      if (m[k] <= floor || !(m[k] > m[k - 1] && m[k] >= m[k + 1])) continue;
      // lóbulo lateral da janela de um pico bem mais forte ao lado
      let near = 0;
      for (let j = Math.max(0, k - 5); j <= Math.min(m.length - 1, k + 5); j++) if (m[j] > near) near = m[j];
      if (m[k] < near * SIDE_LOBE) continue;
      const a = Math.log(m[k - 1] + 1e-12);
      const b = Math.log(m[k] + 1e-12);
      const c = Math.log(m[k + 1] + 1e-12);
      const den = a - 2 * b + c;
      const d = den < 0 ? Math.max(-0.5, Math.min(0.5, (0.5 * (a - c)) / den)) : 0;
      this.peakHz[k] = (k + d) * binHz;
    }
  }

  /**
   * Liga cada parcial de cada nota ao pico mais forte compatível com a sua frequência.
   * Feito uma vez por quadro: as buscas de notas só consultam esta tabela.
   */
  private matchPartials(): void {
    const { peakHz, magLong, pkBin, pkW } = this;
    for (let i = 0; i < this.cands.length; i++) {
      const ps = this.cands[i].partials;
      for (let h = 0; h < ps.length; h++) {
        const p = ps[h];
        let best = -1;
        let bestV = 0;
        let w = 0;
        for (let k = p.lo; k <= p.hi; k++) {
          if (!peakHz[k]) continue;
          const f = peakHz[k] / this.tuningRatio;
          const off = f < p.fLo ? CENTS * Math.log(p.fLo / f) : f > p.fHi ? CENTS * Math.log(f / p.fHi) : 0;
          if (off >= TOL_OUT) continue;
          const wk = off <= TOL_IN ? 1 : (TOL_OUT - off) / (TOL_OUT - TOL_IN);
          if (magLong[k] * wk > bestV) {
            bestV = magLong[k] * wk;
            best = k;
            w = wk;
          }
        }
        pkBin[i * MAX_PARTIALS + h] = best;
        pkW[i * MAX_PARTIALS + h] = w;
      }
    }
  }

  /** Evidência (log) de cada parcial; ruído ~ 0 ou negativo, parcial ausente penaliza. */
  private computeSalience(spec: Float64Array, out: Float64Array, skip: Set<number>): number {
    let best = -1;
    let bestS = 0;
    for (let i = 0; i < this.cands.length; i++) {
      const c = this.cands[i];
      if (skip.has(c.midi)) {
        out[i] = -1e9;
        continue;
      }
      let s = 0;
      for (let h = 0; h < c.partials.length; h++) {
        const p = c.partials[h];
        const k = this.pkBin[i * MAX_PARTIALS + h];
        const w = this.pkW[i * MAX_PARTIALS + h];
        s += p.g * (k < 0 ? -p.pen : Math.max(-p.pen, w * Math.min(EVID_CAP, Math.log(spec[k] + 1e-9) - EVID_OFFSET) - (1 - w) * p.pen));
      }
      out[i] = s;
      if (s > bestS) {
        bestS = s;
        best = i;
      }
    }
    return best;
  }

  /** Estimação iterativa com cancelamento. Retorna notas MIDI detectadas (mais forte primeiro). */
  private estimate(): number[] {
    const Y = this.white;
    const R = this.resid;
    R.set(Y);
    const out: number[] = [];
    const skip = new Set<number>();
    const sal = this.salience;
    const thr = 5 - this.sensitivity * 2; // pontuação mínima absoluta
    const relThr = 0.25 - this.sensitivity * 0.1; // relativa à nota mais forte
    let magMax = 0;
    for (let k = 0; k < this.magLong.length; k++) if (this.magLong[k] > magMax) magMax = this.magLong[k];
    const minPeak = magMax * MIN_PEAK_REL;
    let firstS = 0;
    this.computeSalience(Y, sal, skip);
    for (let i = 0; i < sal.length; i++) this.salNorm[i] = Math.max(0, sal[i]);

    const rejected: { midi: number; s: number }[] = [];
    const outS: number[] = [];
    let guard = 0;
    while (out.length < this.maxPolyphony && guard++ < 24) {
      const bi = this.computeSalience(R, sal, skip);
      if (bi < 0) break;
      const c = this.cands[bi];
      const s = sal[bi];
      if (s < thr * 0.5 || s < firstS * relThr) break;
      const thrC = thr * Math.min(1, Math.max(0.6, c.partials.length / 6));
      if (s < thrC) {
        skip.add(c.midi);
        continue;
      }
      // candidato acima de um candidato mais forte que foi rejeitado (ex.: início do ataque)
      if (rejected.some((r) => r.s > s && isHarmonicOf(c.midi, r.midi))) {
        skip.add(c.midi);
        rejected.push({ midi: c.midi, s });
        continue;
      }
      // precisa de evidência forte em pelo menos 2 parciais (1 se for muito aguda)
      let strong = 0;
      let loudest = 0;
      const amps: number[] = [];
      const pos: number[] = [];
      for (let h = 0; h < c.partials.length; h++) {
        const k = this.pkBin[bi * MAX_PARTIALS + h];
        const mx = k < 0 ? 1 : R[k];
        amps.push(mx);
        pos.push(k);
        if (mx > STRONG_PARTIAL) strong++;
        if (k >= 0 && this.magLong[k] > loudest) loudest = this.magLong[k];
      }
      skip.add(c.midi);
      // a fundamental (ou o 2º harmônico, nos graves) precisa existir como pico
      const fundOk = c.midi >= 52 ? amps[0] > STRONG_PARTIAL : amps[0] > STRONG_PARTIAL || (amps[1] ?? 0) > STRONG_PARTIAL;
      if (strong < Math.min(2, c.partials.length) || !fundOk || loudest < minPeak) {
        rejected.push({ midi: c.midi, s });
        continue;
      }
      // nota que coincide com um harmônico de uma nota já detectada exige mais evidência
      if (out.some((m) => isHarmonicOf(c.midi, m)) && (s < thr * 2 || s < firstS * HARMONIC_REL)) continue;
      if (!out.length) firstS = s;
      out.push(c.midi);
      outS.push(s);
      // cancela parciais com suavidade espectral: remove só o que a envoltória explica
      for (let h = 0; h < amps.length; h++) {
        const a0 = amps[Math.max(0, h - 1)];
        const a2 = amps[Math.min(amps.length - 1, h + 1)];
        const smooth = Math.exp((Math.log(a0 + 1e-9) + Math.log(amps[h] + 1e-9) + Math.log(a2 + 1e-9)) / 3);
        const sub = Math.min(amps[h], smooth * CANCEL_SLACK);
        const k0 = pos[h];
        if (k0 < 0) continue;
        for (let k = Math.max(0, k0 - 2); k <= Math.min(R.length - 1, k0 + 2); k++) {
          const ratio = amps[h] > 0 ? R[k] / amps[h] : 0;
          R[k] = Math.max(1, R[k] - sub * ratio);
        }
      }
    }
    // revalida notas que caem em harmônicos de notas mais graves detectadas depois
    return out.filter((m, i) => {
      for (let j = 0; j < out.length; j++) {
        if (j === i || !isHarmonicOf(m, out[j])) continue;
        if (outS[i] < Math.max(thr * 2, outS[j] * HARMONIC_REL) && j > i) return false;
      }
      return true;
    });
  }

  /** Quanto a energia do parcial `h` da nota `i` cresceu em relação a 40–200 ms atrás. */
  private rise(i: number, h: number, time: number, pEnergy: Float64Array, eMax: number): number {
    let minE = Infinity;
    // depois de um ataque, a janela ainda está se enchendo com ele: isso não é um novo toque
    const from = this.freshFrom[i];
    for (const hh of this.hist) {
      if (hh.time < from) continue;
      const dt = time - hh.time;
      if (dt < RISE_LOOKBACK[0] || dt > RISE_LOOKBACK[1]) continue;
      const v = hh.energy[i * RISE_PARTIALS + h];
      if (v < minE) minE = v;
    }
    return minE === Infinity ? 0 : pEnergy[i * RISE_PARTIALS + h] / (minE + eMax * 1e-6 + 1e-12);
  }

  /** O parcial `h` da nota `i` existe, na frequência certa, e acabou de crescer? */
  private fresh(i: number, h: number, time: number, pEnergy: Float64Array, eMax: number): boolean {
    const k = this.pkBin[i * MAX_PARTIALS + h];
    return k >= 0 && this.pkW[i * MAX_PARTIALS + h] > 0.5 && this.white[k] > ASKED_PARTIAL && this.rise(i, h, time, pEnergy, eMax) >= RISE_ASKED;
  }

  /** O parcial `h` da nota `i` também é parcial de alguma nota pedida? (então não prova nada) */
  private expectedPartial(i: number, h: number): boolean {
    const k = this.pkBin[i * MAX_PARTIALS + h];
    for (const m of this.expected) {
      const j = (m - this.minMidi) * MAX_PARTIALS;
      for (let q = 0; q < 6; q++) if (this.pkBin[j + q] === k) return true;
    }
    return false;
  }

  /** Uma nota bem mais grave acabou de soar e esta é só um harmônico dela? (o harmônico aparece antes) */
  private partOfLower(i: number, time: number, pEnergy: Float64Array, eMax: number): boolean {
    for (const off of [19, 24, 28, 31, 34]) {
      const d = i - off;
      if (d < 0) break;
      if (!this.fresh(d, 0, time, pEnergy, eMax)) continue;
      let n = 1;
      for (let h = 1; h < RISE_PARTIALS; h++) if (this.fresh(d, h, time, pEnergy, eMax)) n++;
      if (n >= 3) return true;
    }
    return false;
  }

  /**
   * Divide o espectro entre as notas do acorde pedido, as teclas vizinhas (para o erro ter para onde ir)
   * e as que ainda soam de antes. Guarda em `share` a parte de cada nota pedida, relativa à mais forte.
   */
  private shareOut(time: number, pEnergy: Float64Array, eMax: number): void {
    const binHz = this.sampleRate / this.nLong;
    const asked = [...this.expected].filter((m) => m >= this.minMidi && m <= this.maxMidi);
    if (!asked.some((m) => time - this.riseTime[m - this.minMidi] < SHARE_FOR)) return;
    const all = new Set(asked);
    for (const m of asked) all.add(m - 1).add(m + 1);
    for (let j = 0; j < this.cands.length; j++) if (time - this.reported[j] < STILL_RINGING) all.add(this.cands[j].midi);
    const midis = [...all];
    const a = this.chordFit.fit(this.magLong, midis, this.tuningRatio);
    const top = Math.max(...asked.map((_, i) => a[i]));
    if (!(top > 0)) return;
    const part = new Map(midis.map((m, i) => [m, a[i] / top]));
    for (const m of asked) for (const v of [m - 1, m, m + 1]) {
      const i = v - this.minMidi;
      if (i >= 0 && i < this.cands.length && this.rise(i, 0, time, pEnergy, eMax) >= RISE_ASKED) this.fundRise[i] = time;
    }
    // enquanto a janela se enche com o último ataque, teclas vizinhas ainda se misturam
    const settled = asked.every((m) => time - this.riseTime[m - this.minMidi] > SETTLE);
    for (const m of asked) {
      const own = part.get(m)!;
      let taken = false;
      for (const v of [m - 1, m + 1]) {
        if (this.expected.has(v)) continue;
        const p = part.get(v)!;
        const i = v - this.minMidi;
        if (p > own) taken = true;
        // sobra de harmônicos de um baixo do acorde também parece a vizinha: sem a fundamental dela, ou
        // se ela mesma é um desses harmônicos, não prova nada
        if (i < 0 || i >= this.cands.length || asked.some((e) => isHarmonicOf(v, e))) continue;
        if (this.magLong[Math.round((this.cands[i].f0 * this.tuningRatio) / binHz)] < 0.6 * p * top) continue;
        // a vizinha acabou de soar e explica boa parte do que se ouviu? então foi ela, e esta é só a
        // oitava de outra nota do acorde. (Nos graves os vizinhos são próximos demais para saber.)
        if (v < 52 || p < Math.max(SHARE_SURE, own * 0.4)) continue;
        if (time - this.fundRise[i] > 0.4 || time - (this.askedAt.get(m) ?? -1e9) < 0.25) continue;
        taken = true;
        if (settled) this.share.set(v, p);
      }
      this.share.set(m, taken ? 0 : own);
    }
  }

  /** A nota `a` acabou de soar, com parciais graves bem mais fortes que os da nota `b`? */
  private louder(a: number, b: number, time: number, pEnergy: Float64Array, eMax: number): boolean {
    if (a < 0 || a >= this.cands.length) return false;
    let n = 0;
    for (let h = 0; h < 3; h++) if (this.fresh(a, h, time, pEnergy, eMax) && pEnergy[a * RISE_PARTIALS + h] > 2 * pEnergy[b * RISE_PARTIALS + h]) n++;
    return n >= 2;
  }

  /** Confere se a nota pedida `m` acabou de ser tocada, mesmo sem ter sido achada na busca geral. */
  private confirm(m: number, time: number, pEnergy: Float64Array, eMax: number, detected: Set<number>): boolean {
    const i = m - this.minMidi;
    if (i < 0 || i >= this.cands.length) return false;
    const np = Math.min(RISE_PARTIALS, this.cands[i].partials.length);
    let n = 0;
    for (let h = 0; h < np; h++) if (this.fresh(i, h, time, pEnergy, eMax)) n++;
    if (n < Math.min(m < 84 ? 3 : 2, np)) return false;
    // quem tocou foi a oitava de cima? então faltam os parciais ímpares
    if (!this.fresh(i, 0, time, pEnergy, eMax) && !(m < 52 && this.fresh(i, 2, time, pEnergy, eMax))) return false;
    // quem tocou foi a tecla vizinha? (num acorde, o harmônico de outra nota pode cair bem em cima desta)
    for (const off of [-2, -1, 1, 2]) if (!this.expected.has(m + off) && this.louder(i + off, i, time, pEnergy, eMax)) return false;
    // acorde: a divisão do espectro entre todas as notas já diz que esta soou por conta própria
    if ((this.share.get(m) ?? 0) >= SHARE_SURE) return true;
    // quem tocou foi uma nota mais grave, e esta é só um harmônico dela?
    for (const off of [12, 19, 24]) {
      const d = i - off;
      if (d < 0 || this.expected.has(m - off)) continue;
      const fr = (h: number) => this.fresh(d, h, time, pEnergy, eMax);
      if (off === 12 ? fr(0) || (fr(2) && !this.expectedPartial(d, 2)) : fr(0) && fr(1)) return false;
    }
    for (const d of detected) if (d < m && !this.expected.has(d) && isHarmonicOf(m, d) && this.fresh(d - this.minMidi, 0, time, pEnergy, eMax)) return false;
    return true;
  }

  /** Acompanha devagar a afinação do instrumento (teclado transposto em cents, piano um pouco baixo…). */
  private learnTuning(cents: number): void {
    const d = cents - this.tuning;
    if (Math.abs(d) > 45) return;
    this.tuning = Math.max(-MAX_TUNING, Math.min(MAX_TUNING, this.tuning + d * 0.04));
    this.tuningRatio = 2 ** (this.tuning / 1200);
  }

  private refineTop(midi: number): DetectorFrame['top'] {
    const c = this.cands[midi - this.minMidi];
    // usa o parcial mais forte entre os 3 primeiros para estimar a afinação
    let bestK = -1;
    let bestH = 1;
    for (let h = 0; h < Math.min(3, c.partials.length); h++) {
      const k = this.pkBin[(midi - this.minMidi) * MAX_PARTIALS + h];
      if (k >= 0 && (bestK < 0 || this.magLong[k] > this.magLong[bestK])) {
        bestK = k;
        bestH = h + 1;
      }
    }
    if (bestK < 0) return undefined;
    const freq = this.peakHz[bestK] / bestH;
    const cents = 1200 * Math.log2(freq / c.f0);
    return { midi, cents, freq };
  }
}
