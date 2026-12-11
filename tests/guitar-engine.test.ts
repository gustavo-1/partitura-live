/** Motor do violão: contagem, golpes no tempo certo, cordas espalhadas na batida, laço e pausa. */
import { beforeEach, describe, expect, it, vi } from 'vitest';

const clock = vi.hoisted(() => ({ t: 0 }));
const notes = vi.hoisted(() => [] as { midi: number; when: number; dur: number; vel: number; stopped?: number }[]);
const clicks = vi.hoisted(() => [] as { at: number; accent: boolean }[]);

vi.mock('../src/audio/context', () => ({ now: () => clock.t, audioCtx: () => ({ currentTime: clock.t }), resumeAudio: async () => ({}) }));
vi.mock('../src/audio/guitar', () => ({
  playGuitarNote: (midi: number, when: number, dur: number, vel: number) => {
    const r: { midi: number; when: number; dur: number; vel: number; stopped?: number } = { midi, when, dur, vel };
    notes.push(r);
    return { stop: (at?: number) => (r.stopped = at ?? clock.t) };
  },
  playMute: () => ({ stop() {} }),
}));
vi.mock('../src/audio/metronome', () => ({
  click: (at: number, accent: boolean) => {
    clicks.push({ at, accent });
    return { stop() {} };
  },
}));

import { GuitarEngine } from '../src/guitar/engine';
import { guitarSong } from '../src/guitar/songs';

function run(e: GuitarEngine, seconds: number, frame = () => 16) {
  const end = clock.t + seconds;
  while (clock.t < end) {
    clock.t += frame() / 1000;
    e.update();
  }
}

describe('motor do violão', () => {
  beforeEach(() => {
    clock.t = 5;
    notes.length = 0;
    clicks.length = 0;
  });

  it('conta um compasso e começa a batida no tempo, com as cordas espalhadas', () => {
    const song = guitarSong('g-ciranda')!; // 2/4, Ré
    const e = new GuitarEngine(song, { tempo: 120, pattern: 't2' });
    e.start();
    run(e, 2.2, () => 16);
    // contagem: 2 cliques (compasso de 2/4) a 0,5 s
    expect(clicks.slice(0, 2).map((c) => c.accent)).toEqual([true, false]);
    expect(Math.round((clicks[1].at - clicks[0].at) * 1000)).toBe(500);
    const t0 = clicks[0].at + 1.0; // primeiro tempo da música
    const first = notes.filter((n) => Math.abs(n.when - t0) < 0.05);
    expect(first.map((n) => n.midi)).toEqual([50, 57, 62, 66]); // Ré: 4ª à 1ª corda
    expect(Math.round((first[3].when - first[0].when) * 1000)).toBe(36);
    // segunda batida meio segundo depois
    expect(notes.some((n) => Math.abs(n.when - (t0 + 0.5)) < 0.001)).toBe(true);
  });

  it('quadros lentos não atrasam os golpes', () => {
    const song = guitarSong('g-will-the-circle')!;
    const e = new GuitarEngine(song, { tempo: 100, pattern: 'pop' });
    e.start();
    run(e, 6, () => (Math.random() < 0.1 ? 140 : 16));
    const t0 = clicks[0].at + 4 * 0.6;
    const firsts = notes.filter((n, i, a) => i === 0 || n.when - a[i - 1].when > 0.1);
    for (const n of firsts) {
      const slots = (n.when - t0) / 0.3; // colcheia a 100 bpm
      expect(Math.abs(slots - Math.round(slots)) * 300).toBeLessThan(1);
    }
  });

  it('modo tocar junto: violão do app baixinho ou mudo, metrônomo ligado', () => {
    const song = guitarSong('g-ciranda')!;
    const e = new GuitarEngine(song, { mode: 'along', accompaniment: 0, metronome: true });
    e.start();
    run(e, 4);
    expect(notes).toHaveLength(0);
    expect(clicks.length).toBeGreaterThan(5);
  });

  it('laço num trecho e pausa cancela o que estava agendado', () => {
    const song = guitarSong('g-ciranda')!;
    const e = new GuitarEngine(song, { tempo: 120, pattern: 't2', loop: [0, 1] });
    let loops = 0;
    e.onLoop = () => loops++;
    e.start();
    run(e, 1 + 2 * 2 + 0.3); // contagem + 2 voltas de 2 compassos
    expect(loops).toBe(2);
    expect(e.position().bar).toBe(0);
    run(e, 0.2);
    e.pause();
    const future = notes.filter((n) => n.when > clock.t + 0.01);
    expect(future.every((n) => n.stopped !== undefined)).toBe(true);
  });

  it('posição: acorde atual e o próximo', () => {
    const song = guitarSong('g-ciranda')!;
    const e = new GuitarEngine(song, { tempo: 120, pattern: 't2' });
    e.start();
    run(e, 1.2); // contagem (1 s) + início
    expect(e.position()).toMatchObject({ bar: 0, chord: 'D', next: 'A7', counting: false });
    run(e, 3);
    expect(e.position()).toMatchObject({ bar: 3, chord: 'A7' });
  });
});
