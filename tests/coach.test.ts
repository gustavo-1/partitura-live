import { describe, expect, it, vi } from 'vitest';

vi.mock('../src/audio/context', () => ({ now: () => 10, audioCtx: () => ({ currentTime: 10 }), resumeAudio: async () => ({}) }));
vi.mock('../src/audio/piano', () => ({ playNote: () => ({ stop() {} }) }));
vi.mock('../src/audio/metronome', () => ({ click: () => ({ stop() {} }) }));
vi.mock('../src/audio/mic', () => ({ mic: { ignoreNotes() {}, state: 'off' } }));

import { pianoComment } from '../src/coach/piano';
import { changesComment, chordsComment, strumSpot, type Change, type ChordTry } from '../src/coach/guitar';
import { PracticeEngine, type Mistake, type PassResult } from '../src/practice/engine';
import { builtinSong } from '../src/data/songs';
import { getPattern } from '../src/guitar/strum';
import { timeline, verdictFor } from '../src/guitar/timing';

const ctx = { naming: 'solfege' as const, keySig: 0 };
function pass(p: Omit<Partial<PassResult>, 'stats'> & { stats?: Partial<PassResult['stats']> }): PassResult {
  const mistakes = p.mistakes ?? [];
  const measureErrors: Record<number, number> = {};
  for (const m of mistakes) measureErrors[m.measure] = (measureErrors[m.measure] ?? 0) + 1;
  return {
    accuracy: 0.85,
    tempoFactor: 1,
    mode: 'wait',
    hands: ['R'],
    loop: null,
    full: true,
    handNotes: { R: 40, L: 0 },
    measureErrors,
    ...p,
    mistakes,
    stats: { steps: 40, clean: 34, hits: 40, wrong: mistakes.length, missed: 0, streak: 0, bestStreak: 9, timing: [], ...p.stats },
  };
}
const err = (measure: number, x: Partial<Mistake> = {}): Mistake => ({ step: measure * 4, measure, hand: 'R', ...x });

describe('comentário do piano', () => {
  it('não comenta quando só ouviu ou não tocou nada', () => {
    expect(pianoComment(pass({ mode: 'listen' }), ctx)).toBeNull();
    expect(pianoComment(pass({ stats: { steps: 0, hits: 0, wrong: 0 } }), ctx)).toBeNull();
  });
  it('nota trocada sempre pela mesma, em lugares diferentes', () => {
    const c = pianoComment(pass({ mistakes: [err(0, { want: 67, got: 65 }), err(3, { want: 67, got: 65 }), err(5)] }), ctx)!;
    expect(c.topic).toBe('nota');
    expect(c.text).toMatch(/Fá no lugar de Sol 2 vezes/);
    expect(c.action).toMatchObject({ kind: 'measures', measures: [0, 3] });
    // insistir no mesmo lugar conta uma vez só
    expect(pianoComment(pass({ mistakes: [err(0, { want: 67, got: 65 }), err(0, { want: 67, got: 65 })] }), ctx)!.topic).not.toBe('nota');
  });
  it('mão que erra mais, compasso difícil e andamento rápido demais', () => {
    const hand = pianoComment(
      pass({ hands: ['R', 'L'], handNotes: { R: 40, L: 20 }, mistakes: [1, 2, 3, 4, 5].map((m) => err(m, { hand: 'L' })) }),
      ctx,
    )!;
    expect(hand.topic).toBe('mao');
    expect(hand.text).toMatch(/esquerda teve 5 erros/);
    const bar = pianoComment(pass({ mistakes: [err(6), err(6), err(6), err(1)] }), ctx)!;
    expect(bar.text).toMatch(/De 4 erros, 3 foram no compasso 7/);
    const fast = pianoComment(pass({ mode: 'tempo', accuracy: 0.4, stats: { hits: 16, missed: 24 } }), ctx)!;
    expect(fast.action).toEqual({ kind: 'tempo', factor: 0.8, label: 'Tocar a 80%' });
  });
  it('ritmo que muda ao longo da música', () => {
    const timing = Array.from({ length: 12 }, (_, i) => 0.02 - i * 0.015);
    expect(pianoComment(pass({ mode: 'tempo', accuracy: 0.97, stats: { timing } }), ctx)!.text).toMatch(/se adiantando/);
  });
  it('quando sai bem, aponta o próximo passo', () => {
    expect(pianoComment(pass({ accuracy: 1 }), ctx)).toMatchObject({ tone: 'ok', action: { kind: 'mode' } });
    expect(pianoComment(pass({ accuracy: 1, mode: 'tempo', tempoFactor: 0.7 }), ctx)).toMatchObject({ action: { kind: 'tempo', factor: 0.8 } });
    expect(pianoComment(pass({ accuracy: 1, mode: 'tempo' }), ctx)!.topic).toBe('completo');
  });
  it('o motor guarda a nota esperada, a tocada e a mão', () => {
    const e = new PracticeEngine(builtinSong('ode-alegria')!, {
      hands: ['R'],
      mode: 'wait',
      tempoFactor: 1,
      loop: null,
      repeat: false,
      metronome: false,
      playOtherHand: false,
      autoSpeedUp: false,
      naming: 'solfege',
    });
    e.start();
    const want = e.steps[0].events[0].midi;
    e.handleInput({ type: 'on', midi: want + 1, time: 10, source: 'midi', velocity: 1 } as never);
    const r = e.result();
    expect(r.mistakes).toEqual([{ step: 0, measure: e.steps[0].measure, hand: 'R', want, got: want + 1 }]);
    expect(r.handNotes.R).toBeGreaterThan(10);
    e.stop();
    expect(e.result().mistakes).toEqual([]);
  });
});

const step = (from: string | null, chord: string, seconds: number, x: Partial<ChordTry> = {}): ChordTry => ({
  from,
  chord,
  seconds,
  misses: 0,
  quiet: [],
  ...x,
});

describe('comentário do violão', () => {
  it('acorde a acorde: troca lenta, acorde difícil, corda que não soa', () => {
    const slow = chordsComment([step('C', 'G', 2), step('G', 'D', 5), step('D', 'C', 2), step('C', 'G', 2.2), step('G', 'D', 5.4)])!;
    expect(slow.text).toMatch(/Sol maior \(G\) para Ré maior \(D\) está demorando mais: 5,2 s, contra 2 s/);
    expect(slow.pair).toEqual(['G', 'D']);
    const hard = chordsComment([step('C', 'F', 4, { misses: 3 }), step('F', 'C', 2)])!;
    expect(hard).toMatchObject({ topic: 'acorde', pair: ['C', 'F'] });
    const quiet = chordsComment([step('C', 'G', 2, { quiet: [5] }), step('G', 'C', 2), step('C', 'G', 2, { quiet: [5] })])!;
    expect(quiet.text).toMatch(/1ª corda.*quase não soou 2 vezes\. Aperte a casa 3/);
    expect(chordsComment([step('C', 'G', 2), step('G', 'C', 2.1)])).toBeNull();
  });
  it('minuto de trocas: um lado mais lento, cansaço, nada ouvido', () => {
    const run = (gaps: number[]): Change[] => {
      let t = 0;
      return gaps.map((g, i) => ({ to: i % 2 ? 'G' : 'D', t: (t += g), gap: i ? g : null, quiet: [] }));
    };
    const side = run([3, 1.5, 3, 1.5, 3, 1.5, 3, 1.5]);
    expect(changesComment('G', 'D', side, 8, 60, true)!.text).toMatch(/Ir de G para D leva mais tempo \(3 s\) do que voltar \(1,5 s\)/);
    const tired = run([...Array(15).fill(2), ...Array(7).fill(4)]);
    expect(changesComment('G', 'D', tired, 22, 60, true)!.topic).toBe('cansaco');
    expect(changesComment('G', 'D', [], 0, 60, true)!.topic).toBe('silencio');
    expect(changesComment('G', 'D', run(Array(20).fill(3)), 20, 60, true)).toBeNull();
  });
  it('batida: aponta o lugar que falha sempre, só quando o resto vai bem', () => {
    const p = getPattern('pop')!;
    const judge = (bad: (slot: number) => boolean) =>
      timeline(p, 80, 4, 0).map((e) => {
        const offset = !e.play ? null : bad(e.slot) ? 0.09 : 0.01;
        return { ...e, offset, verdict: verdictFor(e, offset) };
      });
    expect(
      strumSpot(
        judge((s) => s === 3),
        p,
      )!.text,
    ).toMatch(/para cima logo depois do tempo 2 saiu atrasada em 4 de 4/);
    expect(
      strumSpot(
        judge(() => true),
        p,
      ),
    ).toBeNull();
    expect(
      strumSpot(
        judge(() => false),
        p,
      ),
    ).toBeNull();
  });
});
