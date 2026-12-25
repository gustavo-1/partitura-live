/**
 * Colar uma cifra (visitante, sem nuvem): texto → acordes → conferir/editar → salvar → tocar no violão;
 * capotraste, troca difícil, edição, apagar, recarregar; a mesma música no piano. A letra não pode ficar guardada.
 */
import { chromium } from 'playwright';

const BASE = process.env.BASE ?? 'http://localhost:5174/';
const SHOTS = process.env.SHOTS;
let failed = 0;
const ok = (c, msg) => {
  if (!c) failed++;
  console.log((c ? '✓ ' : '✗ ') + msg);
};
const CIFRA = `Tom: Bb

[Intro] Bb  F/A  Gm7  Eb9

[Primeira Parte]
Bb              F
  palavrasecreta um dois
Gm              Eb
  outra linha qualquer

[Refrão]
Eb   F   Bb  (2x)
  palavrasecreta de novo
`;
const browser = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] });
const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: SHOTS ? 2 : 1 });
const page = await ctx.newPage();
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
page.on('dialog', (d) => d.accept());
await page.addInitScript(() => {
  if (localStorage.getItem('pl.settings')) return;
  localStorage.setItem('pl.settings', JSON.stringify({ onboarded: true, instrument: 'violao' }));
});
const go = async (h) => {
  await page.goto(BASE + '#' + h);
  await page.waitForTimeout(500);
};
const shot = (n) => SHOTS && page.screenshot({ path: `${SHOTS}/${n}.png`, fullPage: true });
const stored = () => page.evaluate(() => localStorage.getItem('pl.progress') ?? '');

await go('/musicas');
await page.getByText('Tocar uma música que eu conheço').click();
await page.getByLabel('Texto da cifra').waitFor();
await shot('1-colar');
await page.getByLabel('Texto da cifra').fill('só uma letra sem acordes');
await page.getByRole('button', { name: 'Achar os acordes' }).click();
ok(await page.getByRole('alert').isVisible(), 'texto sem acordes explica o que fazer');
await page.getByLabel('Texto da cifra').fill(CIFRA);
await page.getByRole('button', { name: 'Achar os acordes' }).click();
await page.getByText('Confira a sequência').waitFor();
ok((await page.locator('.cifra-section').allInnerTexts()).join('|').toLowerCase() === 'intro|primeira parte|refrão', 'achou as três partes');
ok((await page.locator('.cifra-chips .chip-btn').count()) === 14, 'achou os 14 acordes (com a repetição 2x)');
await page.getByRole('radio', { name: /Mais fácil/ }).click();
const names = await page.locator('.cifra-chips .chip-btn').allInnerTexts();
ok(names.slice(0, 4).join(' ') === 'G D Em7 C' || names.slice(0, 4).join(' ') === 'G D Em7 Cadd9', `formas fáceis com capotraste: ${names.slice(0, 4).join(' ')}`);
await page.locator('.cifra-chips .chip-btn').nth(1).click();
await page.locator('.chord-edit').getByRole('radio', { name: '½' }).click();
ok((await page.locator('.cifra-chips .chip-btn').nth(1).innerText()).includes('½'), 'mudar a duração de um acorde');
await shot('2-conferir');
await page.locator('.chord-edit').getByRole('button', { name: 'Apagar' }).click();
ok((await page.locator('.cifra-chips .chip-btn').count()) === 13, 'apagar um acorde');
await page.getByLabel('Nome da música').fill('Música do teste');
ok((await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)) <= 0, 'sem rolagem lateral no celular');
await page.getByRole('button', { name: 'Salvar e tocar' }).click();
await page.locator('.gsong h1').waitFor();
ok((await page.locator('.gsong h1').innerText()) === 'Música do teste', 'abre a tela de tocar');
await page.locator('.gsong-bar .btn.primary').click();
await page.waitForTimeout(5500);
ok((await page.locator('.cifra-bar.on').count()) === 1, 'toca e o compasso acende');
await shot('3-tocar');
await page.locator('.gsong-bar .btn.primary').click();
await page.waitForTimeout(400);
const raw = await stored();
ok(raw.includes('Música do teste') && !raw.includes('palavrasecreta'), 'salvou os acordes e não guardou a letra');
await page.getByText(/Treinar antes a troca/).click();
await page.waitForTimeout(400);
ok(page.url().includes('/treino/trocas?par=') && (await page.locator('.chip-btn.on').count()) >= 1, 'atalho para a troca mais difícil');

await page.reload();
await go('/musicas');
ok(await page.getByText('Minhas músicas').isVisible(), 'continua na lista depois de recarregar');
await shot('4-lista');

// a mesma música no piano
await page.evaluate(() => {
  const s = JSON.parse(localStorage.getItem('pl.settings'));
  localStorage.setItem('pl.settings', JSON.stringify({ ...s, instrument: 'piano' }));
});
await page.reload();
await go('/musicas');
await page.getByText('Música do teste').click();
await page.getByText('Plano de estudo').first().waitFor();
await page.waitForTimeout(1200);
ok(await page.getByText('Mão esquerda').first().isVisible(), 'no piano vira partitura da mão esquerda');
ok((await page.locator('.cifra-chords .chip').first().innerText()) === 'Bb', 'no piano, os acordes no tom original');
await shot('5-piano');
await page.getByRole('button', { name: 'Prática livre' }).click();
await page.waitForTimeout(1500);
ok((await page.locator('svg').count()) > 0, 'o player do piano abre');
await shot('6-piano-player');

// editar e apagar
await go('/musicas');
await page.getByText('Música do teste').click();
await page.getByRole('button', { name: 'Editar' }).click();
await page.getByLabel('Nome da música').fill('Nome novo');
await page.getByRole('button', { name: 'Salvar e tocar' }).click();
await page.waitForTimeout(500);
ok((await page.locator('h1').first().innerText()) === 'Nome novo', 'editar o nome');
await page.getByRole('button', { name: 'Editar' }).click();
await page.getByRole('button', { name: 'Apagar', exact: true }).click();
await page.waitForTimeout(600);
ok((await page.getByText('Nome novo').count()) === 0, 'apagar tira da lista');
ok(errors.length === 0, 'sem erros na página' + (errors.length ? ': ' + errors.join(' | ') : ''));

await browser.close();
console.log(failed ? `\n${failed} falha(s)` : '\nTudo certo');
process.exit(failed ? 1 : 0);
