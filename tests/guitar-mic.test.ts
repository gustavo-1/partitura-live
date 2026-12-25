/**
 * Violão pelo microfone: conferir o acorde, cordas que não soaram e batidas no tempo.
 * Usa as amostras reais de violão de nylon do app (precisa do ffmpeg para decodificar).
 */
import { describe, expect, it } from 'vitest';
import { CHORDS, chordShape, shapeNotes } from '../src/guitar/chords';
import { ChromaAnalyzer, StringAccumulator, judgeChord, stringEvidence, type Chroma } from '../src/guitar/chordDetect';
import { OnsetTracker } from '../src/guitar/onset';
import { clickInto, hasFfmpeg, mix, noise, note, renderPlucks, renderStrums, SR, type StrumEvent } from './guitarSynth';

const NAMES = Object.keys(CHORDS);

/** Perfil somado dos quadros de 190 a 400 ms depois da batida, como o app faz. */
function heard(sig: Float32Array, at: number, an = new ChromaAnalyzer(SR, 8192)): { chroma: Chroma; tuning: number } {
  const acc = new Float64Array(12);
  let tuning = 0;
  let n = 0;
  for (let t = at + 0.19; t <= at + 0.4; t += 0.016) {
    const r = an.analyze(sig.subarray(0, Math.round(t * SR)));
    if (!r) continue;
    for (let i = 0; i < 12; i++) acc[i] += r.chroma[i];
    tuning += r.tuning;
    n++;
  }
  return { chroma: acc, tuning: n ? tuning / n : 0 };
}

/** Alimenta o detector como o microfone do app: as últimas 8192 amostras a cada 16 ms. */
function feed(sig: Float32Array, tr: OnsetTracker, each?: (now: number) => void): number[] {
  const hop = 768;
  const found: number[] = [];
  for (let end = hop; end <= sig.length; end += hop) {
    const st = Math.max(0, end - 8192);
    const buf = new Float32Array(8192);
    buf.set(sig.subarray(st, end), 8192 - (end - st));
    found.push(...tr.process(buf, end / SR));
    each?.(end / SR);
  }
  return found;
}

describe.skipIf(!hasFfmpeg)('conferir o acorde (amostras reais de nylon)', () => {
  const played = new Map(NAMES.map((n) => [n, heard(renderStrums([{ t: 0.02, chord: n }], 0.5), 0.02)]));

  it('reconhece todos os acordes do dicionário', () => {
    for (const n of NAMES) expect(judgeChord(played.get(n)!.chroma, n).ok, n).toBe(true);
  });

  it('não confunde os pares clássicos (Dó × Lá menor, Sol × Mi menor, Ré × Ré menor × Ré com sétima…)', () => {
    const pairs = [
      ['C', 'Am'],
      ['G', 'Em'],
      ['D', 'Dm'],
      ['D', 'D7'],
      ['Dm', 'D7'],
      ['E', 'Em'],
      ['A', 'Am'],
      ['E', 'E7'],
      ['G', 'G7'],
      ['C', 'C7'],
      ['A', 'A7'],
      ['Am', 'Am7'],
      ['F', 'Fmaj7'],
      ['Bm', 'B7'],
      ['Em', 'Em7'],
    ];
    for (const [a, b] of pairs) {
      expect(judgeChord(played.get(a)!.chroma, b).ok, `${a} tocado, esperado ${b}`).toBe(false);
      expect(judgeChord(played.get(b)!.chroma, a).ok, `${b} tocado, esperado ${a}`).toBe(false);
    }
  });

  it('quase nunca aceita um acorde errado (todas as combinações)', () => {
    let wrong = 0;
    for (const p of NAMES) for (const t of NAMES) if (p !== t && judgeChord(played.get(p)!.chroma, t).ok) wrong++;
    expect(wrong).toBeLessThanOrEqual(2); // de 506 combinações
  });

  it('aguenta ruído de fundo, violão 20 cents baixo e batida irregular', () => {
    let ok = 0;
    let total = 0;
    for (const n of NAMES) {
      const midis = shapeNotes(chordShape(n)!).flatMap((m, i) => (m === null ? [] : [{ m: m - 0.2, i }]));
      const sig = new Float32Array(SR / 2);
      midis.forEach(({ m }, k) => {
        const s = note(m, 0.48);
        const g = 0.25 * (0.6 + 0.8 * (((k * 7919) % 10) / 10));
        const start = Math.round((0.02 + k * 0.02) * SR);
        for (let i = 0; i < s.length && start + i < sig.length; i++) sig[start + i] += s[i] * g;
      });
      const h = heard(mix(sig, noise(sig.length, 0.005, 3)), 0.02);
      expect(h.tuning, n).toBeCloseTo(-0.2, 1);
      total++;
      if (judgeChord(h.chroma, n).ok) ok++;
    }
    expect(ok / total).toBeGreaterThanOrEqual(0.95);
  });

  it('silêncio e ruído não viram acorde', () => {
    const an = new ChromaAnalyzer(SR, 8192);
    expect(an.analyze(new Float32Array(8192))).toBeNull();
    const r = an.analyze(noise(8192, 0.05, 11));
    if (r) for (const n of NAMES) expect(judgeChord(r.chroma, n).ok, n).toBe(false);
  });
});

describe.skipIf(!hasFfmpeg)('corda que não soou', () => {
  function quietWith(name: string, muted: number | null) {
    const shape = chordShape(name)!;
    const notes = shapeNotes(shape);
    const sig = new Float32Array(SR / 2);
    notes.forEach((m, i) => {
      if (m === null || i === muted) return;
      const s = note(m, 0.48);
      const start = Math.round((0.02 + i * 0.012) * SR);
      for (let j = 0; j < s.length && start + j < sig.length; j++) sig[start + j] += s[j] * 0.2;
    });
    const an = new ChromaAnalyzer(SR, 8192);
    const acc = new StringAccumulator(shape);
    for (let t = 0.21; t <= 0.42; t += 0.016) {
      const a = an.analyze(sig.subarray(0, Math.round(t * SR)));
      if (a) acc.add(a);
    }
    return acc.quiet();
  }

  it('aponta a 1ª corda abafada no Ré e a 2ª no Lá menor', () => {
    expect(quietWith('D', 5)).toEqual([5]);
    expect(quietWith('Am', 4)).toEqual([4]);
    expect(quietWith('G', 5)).toEqual([]); // o Sol da 1ª corda é oitava do Sol da 3ª: não dá para saber
  });

  it('não acusa corda nenhuma quando o acorde soa inteiro', () => {
    for (const n of NAMES) expect(quietWith(n, null), n).toEqual([]);
  });

  it('acha quase todas as cordas abafadas que dá para medir', () => {
    let found = 0;
    let total = 0;
    for (const n of NAMES) {
      const notes = shapeNotes(chordShape(n)!);
      notes.forEach((m, i) => {
        if (m === null || i <= 1) return; // as graves ficam de fora (microfone de celular)
        if (stringEvidence([], 0, chordShape(n)!)[i] === undefined) return; // sem parcial só dela
        const q = quietWith(n, i);
        total++;
        if (q.includes(i)) found++;
      });
    }
    expect(total).toBeGreaterThan(40);
    expect(found / total).toBeGreaterThan(0.95);
  });
});

describe.skipIf(!hasFfmpeg)('batidas (ataques)', () => {
  const pattern = [0, 2, 3, 5, 6, 7]; // ↓ · ↓ ↑ · ↑ ↓ ↑
  const dirs = ['down', 'down', 'up', 'up', 'down', 'up'] as const;
  function levada(bpm: number) {
    const e = 60 / bpm / 2;
    const evs: StrumEvent[] = [];
    const chords = ['G', 'C', 'D', 'Em'];
    chords.forEach((c, bar) =>
      pattern.forEach((p, k) =>
        evs.push({
          t: 0.5 + bar * 8 * e + p * e,
          chord: c,
          dir: dirs[k],
          strings: dirs[k] === 'up' ? 'treble' : 'all',
          gain: dirs[k] === 'up' ? 0.3 : 0.5,
        }),
      ),
    );
    const rests = chords.flatMap((_, bar) => [1, 4].map((p) => 0.5 + bar * 8 * e + p * e));
    return { evs, rests, e, sig: renderStrums(evs, 0.5 + chords.length * 8 * e + 0.8) };
  }

  it('acha cada batida de uma levada a 70 bpm, perto do instante certo, sem inventar', () => {
    const { evs, sig } = levada(70);
    const found = feed(sig, new OnsetTracker(SR));
    for (const ev of evs) {
      const near = found.find((f) => Math.abs(f - ev.t) < 0.06);
      expect(near, `batida em ${ev.t.toFixed(2)}s`).toBeDefined();
    }
    expect(found.length).toBe(evs.length);
  });

  it('com o instante esperado, acha até as batidas para cima fracas (100 bpm) e nada nas pausas', () => {
    const { evs, rests, sig } = levada(100);
    const tr = new OnsetTracker(SR);
    const errs: number[] = [];
    const restHits: number[] = [];
    const done = new Set<number>();
    feed(sig, tr, (now) => {
      evs.forEach((ev, i) => {
        if (!done.has(i) && now >= ev.t + 0.15) {
          done.add(i);
          const h = tr.hitNear(ev.t - 0.12, ev.t + 0.12);
          errs.push(h ? (h.t - ev.t) * 1000 : NaN);
        }
      });
      rests.forEach((r, i) => {
        if (!done.has(1000 + i) && now >= r + 0.15) {
          done.add(1000 + i);
          if (tr.hitNear(r - 0.08, r + 0.08)) restHits.push(r);
        }
      });
    });
    expect(errs.filter((x) => isNaN(x))).toEqual([]);
    expect(restHits).toEqual([]);
    // atraso constante (a calibração desconta) e pouca variação
    const mean = errs.reduce((a, b) => a + b, 0) / errs.length;
    const sd = Math.sqrt(errs.reduce((a, b) => a + (b - mean) ** 2, 0) / errs.length);
    expect(Math.abs(mean)).toBeLessThan(30);
    expect(sd).toBeLessThan(15);
  });

  it('ignora o clique agudo do metrônomo e não repete um acorde que fica soando', () => {
    const clicks = new Float32Array(SR * 3);
    for (let b = 0; b < 8; b++) clickInto(clicks, 0.3 + b * 0.33, 6500, 0.6);
    expect(feed(clicks, new OnsetTracker(SR))).toEqual([]);
    const ring = feed(renderStrums([{ t: 0.3, chord: 'E' }], 3), new OnsetTracker(SR));
    expect(ring.length).toBe(1);
    expect(Math.abs(ring[0] - 0.3)).toBeLessThan(0.04);
  });

  it('o clique junto da batida não atrapalha', () => {
    const { evs, e, sig } = levada(70);
    const s = sig.slice();
    for (let b = 0; b < 16; b++) clickInto(s, 0.5 + b * 2 * e, 6500, 0.5);
    expect(feed(s, new OnsetTracker(SR)).length).toBe(evs.length);
  });

  it('dedilhado (uma corda por vez): acha cada nota perto do tempo esperado', () => {
    const F: Record<string, number> = { i: 3, m: 4, a: 5 };
    const cases: [string[], string[], number][] = [
      [['C', 'Am', 'Fmaj7', 'G'], 'p i m a m i m i'.split(' '), 60],
      [['Am', 'G', 'Am', 'E'], 'p i m a m i'.split(' '), 90],
    ];
    for (const [chords, fingers, bpm] of cases) {
      const d = 60 / bpm / 2;
      const evs = chords.flatMap((c, b) => fingers.map((f, k) => ({ t: 0.5 + (b * fingers.length + k) * d, chord: c, string: f === 'p' ? chordShape(c)!.bass : F[f] })));
      const sig = mix(renderPlucks(evs, 0.5 + evs.length * d + 1.5), noise(Math.round((2 + evs.length * d) * SR), 0.003, 7));
      const tr = new OnsetTracker(SR);
      const errs: number[] = [];
      const done = new Set<number>();
      feed(sig, tr, (now) =>
        evs.forEach((ev, i) => {
          if (!done.has(i) && now >= ev.t + 0.15) {
            done.add(i);
            const h = tr.hitNear(ev.t - 0.1, ev.t + 0.1);
            errs.push(h ? (h.t - ev.t) * 1000 : NaN);
          }
        }),
      );
      const found = errs.filter((x) => !isNaN(x));
      expect(found.length / evs.length).toBeGreaterThanOrEqual(0.95);
      // atraso constante (descontado pela calibração), todas dentro da janela de "no tempo"
      const mean = found.reduce((a, b) => a + b, 0) / found.length;
      expect(found.every((x) => Math.abs(x - mean) < 50)).toBe(true);
    }
  });

  it('batida só nos tempos: nenhum ataque falso nos contratempos vazios (o acorde soando não engana)', () => {
    const bpm = 70;
    const d = 60 / bpm / 2;
    let falses = 0;
    let found = 0;
    let n = 0;
    for (const chord of ['G', 'C', 'D', 'Em', 'Am', 'E', 'A7', 'D7'])
      for (const shift of [0, 0.0057]) {
        const evs: StrumEvent[] = Array.from({ length: 8 }, (_, b) => ({ t: 0.5 + shift + b * 2 * d, chord }));
        const sig = mix(renderStrums(evs, 0.5 + 16 * d + 1), noise(Math.round((1.6 + 16 * d) * SR), 0.003, 3));
        const tr = new OnsetTracker(SR);
        const done = new Set<number>();
        feed(sig, tr, (now) =>
          evs.forEach((ev, i) => {
            if (done.has(i) || now < ev.t + d + 0.25) return;
            done.add(i);
            n++;
            if (tr.hitNear(ev.t - 0.13, ev.t + 0.13)) found++;
            // o "e" depois da batida (onde iria a batida para cima), com a janela larga do treino
            if (tr.hitNear(ev.t + d - 0.13, ev.t + d + 0.13)) falses++;
          }),
        );
      }
    expect(found).toBe(n);
    expect(falses).toBe(0);
  }, 30000);
});
