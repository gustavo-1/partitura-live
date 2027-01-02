/**
 * Som de teclado para os testes do microfone: amostras reais de piano (public/samples) tocadas numa
 * "sala" simulada — alto-falante do teclado, reverberação, microfone de celular e ruído de fundo.
 * O som é gerado aos poucos, então o teste pode reagir ao que o app respondeu (como um aluno faz).
 */
import { execFileSync } from 'node:child_process';
import { existsSync } from 'node:fs';

export const SR = 48000;
const DIR = 'public/samples/piano';

export const hasFfmpeg = (() => {
  try {
    execFileSync('ffmpeg', ['-version'], { stdio: 'ignore' });
    return existsSync(`${DIR}/60.mp3`);
  } catch {
    return false;
  }
})();

const cache = new Map<number, Float32Array>();
function sample(root: number): Float32Array {
  if (!cache.has(root)) {
    const raw = execFileSync('ffmpeg', ['-v', 'quiet', '-i', `${DIR}/${root}.mp3`, '-ac', '1', '-ar', String(SR), '-f', 'f32le', '-'], { maxBuffer: 1 << 26 });
    cache.set(root, new Float32Array(raw.buffer.slice(raw.byteOffset, raw.byteOffset + raw.byteLength)));
  }
  return cache.get(root)!;
}

export interface RoomOptions {
  /** reverberação da sala (0 = nenhuma) */
  reverb?: number;
  /** corte de graves (Hz) do conjunto alto-falante do teclado + microfone do celular */
  lowCut?: number;
  highCut?: number;
  /** ruído de fundo (amplitude; as notas chegam com pico de ~0,1 x ganho) */
  noise?: number;
  /** zumbido da rede elétrica (60 Hz e harmônicos) */
  hum?: number;
  /** desafinação do instrumento (cents) */
  cents?: number;
  seed?: number;
}

interface Voice {
  src: Float32Array;
  pos: number;
  ratio: number;
  start: number;
  end: number;
  gain: number;
}

/** Gerador pseudoaleatório reprodutível (0..1). */
export function rng(seed: number): () => number {
  let s = seed >>> 0 || 1;
  return () => {
    s ^= s << 13;
    s ^= s >>> 17;
    s ^= s << 5;
    return (s >>> 0) / 4294967296;
  };
}

/** Comprimentos dos ecos (amostras): primos entre si, para não soar metálico. */
const COMBS = [1433, 1601, 1867, 2053, 2251, 2399];

export class Room {
  /** amostras já geradas */
  n = 0;
  private voices: Voice[] = [];
  private combs = COMBS.map((l) => new Float32Array(l));
  private lp = [0, 0, 0];
  private hp = [0, 0];
  private pink = 0;
  private rand: () => number;

  constructor(private readonly o: RoomOptions = {}) {
    this.rand = rng(o.seed ?? 1);
  }

  get time(): number {
    return this.n / SR;
  }

  /** Aperta a tecla em `at` (s) e solta depois de `dur` (s). */
  play(midi: number, at: number, dur: number, gain = 1): void {
    const root = Math.max(21, Math.min(108, 21 + Math.round((midi - 21) / 3) * 3));
    const start = Math.round(at * SR);
    this.voices.push({ src: sample(root), pos: 0, ratio: 2 ** ((midi - root + (this.o.cents ?? 0) / 100) / 12), start, end: start + Math.round(dur * SR), gain });
  }

  render(out: Float32Array): void {
    const { reverb = 0, lowCut = 0, highCut = 0, noise = 0, hum = 0 } = this.o;
    const n = out.length;
    out.fill(0);
    const REL = 0.08 * SR; // o abafador leva um instante para calar a corda
    for (const v of this.voices) {
      for (let i = Math.max(0, v.start - this.n); i < n; i++) {
        const j = Math.floor(v.pos);
        if (j + 1 >= v.src.length) {
          v.end = -REL;
          break;
        }
        const f = v.pos - j;
        const after = this.n + i - v.end;
        const g = after <= 0 ? 1 : Math.max(0, 1 - after / REL) ** 2;
        out[i] += (v.src[j] * (1 - f) + v.src[j + 1] * f) * v.gain * g;
        v.pos += v.ratio;
      }
    }
    this.voices = this.voices.filter((v) => v.end + REL > this.n);
    const aHp = lowCut ? Math.exp((-2 * Math.PI * lowCut) / SR) : 0;
    const aLp = highCut ? Math.exp((-2 * Math.PI * highCut) / SR) : 0;
    for (let i = 0; i < n; i++) {
      let x = out[i];
      if (reverb) {
        let wet = 0;
        for (let c = 0; c < this.combs.length; c++) {
          const b = this.combs[c];
          const k = (this.n + i) % b.length;
          const y = b[k];
          wet += c % 2 ? -y : y;
          b[k] = x + y * 10 ** ((-3 * b.length) / SR / 0.5); // some em 0,5 s
        }
        x += wet * reverb;
      }
      if (lowCut) {
        // dois estágios de 1ª ordem (12 dB/oitava)
        for (let s = 0; s < 2; s++) {
          this.hp[s] = (1 - aHp) * x + aHp * this.hp[s];
          x -= this.hp[s];
        }
      }
      if (highCut) {
        this.lp[0] = (1 - aLp) * x + aLp * this.lp[0];
        x = this.lp[0];
      }
      if (noise) {
        const w = this.rand() * 2 - 1;
        this.pink = 0.97 * this.pink + 0.25 * w;
        x += (this.pink + w * 0.3) * noise;
      }
      if (hum) {
        const t = (this.n + i) / SR;
        x += hum * (Math.sin(2 * Math.PI * 60 * t) + 0.6 * Math.sin(2 * Math.PI * 120 * t) + 0.4 * Math.sin(2 * Math.PI * 180 * t));
      }
      out[i] = x;
    }
    this.n += n;
  }
}

/** As últimas `size` amostras, como o microfone do app entrega. */
export class Tape {
  readonly buf: Float32Array<ArrayBuffer>;
  constructor(size: number) {
    this.buf = new Float32Array(size);
  }
  push(x: Float32Array): void {
    this.buf.copyWithin(0, x.length);
    this.buf.set(x, this.buf.length - x.length);
  }
}
