/**
 * Teclado pelo microfone, de ponta a ponta: um "aluno" toca músicas do app numa sala simulada
 * (amostras reais de piano, eco, microfone de celular, ruído), às vezes erra de propósito, e o teste
 * confere o que o app respondeu: certas não reconhecidas, erros inventados e erros não avisados.
 */
import { describe, expect, it, vi } from 'vitest';

const clock = vi.hoisted(() => ({ t: 0 }));
const micMock = vi.hoisted(() => ({ mic: { ignoreNotes() {}, suppress() {}, expect(_: number[]) {}, state: 'on' } }));
vi.mock('../src/audio/context', () => ({ now: () => clock.t, audioCtx: () => ({ currentTime: clock.t }), resumeAudio: async () => ({}) }));
vi.mock('../src/audio/piano', () => ({ playNote: () => ({ stop() {} }) }));
vi.mock('../src/audio/metronome', () => ({ click: () => ({ stop() {} }) }));
vi.mock('../src/audio/mic', () => micMock);

import { NoteDetector } from '../src/audio/detector';
import { dueFrames } from '../src/audio/frames';
import { builtinSong } from '../src/data/songs';
import { PracticeEngine, type PracticeMode } from '../src/practice/engine';
import { hasFfmpeg, rng, Room, SR, Tape, type RoomOptions } from './pianoSynth';

const PHONE: RoomOptions = { reverb: 0.06, lowCut: 220, highCut: 7000, noise: 0.0008 };

interface Setup {
  room: RoomOptions;
  /** variação de força entre as notas (0..1) */
  dyn?: number;
  gain?: number;
  pedal?: boolean;
  /** celular engasgando (quadros de 100 ms) */
  stall?: boolean;
}

/** Microfone + detector, com o relógio do app andando junto com o som. */
function listen(c: Setup, seed: number, onNote: (midi: number, time: number) => void, each: () => void = () => {}) {
  const room = new Room({ ...c.room, seed });
  const det = new NoteDetector({ sampleRate: SR });
  micMock.mic.expect = (m) => det.setExpected(m);
  const tape = new Tape(det.nLong * 2);
  const chunk = new Float32Array(768);
  const r = rng(seed + 99);
  let last = 0;
  let stall = 0;
  const run = (until: number) => {
    while (room.time < until) {
      room.render(chunk);
      tape.push(chunk);
      if (c.stall && (stall-- > 0 || (r() < 0.05 && (stall = 6)))) continue;
      for (const at of dueFrames(last, room.time, det.nLong / SR)) {
        const from = Math.max(0, det.nLong - Math.round((room.time - at) * SR));
        clock.t = room.time;
        for (const o of det.process(tape.buf.subarray(from, from + det.nLong), at).onsets) onNote(o.midi, o.time);
      }
      last = room.time;
      each();
    }
  };
  return { room, run, det };
}

function makeEngine(id: string, hands: ('R' | 'L')[], mode: PracticeMode) {
  return new PracticeEngine(builtinSong(id)!, { hands, mode, tempoFactor: 1, loop: null, repeat: false, metronome: false, playOtherHand: false, autoSpeedUp: false, naming: 'solfege' });
}

interface Score {
  steps: number;
  missed: number;
  falseWrong: number;
  wrongs: number;
  seen: number;
  accepted: number;
}

/** Toca a música no modo espera; `slips` = chance de tocar uma tecla errada antes da certa. */
function practice(id: string, hands: ('R' | 'L')[], c: Setup, seed: number, steps: number, slips = 0): Score {
  const r = rng(seed * 7919 + 13);
  const engine = makeEngine(id, hands, 'wait');
  clock.t = 0;
  const { room, run } = listen(c, seed, (midi, time) => engine.handleInput({ type: 'on', midi, time, source: 'mic', velocity: 0.7 }), () => engine.update());
  const s: Score = { steps: 0, missed: 0, falseWrong: 0, wrongs: 0, seen: 0, accepted: 0 };
  const gain = () => (c.gain ?? 1) * (1 - (c.dyn ?? 0.2) * r());
  run(0.5);
  engine.start();
  while (engine.pending < Math.min(steps, engine.steps.length)) {
    const i = engine.pending;
    const st = engine.steps[i];
    const midis = [...new Set(st.events.map((e) => e.midi))];
    const next = engine.steps[i + 1];
    const gap = Math.max(0.22, next ? engine.secAt(next.t) - engine.secAt(st.t) : 0.6);
    if (r() < slips) {
      const off = [1, -1, 2, -2, 3, -4, 5, 7, 12, -12][Math.floor(r() * 10)];
      const wrong = midis[0] + off;
      if (!midis.includes(wrong)) {
        const before = engine.stats.wrong;
        room.play(wrong, room.time + 0.005, 0.4, gain());
        run(room.time + 0.65);
        s.wrongs++;
        if (engine.pending > i) {
          s.accepted++;
          continue;
        }
        if (engine.stats.wrong > before) s.seen++;
      }
    }
    const before = engine.stats.wrong;
    for (let tries = 0; tries < 5 && engine.pending === i; tries++) {
      if (tries === 1) s.missed++;
      if (tries) run(room.time + 0.5);
      const at = room.time + 0.005;
      for (const m of midis) {
        const dur = engine.secAt(st.t + st.events.find((e) => e.midi === m)!.d) - engine.secAt(st.t);
        room.play(m, at + r() * (midis.length > 1 ? 0.02 : 0), c.pedal ? 2.5 : dur * 0.97, gain());
      }
      run(at + gap);
    }
    if (engine.pending === i) engine.pending++; // desiste (já contou como não reconhecida)
    s.steps++;
    s.falseWrong += engine.stats.wrong - before;
  }
  return s;
}

const sum = (xs: Score[]): Score =>
  xs.reduce((a, b) => ({ steps: a.steps + b.steps, missed: a.missed + b.missed, falseWrong: a.falseWrong + b.falseWrong, wrongs: a.wrongs + b.wrongs, seen: a.seen + b.seen, accepted: a.accepted + b.accepted }));

describe.skipIf(!hasFfmpeg)('teclado pelo microfone (amostras reais de piano)', { timeout: 60000 }, () => {
  const SONGS: [string, ('R' | 'L')[]][] = [
    ['ode-alegria', ['R']],
    ['maria-mao-esquerda', ['L']],
    ['brilha-maos', ['R', 'L']],
    ['minueto-sol', ['R', 'L']],
    ['fur-elise', ['R', 'L']],
  ];
  const cases: [string, Setup][] = [
    ['microfone de celular', { room: PHONE }],
    ['alto-falante sem graves', { room: { ...PHONE, lowCut: 400 } }],
    ['ruído de fundo e zumbido', { room: { ...PHONE, noise: 0.004, hum: 0.002 } }],
    ['teclado desafinado (+22 cents)', { room: { ...PHONE, cents: 22 } }],
    ['forte e fraco misturados', { room: PHONE, dyn: 0.7 }],
    ['celular engasgando', { room: PHONE, stall: true }],
  ];
  it.each(cases)('reconhece as notas certas: %s', (name, setup) => {
    // 3 das 5 músicas em cada situação, para o teste não demorar
    const k0 = cases.findIndex((c) => c[0] === name);
    const s = sum([0, 1, 3].map((d) => (k0 + d) % SONGS.length).map((k) => practice(SONGS[k][0], SONGS[k][1], setup, k + 1, 16)));
    // antes desta versão: 5 a 10% das certas não eram reconhecidas
    expect(s.missed / s.steps, JSON.stringify(s)).toBeLessThan(0.04);
    expect(s.falseWrong / s.steps, JSON.stringify(s)).toBeLessThan(0.04);
  });

  it('avisa a nota errada (vizinha ou na oitava errada) e nunca a aceita como certa', () => {
    const s = sum(SONGS.map(([id, h], k) => practice(id, h, { room: PHONE }, k + 20, 12, 0.5)));
    expect(s.wrongs).toBeGreaterThan(15);
    expect(s.accepted, JSON.stringify(s)).toBe(0);
    expect(s.seen / s.wrongs, JSON.stringify(s)).toBeGreaterThan(0.85);
  });

  /** Toca os acordes `want`, um por passo; `played(i)` diz quais teclas foram de fato apertadas. */
  function playChords(want: number[][], played: (i: number) => number[], c: Setup, seed: number, spread = 0.03) {
    const r = rng(seed * 31 + 7);
    const engine = makeEngine('ode-alegria', ['R'], 'wait');
    const base = engine.steps[0];
    engine.steps = want.map((ms, i) => ({ ...base, index: i, t: i * 960, events: ms.map((midi) => ({ ...base.events[0], midi, t: i * 960, d: 900, elId: 1000 + i })) })) as typeof engine.steps;
    clock.t = 0;
    const { room, run } = listen(c, seed, (midi, time) => engine.handleInput({ type: 'on', midi, time, source: 'mic', velocity: 0.7 }), () => engine.update());
    run(0.5);
    engine.start();
    const ok: boolean[] = [];
    const warned: boolean[] = [];
    for (let i = 0; i < want.length; i++) {
      const before = engine.stats.wrong;
      const at = room.time + 0.005;
      for (const m of played(i)) room.play(m, at + r() * spread, 0.8, 1 - (c.dyn ?? 0.35) * r());
      run(at + 1.1 + spread);
      ok.push(engine.pending > i);
      warned.push(engine.stats.wrong > before);
      engine.pending = i + 1;
    }
    return { ok, warned };
  }
  // Dó, Lá m, Fá, Sol, Dó, Dó, Mi m, Ré m
  const ROOTS: [number, number[]][] = [[0, [0, 4, 7]], [9, [0, 3, 7]], [5, [0, 4, 7]], [7, [0, 4, 7]], [0, [0, 4, 7]], [0, [0, 4, 7]], [4, [0, 3, 7]], [2, [0, 3, 7]]];
  const chords = (left: 'nada' | 'baixo' | 'oitava' | 'acorde') =>
    ROOTS.map(([r, q]) => {
      const tri = (from: number) => q.map((x) => from + ((r + x) % 12));
      const bass = { nada: [], baixo: [36 + r], oitava: [36 + r, 48 + r], acorde: tri(48) }[left];
      return [...bass, ...tri(60)].sort((a, b) => a - b);
    });

  it.each(['nada', 'baixo', 'oitava', 'acorde'] as const)('acordes de três notas na direita, esquerda com: %s', (left) => {
    const want = chords(left);
    for (const [setup, spread] of [[{ room: PHONE }, 0.03], [{ room: PHONE, dyn: 0.6 }, 0.3]] as [Setup, number][]) {
      const s = playChords(want, (i) => want[i], setup, 3, spread);
      // antes desta versão, com baixo na esquerda, metade destes acordes não era reconhecida
      expect(s.ok.filter((x) => !x).length, JSON.stringify(s)).toBeLessThanOrEqual(1);
      expect(s.warned.filter((x) => x).length, JSON.stringify(s)).toBeLessThanOrEqual(1);
    }
  });

  // Limites conhecidos do microfone: com a mesma nota dobrada uma oitava abaixo ('acorde'), ou com a tecla
  // errada em cima de um harmônico do baixo, a troca às vezes não é notada (ou só não é aceita, sem aviso).
  it.each([['nada', 7, 0], ['baixo', 6, 0], ['acorde', 5, 3]] as const)('tecla trocada pela vizinha no meio do acorde, esquerda com: %s', (left, minWarned, maxOk) => {
    const want = chords(left);
    // troca a nota do meio da mão direita
    const s = playChords(want, (i) => want[i].map((m, k) => (k === want[i].length - 2 ? m + (want[i].includes(m + 1) ? -1 : 1) : m)), { room: PHONE }, 5);
    expect(s.warned.filter((x) => x).length, JSON.stringify(s)).toBeGreaterThanOrEqual(minWarned);
    expect(s.ok.filter((x) => x).length, JSON.stringify(s)).toBeLessThanOrEqual(maxOk);
  });

  it('oitava errada: diz que o nome está certo e onde procurar', () => {
    const engine = makeEngine('ode-alegria', ['R'], 'wait');
    clock.t = 0;
    const { room, run } = listen({ room: PHONE }, 5, (midi, time) => engine.handleInput({ type: 'on', midi, time, source: 'mic', velocity: 0.7 }), () => engine.update());
    run(0.4);
    engine.start();
    const want = engine.steps[0].events[0].midi;
    room.play(want + 12, 0.45, 0.5);
    run(1.2);
    expect(engine.pending).toBe(0);
    expect(engine.stuck).toBe(true);
    expect(engine.feedback?.text).toContain('Oitava errada');
    room.play(want, 1.3, 0.5);
    run(1.7);
    expect(engine.pending).toBe(1);
  });

  it('modo "no tempo": conta as notas tocadas junto com a música', () => {
    const engine = makeEngine('ode-alegria', ['R'], 'tempo');
    clock.t = 0;
    const { room, run } = listen({ room: PHONE }, 7, (midi, time) => engine.handleInput({ type: 'on', midi, time, source: 'mic', velocity: 0.7 }), () => engine.update());
    run(0.4);
    engine.start();
    const t0 = room.time - engine.secAt(engine.tick);
    const r = rng(3);
    const played = engine.steps.slice(0, 24);
    for (const st of played) for (const e of st.events) room.play(e.midi, t0 + engine.secAt(e.t) + (r() - 0.5) * 0.08, (engine.secAt(e.t + e.d) - engine.secAt(e.t)) * 0.95, 1 - 0.3 * r());
    run(t0 + engine.secAt(played[23].t) + 0.35);
    expect(engine.stats.hits).toBeGreaterThanOrEqual(23);
    expect(engine.stats.wrong).toBeLessThanOrEqual(1);
  });

  it('sem partitura (telas de treino): notas isoladas de Dó2 a Dó7', () => {
    const wrong: string[] = [];
    for (let m = 36; m <= 96; m++) {
      const heard: number[] = [];
      const { room, run } = listen({ room: { ...PHONE, lowCut: 120 } }, m, (midi) => heard.push(midi));
      room.play(m, 0.35, 0.5);
      run(0.9);
      if (heard[0] !== m) wrong.push(`${m}: ouviu ${heard.join(',') || 'nada'}`);
    }
    expect(wrong.length, wrong.join(' | ')).toBeLessThanOrEqual(2);
  });

  it('a mesma tecla repetida depressa conta uma vez por toque', () => {
    const heard: number[] = [];
    const { room, run } = listen({ room: PHONE }, 3, (midi) => heard.push(midi));
    for (let i = 0; i < 8; i++) room.play(64, 0.4 + i * 0.28, 0.24, i % 2 ? 0.8 : 1);
    run(2.9);
    expect(heard.filter((m) => m === 64).length).toBeGreaterThanOrEqual(7);
    expect(heard.length).toBeLessThanOrEqual(9);
  });

  it('ruído sozinho não vira nota', () => {
    const heard: number[] = [];
    const { run, det } = listen({ room: { noise: 0.01, hum: 0.002 } }, 4, (midi) => heard.push(midi));
    det.setExpected([60, 64, 67]);
    run(6);
    expect(heard).toEqual([]);
  });
});

describe('recuperar o som depois de uma travada', () => {
  it('sem travada, analisa só o agora', () => {
    expect(dueFrames(1, 1.016, 0.17)).toEqual([1.016]);
    expect(dueFrames(1, 1, 0.17)).toEqual([]);
  });
  it('depois de uma travada, analisa o que passou, em ordem e dentro do som guardado', () => {
    const f = dueFrames(1, 1.1, 0.17);
    expect(f.length).toBeGreaterThan(2);
    expect(f.at(-1)).toBeCloseTo(1.1);
    expect(f[0]).toBeGreaterThan(1);
    expect([...f].sort((a, b) => a - b)).toEqual(f);
    const long = dueFrames(0, 30, 0.17);
    expect(long.length).toBeLessThanOrEqual(6);
    expect(30 - long[0]).toBeLessThanOrEqual(0.17 + 1e-9);
  });
});
