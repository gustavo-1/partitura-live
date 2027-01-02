import { describe, expect, it, vi } from 'vitest';

vi.mock('../src/audio/context', () => ({ now: () => 10, audioCtx: () => ({ currentTime: 10 }), resumeAudio: async () => ({}) }));
vi.mock('../src/audio/piano', () => ({ playNote: () => ({ stop() {} }) }));
vi.mock('../src/audio/metronome', () => ({ click: () => ({ stop() {} }) }));
vi.mock('../src/audio/mic', () => ({ mic: { ignoreNotes() {}, state: 'off' } }));

import { buildSong } from '../src/music/notation';
import { buildEvents, buildSteps, handsInSong } from '../src/music/timeline';
import { PracticeEngine } from '../src/practice/engine';
import { drillUrl, pickTarget, readHint, songNotes, summarize } from '../src/practice/reading';
import { builtinSongs } from '../src/data/songs';
import { parsePitch, pitchName } from '../src/music/theory';

const song = (p: Partial<Parameters<typeof buildSong>[0]>) => buildSong({ id: 't', title: '', source: 'lesson', ...p });
function hintAt(s: ReturnType<typeof song>, i: number, chordFrom = 0) {
  const steps = buildSteps(buildEvents(s), ['R', 'L']);
  const t = pickTarget(s, [...steps[i].events].sort((a, b) => a.midi - b.midi).slice(chordFrom))!;
  return { t, h: readHint(s, t, steps[i], steps[i - 1], 'solfege') };
}

describe('dicas de leitura', () => {
  it('a primeira nota parte da nota-guia, e a 1ª dica não entrega a resposta', () => {
    const { h } = hintAt(song({ rh: 'A4q' }), 0);
    expect(h.start).toContain('Sol da clave');
    expect(h.start).toContain('suba 1 degrau');
    expect(h.start).not.toContain('Lá');
    expect(h.full).toContain('Sol → Lá');
  });
  it('nota perto da anterior parte dela, não da nota-guia', () => {
    const { h } = hintAt(song({ rh: 'D4q F4q' }), 1);
    expect(h.start).toContain('da nota anterior (Ré) e suba 2 degraus');
    expect(h.full).toContain('Ré → Mi → Fá');
  });
  it('salto grande volta para a nota-guia; repetição diz que é a mesma tecla', () => {
    expect(hintAt(song({ rh: 'C4q B4q' }), 1).h.start).toContain('Dó agudo');
    expect(hintAt(song({ rh: 'E4q E4q' }), 1).h.start).toContain('é a mesma tecla');
  });
  it('acidente da armadura: conta pela tecla branca e avisa do sustenido', () => {
    const { t, h } = hintAt(song({ rh: 'G4q F#4q', key: 1 }), 1);
    expect(t.natural).toBe(65);
    expect(t.ev.midi).toBe(66);
    expect(h.start).toMatch(/sustenido.*armadura.*direita/);
    expect(h.full).toContain('Fá♯');
  });
  it('em todas as músicas: o caminho termina na nota e a 1ª dica nunca diz "É <resposta>"', () => {
    for (const s of builtinSongs()) {
      const steps = buildSteps(buildEvents(s), handsInSong(s));
      steps.forEach((st, i) => {
        for (const ev of st.events) {
          const t = pickTarget(s, [ev])!;
          const h = readHint(s, t, st, steps[i - 1], 'solfege');
          expect(h.path.at(-1)).toBe(t.natural);
          expect(h.path[0]).toBe(h.from);
          expect(h.full).not.toMatch(/undefined|NaN/);
          if (h.path.length > 1) expect(h.start).not.toContain(`É ${pitchName(t.pitch, 'solfege')}`);
        }
      });
    }
  });
});

describe('modo Ler no motor', () => {
  it('ao errar, diz a direção sem entregar a nota', () => {
    const e = new PracticeEngine(song({ rh: 'E4q G4q' }), {
      hands: ['R'], mode: 'wait', tempoFactor: 1, loop: null, repeat: false, metronome: false, playOtherHand: false, autoSpeedUp: false, naming: 'solfege', hideAnswer: true,
    });
    e.start();
    e.handleInput({ type: 'on', midi: 62, time: 10, source: 'screen' } as never);
    expect(e.feedback?.text).toBe('Você tocou Ré4: é mais para a direita →');
  });
});

describe('resumo e treino', () => {
  it('junta as notas difíceis da clave com mais erros', () => {
    const r = summarize([
      { clef: 'treble', natural: 71, ok: false },
      { clef: 'treble', natural: 69, ok: false },
      { clef: 'treble', natural: 69, ok: false },
      { clef: 'bass', natural: 50, ok: false },
      { clef: 'treble', natural: 60, ok: true },
    ]);
    expect(r).toEqual({ total: 5, ok: 1, hard: { clef: 'treble', notes: [69, 71] } });
    expect(summarize([{ clef: 'bass', natural: 50, ok: true }]).hard).toBeNull();
  });
  it('o endereço do treino leva notas que o treino entende', () => {
    const s = song({ rh: 'C4q D4q C4q F#4q' });
    const set = songNotes(s, buildEvents(s), 'R')!;
    expect(set).toEqual({ clef: 'treble', notes: [60, 62, 65] });
    const q = new URLSearchParams(drillUrl('x', set.clef, set.notes, 'R').split('?')[1]);
    expect(q.get('notas')!.split(',').map((n) => parsePitch(n)!.midi)).toEqual(set.notes);
  });
});
