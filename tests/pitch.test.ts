/** Afinador (MPM): precisão em cents, cordas graves, harmônicos fortes e amostras reais de violão. */
import { describe, expect, it } from 'vitest';
import { execFileSync } from 'node:child_process';
import { existsSync, readdirSync } from 'node:fs';
import { PitchDetector, PitchSmoother } from '../src/audio/pitch';

const SR = 48000;

function tone(freq: number, opts: { harmonics?: number[]; seconds?: number; noise?: number } = {}): Float32Array {
  const n = Math.round(SR * (opts.seconds ?? 0.2));
  const h = opts.harmonics ?? [1, 0.6, 0.4, 0.3, 0.2];
  const out = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    let v = 0;
    h.forEach((a, k) => (v += a * Math.sin((2 * Math.PI * freq * (k + 1) * i) / SR)));
    out[i] = 0.2 * v + (opts.noise ? (Math.random() * 2 - 1) * opts.noise : 0);
  }
  return out;
}

const cents = (f: number, ref: number) => 1200 * Math.log2(f / ref);

describe('afinador (MPM)', () => {
  const det = new PitchDetector(SR, 4096);

  it('acerta as seis cordas soltas com menos de 1 cent de erro', () => {
    for (const midi of [40, 45, 50, 55, 59, 64]) {
      const f = 440 * 2 ** ((midi - 69) / 12);
      const r = det.detect(tone(f))!;
      expect(r.midi, `corda ${midi}`).toBe(midi);
      expect(Math.abs(cents(r.freq, f)), `corda ${midi}`).toBeLessThan(1);
      expect(r.clarity).toBeGreaterThan(0.9);
    }
  });

  it('mede desafinação (+7 e −15 cents)', () => {
    for (const dc of [7, -15]) {
      const f = 110 * 2 ** (dc / 1200);
      const r = det.detect(tone(f))!;
      expect(r.midi).toBe(45);
      expect(Math.abs(r.cents - dc)).toBeLessThan(1);
    }
  });

  it('não pula oitava com fundamental fraca (microfone de celular)', () => {
    const r = det.detect(tone(82.41, { harmonics: [0.15, 1, 0.8, 0.5, 0.3, 0.2] }))!;
    expect(r.midi).toBe(40);
  });

  it('ruído puro não vira nota com clareza alta', () => {
    const noise = new Float32Array(8192).map(() => (Math.random() * 2 - 1) * 0.1);
    const r = det.detect(noise);
    expect(!r || r.clarity < 0.6).toBe(true);
  });

  it('suavização: mediana das últimas leituras', () => {
    const s = new PitchSmoother(5);
    let out = null;
    for (const f of [110, 110.3, 135, 110.1, 109.9]) out = s.push({ freq: f, clarity: 1, midi: f > 120 ? 48 : 45, cents: 0, rms: 0.1 });
    expect(out!.midi).toBe(45);
  });
});

const DIR = 'public/samples/guitar-nylon';
const hasFfmpeg = (() => {
  try {
    execFileSync('ffmpeg', ['-version'], { stdio: 'ignore' });
    return true;
  } catch {
    return false;
  }
})();

describe.skipIf(!hasFfmpeg || !existsSync(DIR))('amostras reais de violão (nylon)', () => {
  it('cada amostra é reconhecida na nota certa e afinada', () => {
    const det = new PitchDetector(SR, 4096);
    for (const f of readdirSync(DIR).filter((x) => x.endsWith('.mp3'))) {
      const midi = Number(f.replace('.mp3', ''));
      if (midi > 84) continue; // acima da extensão do violão
      const raw = execFileSync('ffmpeg', ['-v', 'quiet', '-i', `${DIR}/${f}`, '-ac', '1', '-ar', String(SR), '-f', 'f32le', '-']);
      const pcm = new Float32Array(raw.buffer, raw.byteOffset, raw.byteLength / 4);
      // janela começando 150 ms depois do ataque
      const win = pcm.subarray(Math.round(0.15 * SR), Math.round(0.15 * SR) + 4096);
      const r = det.detect(win, [60, 1400])!;
      expect(r, f).not.toBeNull();
      expect(r.midi, f).toBe(midi);
      expect(Math.abs(r.cents), f).toBeLessThan(10);
    }
  });
});
