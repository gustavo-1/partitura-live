import { describe, expect, it } from 'vitest';
import {
  allChords,
  capoText,
  cifraPianoSong,
  cifraSpec,
  easiestShift,
  hardestChange,
  keySigOf,
  layout,
  leftHandChord,
  parseCifra,
  parseLine,
  patternsFor,
  playable,
  readChord,
  simplified,
  type Cifra,
} from '../src/guitar/cifra';
import { buildStrokes, parseSong, patternFor } from '../src/guitar/song';
import { chordPitchClasses, chordShape, shapeNotes } from '../src/guitar/chords';
import { expectedChroma, judgeChord } from '../src/guitar/chordDetect';
import { emptyProgress, mergeProgress } from '../src/state/progress';

const lines = (t: string) => parseCifra(t).sections.map((s) => [s.name, s.lines]);
const make = (over: Partial<Cifra> = {}): Cifra => ({
  id: 'cifra-1',
  title: 'Teste',
  capo: 0,
  shift: 0,
  time: '4/4',
  tempo: 90,
  pattern: 'pop',
  sections: [{ name: 'Intro', lines: ['G D/F# Em:2', 'C:0.5 D:0.5'] }],
  createdAt: 1,
  updatedAt: 1,
  ...over,
});

describe('ler acordes', () => {
  it('aceita as grafias comuns no Brasil e fora', () => {
    for (const c of [
      'C',
      'Am',
      'F#m',
      'Bb',
      'D/F#',
      'G7M',
      'C7+',
      'A7/4',
      'Bm7/11',
      'E7/9-',
      'F#m7(b5)',
      'Eº',
      'G6/9',
      'Cadd9',
      'Dsus4',
      'A7(4/9)',
      'E5',
      'B♭',
    ])
      expect(readChord(c), c).not.toBeNull();
  });
  it('não confunde palavras com acordes', () => {
    for (const w of ['Ela', 'De', 'Com', 'Ama', 'Boa', 'Dia', 'Eu', 'Mas', 'a', 'e', 'Gente', 'Fim', 'Cada']) expect(readChord(w), w).toBeNull();
  });
  it('simplifica para um acorde que o app sabe tocar', () => {
    const want: Record<string, string> = {
      'D/F#': 'D',
      'Bm7/11': 'Bm7',
      G7M: 'Gmaj7',
      'C7+': 'Cmaj7',
      D4: 'Dsus4',
      'A7/4': 'Asus4',
      C9: 'Cadd9',
      'E7/9-': 'E7',
      'F#m7(b5)': 'F#dim',
      Eº: 'Edim',
      Gm6: 'Gm',
      'G6/9': 'G',
      E5: 'E5',
      Am9: 'Am',
    };
    for (const [a, b] of Object.entries(want)) expect(playable(a), a).toBe(b);
  });
});

describe('formas de acorde em qualquer tom', () => {
  const roots = ['C', 'C#', 'Db', 'D', 'D#', 'Eb', 'E', 'F', 'F#', 'Gb', 'G', 'G#', 'Ab', 'A', 'A#', 'Bb', 'B'];
  const kinds = ['', 'm', '7', 'm7', 'maj7', 'sus4', 'sus2', 'dim', '5'];
  it('as notas da forma são as do acorde, com a fundamental no baixo', () => {
    for (const r of roots)
      for (const k of kinds) {
        const name = r + k;
        const s = chordShape(name)!;
        expect(s, name).toBeDefined();
        const notes = shapeNotes(s);
        const sounding = notes.filter((n): n is number => n !== null);
        const pcs = chordPitchClasses(name);
        const got = new Set(sounding.map((n) => n % 12));
        for (const n of got) expect(pcs, name).toContain(n);
        // a quinta justa pode faltar (o C7 aberto não tem)
        for (const n of pcs) if (n !== (pcs[0] + 7) % 12) expect(got.has(n), name).toBe(true);
        expect(notes[s.bass]! % 12, name).toBe(chordPitchClasses(name)[0]);
        // cada corda presa tem um dedo; as soltas e as mudas, nenhum
        s.frets.forEach((f, i) => expect(s.fingers[i] !== null, `${name} corda ${i}`).toBe(!!f));
        expect(Math.max(...s.frets.map((f) => f ?? 0)), name).toBeLessThanOrEqual(12);
      }
  });
  it('o microfone aceita o próprio acorde e recusa um diferente', () => {
    for (const r of roots)
      for (const k of ['', 'm', '7', 'm7']) {
        const c = expectedChroma(chordShape(r + k)!);
        expect(judgeChord(c, r + k).ok, r + k).toBe(true);
      }
    expect(judgeChord(expectedChroma(chordShape('G')!), 'F#m').ok).toBe(false);
    expect(judgeChord(expectedChroma(chordShape('Am')!), 'Bb').ok).toBe(false);
  });
});

describe('ler o texto colado', () => {
  it('acordes em cima da letra: fica só com os acordes', () => {
    const t = `Tom: G
Capotraste na 2ª casa

[Intro] G  D/F#  Em7  C9

[Primeira Parte]

G              D
  Lá vai a letra de exemplo
Em             C
E outra linha de exemplo aqui

Refrão:
  C      D     G
A letra continua
[Refrão]
A letra continua
`;
    const p = parseCifra(t);
    expect(p).toMatchObject({ key: 'G', capo: 2 });
    expect(lines(t)).toEqual([
      ['Intro', ['G D/F# Em7 C9']],
      ['Primeira Parte', ['G D', 'Em C']],
      ['Refrão', ['C D G']],
      ['Refrão', ['C D G']],
    ]);
    expect(JSON.stringify(p)).not.toMatch(/letra|exemplo|continua/);
  });
  it('ChordPro', () => {
    const p = parseCifra('{title: Exemplo}\n{artist: Alguém}\n{capo: 3}\n{key: Am}\n{soc}\n[Am]uma [F]linha de [C]teste [G7]aqui\n');
    expect(p).toMatchObject({ title: 'Exemplo', artist: 'Alguém', capo: 3, key: 'Am', sections: [{ name: 'Refrão', lines: ['Am F C G7'] }] });
  });
  it('só acordes, com barras, hífens e repetição', () => {
    expect(lines('G D Em C')).toEqual([[undefined, ['G D Em C']]]);
    expect(lines('G - D - Em - C')).toEqual([[undefined, ['G D Em C']]]);
    expect(lines('G-D-Em-C')).toEqual([[undefined, ['G D Em C']]]);
    expect(lines('| G | D  Em | % | C |')).toEqual([[undefined, ['G D:0.5 Em:1.5 C']]]);
    expect(lines('Am F (2x)')).toEqual([[undefined, ['Am F Am F']]]);
  });
  it('ignora tablatura e texto sem acordes', () => {
    expect(lines('E|-----0--|\nB|--1-----|\nG|-0-2-0-|\nAm  F\noi')).toEqual([[undefined, ['Am F']]]);
    expect(lines('Só uma letra\nsem acorde nenhum')).toEqual([]);
    expect(lines('')).toEqual([]);
  });
  it('texto gigante não trava', () => {
    expect(allChords(parseCifra('G D Em C\n'.repeat(5000)).sections).length).toBe(600);
  });
});

describe('música a partir da cifra', () => {
  it('violão: compassos, acordes simplificados e batida', () => {
    const c = make();
    const song = parseSong(cifraSpec(c));
    expect(song.chords).toEqual(['G', 'D', 'Em', 'C']);
    expect(song.bars.map((b) => b.changes)).toEqual([
      [{ beat: 0, chord: 'G' }],
      [{ beat: 0, chord: 'D' }],
      [{ beat: 0, chord: 'Em' }],
      [],
      [
        { beat: 0, chord: 'C' },
        { beat: 2, chord: 'D' },
      ],
    ]);
    expect(buildStrokes(song, patternFor(song)).length).toBe(5 * 8);
  });
  it('funciona em todos os compassos, no violão e no teclado', () => {
    for (const time of ['4/4', '3/4', '2/4', '6/8'] as const) {
      expect(patternsFor(time).length, time).toBeGreaterThan(0);
      const c = make({ time, sections: [{ lines: ['F#m7(b5) Bb:0.5 C#m:0.5 E5:2 Abmaj7:0.25 A:0.25 B:0.5'] }] });
      const song = parseSong(cifraSpec(c));
      expect(buildStrokes(song, patternFor(song)).length).toBeGreaterThan(0);
      const piano = cifraPianoSong(c);
      expect(piano.measures.length, time).toBe(song.bars.length);
    }
  });
  it('acordes no meio da linha sem duração inteira não se perdem no layout', () => {
    expect(layout(parseLine('G:0.5 D Em:0.5'), 4)).toEqual([
      [
        { beat: 0, sym: 'G' },
        { beat: 2, sym: 'D' },
      ],
      [{ beat: 2, sym: 'Em' }],
    ]);
  });
  it('capotraste: tira as pestanas e diz a casa para tocar com a gravação', () => {
    const c = make({ key: 'Bb', sections: [{ lines: ['Bb F Gm Eb'] }] });
    c.shift = easiestShift(c.sections);
    expect(c.shift).toBe(3);
    const spec = cifraSpec(c);
    expect(parseSong(spec).chords).toEqual(['G', 'D', 'Em', 'C']);
    expect(spec.key).toBe('G');
    expect(capoText(c)).toContain('3ª casa');
    expect(easiestShift([{ lines: ['G D Em C'] }])).toBe(0);
  });
  it('teclado: três notas na mão esquerda, no tom em que a música soa', () => {
    expect(leftHandChord('C')).toEqual(['C3', 'E3', 'G3']);
    expect(leftHandChord('F#m')).toEqual(['F#3', 'A3', 'C#4']);
    expect(leftHandChord('Bb')).toEqual(['Bb2', 'D3', 'F3']);
    expect(leftHandChord('Am')).toEqual(['A2', 'C3', 'E3']);
    expect(leftHandChord('G7')).toEqual(['G3', 'B3', 'F4']);
    const s = cifraPianoSong(make({ capo: 2, sections: [{ lines: ['G C'] }] }));
    expect(s.notes.filter((n) => n.keys.length).map((n) => n.keys.map((k) => k.midi % 12))).toEqual([
      [9, 1, 4],
      [2, 6, 9],
    ]);
    expect(s.staffHands).toEqual(['L']);
  });
  it('acha a armadura pelos acordes', () => {
    expect(keySigOf(undefined, ['G', 'D', 'Em', 'C'])).toBe(1);
    expect(keySigOf(undefined, ['Am', 'F', 'C', 'G'])).toBe(0);
    expect(keySigOf('Bb', [])).toBe(-2);
  });
  it('troca mais difícil e lista de simplificações', () => {
    expect(hardestChange(['G', 'D', 'Bm', 'G', 'D', 'Bm'])).toEqual(['Bm', 'D']);
    expect(hardestChange(['G'])).toBeNull();
    expect(simplified(make().sections)).toEqual([['D/F#', 'D']]);
  });
});

describe('guardar e sincronizar', () => {
  it('sem lista dentro de lista (o Firestore recusa)', () => {
    const nested = (v: unknown, inArray = false): boolean =>
      Array.isArray(v) ? inArray || v.some((x) => nested(x, true)) : !!v && typeof v === 'object' ? Object.values(v).some((x) => nested(x)) : false;
    expect(nested(make())).toBe(false);
  });
  it('entre dois aparelhos vale a edição mais recente, inclusive apagar', () => {
    const at = (updatedAt: number, over: Partial<Cifra> = {}) => ({ ...emptyProgress, cifras: { 'cifra-1': make({ updatedAt, ...over }) } });
    expect(mergeProgress(at(1), at(2, { title: 'Nova' })).cifras!['cifra-1'].title).toBe('Nova');
    expect(mergeProgress(at(3, { deleted: true }), at(2)).cifras!['cifra-1'].deleted).toBe(true);
    expect(Object.keys(mergeProgress(emptyProgress, at(1)).cifras!)).toEqual(['cifra-1']);
  });
});
