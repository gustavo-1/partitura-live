/**
 * Violão (visitante, sem nuvem): seletor Piano | Violão, missões do violão, tocar uma música com a batida e a cifra
 * acendendo, avaliar um "tocar junto", uma lição da trilha, minuto de trocas (com relógio simulado), dicionário de
 * acordes e o afinador ouvindo um microfone simulado (um Lá de 110 Hz gerado aqui).
 */
import { chromium } from 'playwright';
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

/** WAV mono 16 bits com fundamental + harmônicos (como uma corda), para o microfone falso do Chromium. */
function toneWav(freq, seconds = 6, sr = 48000) {
  const n = Math.round(seconds * sr);
  const buf = Buffer.alloc(44 + n * 2);
  buf.write('RIFF', 0);
  buf.writeUInt32LE(36 + n * 2, 4);
  buf.write('WAVEfmt ', 8);
  buf.writeUInt32LE(16, 16);
  buf.writeUInt16LE(1, 20);
  buf.writeUInt16LE(1, 22);
  buf.writeUInt32LE(sr, 24);
  buf.writeUInt32LE(sr * 2, 28);
  buf.writeUInt16LE(2, 32);
  buf.writeUInt16LE(16, 34);
  buf.write('data', 36);
  buf.writeUInt32LE(n * 2, 40);
  for (let i = 0; i < n; i++) {
    const t = i / sr;
    const v = 0.45 * Math.sin(2 * Math.PI * freq * t) + 0.25 * Math.sin(4 * Math.PI * freq * t) + 0.12 * Math.sin(6 * Math.PI * freq * t);
    buf.writeInt16LE(Math.round(v * 0.8 * 32767), 44 + i * 2);
  }
  return buf;
}
const wav = join(mkdtempSync(join(tmpdir(), 'pl-guitar-')), 'la-110.wav');
writeFileSync(wav, toneWav(110));

const browser = await chromium.launch({
  args: [
    '--use-fake-ui-for-media-stream',
    '--use-fake-device-for-media-stream',
    `--use-file-for-fake-audio-capture=${wav}`,
    '--autoplay-policy=no-user-gesture-required',
  ],
});
const newCtx = async () => {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, permissions: ['microphone'] });
  await ctx.addInitScript(() => {
    if (!localStorage.getItem('pl.settings')) localStorage.setItem('pl.settings', JSON.stringify({ onboarded: true }));
  });
  return ctx;
};
const ctx = await newCtx();
const page = await ctx.newPage();
const errors = [];
const watch = (pg) => {
  pg.on('pageerror', (e) => errors.push(e.message));
  pg.on('console', (m) => {
    if (m.type() === 'error') errors.push('console: ' + m.text());
  });
};
watch(page);
const stored = (key) => page.evaluate((k) => JSON.parse(localStorage.getItem(k) ?? 'null'), key);
const shot = async (pg, name) => SHOTS && pg.screenshot({ path: join(SHOTS, `guitar-${name}.png`), fullPage: true });

// ---------- seletor na tela inicial ----------
await page.goto(BASE + '#/');
await page.waitForSelector('.instrument-switch');
ok(!(await page.isVisible('text=Conheça o violão')), 'começa no piano');
await page.click('.instrument-switch button:has-text("Violão")');
await page.waitForSelector('text=Conheça o violão');
ok(true, 'trocar para Violão mostra a trilha do violão na tela inicial');
await page.waitForTimeout(400);
ok((await stored('pl.settings'))?.instrument === 'violao', 'escolha do instrumento fica salva');
const quests = (await page.textContent('.quests')).replace(/\s+/g, ' ');
ok(
  /Afinar as 6 cordas|minuto de trocas|batida no tempo/.test(quests) && /lição da trilha do violão|música junto com o app/.test(quests),
  'missões do dia são do violão',
);
ok(!/partitura|primeira vista|de ouvido|leitura/i.test(quests), 'nenhuma missão do piano no violão');
await shot(page, 'home');

// ---------- trilha e músicas pelo menu ----------
await page.click('.bottom-nav >> text=Trilha');
await page.waitForSelector('h1:has-text("Trilha do violão")');
ok(await page.isVisible('.lesson-item.next:has-text("Conheça o violão")'), 'trilha do violão com a primeira lição como próxima');
await page.click('.bottom-nav >> text=Músicas');
await page.waitForSelector('h1:has-text("Músicas")');
await page.waitForSelector('.gsong-card');
ok((await page.locator('.gsong-card').count()) >= 8, 'biblioteca com as músicas do violão');

// ---------- tocar uma música: batida e cifra acendem no tempo ----------
await page.click('.gsong-card:has-text("Ciranda, Cirandinha")');
await page.waitForSelector('.cifra');
ok((await page.locator('.gsong-chord').count()) === 2, 'diagramas dos acordes da música (D e A7)');
await page.click('.gsong-bar button:has-text("Começar")');
await page.waitForTimeout(2600);
ok((await page.locator('.ss-slot.on').count()) === 1, 'batida acende no tempo');
ok((await page.locator('.cifra-bar.on').count()) === 1, 'compasso atual destacado na cifra');
ok((await page.locator('.gsong-chord.on').count()) === 1, 'acorde atual destacado');
await shot(page, 'song');
await page.click('.gsong-bar button:has-text("Pausar")');
ok(await page.isVisible('.gsong-bar button:has-text("Continuar")'), 'pausar e continuar');

// ---------- tocar junto até o fim e avaliar ----------
await page.goto(BASE + '#/musicas');
await page.goto(BASE + '#/violao/g-ciranda?modo=along&bpm=300');
await page.waitForSelector('.cifra');
await page.click('.gsong-bar button:has-text("Começar")');
await page.waitForSelector('text=Como foi?', { timeout: 20000 });
await page.click('button:has-text("Consegui")');
await page.waitForSelector('text=Registrado!');
await page.waitForTimeout(400);
const prog = await stored('pl.progress');
ok(prog?.songs?.['g-ciranda']?.plays >= 1, 'música registrada no progresso');

// ---------- uma lição da trilha (respostas certas pelo enunciado) ----------
await page.goto(BASE + '#/violao/licao/v-1-1');
await page.waitForSelector('.lesson-shell');
for (let i = 0; i < 30 && !(await page.isVisible('.result-hero')); i++) {
  const quiz = page.locator('.answer-grid .btn');
  if ((await quiz.count()) > 0 && !(await quiz.first().isDisabled())) {
    // descobre a resposta pelo próprio currículo
    const q = await page.textContent('.lesson-body h2');
    const ans = await page.evaluate(async (question) => {
      const { allGuitarLessons } = await import('/src/guitar/curriculum.ts');
      for (const { lesson } of allGuitarLessons())
        for (const a of lesson.activities) if (a.type === 'quiz' && a.question === question) return a.options[a.answer];
      return null;
    }, q);
    await page.click(`.answer-grid .btn:has-text("${ans}")`);
  } else if (await page.isVisible('.lesson-footer button:has-text("Pular")')) {
    await page.click('.lesson-footer button:has-text("Pular")');
    continue;
  }
  await page.click('.lesson-footer .btn.primary');
  await page.waitForTimeout(120);
}
ok(await page.isVisible('.result-hero'), 'lição concluída');
ok((await page.textContent('.result-hero .big'))?.trim() === '100%', 'respostas certas dão 100%');
await page.waitForTimeout(400);
ok((await stored('pl.progress'))?.lessons?.['v-1-1']?.stars === 3, 'lição com 3 estrelas no progresso');
// botão "Próxima" abre a lição seguinte do começo (antes ficava na tela de resultado)
await page.click('.result-hero button:has-text("Próxima")');
await page.waitForSelector('.lesson-heading:has-text("Nomes das cordas")', { timeout: 5000 }).catch(() => {});
ok((await page.isVisible('.lesson-heading:has-text("Nomes das cordas")')) && !(await page.isVisible('.result-hero')), 'botão “Próxima” abre a lição seguinte');
await page.goto(BASE + '#/trilha');
await page.waitForSelector('h1:has-text("Trilha do violão")');
ok(await page.isVisible('.lesson-item.next:has-text("Nomes das cordas")'), 'próxima lição liberada');

// ---------- dicionário de acordes ----------
await page.goto(BASE + '#/treino/acordes');
await page.click('.chord-tile[aria-label^="G:"]');
await page.waitForSelector('text=Sol maior');
ok(true, 'dicionário abre o acorde com nome e conferência');

// ---------- afinador com microfone simulado (Lá, 110 Hz) ----------
await page.goto(BASE + '#/treino/afinador');
await page.waitForFunction(() => document.querySelector('.tuner-note b')?.textContent === 'Lá', null, { timeout: 8000 }).catch(() => {});
ok((await page.textContent('.tuner-note').catch(() => '')).includes('5ª corda'), 'afinador reconhece a 5ª corda (Lá)');
// mediana de várias leituras (um pico isolado com a máquina ocupada não reprova)
const readings = [];
for (let i = 0; i < 9; i++) {
  const m = /^([+-]?\d+) cents$/.exec((await page.textContent('.tuner-cents')).trim());
  if (m) readings.push(Number(m[1]));
  await page.waitForTimeout(120);
}
readings.sort((x, y) => x - y);
const median = readings[Math.floor(readings.length / 2)];
ok(readings.length >= 5 && Math.abs(median) <= 3, `afinado: mediana ${median} cents (${readings.join(', ')})`);
await page.waitForSelector('.tuner-string.done', { timeout: 5000 }).catch(() => {});
ok((await page.locator('.tuner-string.done').count()) === 1, 'corda marcada como afinada');
await shot(page, 'tuner');

// ---------- minuto de trocas (relógio simulado, em outro contexto) ----------
const ctx2 = await newCtx();
const p2 = await ctx2.newPage();
watch(p2);
await p2.clock.install();
await p2.goto(BASE + '#/treino/trocas');
await p2.waitForSelector('text=Minuto de trocas: D ↔ A7');
await p2.click('button:has-text("Começar contando eu mesmo")');
for (let i = 0; i < 7; i++) await p2.click('.changes-tap');
await p2.keyboard.press('Space');
// avança o relógio aos poucos (o React também agenda a renderização com timers simulados)
for (let i = 0; i < 90 && !(await p2.isVisible('text=trocas em 60s')); i++) await p2.clock.runFor(1_000);
ok(await p2.isVisible('text=8 trocas em 60s'), 'minuto de trocas conta toques e barra de espaço (e o relógio não reinicia)');
await p2.waitForTimeout(400);
const ch = await p2.evaluate(() => JSON.parse(localStorage.getItem('pl.progress') ?? 'null')?.changes);
ok(ch?.['A7|D']?.best === 8, 'recorde do par salvo');

// ---------- de volta ao piano ----------
await page.goto(BASE + '#/');
await page.click('.instrument-switch button:has-text("Piano")');
await page.waitForTimeout(300);
ok(!(await page.isVisible('h1:has-text("Trilha do violão")')) && !(await page.isVisible('text=Conheça o violão')), 'voltar ao Piano mostra a tela do piano');
await page.goto(BASE + '#/trilha');
await page.waitForTimeout(500);
ok(!(await page.isVisible('h1:has-text("Trilha do violão")')), 'trilha do piano');

ok(errors.length === 0, 'sem erros na página' + (errors.length ? ': ' + errors.join(' | ') : ''));
await browser.close();
process.exit(failed ? 1 : 0);
