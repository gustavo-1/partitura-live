/**
 * Quem está soando num acorde? Num Dó grave + Mi + Sol, o Mi e o Sol caem em cima de harmônicos do
 * Dó: olhar cada nota sozinha não diz se ela foi tocada. Aqui o espectro é explicado por todas as
 * notas ao mesmo tempo (fatoração não negativa com moldes harmônicos fixos, divergência de
 * Kullback-Leibler, como em Smaragdis & Brown 2003), e cada nota recebe só a parte que as outras
 * não explicam.
 */
const PARTIALS = 10;
const ITER = 40;
/** lóbulo principal da janela de Hann, em função da distância em bins */
function lobe(d: number): number {
  const x = Math.abs(d);
  if (x >= 2) return 0;
  if (x < 1e-4) return 1;
  if (Math.abs(x - 1) < 1e-4) return 0.5;
  return Math.abs(Math.sin(Math.PI * x) / (Math.PI * x * (1 - x * x)));
}

export class ChordFit {
  constructor(
    private readonly binHz: number,
    private readonly maxHz: number,
  ) {}

  /** Intensidade de cada nota de `midis` no espectro `mag` (amplitude aproximada da fundamental). */
  fit(mag: ArrayLike<number>, midis: number[], tuning = 1, decay = 1): number[] {
    const index = new Map<number, number>();
    const W: { b: number; v: number }[][] = midis.map((m) => {
      const f0 = 440 * 2 ** ((m - 69) / 12) * tuning;
      const B = Math.max(0.00008, 0.0003 * 2 ** ((m - 60) / 18));
      const out: { b: number; v: number }[] = [];
      for (let h = 1; h <= PARTIALS; h++) {
        const x = (h * f0 * Math.sqrt(1 + B * h * h * 0.5)) / this.binHz;
        if (x * this.binHz > this.maxHz) break;
        for (let k = Math.ceil(x - 2); k <= x + 2; k++) {
          const v = lobe(k - x) * h ** -decay;
          if (v < 1e-3) continue;
          if (!index.has(k)) index.set(k, index.size);
          out.push({ b: index.get(k)!, v });
        }
      }
      return out;
    });
    const n = index.size;
    const obs = new Float64Array(n);
    let max = 0;
    for (const [k, i] of index) {
      obs[i] = mag[k] ?? 0;
      if (obs[i] > max) max = obs[i];
    }
    if (!max) return midis.map(() => 0);
    const a = W.map((w) => w.reduce((s, x) => Math.max(s, obs[x.b]), 0));
    const norm = W.map((w) => w.reduce((s, x) => s + x.v, 0) || 1);
    const est = new Float64Array(n);
    for (let it = 0; it < ITER; it++) {
      est.fill(max * 1e-4);
      W.forEach((w, j) => w.forEach((x) => (est[x.b] += a[j] * x.v)));
      W.forEach((w, j) => {
        let s = 0;
        for (const x of w) s += (x.v * obs[x.b]) / est[x.b];
        a[j] *= s / norm[j];
      });
    }
    return a;
  }
}
