/**
 * Teclado pelo microfone (visitante): o microfone falso do Chromium toca o começo da Ode à Alegria
 * com as amostras de piano do app, com uma nota errada no meio. Confere que as notas certas avançam,
 * que o erro é avisado e que a tecla certa aparece no teclado mesmo com as dicas desligadas.
 * Não precisa dos emuladores. Precisa do ffmpeg.
 */
import { chromium } from 'playwright';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const BASE = process.env.BASE ?? 'http://localhost:5174/';
const SHOTS = process.env.SHOTS;
const SR = 48000;
let failed = 0;
const ok = (c, msg) => {
  if (!c) failed++;
  console.log((c ? '✓ ' : '✗ ') + msg);
};

function sample(root) {
  const raw = execFileSync('ffmpeg', ['-v', 'quiet', '-i', `public/samples/piano/${root}.mp3`, '-ac', '1', '-ar', String(SR), '-f', 'f32le', '-'], { maxBuffer: 1 << 26 });
  return new Float32Array(raw.buffer.slice(raw.byteOffset, raw.byteOffset + raw.byteLength));
}
/** WAV mono de 16 bits com as notas [midi, início, duração]. */
function wav(notes, seconds) {
  const out = new Float32Array(seconds * SR);
  for (const [midi, at, dur] of notes) {
    const root = 21 + Math.round((midi - 21) / 3) * 3;
    const src = sample(root);
    const ratio = 2 ** ((midi - root) / 12);
    const n = Math.round(dur * SR);
    for (let i = 0; i < n + 3000; i++) {
      const j = Math.floor(i * ratio);
      if (j + 1 >= src.length) break;
      out[Math.round(at * SR) + i] += src[j] * 4 * (i < n ? 1 : 1 - (i - n) / 3000);
    }
  }
  const b = Buffer.alloc(44 + out.length * 2);
  b.write('RIFF', 0);
  b.writeUInt32LE(36 + out.length * 2, 4);
  b.write('WAVEfmt ', 8);
  b.writeUInt32LE(16, 16);
  b.writeUInt16LE(1, 20);
  b.writeUInt16LE(1, 22);
  b.writeUInt32LE(SR, 24);
  b.writeUInt32LE(SR * 2, 28);
  b.writeUInt16LE(2, 32);
  b.writeUInt16LE(16, 34);
  b.write('data', 36);
  b.writeUInt32LE(out.length * 2, 40);
  out.forEach((x, i) => b.writeInt16LE(Math.max(-32767, Math.min(32767, Math.round(x * 32767))), 44 + i * 2));
  return b;
}

// Mi Mi Fá Sol e, no lugar do segundo Sol, um Sol5 (oitava errada); depois silêncio
const seq = [64, 64, 65, 67, 79];
const file = join(mkdtempSync(join(tmpdir(), 'pl-piano-mic-')), 'ode.wav');
writeFileSync(file, wav(seq.map((m, i) => [m, 4 + i * 0.8, 0.7]), 40));

const browser = await chromium.launch({
  args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream', `--use-file-for-fake-audio-capture=${file}`, '--autoplay-policy=no-user-gesture-required'],
});
const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, permissions: ['microphone'] });
await ctx.addInitScript(() => localStorage.setItem('pl.settings', JSON.stringify({ onboarded: true, instrument: 'piano', showKeyHints: false })));
const page = await ctx.newPage();
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
await page.goto(BASE + '#/tocar/ode-alegria?hands=R&mode=wait');
await page.waitForSelector('.player-controls');
await page.click('button:has-text("Começar")');
const streak = () => page.locator('.player-feedback').innerText();
await page.waitForFunction(() => /Oitava errada/.test(document.querySelector('.player-feedback')?.textContent ?? ''), null, { timeout: 20000 }).catch(() => {});
const text = await streak();
ok(/Oitava errada/.test(text) && /Sol4/.test(text), `aviso do erro: ${text}`);
// 4 certas antes do erro: a precisão ainda é 100%
ok(/100%/.test(await page.locator('.player-controls').innerText()), 'as 4 notas certas antes do erro contaram de primeira');
await page.waitForTimeout(900);
ok(await page.locator('svg text:has-text("Sol")').count(), 'a tecla certa aparece com o nome, mesmo sem dicas');
if (SHOTS) await page.screenshot({ path: join(SHOTS, 'piano-mic-erro.png') });
ok(errors.length === 0, `sem erros na página ${errors.join(' | ')}`);
await browser.close();
process.exit(failed ? 1 : 0);
