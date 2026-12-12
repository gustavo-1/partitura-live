/**
 * Revisão espaçada do violão (visitante): com as unidades 1–3 concluídas, só o item marcado como
 * vencido entra na rodada. O microfone falso do Chromium toca um Sol maior de verdade (uma batida a
 * cada 1,6 s): o acorde Sol de memória é aprovado e sobe de caixa; o Dó não (três tentativas
 * mostram o desenho e o item volta amanhã). Confere também a batida avaliada pela própria pessoa,
 * o "Tudo em dia" e o cartão da tela inicial. Precisa do ffmpeg.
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

const wav = join(mkdtempSync(join(tmpdir(), 'pl-guitar-review-')), 'sol.wav');
writeFileSync(wav, strumWav(SOL));

const day = (n = 0) => {
  const d = new Date();
  d.setDate(d.getDate() + n);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};
const LESSONS = [
  'v-1-1',
  'v-1-2',
  'v-1-3',
  'v-1-4',
  'v-2-1',
  'v-2-2',
  'v-2-3',
  'v-2-4',
  'v-2-5',
  'v-3-1',
  'v-3-2',
  'v-3-3',
  'v-3-4',
  'v-3-5',
  'v-3-6',
  'v-3-7',
];
const ITEMS = [
  'chord:Em',
  'pattern:t4',
  'chord:D',
  'chord:A7',
  'pair:A7|D',
  'pair:D|Em',
  'chord:G',
  'pair:D|G',
  'chord:D7',
  'pair:D7|G',
  'chord:C',
  'pair:C|G',
  'pattern:valsa',
  'pair:C|D',
];
/** progresso com a trilha 1–3 feita e só `dueKey` vencido (nenhum, se null) */
const progressWith = (dueKey) => ({
  lessons: Object.fromEntries(LESSONS.map((id) => [id, { stars: 3, best: 1, attempts: 1 }])),
  greview: Object.fromEntries(ITEMS.map((k) => [k, k === dueKey ? { box: 2, due: day(-1), n: 3, last: 1 } : { box: 3, due: day(5), n: 4, last: 1 }])),
  updatedAt: 1,
});

const browser = await chromium.launch({
  args: [
    '--use-fake-ui-for-media-stream',
    '--use-fake-device-for-media-stream',
    `--use-file-for-fake-audio-capture=${wav}`,
    '--autoplay-policy=no-user-gesture-required',
  ],
});
const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, permissions: ['microphone'] });
const page = await ctx.newPage();
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
page.on('console', (m) => {
  if (m.type() === 'error') errors.push('console: ' + m.text());
});
const shot = async (name) => SHOTS && page.screenshot({ path: join(SHOTS, `guitar-review-${name}.png`), fullPage: true });

/** abre o app com o progresso dado (antes de qualquer script do app rodar) */
async function load(progress, hash) {
  await page.goto(BASE + '#/config');
  await page.evaluate((p) => {
    localStorage.clear();
    localStorage.setItem('pl.settings', JSON.stringify({ onboarded: true, instrument: 'violao' }));
    localStorage.setItem('pl.progress', JSON.stringify(p));
  }, progress);
  await page.goto(BASE + hash);
  await page.reload();
}
const stored = async () => {
  await page.waitForTimeout(600);
  return page.evaluate(() => JSON.parse(localStorage.getItem('pl.progress') ?? '{}'));
};

// ---------- início: cartão da revisão ----------
await load(progressWith('chord:G'), '#/');
await page.waitForSelector('.review-cta', { timeout: 8000 }).catch(() => {});
ok(await page.isVisible('.review-cta:has-text("1 item pronto")'), 'início: cartão “Revisão do violão” com 1 item pronto');
await shot('home');

// ---------- acorde Sol de memória: aprovado pelo microfone ----------
await page.click('.review-cta');
await page.waitForSelector('h1:has-text("Revisão do violão")', { timeout: 5000 });
ok(await page.isVisible('text=1 item está no ponto de revisar'), 'abertura: conta o item vencido');
ok(await page.isVisible('.greview-chips .chip:has-text("Acorde G")'), 'abertura: mostra o que vai revisar');
await shot('intro');
await page.click('button:has-text("Começar revisão")');
await page.waitForSelector('.greview-name:has-text("G")', { timeout: 5000 });
ok(!(await page.isVisible('.chord-diagram, svg.chord')), 'acorde de memória: o desenho fica escondido');
await page.waitForSelector('text=Acertou', { timeout: 15000 }).catch(() => {});
ok(await page.isVisible('text=Soou como G'), 'acorde de memória: o microfone reconheceu o Sol');
ok(await page.isVisible('.greview-foot.ok'), 'acorde de memória: marcado como acerto');
await shot('chord-ok');
await page.click('button:has-text("Ver resultado")');
await page.waitForSelector('text=Revisão feita', { timeout: 5000 });
ok(await page.isVisible('.result-hero .big:has-text("1/1")'), 'resultado: 1/1');
ok(await page.isVisible('text=volta em 8 dias'), 'resultado: o Sol volta em 8 dias (caixa 3)');
let p = await stored();
ok(p.greview?.['chord:G']?.box === 3 && p.greview?.['chord:G']?.due === day(8), 'progresso: Sol na caixa 3, revisão daqui a 8 dias');
ok(p.day?.c?.greviews === 1, 'progresso: revisão contada no dia (missão)');
await shot('done');

// ---------- acorde Dó de memória: o Sol tocado não serve ----------
await load(progressWith('chord:C'), '#/treino/revisao');
await page.click('button:has-text("Começar revisão")');
await page.waitForSelector('.greview-name:has-text("C")', { timeout: 5000 });
await page.waitForSelector('.greview-foot.bad', { timeout: 20000 }).catch(() => {});
ok(await page.isVisible('text=Soou mais como G'), 'acorde errado: diz o que ouviu');
ok(await page.isVisible('.greview-foot.bad'), 'três tentativas sem acertar: conta como erro');
ok(await page.isVisible('.lesson-body svg'), 'e mostra o desenho do Dó');
await shot('chord-bad');
p = await stored();
ok(p.greview?.['chord:C']?.box === 0 && p.greview?.['chord:C']?.due === day(1), 'progresso: Dó volta para a caixa 0, revisão amanhã');

// ---------- batida: avaliação pela própria pessoa ----------
await load(progressWith('pattern:t4'), '#/treino/revisao');
await page.click('button:has-text("Começar revisão")');
await page.waitForSelector('button:has-text("Saiu no tempo")', { timeout: 5000 });
ok(await page.isVisible('button:has-text("Medir o atraso e começar")'), 'batida: abre o treino no tempo (com a medida do atraso)');
await page.click('button:has-text("Saiu no tempo")');
ok(await page.isVisible('.greview-foot.ok'), 'batida: “Saiu no tempo” conta como acerto');
p = await stored();
ok(p.greview?.['pattern:t4']?.box === 3, 'progresso: batida sobe de caixa');

// ---------- nada vencido ----------
await load(progressWith(null), '#/treino/revisao');
await page.waitForSelector('text=Tudo em dia', { timeout: 5000 }).catch(() => {});
ok(
  (await page.isVisible('text=Tudo em dia')) && (await page.isVisible('button:has-text("Revisar mesmo assim")')),
  'nada vencido: “Tudo em dia” e revisão extra',
);
await page.click('button:has-text("Revisar mesmo assim")');
ok(await page.isVisible('.lesson-top .tiny:has-text("1/6")'), 'revisão extra: rodada de 6 itens');

// ---------- sem lições ----------
await load({ lessons: {}, updatedAt: 1 }, '#/treino/revisao');
await page.waitForSelector('button:has-text("Ir para a trilha")', { timeout: 5000 }).catch(() => {});
ok(await page.isVisible('button:has-text("Ir para a trilha")'), 'sem lições: manda para a trilha');

ok(errors.length === 0, 'sem erros no console' + (errors.length ? ': ' + errors.slice(0, 3).join(' | ') : ''));
await browser.close();
if (failed) {
  console.log(`\n${failed} falha(s)`);
  process.exit(1);
}
