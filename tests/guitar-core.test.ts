/** Violão: formas de acordes, nomes de cifra, batidas, músicas e linha do tempo das notas. */
import { describe, expect, it } from 'vitest';
import { CHORDS, chordLongName, chordPitchClasses, chordShape, parseChord, shapeNotes, transposeChord } from '../src/guitar/chords';
import { countLabels, getPattern, parsePattern, PATTERNS } from '../src/guitar/strum';
import { buildStrokes, chordAt, parseSong, parseTab, patternFor } from '../src/guitar/song';
import { guitarSong, guitarSongs } from '../src/guitar/songs';
import { allGuitarLessons } from '../src/guitar/curriculum';

const pc = (m: number) => m % 12;

describe('acordes', () => {
  it('cada forma tem 6 cordas, dedos coerentes e soa as notas do acorde', () => {
    for (const [name, shapes] of Object.entries(CHORDS)) {
      const want = new Set(chordPitchClasses(name));
      expect(want.size, name).toBeGreaterThan(2);
      for (const s of shapes) {
        expect(s.frets).toHaveLength(6);
        expect(s.fingers).toHaveLength(6);
        s.frets.forEach((f, i) => {
          if (f === null || f === 0) expect(s.fingers[i], `${name}: corda ${6 - i} solta/abafada não leva dedo`).toBeNull();
          else expect(s.fingers[i], `${name}: corda ${6 - i} presa precisa de dedo`).not.toBeNull();
        });
        const notes = shapeNotes(s).filter((n): n is number => n !== null);
        for (const n of notes) expect(want.has(pc(n)), `${name}: nota ${n} fora do acorde`).toBe(true);
        // a fundamental está presente (o baixo do polegar é uma nota do acorde)
        expect(notes.map(pc)).toContain(parseChord(name)!.root);
        expect(s.frets[s.bass]).not.toBeNull();
      }
    }
  });

  it('formas conhecidas', () => {
    expect(shapeNotes(chordShape('C')!)).toEqual([null, 48, 52, 55, 60, 64]);
    expect(shapeNotes(chordShape('G')!)).toEqual([43, 47, 50, 55, 59, 67]);
    expect(shapeNotes(chordShape('Em')!)).toEqual([40, 47, 52, 55, 59, 64]);
    expect(chordShape('F', 1)!.barre?.fret).toBe(1);
  });

  it('lê nomes de cifra e não confunde palavras', () => {
    expect(parseChord('F#m7')).toMatchObject({ root: 6, suffix: 'm7' });
    expect(parseChord('D/F#')).toMatchObject({ root: 2, bass: 6 });
    expect(parseChord('Bb7M')).toMatchObject({ root: 10, suffix: '7M' });
    expect(parseChord('Am7(b5)')).not.toBeNull();
    expect(parseChord('G7(9)')).not.toBeNull();
    for (const w of ['Ama', 'Do', 'Eu', 'Esse', 'Bom', 'Cai']) expect(parseChord(w), w).toBeNull();
    expect(chordPitchClasses('Am').sort()).toEqual([0, 4, 9]);
    expect(chordPitchClasses('D7').sort((a, b) => a - b)).toEqual([0, 2, 6, 9]);
    expect(chordLongName('A7')).toBe('Lá com sétima');
    expect(chordLongName('Em')).toBe('Mi menor');
  });

  it('transpõe', () => {
    expect(transposeChord('G', 2)).toBe('A');
    expect(transposeChord('D/F#', -2)).toBe('C/E');
    expect(transposeChord('Am7', 1, true)).toBe('Bbm7');
  });
});

describe('batidas', () => {
  it('padrões ocupam um compasso inteiro', () => {
    for (const p of PATTERNS) expect(p.slots.length % p.perBeat, p.id).toBe(0);
    expect(countLabels(getPattern('pop')!)).toEqual(['1', 'e', '2', 'e', '3', 'e', '4', 'e']);
    expect(parsePattern('>↓ · x P2 ima p+a').map((s) => s.kind)).toEqual(['down', 'ghost', 'mute', 'alt', 'pluck', 'pluck']);
  });
});

describe('músicas', () => {
  it('todas são válidas, com acordes cadastrados e batidas compatíveis', () => {
    const songs = guitarSongs();
    expect(songs.length).toBeGreaterThanOrEqual(8);
    for (const s of songs) {
      for (const id of [s.spec.pattern, ...(s.spec.patterns ?? [])]) expect(patternFor(s, id).id, `${s.id}: ${id}`).toBe(id);
      expect(s.bars.length).toBeGreaterThan(3);
      for (const c of s.chords) expect(CHORDS[c], `${s.id}: ${c}`).toBeTruthy();
      if (s.tab.length) {
        const beats = s.tab.reduce((a, n) => a + n.beats, 0);
        expect(beats, `${s.id}: tablatura cobre os compassos`).toBe(s.bars.length * s.beatsPerBar);
      }
    }
  });

  it('cifra: acorde no começo, no meio e no tempo indicado', () => {
    const s = parseSong({
      id: 't',
      title: 't',
      composer: '',
      description: '',
      level: 1,
      tempo: 90,
      time: '4/4',
      pattern: 't4',
      collection: 'estudo',
      sections: [{ lines: ['Pick |[G]um dois |três [C]quatro |cinco |[D@4]seis'] }],
    });
    expect(s.lines[0].pickup).toBe('Pick ');
    expect(s.bars.map((b) => b.changes)).toEqual([[{ beat: 0, chord: 'G' }], [{ beat: 2, chord: 'C' }], [], [{ beat: 3, chord: 'D' }]]);
    expect(chordAt(s, 1, 0)).toBe('G');
    expect(chordAt(s, 1, 2)).toBe('C');
    expect(chordAt(s, 2, 0)).toBe('C');
    expect(chordAt(s, 3, 2)).toBe('C');
    expect(chordAt(s, 3, 3)).toBe('D');
    expect(s.lines[0].bars[1].segs).toEqual([{ chord: undefined, text: 'três ' }, { chord: 'C', text: 'quatro ' }]);
  });

  it('tablatura com ritmo', () => {
    const t = parseTab('1/0q 1/3 | 2/1h. rq');
    expect(t.map((n) => [n.string, n.fret, n.midi, n.beat, n.beats, n.bar])).toEqual([
      [1, 0, 64, 0, 1, 0],
      [1, 3, 67, 1, 1, 0],
      [2, 1, 60, 2, 3, 1],
      [0, 0, 0, 5, 1, 1],
    ]);
  });
});

describe('linha do tempo da batida', () => {
  const song = guitarSongs().find((s) => s.id === 'g-ciranda')!;

  it('↓ toca o acorde da 6ª para a 1ª, ↑ só as agudas, · não toca', () => {
    const ev = buildStrokes(song, getPattern('marchinha')!);
    const [d1, g, d2, u] = ev.slice(0, 4);
    expect(d1.stroke.kind).toBe('down');
    expect(d1.notes.map((n) => n.string)).toEqual([2, 3, 4, 5]); // Ré: 4 cordas
    expect(d1.notes.map((n) => n.delayMs)).toEqual([0, 12, 24, 36]);
    expect(g.notes).toEqual([]);
    expect(d2.beat).toBe(1);
    expect(u.stroke.kind).toBe('up');
    expect(u.notes.map((n) => n.string)).toEqual([5, 4, 3, 2]);
    expect(u.notes[0].vel).toBeLessThan(d1.notes[0].vel);
  });

  it('cada corda soa até ser tocada de novo ou o acorde mudar', () => {
    const ev = buildStrokes(song, getPattern('t2')!);
    const first = ev[0].notes.find((n) => n.string === 5)!; // 1ª corda, no Ré
    expect(first.beats).toBe(1); // até a próxima batida
    // última batida de Ré antes do Lá com sétima: a 2ª corda (casa 3 → casa 2) para na troca
    const lastD = [...ev].reverse().find((e) => e.bar === 2 && e.notes.length)!;
    const b = lastD.notes.find((n) => n.string === 4)!;
    expect(b.beats).toBe(1);
  });

  it('polegar no baixo do acorde (valsa)', () => {
    const ag = guitarSongs().find((s) => s.id === 'g-amazing-grace')!;
    const ev = buildStrokes(ag, getPattern('valsa')!);
    expect(ev[0].stroke.kind).toBe('bass');
    expect(ev[0].notes.map((n) => n.midi)).toEqual([43]); // Sol grave na 6ª corda
    // compasso de Dó: baixo na 5ª corda
    const c = ev.find((e) => e.chord === 'C' && e.stroke.kind === 'bass')!;
    expect(c.notes[0].midi).toBe(48);
  });
});

describe('trilha do violão', () => {
  it('ids únicos; músicas, batidas e acordes existem; nenhuma lição usa acorde ainda não ensinado', () => {
    const all = allGuitarLessons();
    const ids = all.map((x) => x.lesson.id);
    expect(new Set(ids).size).toBe(ids.length);
    const taught = new Set<string>();
    for (const { lesson } of all) {
      for (const c of lesson.teaches ?? []) taught.add(c);
      const used: string[] = [];
      for (const a of lesson.activities) {
        if (a.type === 'chord') used.push(a.chord);
        if (a.type === 'changes') used.push(a.a, a.b);
        if (a.type === 'strum') {
          expect(getPattern(a.pattern), `${lesson.id}: ${a.pattern}`).toBeTruthy();
          used.push(...a.chords);
        }
        if (a.type === 'info' && a.pattern) expect(getPattern(a.pattern), `${lesson.id}: ${a.pattern}`).toBeTruthy();
        if (a.type === 'song') {
          const song = guitarSong(a.songId);
          expect(song, `${lesson.id}: ${a.songId}`).toBeTruthy();
          // com tablatura, a pessoa toca a melodia e o app faz os acordes
          if (!song!.tab.length) used.push(...song!.chords);
        }
      }
      for (const c of used) {
        expect(CHORDS[c], `${lesson.id}: ${c}`).toBeTruthy();
        expect(taught.has(c), `${lesson.id} usa ${c} antes de ensinar`).toBe(true);
      }
    }
    expect(all.length).toBeGreaterThanOrEqual(30);
  });
});
