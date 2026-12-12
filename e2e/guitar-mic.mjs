/**
 * Violão pelo microfone (visitante): o microfone falso do Chromium toca um Sol maior de verdade
 * (amostras de nylon do app, uma batida a cada 1,6 s). Confere o modo "Acorde a acorde" de uma
 * música (segue no Sol e espera no Dó), o "Conferir o acorde" da lição de Sol e o
 * minuto de trocas contado pelo microfone. Precisa do ffmpeg.
 */
import { chromium } from 'playwright';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const BASE = process.env.BASE ?? 'http://localhost:5174/';
const SHOTS = process.env.SHOTS;
let failed = 0;
const ok = (c, msg) => {
  if (!c) failed++;
  console.log((c ? '✓ ' : '✗ ') + msg);
};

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
function strumWav(midis, every = 1.6, times = 4) {
  const len = Math.round(every * times * SR);
  const mix = new Float32Array(len);
  for (let k = 0; k < times; k++)
    midis.forEach((m, s) => {
      const nt = note(m, every - 0.05);
      const start = Math.round((0.05 + k * every + s * 0.012) * SR);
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
const wav = join(mkdtempSync(join(tmpdir(), 'pl-guitar-mic-')), 'sol.wav');
writeFileSync(wav, strumWav([43, 47, 50, 55, 59, 67])); // Sol maior: 320003

const browser = await chromium.launch({
  args: [
    '--use-fake-ui-for-media-stream',
    '--use-fake-device-for-media-stream',
    `--use-file-for-fake-audio-capture=${wav}`,
    '--autoplay-policy=no-user-gesture-required',
  ],
});
const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, permissions: ['microphone'] });
await ctx.addInitScript(() => {
  if (!localStorage.getItem('pl.settings')) localStorage.setItem('pl.settings', JSON.stringify({ onboarded: true, instrument: 'violao' }));
});
const page = await ctx.newPage();
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
page.on('console', (m) => {
  if (m.type() === 'error') errors.push('console: ' + m.text());
});
const shot = async (name) => SHOTS && page.screenshot({ path: join(SHOTS, `guitar-mic-${name}.png`), fullPage: true });

// ---------- música acorde a acorde ----------
await page.goto(BASE + '#/violao/g-amazing-grace');
await page.click('button:has-text("Acorde a acorde")');
await page.waitForSelector('text=Acorde 1 de', { timeout: 5000 });
await page.waitForSelector('text=Acorde 2 de', { timeout: 15000 }).catch(() => {});
ok(await page.isVisible('text=Acorde 2 de'), 'acorde a acorde: ouviu o Sol e seguiu para o próximo');
ok(await page.isVisible('.feedback-line.ok:has-text("G ✓")'), 'mostra “G ✓”');
await page.waitForTimeout(5000);
ok((await page.isVisible('text=Acorde 2 de')) && (await page.isVisible('text=Soou mais como G')), 'espera no Dó (um Sol não serve) e diz o que ouviu');
await shot('wait');

// ---------- lição de Sol: conferir o acorde inteiro ----------
await page.goto(BASE + '#/violao/licao/v-3-1');
for (let i = 0; i < 8 && !(await page.isVisible('button:has-text("Conferir o acorde")')); i++) {
  // aquecimento: responde o que aparecer (quiz) ou pula
  if (await page.isVisible('.answer-grid .btn')) await page.click('.answer-grid .btn >> nth=0');
  if (await page.isVisible('.lesson-footer button:has-text("Pular")')) await page.click('.lesson-footer button:has-text("Pular")');
  else if (await page.isEnabled('.lesson-footer .btn.primary').catch(() => false)) await page.click('.lesson-footer .btn.primary');
  await page.waitForTimeout(300);
}
await page.click('button:has-text("Conferir o acorde")');
await page.waitForSelector('text=Soou como G', { timeout: 15000 }).catch(() => {});
ok(await page.isVisible('text=Soou como G'), 'lição: “Conferir o acorde” reconhece o Sol tocado');
await page.waitForTimeout(1200);
ok(await page.isVisible('text=Todas as cordas soaram certas'), 'lição: acorde aprovado e “Continuar” liberado');
ok(await page.isEnabled('.lesson-footer .btn.primary'), 'botão Continuar habilitado');
await shot('chord');

// ---------- minuto de trocas pelo microfone ----------
await page.goto(BASE + '#/treino/trocas');
await page.click('.chip-btn:has-text("C ↔ G")');
await page.click('button:has-text("Começar (o app conta)")');
await page.waitForSelector('.changes-count:has-text("1 troca")', { timeout: 15000 }).catch(() => {});
ok(await page.isVisible('.changes-count:has-text("1 troca")'), 'trocas: contou o Sol pelo microfone');
await page.waitForSelector('text=Ainda G: troque para C', { timeout: 10000 }).catch(() => {});
ok(await page.isVisible('text=Ainda G: troque para C'), 'trocas: avisa que ainda está no Sol');
ok(await page.isVisible('.changes-count:has-text("1 troca")'), 'trocas: não conta o mesmo acorde de novo');
await shot('changes');

ok(errors.length === 0, 'sem erros no console' + (errors.length ? ': ' + errors.slice(0, 3).join(' | ') : ''));
await browser.close();
process.exit(failed ? 1 : 0);
