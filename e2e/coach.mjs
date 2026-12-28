/**
 * Comentário curto do fim do exercício (visitante): no piano, tocando pelo teclado do computador,
 * e no minuto de trocas do violão, com o relógio simulado.
 */
import { chromium } from 'playwright';
import { join } from 'node:path';

const BASE = process.env.BASE ?? 'http://localhost:5174/';
const SHOTS = process.env.SHOTS;
let failed = 0;
const ok = (c, msg) => {
  if (!c) failed++;
  console.log((c ? '✓ ' : '✗ ') + msg);
};
const errors = [];
const browser = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] });
async function newPage(instrument) {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 } });
  await ctx.addInitScript((i) => {
    if (!localStorage.getItem('pl.settings')) localStorage.setItem('pl.settings', JSON.stringify({ onboarded: true, instrument: i }));
  }, instrument);
  const page = await ctx.newPage();
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => m.type() === 'error' && errors.push('console: ' + m.text()));
  return page;
}
const shot = async (page, name) => SHOTS && page.screenshot({ path: join(SHOTS, `coach-${name}.png`) });
const card = (page) => page.locator('.coach-card').innerText({ timeout: 10000 }).catch(() => '(sem comentário)');

// ---------- piano: Fá no lugar de Mi em dois lugares ----------
const page = await newPage('piano');
await page.goto(BASE + '#/tocar/paozinho-quente');
await page.waitForSelector('.player-score svg');
const play = async (keys) => {
  for (const k of keys) {
    await page.keyboard.press(k, { delay: 20 });
    await page.waitForTimeout(40);
  }
};
const SONG = [...'dsadsaaaaassssdsa'];
await page.click('.player button[aria-label="Tocar"], .player .play').catch(() => {});
await play(['d', 's', 'a', 'f', ...SONG.slice(3, 14), 'f', ...SONG.slice(14)]);
let t = await card(page);
ok(/Você tocou Fá no lugar de Mi 2 vezes/.test(t), `piano, nota trocada: ${t.replace(/\n/g, ' ')}`);
await page.waitForTimeout(400);
await shot(page, 'piano');
await page.click('.coach-card button');
ok(!(await page.isVisible('.result-hero')), 'o botão do comentário abre o trecho para praticar');

// ---------- piano: tudo certo ----------
await page.goto(BASE + '#/');
await page.goto(BASE + '#/tocar/paozinho-quente');
await page.waitForSelector('.player-score svg');
await page.click('.player button[aria-label="Tocar"], .player .play').catch(() => {});
await play(SONG);
t = await card(page);
ok(/As notas estão firmes/.test(t) && /Tocar no tempo/.test(t), `piano, tudo certo: ${t.replace(/\n/g, ' ')}`);
await page.click('.coach-card button');
await page.waitForTimeout(300);
ok(!(await page.isVisible('.result-hero')), '“Tocar no tempo” recomeça a música');

// ---------- minuto de trocas: ir demora mais do que voltar ----------
const p2 = await newPage('violao');
await p2.clock.install();
await p2.goto(BASE + '#/treino/trocas?par=G,D');
await p2.click('button:has-text("Começar contando eu mesmo")');
for (let i = 0; i < 12; i++) {
  await p2.clock.runFor(i % 2 ? 1500 : 3500);
  await p2.click('.changes-tap');
}
for (let i = 0; i < 60 && !(await p2.isVisible('text=trocas em 60s')); i++) await p2.clock.runFor(1000);
t = await card(p2);
ok(/Ir de G para D leva mais tempo/.test(t), `trocas: ${t.replace(/\n/g, ' ')}`);
await p2.locator('.coach-card').scrollIntoViewIfNeeded();
await shot(p2, 'trocas');

ok(errors.length === 0, 'sem erros no console' + (errors.length ? ': ' + errors.slice(0, 3).join(' | ') : ''));
await browser.close();
process.exit(failed ? 1 : 0);
