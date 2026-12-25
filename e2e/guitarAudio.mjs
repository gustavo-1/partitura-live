/** Som de violão de verdade para os e2e: amostras de nylon do app, afinadas por reamostragem (precisa do ffmpeg). */
import { execFileSync } from 'node:child_process';

const SR = 48000;
const ROOTS = [40, 43, 46, 49, 52, 55, 58, 61, 64, 67, 70, 73, 76, 79, 82, 85, 88];
const decoded = new Map();
function sample(root) {
  if (!decoded.has(root)) {
    const raw = execFileSync('ffmpeg', [
      '-v',
      'quiet',
      '-i',
      `public/samples/guitar-nylon/${root}.mp3`,
      '-ac',
      '1',
      '-ar',
      String(SR),
      '-f',
      'f32le',
      '-',
    ]);
    decoded.set(root, new Float32Array(raw.buffer, raw.byteOffset, raw.byteLength / 4));
  }
  return decoded.get(root);
}
/** Uma nota a partir da amostra mais próxima, reamostrada até a altura exata, com abafamento no fim. */
function note(midi, seconds) {
  const root = ROOTS.reduce((a, b) => (Math.abs(b - midi) < Math.abs(a - midi) ? b : a));
  const src = sample(root);
  const ratio = 2 ** ((midi - root) / 12);
  const n = Math.min(Math.round(SR * seconds), Math.floor((src.length - 2) / ratio));
  const out = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const x = i * ratio;
    const j = Math.floor(x);
    out[i] = src[j] * (1 - (x - j)) + src[j + 1] * (x - j);
  }
  const fade = Math.round(0.03 * SR);
  for (let i = 0; i < fade; i++) out[n - 1 - i] *= i / fade;
  return out;
}

/**
 * WAV mono 16 bits com `times` batidas para baixo do acorde (notas MIDI da 6ª para a 1ª corda),
 * uma a cada `every` s, começando em `lead` s.
 */
export function strumWav(midis, { every = 1.6, times = 4, lead = 0.05 } = {}) {
  const len = Math.round((lead + every * times) * SR);
  const mix = new Float32Array(len);
  for (let k = 0; k < times; k++)
    midis.forEach((m, s) => {
      const nt = note(m, every - 0.05);
      const start = Math.round((lead + k * every + s * 0.012) * SR);
      for (let i = 0; i < nt.length && start + i < len; i++) mix[start + i] += nt[i] * 0.22;
    });
  const buf = Buffer.alloc(44 + len * 2);
  buf.write('RIFF', 0);
  buf.writeUInt32LE(36 + len * 2, 4);
  buf.write('WAVEfmt ', 8);
  buf.writeUInt32LE(16, 16);
  buf.writeUInt16LE(1, 20);
  buf.writeUInt16LE(1, 22);
  buf.writeUInt32LE(SR, 24);
  buf.writeUInt32LE(SR * 2, 28);
  buf.writeUInt16LE(2, 32);
  buf.writeUInt16LE(16, 34);
  buf.write('data', 36);
  buf.writeUInt32LE(len * 2, 40);
  for (let i = 0; i < len; i++) buf.writeInt16LE(Math.max(-32767, Math.min(32767, Math.round(mix[i] * 32767))), 44 + i * 2);
  return buf;
}

export const SOL = [43, 47, 50, 55, 59, 67]; // Sol maior: 320003
