/**
 * Batida no tempo (visitante): um "violonista simulado" toca um Sol de verdade (amostras de nylon)
 * em cada clique agudo que o app agenda, com o atraso que o teste escolhe. O microfone do app
 * recebe esse som pelo mesmo relógio de áudio. Confere a medição do atraso, um treino todo no
 * tempo e um treino adiantado. Precisa do ffmpeg.
 */
import { chromium } from 'playwright';
import { join } from 'node:path';
import { SOL, strumWav } from './guitarAudio.mjs';

const BASE = process.env.BASE ?? 'http://localhost:5174/';
const SHOTS = process.env.SHOTS;
let failed = 0;
const ok = (c, msg) => {
  if (!c) failed++;
  console.log((c ? '✓ ' : '✗ ') + msg);
};

const strum = strumWav(SOL, { every: 1, times: 1, lead: 0 }).toString('base64');

const browser = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] });
const ctx = await browser.newContext({ viewport: { width: 390, height: 844 } });
await ctx.addInitScript((wavB64) => {
  if (!localStorage.getItem('pl.settings')) localStorage.setItem('pl.settings', JSON.stringify({ onboarded: true, instrument: 'violao' }));
  const w = window;
  const Orig = w.AudioContext;
  w.AudioContext = class extends Orig {
    constructor(o) {
      super(o);
      w.__ctx = this;
    }
  };
  w.__off = 0.03; // atraso do "violonista" + do som (s)
  w.__strums = 0;
  // cada clique agudo agendado pelo app vira uma batida no "microfone"
  const start = OscillatorNode.prototype.start;
  OscillatorNode.prototype.start = function (when, ...rest) {
    if (this.frequency.value > 6000 && w.__buf && w.__dest) {
      // como num violão de verdade, a batida nova corta o som da anterior (somar duas cópias do mesmo
      // acorde cria batimentos que nenhuma corda faz)
      const at = (when ?? 0) + w.__off;
      const src = w.__ctx.createBufferSource();
      const gain = w.__ctx.createGain();
      src.buffer = w.__buf;
      src.connect(gain);
      gain.connect(w.__dest);
      src.start(at);
      if (w.__last) {
        w.__last.gain.gain.setTargetAtTime(0, at, 0.004);
        w.__last.src.stop(at + 0.05);
      }
      w.__last = { src, gain };
      w.__strums++;
    }
    return start.call(this, when, ...rest);
  };
  navigator.mediaDevices.getUserMedia = async () => {
    const c = w.__ctx;
    w.__dest = c.createMediaStreamDestination();
    const bytes = Uint8Array.from(atob(wavB64), (ch) => ch.charCodeAt(0));
    w.__buf = await c.decodeAudioData(bytes.buffer);
    return w.__dest.stream;
  };
}, strum);
const page = await ctx.newPage();
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
page.on('console', (m) => {
  if (m.type() === 'error') errors.push('console: ' + m.text());
});
const shot = async (name) => SHOTS && page.screenshot({ path: join(SHOTS, `guitar-strum-${name}.png`), fullPage: true });

await page.goto(BASE + '#/treino');
await page.click('text=Batida no tempo');
await page.waitForSelector('h1:has-text("Batida no tempo")');
ok(await page.isVisible('button:has-text("Medir o atraso e começar")'), 'na primeira vez, pede para medir o atraso');

// ---------- medição do atraso ----------
await page.click('button:has-text("Medir o atraso e começar")');
await page.waitForSelector('text=Medindo o atraso do som', { timeout: 5000 });
await page.waitForSelector('text=O app desconta isso', { timeout: 20000 }).catch(() => {});
const msg = await page
  .locator('.ok-text, .bad-text')
  .first()
  .innerText()
  .catch(() => '');
await page.waitForTimeout(500); // as configurações são salvas com um pequeno atraso
const lat = (await page.evaluate(() => JSON.parse(localStorage.getItem('pl.settings') ?? '{}'))).latencyMs;
// o simulado toca 30 ms depois do clique; o caminho do áudio e o detector somam um pouco mais
ok(/O app desconta isso/.test(msg) && lat >= 20 && lat <= 150, `atraso medido e salvo (${lat} ms)`);
await shot('cal');

// ---------- treino no tempo ----------
await page.click('button:has-text("Começar")');
await page.waitForSelector('text=batidas no tempo', { timeout: 30000 }).catch(() => {});
const res = await page
  .locator('.guide-card b')
  .first()
  .innerText()
  .catch(() => '');
ok(/^16 de 16 batidas no tempo/.test(res), `“Só nos tempos” a 70 bpm, tocando junto com o clique: ${res}`);
ok((await page.locator('.timing-grid .tg.ok').count()) === 16, '16 marcas “no tempo” na grade');
if (!/^16 de 16/.test(res))
  console.log('  casas:', (await page.locator('.timing-grid .tg').evaluateAll((els) => els.map((e) => e.className.replace('tg ', '')))).join(' '));
await page.waitForTimeout(500);
const st = await page.evaluate(() => JSON.parse(localStorage.getItem('pl.progress') ?? '{}').strums?.t4);
ok(st?.best === 1 && st?.bpm === 70, 'melhor resultado salvo no progresso');
await shot('ok');

// ---------- treino adiantado ----------
await page.evaluate(() => {
  window.__off = 0.03 - 0.09; // 90 ms antes do clique
});
await page.click('button:has-text("De novo")');
await page.waitForTimeout(1500);
await page.waitForSelector('.guide-card b', { timeout: 30000 }).catch(() => {});
await page
  .waitForFunction(() => document.querySelectorAll('.timing-grid .tg.early, .timing-grid .tg.ok, .timing-grid .tg.miss').length >= 16, null, {
    timeout: 30000,
  })
  .catch(() => {});
const early = await page.locator('.timing-grid .tg.early').count();
const tips = await page
  .locator('.guide-card .coach-card')
  .allInnerTexts()
  .catch(() => []);
ok(early >= 14, `batidas adiantadas marcadas (${early} de 16)`);
ok(
  tips.some((t) => /adiantar/.test(t)),
  'dica: “você tende a adiantar”',
);
await shot('early');

// ---------- batida do pop tocando só nos cliques: faltam as de cima e sobra uma no ar ----------
await page.evaluate(() => {
  window.__off = 0.03;
});
await page.click('.chip-btn:has-text("Batida do pop")');
await page.click('button:has-text("Começar")');
await page.waitForSelector('.guide-card b', { timeout: 30000 }).catch(() => {});
const popRes = await page.locator('.guide-card b').first().innerText().catch(() => '');
const marks = async (v) => page.locator(`.timing-grid .tg.${v}`).count();
const [pOk, pMiss, pExtra] = [await marks('ok'), await marks('miss'), await marks('extra')];
// casa a casa (↓ · ↓ ↑ · ↑ ↓ ↑): as batidas nos cliques no tempo, a do "·" no ar, as de cima faltando
const cells = await page.locator('.timing-grid .tg').evaluateAll((els) => els.map((e) => e.className.replace('tg ', '').replace(' live', '')));
const at = (slots) => cells.filter((_, i) => slots.includes(i % 8));
const popTips = (await page.locator('.guide-card .coach-card').allInnerTexts().catch(() => [])).join(' ');
const beatsOk = at([0, 2, 6]).every((c) => c === 'ok');
const ghostsExtra = at([4]).every((c) => c === 'extra');
// tolerância de 2: pelo navegador, raramente o acorde soando passa por uma batida para cima (o teste
// de unidade com amostras reais garante zero nesse caso); o que importa é apontar as que faltam
const upsMissing = at([3, 5, 7]).filter((c) => c === 'miss').length;
ok(
  cells.length === 32 && beatsOk && ghostsExtra && upsMissing >= 10,
  `pop: 12 no tempo, 4 no ar e as de cima faltando (${pOk}/${pMiss}/${pExtra}, ${upsMissing} de 12 de cima) — ${popRes}`,
);
if (!(beatsOk && ghostsExtra && upsMissing >= 10)) console.log('  casas:', cells.join(' '));
ok(/para cima/.test(popTips) && /no ar/.test(popTips), 'pop: dicas sobre a batida para cima e o movimento no ar');
await shot('pop');

// ---------- quest do dia ----------
const day = await page.evaluate(() => JSON.parse(localStorage.getItem('pl.progress') ?? '{}').day);
ok(JSON.stringify(day ?? {}).includes('gstrum'), 'conta para a missão “Treinar a batida no tempo”');

ok(errors.length === 0, 'sem erros no console' + (errors.length ? ': ' + errors.slice(0, 3).join(' | ') : ''));
await browser.close();
process.exit(failed ? 1 : 0);
