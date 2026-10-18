/**
 * Notas-guia (visitante, sem nuvem): mapa pauta ↔ teclado, treino em etapas, explicação ao errar
 * (caminho a partir da nota-guia, tocar a certa para seguir), domínio da etapa e pergunta inversa (tecla → pauta).
 */
import { chromium } from 'playwright';
const BASE = process.env.BASE ?? 'http://localhost:5174/';
let failed = 0;
const ok = (c, msg) => {
  if (!c) failed++;
  console.log((c ? '✓ ' : '✗ ') + msg);
};
const browser = await chromium.launch();
const ctx = await browser.newContext({ viewport: { width: 390, height: 900 } });
await ctx.addInitScript(() => {
  if (!localStorage.getItem('pl.settings')) localStorage.setItem('pl.settings', JSON.stringify({ onboarded: true }));
});
const page = await ctx.newPage();
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
page.on('console', (m) => {
  if (m.type() === 'error') errors.push('console: ' + m.text());
});

// entrada pelo Treino
await page.goto(BASE + '#/treino');
await page.click('text=Notas-guia: da pauta para a tecla');
await page.waitForSelector('.guide-staff');
ok(await page.isVisible('text=Como ler qualquer nota em 3 passos'), 'primeira visita abre o mapa');
await page.waitForFunction(() => document.querySelectorAll('.guide-staff text[font-family="Bravura"]').length === 2);
ok(true, 'pauta com as duas claves');

// mapa: tocar numa linha da pauta mostra a nota e o caminho
await page.click('.guide-pick[data-d="26"]', { force: true }); // Lá3: 2ª linha de cima da clave de Fá
const info = (await page.textContent('.guide-info')).replace(/\s+/g, ' ');
ok(/5ª linha da clave de Fá/.test(info) && /Fá → Sol → Lá/.test(info), 'mapa explica o Lá a partir do Fá da clave');
await page.click('.guide-pick[data-d="32"]', { force: true });
ok((await page.textContent('.guide-info')).includes('Sol da clave'), 'nota-guia mostra por que é fácil de achar');

// treino
await page.click('button:has-text("Treinar as notas-guia")');
await page.waitForSelector('.guide-card');
const target = async () => Number(await page.getAttribute('.guide-card', 'data-midi'));
const play = (m) => page.evaluate(async (x) => (await import('/src/audio/input.ts')).input.press(x), m);
// erra de propósito
let t = await target();
await play(t === 72 ? 71 : t + 1 + (t % 12 === 4 || t % 12 === 11 ? 0 : 1));
await page.waitForSelector('.guide-explain');
ok((await page.textContent('.guide-card .feedback-line')).startsWith('Era'), 'erro mostra qual era a nota e onde fica');
ok(await page.isVisible('text=Toque a nota certa (verde) para continuar'), 'pede para tocar a certa');
await play(t);
await page.waitForFunction(
  (old) => !document.querySelector('.guide-explain') || Number(document.querySelector('.guide-card').dataset.midi) !== old,
  t,
);
ok(!(await page.isVisible('.guide-explain')), 'tocando a certa, segue para a próxima');

// domina a etapa 1 (12 certas seguidas, rápido) e libera a 2
for (let i = 0; i < 12; i++) {
  t = await target();
  await play(t);
  await page
    .waitForFunction((old) => Number(document.querySelector('.guide-card').dataset.midi) !== old || document.querySelector('.banner.ok'), t, {
      timeout: 4000,
    })
    .catch(() => undefined);
  if (await page.isVisible('.banner.ok')) break;
}
ok(await page.isVisible('text=Etapa “Notas-guia” dominada!'), 'etapa 1 dominada com 11 de 12');
await page.click('.banner.ok button:has-text("Ir")');
ok((await page.getAttribute('.guide-stages .chip-btn:nth-child(2)', 'aria-checked')) === 'true', 'etapa 2 (Vizinhas) liberada e aberta');
await page.waitForTimeout(400);
const saved = await page.evaluate(() => JSON.parse(localStorage.getItem('pl.progress')).guide);
ok(saved?.treble === 1, 'progresso da etapa guardado: ' + JSON.stringify(saved));

// pergunta inversa: tecla → pauta
for (let i = 0; i < 60 && (await page.getAttribute('.guide-card', 'data-kind')) !== 'place'; i++) {
  await play(await target());
  await page.waitForTimeout(750);
}
ok((await page.getAttribute('.guide-card', 'data-kind')) === 'place', 'aparece pergunta inversa (tecla → pauta)');
t = await target();
const d = await page.evaluate(async (m) => (await import('/src/music/landmarks.ts')).diatonic(m), t);
await page.click(`.guide-pick[data-d="${d}"]`, { force: true });
ok((await page.textContent('.guide-card .feedback-line')).startsWith('Certo!'), 'tocar na linha/espaço certo da pauta');

ok(errors.length === 0, 'sem erros na página' + (errors.length ? ': ' + errors.join(' | ') : ''));
await browser.close();
process.exit(failed ? 1 : 0);
