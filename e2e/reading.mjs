/**
 * Modo "Ler" (visitante): dicas em etapas dentro da música, erro sem entregar a resposta,
 * resumo com as notas que travaram, treino só dessas notas e volta para a música.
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
async function newPage(viewport, colorScheme = 'light') {
  const ctx = await browser.newContext({ viewport, colorScheme });
  await ctx.addInitScript(() => {
    if (!localStorage.getItem('pl.settings')) localStorage.setItem('pl.settings', JSON.stringify({ onboarded: true }));
    localStorage.setItem('pl.view', 'fall'); // quem costuma usar a cascata
  });
  const page = await ctx.newPage();
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => m.type() === 'error' && errors.push('console: ' + m.text()));
  return page;
}
const page = await newPage({ width: 390, height: 844 });
const shot = (p, name) => SHOTS && p.screenshot({ path: join(SHOTS, `ler-${name}.png`) });
const play = (m) =>
  page.evaluate(async (x) => {
    const { input } = await import('/src/audio/input.ts');
    input.press(x);
    setTimeout(() => input.release(x), 30);
  }, m);
const level = () => page.getAttribute('.read-panel', 'data-level');
const midi = async () => Number(await page.getAttribute('.read-panel', 'data-midi'));
const text = async () => (await page.innerText('.read-text')).replace(/\s+/g, ' ');

// entrada pela página da música
await page.goto(BASE + '#/musica/paozinho-quente');
await page.waitForSelector('.read-card');
await page.waitForTimeout(500);
await shot(page, 'musica');
await page.click('button:has-text("Tocar lendo")');
await page.waitForSelector('.read-panel');
await page.waitForSelector('.player-score svg');
ok(!(await page.isVisible('.waterfall')), 'no "Ler" a cascata sai da tela');
await page.click('.player-controls button:has-text("Começar")');
ok((await level()) === '0' && /Leia e toque/.test(await text()), 'começa sem ajuda');
await shot(page, '0');

// dicas pedidas
await page.click('.read-text button');
ok((await level()) === '1' && !/É (o )?\w+ \(/.test(await text()), '1ª dica: ' + (await text()));
await shot(page, '1');
await page.click('.read-text button');
ok((await level()) === '2', '2ª dica: ' + (await text()));
await shot(page, '2');
const first = await midi();
await play(first);
await page.waitForTimeout(150);
ok((await level()) === '0', 'acertou: a próxima nota começa sem ajuda');

// erro: diz a direção, não o nome da nota certa
const t = await midi();
await play(t + 5);
await page.waitForTimeout(150);
ok(/mais para a esquerda/.test(await page.innerText('.player-feedback')) && (await level()) === '1', 'erro: ' + (await page.innerText('.player-feedback')));
await shot(page, 'erro');
await play(t + 7);
await page.waitForTimeout(150);
ok((await level()) === '2', 'segundo erro mostra a tecla');

// parado: a dica vem sozinha
await play(t);
await page.waitForTimeout(5400);
ok((await level()) === '1', 'parado 5 s: a 1ª dica aparece sozinha');

// até o fim
for (let i = 0; i < 60 && (await page.isVisible('.read-panel')); i++) {
  await play(await midi());
  await page.waitForTimeout(60);
}
await page.waitForSelector('.read-result');
const res = (await page.innerText('.read-result')).replace(/\s+/g, ' ');
ok(/Ainda travam na clave de Sol/.test(res), 'resumo: ' + res);
await page.waitForTimeout(400);
await page.locator('.read-result').scrollIntoViewIfNeeded();
await shot(page, 'resumo');
const stats = await page.evaluate(() => JSON.parse(localStorage.getItem('pl.progress')).noteStats);
ok(stats['treble:' + first]?.seen > 0 && stats['treble:' + first].correct < stats['treble:' + first].seen, 'leitura entra no histórico de notas');

// treino só das que travaram e volta
await page.click('button:has-text("Treinar só essas notas")');
await page.waitForSelector('h1:has-text("Notas desta música")');
ok(/1 de 8/.test(await page.innerText('.main')), 'treino abre direto nas notas difíceis');
await page.waitForTimeout(500);
await shot(page, 'treino');
const pool = new URLSearchParams(page.url().split('?')[1]).get('notas').split(',');
const M = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
for (let i = 0; i < 12 && !(await page.isVisible('button:has-text("Tocar lendo")')); i++) {
  for (const n of pool) await play(12 * (Number(n[1]) + 1) + M[n[0]]);
  await page.waitForTimeout(1900);
}
await shot(page, 'treino-fim');
await page.click('button:has-text("Tocar lendo")');
await page.waitForSelector('.read-panel');
ok(true, 'volta para a música, no modo Ler');
ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'sem rolagem lateral');

// outros modos continuam como antes
await page.click('.player-top button:has-text("Espera")');
ok((await page.isVisible('.waterfall')) && !(await page.isVisible('.read-panel')), 'Espera devolve a cascata');
await shot(page, 'espera');

// computador, tema escuro, duas mãos e celular pequeno
for (const [name, vp, scheme] of [
  ['pc', { width: 1200, height: 800 }, 'dark'],
  ['360', { width: 360, height: 640 }, 'dark'],
]) {
  const p = await newPage(vp, scheme);
  await p.goto(BASE + '#/musicas');
  const id = await p.evaluate(async () => {
    const { builtinSongs } = await import('/src/data/songs.ts');
    return builtinSongs().filter((s) => s.staves === 2 && s.keySig !== 0).sort((a, b) => b.level - a.level)[0].id;
  });
  await p.goto(BASE + `#/tocar/${id}?ler=1`);
  await p.waitForSelector('.read-panel');
  await p.waitForSelector('.player-score svg');
  await p.click('.read-text button');
  await p.waitForTimeout(400);
  await shot(p, name);
  ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `${name}: sem rolagem lateral`);
}

ok(errors.length === 0, 'sem erros no console' + (errors.length ? ': ' + errors.slice(0, 3).join(' | ') : ''));
await browser.close();
process.exit(failed ? 1 : 0);
