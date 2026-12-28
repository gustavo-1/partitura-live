/**
 * Violão pelo microfone (visitante): o microfone falso do Chromium toca um Sol maior de verdade
 * (amostras de nylon do app, uma batida a cada 1,6 s). Confere o modo "Acorde a acorde" de uma
 * música (segue no Sol e espera no Dó), o "Conferir o acorde" da lição de Sol, o
 * minuto de trocas contado pelo microfone e a gravação no "Tocar junto". Precisa do ffmpeg.
 */
import { chromium } from 'playwright';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { SOL, strumWav } from './guitarAudio.mjs';

const BASE = process.env.BASE ?? 'http://localhost:5174/';
const SHOTS = process.env.SHOTS;
let failed = 0;
const ok = (c, msg) => {
  if (!c) failed++;
  console.log((c ? '✓ ' : '✗ ') + msg);
};

const wav = join(mkdtempSync(join(tmpdir(), 'pl-guitar-mic-')), 'sol.wav');
writeFileSync(wav, strumWav(SOL));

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
ok(
  (await page.isVisible('text=Acorde 2 de')) && (await page.isVisible('text=Soou mais como G')),
  'espera no Dó (um Sol não serve) e diz o que ouviu',
);
await shot('wait');
for (let i = 0; i < 80 && !(await page.isVisible('text=Música completa')); i++) await page.click('button:has-text("Pular")', { timeout: 2000 }).catch(() => {});
const coach = await page.locator('.coach-card').innerText().catch(() => '');
ok(/Dó maior \(C\).*mais trabalho/.test(coach) && /Treinar G ↔ C/.test(coach), `comentário do fim: ${coach.replace(/\n/g, ' ')}`);
await shot('comment');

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

// ---------- gravar e comparar (Tocar junto) ----------
await page.goto(BASE + '#/violao/g-marcha-soldado?modo=along&bpm=300');
await page.click('button:has-text("Gravar enquanto toco")');
ok(await page.isVisible('text=A gravação começa junto com a música'), 'gravar: avisa que começa junto com a música');
await page.click('.gsong-bar .btn.primary');
await page.waitForSelector('.rec-text:has-text("Gravando")', { timeout: 5000 }).catch(() => {});
ok(await page.isVisible('.rec-text:has-text("Gravando")'), 'gravar: grava enquanto a música toca');
await page.waitForSelector('.take-card audio', { timeout: 20000 }).catch(() => {});
ok(await page.isVisible('.take-card audio'), 'gravar: no fim da música, “Sua gravação” para ouvir');
const size = await page.evaluate(async () => {
  const a = document.querySelector('.take-card audio');
  return a ? (await (await fetch(a.src)).blob()).size : 0;
});
ok(size > 2000, `gravar: a gravação tem som (${size} bytes)`);
ok(await page.isVisible('text=Ouça a sua gravação acima'), 'fim: pede para ouvir a gravação e marcar o que deu certo');
await page.click('.self-check >> nth=0');
await page.click('.self-check >> nth=3');
ok(await page.isVisible('.btn.primary:has-text("Quase")'), 'checklist: 2 de 4 marcados sugere “Quase”');
await page.mouse.move(0, 0);
await page.waitForTimeout(400);
ok(await page.isVisible('text=diminua o bpm'), 'checklist: dica para trocas e batida');
await shot('take');
await page.click('button:has-text("Ouvir o modelo")');
ok(await page.isVisible('.take-card audio'), 'comparar: a gravação continua disponível no modo Ouvir');

ok(errors.length === 0, 'sem erros no console' + (errors.length ? ': ' + errors.slice(0, 3).join(' | ') : ''));
await browser.close();
process.exit(failed ? 1 : 0);
