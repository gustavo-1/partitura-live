/**
 * Violão: afinação, cordas e formas de acordes.
 *
 * Cordas são indexadas da 6ª (Mi grave, índice 0) à 1ª (Mi agudo, índice 5) — a mesma ordem
 * de leitura de um diagrama de acorde (da esquerda para a direita).
 */

/** Afinação padrão (MIDI), da 6ª à 1ª corda: Mi2 Lá2 Ré3 Sol3 Si3 Mi4. */
export const STANDARD_TUNING = [40, 45, 50, 55, 59, 64] as const;

export const STRING_NAMES = ['Mi', 'Lá', 'Ré', 'Sol', 'Si', 'Mi'] as const;
export const STRING_LETTERS = ['E', 'A', 'D', 'G', 'B', 'e'] as const;
/** número da corda (6ª … 1ª) a partir do índice */
export const stringNumber = (idx: number) => 6 - idx;

export interface ChordShape {
  /** casa por corda, da 6ª à 1ª; null = não tocar (x), 0 = corda solta */
  frets: (number | null)[];
  /** dedo da mão esquerda em cada corda (1 indicador, 2 médio, 3 anelar, 4 mínimo) */
  fingers: (number | null)[];
  /** pestana: um dedo prende várias cordas na mesma casa */
  barre?: { fret: number; from: number; to: number; finger: number };
  /** corda do baixo (onde o polegar toca o "P") */
  bass: number;
  /** baixo alternado (polegar no 2º baixo) */
  alt?: number;
  /** versão (ex.: "fácil", "pestana") */
  label?: string;
}

const S = (frets: string, fingers: string, bass: number, alt?: number, extra: Partial<ChordShape> = {}): ChordShape => ({
  frets: [...frets].map((c) => (c === 'x' ? null : parseInt(c, 16))),
  fingers: [...fingers].map((c) => (c === '-' ? null : Number(c))),
  bass,
  alt,
  ...extra,
});

/**
 * Formas usadas no app. A primeira de cada lista é a padrão. Formas abertas (1ª posição),
 * as mais ensinadas a iniciantes; versões fáceis antes das com pestana.
 */
export const CHORDS: Record<string, ChordShape[]> = {
  C: [S('x32010', '-32-1-', 1, 2)],
  C7: [S('x32310', '-3241-', 1, 2)],
  Cadd9: [S('x32033', '-21-34', 1, 2)],
  D: [S('xx0232', '---132', 2, 1)],
  Dm: [S('xx0231', '---231', 2, 1)],
  D7: [S('xx0212', '---213', 2, 1)],
  Dsus2: [S('xx0230', '---13-', 2, 1)],
  Dsus4: [S('xx0233', '---134', 2, 1)],
  E: [S('022100', '-231--', 0, 1)],
  Em: [S('022000', '-23---', 0, 1)],
  E7: [S('020100', '-2-1--', 0, 1)],
  Em7: [S('020000', '-2----', 0, 1)],
  F: [
    S('xx3211', '--3211', 2, undefined, { barre: { fret: 1, from: 4, to: 5, finger: 1 }, label: 'pestana pequena' }),
    S('133211', '134211', 0, 2, { barre: { fret: 1, from: 0, to: 5, finger: 1 }, label: 'pestana' }),
  ],
  Fmaj7: [S('xx3210', '--321-', 2)],
  G: [S('320003', '21---3', 0, 2), S('320033', '21--34', 0, 2, { label: 'com o Ré em cima' })],
  G7: [S('320001', '32---1', 0, 2)],
  A: [S('x02220', '--123-', 1, 0)],
  Am: [S('x02210', '--231-', 1, 0)],
  A7: [S('x02020', '--2-3-', 1, 0)],
  Am7: [S('x02010', '--2-1-', 1, 0)],
  Asus2: [S('x02200', '--12--', 1, 0)],
  B7: [S('x21202', '-213-4', 1, 2)],
  Bm: [S('x24432', '-13421', 1, undefined, { barre: { fret: 2, from: 1, to: 5, finger: 1 }, label: 'pestana' })],
};

/** Formas abertas que só aparecem em cifras coladas (não entram no dicionário nem na trilha). */
const EXTRA: Record<string, ChordShape[]> = {
  Cmaj7: [S('x32000', '-32---', 1, 2)],
  Dmaj7: [S('xx0222', '---123', 2, 1)],
  Gmaj7: [S('320002', '32---1', 0, 2)],
  Dm7: [S('xx0211', '---211', 2, 1, { barre: { fret: 1, from: 4, to: 5, finger: 1 } })],
  Gsus4: [S('3x0013', '3---14', 0, 2)],
  Csus4: [S('x33011', '-34-11', 1, 2, { barre: { fret: 1, from: 4, to: 5, finger: 1 } })],
  D5: [S('xx023x', '---13-', 2)],
};

/** Formas móveis (casa 0 = pestana solta): deslizam pelo braço e servem para qualquer tom. */
const MOVABLE: Record<string, { root6?: [string, string]; root5?: [string, string] }> = {
  '': { root6: ['022100', '134211'], root5: ['x02220', '-12341'] },
  m: { root6: ['022000', '134111'], root5: ['x02210', '-13421'] },
  '7': { root6: ['020100', '131211'], root5: ['x02020', '-13141'] },
  m7: { root6: ['020000', '131111'], root5: ['x02010', '-13121'] },
  maj7: { root6: ['021100', '142311'], root5: ['x02120', '-13241'] },
  sus4: { root6: ['022200', '123411'], root5: ['x02230', '-12341'] },
  sus2: { root6: ['024xxx', '134---'], root5: ['x02200', '-13411'] },
  dim: { root6: ['0120xx', '1231--'], root5: ['x0121x', '-1243-'] },
  '5': { root6: ['022xxx', '134---'], root5: ['x022xx', '-134--'] },
};

const made = new Map<string, ChordShape[]>();

/** Monta a forma de um acorde fora do dicionário, com a pestana mais perto do começo do braço. */
function movableShape(name: string): ChordShape[] | undefined {
  const c = parseChord(name);
  const m = c && c.bass === undefined ? MOVABLE[c.suffix] : undefined;
  if (!c || !m) return undefined;
  const at6 = m.root6 ? (c.root - 4 + 12) % 12 : 99;
  const at5 = m.root5 ? (c.root - 9 + 12) % 12 : 99;
  const six = at6 <= at5;
  const at = six ? at6 : at5;
  const [frets, fingers] = (six ? m.root6 : m.root5)!;
  const base = S(frets, fingers, six ? 0 : 1);
  if (at === 0) {
    // na 1ª posição não há pestana: cada dedo "desce" um número
    return [{ ...base, fingers: base.fingers.map((f) => (f && f > 1 ? f - 1 : null)) }];
  }
  const first = base.frets.map((f, i) => (f === 0 ? i : -1)).filter((i) => i >= 0);
  const barre = first.length > 1 ? { fret: at, from: first[0], to: first[first.length - 1], finger: 1 } : undefined;
  return [{ ...base, frets: base.frets.map((f) => (f === null ? null : f + at)), barre, label: barre ? 'pestana' : undefined }];
}

/** Todas as formas de um acorde: dicionário, formas abertas extras ou uma forma móvel. */
export function chordShapes(name: string): ChordShape[] | undefined {
  if (Object.hasOwn(CHORDS, name)) return CHORDS[name];
  if (Object.hasOwn(EXTRA, name)) return EXTRA[name];
  if (!made.has(name)) {
    const s = movableShape(name);
    if (!s) return undefined;
    made.set(name, s);
  }
  return made.get(name);
}

export function chordShape(name: string, variant = 0): ChordShape | undefined {
  const list = chordShapes(name);
  return list?.[Math.min(variant, list.length - 1)];
}

/** Dificuldade da forma para quem começa: 0 aberta, 1 pestana pequena, 2 pestana. */
export function chordDifficulty(name: string): number {
  const b = chordShape(name)?.barre;
  return !b ? 0 : b.to - b.from <= 1 ? 1 : 2;
}

/** Notas (MIDI) que soam em cada corda; null nas cordas que não são tocadas. */
export function shapeNotes(shape: ChordShape, tuning: readonly number[] = STANDARD_TUNING): (number | null)[] {
  return shape.frets.map((f, i) => (f === null ? null : tuning[i] + f));
}

/** Casa mais alta usada (para o diagrama mostrar a região certa do braço). */
export function shapeSpan(shape: ChordShape): { first: number; last: number } {
  const used = shape.frets.filter((f): f is number => f !== null && f > 0);
  if (!used.length) return { first: 1, last: 1 };
  return { first: Math.min(...used), last: Math.max(...used) };
}

// ---- nomes de acordes (cifra) ----

const LETTER_PC: Record<string, number> = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
const SHARP_NAMES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
const FLAT_NAMES = ['C', 'Db', 'D', 'Eb', 'E', 'F', 'Gb', 'G', 'Ab', 'A', 'Bb', 'B'];

export interface ChordName {
  root: number; // classe de altura 0..11
  rootName: string;
  /** o resto do nome: "m", "7", "m7", "maj7", "sus4", "°"… */
  suffix: string;
  bass?: number;
  bassName?: string;
}

const SUFFIX = /^(?:m(?!aj)|min|maj|M|dim|°|º|aug|\+|ø|-)?(?:7M|M7|maj7|\d{1,2})?(?:sus[24]?|add\d{1,2}|[#b]\d{1,2}|\((?:[#b+-]?\d{1,2}[,/]?)+\))*$/;

/** Reconhece um acorde escrito como na cifra: C, Am, G7, F#m7(b5), D/F#, Bb7M… */
export function parseChord(sym: string): ChordName | null {
  const m = /^([A-G])([#b]?)([^/\s]*)(?:\/([A-G])([#b]?))?$/.exec(sym.trim());
  if (!m) return null;
  const suffix = m[3];
  // o sufixo segue a gramática dos acordes (evita confundir palavras como "Ama" com acordes)
  if (!SUFFIX.test(suffix)) return null;
  const root = (LETTER_PC[m[1]] + (m[2] === '#' ? 1 : m[2] === 'b' ? 11 : 0)) % 12;
  const out: ChordName = { root, rootName: m[1] + m[2], suffix };
  if (m[4]) {
    out.bass = (LETTER_PC[m[4]] + (m[5] === '#' ? 1 : m[5] === 'b' ? 11 : 0)) % 12;
    out.bassName = m[4] + m[5];
  }
  return out;
}

/** É um acorde menor? (m, m7, m6…, mas não "maj") */
export function isMinor(c: ChordName): boolean {
  return /^(m(?!aj)|min|-)/.test(c.suffix);
}

/** Transpõe um acorde em semitons, preferindo sustenidos ou bemóis. */
export function transposeChord(sym: string, semis: number, preferFlats = false): string {
  const c = parseChord(sym);
  if (!c) return sym;
  const names = preferFlats ? FLAT_NAMES : SHARP_NAMES;
  const r = names[(((c.root + semis) % 12) + 12) % 12];
  const b = c.bass !== undefined ? '/' + names[(((c.bass + semis) % 12) + 12) % 12] : '';
  return r + c.suffix + b;
}

/** Notas (classes de altura) de um acorde, para conferir pelo microfone e para o ouvido. */
export function chordPitchClasses(sym: string): number[] {
  const c = parseChord(sym);
  if (!c) return [];
  const s = c.suffix.replace(/^maj/, 'M').replace(/^7M/, 'M7');
  let iv: number[];
  if (/^m7b5|^ø/.test(s)) iv = [0, 3, 6, 10];
  else if (/^(dim|°|º)/.test(s)) iv = [0, 3, 6];
  else if (/^(aug|\+)/.test(s)) iv = [0, 4, 8];
  else if (/^5$/.test(s)) iv = [0, 7];
  else if (/^sus2/.test(s)) iv = [0, 2, 7];
  else if (/^sus/.test(s)) iv = [0, 5, 7];
  else if (/^m(?!aj)/.test(s) || /^min/.test(s) || /^-/.test(s)) iv = [0, 3, 7];
  else iv = [0, 4, 7];
  if (/M7|maj7/.test(c.suffix)) iv.push(11);
  else if (/7/.test(s)) iv.push(10);
  if (/6/.test(s)) iv.push(9);
  if (/9|add9/.test(s)) iv.push(2);
  const pcs = iv.map((x) => (c.root + x) % 12);
  if (c.bass !== undefined && !pcs.includes(c.bass)) pcs.push(c.bass);
  return pcs;
}

/** Nome por extenso em português (para leitores de tela e explicações). */
export function chordLongName(sym: string): string {
  const c = parseChord(sym);
  if (!c) return sym;
  const PT: Record<string, string> = { C: 'Dó', D: 'Ré', E: 'Mi', F: 'Fá', G: 'Sol', A: 'Lá', B: 'Si' };
  const acc = c.rootName[1] === '#' ? ' sustenido' : c.rootName[1] === 'b' ? ' bemol' : '';
  let q = isMinor(c) ? ' menor' : ' maior';
  const s = c.suffix;
  if (/^7$/.test(s)) q = ' com sétima';
  else if (/^m7$/.test(s)) q = ' menor com sétima';
  else if (/maj7|7M/.test(s)) q = ' com sétima maior';
  else if (/^sus4/.test(s)) q = ' com quarta suspensa';
  else if (/^sus2/.test(s)) q = ' com segunda suspensa';
  else if (/add9/.test(s)) q = ' com nona';
  else if (/^(dim|°|º)/.test(s)) q = ' diminuto';
  else if (/^5$/.test(s)) q = ' com quinta (sem a terça)';
  const bass = c.bassName ? ` com baixo em ${PT[c.bassName[0]]}${c.bassName[1] === '#' ? ' sustenido' : c.bassName[1] === 'b' ? ' bemol' : ''}` : '';
  return `${PT[c.rootName[0]]}${acc}${q}${bass}`;
}
