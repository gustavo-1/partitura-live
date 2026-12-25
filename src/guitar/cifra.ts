/**
 * Cifra colada pela pessoa (de um site, de um arquivo ChordPro ou digitada).
 *
 * O app guarda só a estrutura: acordes, partes, duração, tom e capotraste. A letra é lida para
 * separar o que é acorde e depois descartada — sequência de acordes não tem proteção de direito
 * autoral, letra e melodia têm. A cifra fica no progresso da pessoa (privado).
 *
 * Cada linha é guardada como texto ("G D/F# Em:2 C:0.5"; o número é a duração em compassos)
 * porque o Firestore não aceita lista dentro de lista.
 */
import { buildSong } from '../music/notation';
import type { Song } from '../music/types';
import { chordDifficulty, chordShape, isMinor, parseChord, transposeChord } from './chords';
import { timeOf, type GuitarSongSpec } from './song';
import { getPattern, patternBeats, PATTERNS } from './strum';

export type CifraTime = GuitarSongSpec['time'];

export interface Cifra {
  id: string;
  title: string;
  artist?: string;
  /** tom em que a música soa (com capotraste, é diferente do tom das formas) */
  key?: string;
  /** capotraste pedido pela cifra colada */
  capo: number;
  /** casas a mais de capotraste para usar formas mais fáceis (os acordes descem esses semitons) */
  shift: number;
  time: CifraTime;
  tempo: number;
  pattern: string;
  sections: { name?: string; lines: string[] }[];
  createdAt: number;
  updatedAt: number;
  /** apagada: o registro fica para a exclusão chegar aos outros aparelhos */
  deleted?: boolean;
}

export interface CifraChord {
  /** o acorde como foi escrito */
  sym: string;
  /** duração em compassos */
  bars: number;
}

export const CIFRA_PREFIX = 'cifra-';
export const isCifraId = (id: string) => id.startsWith(CIFRA_PREFIX);

// ---- acordes ----

const NATURAL: Record<string, string> = { 'E#': 'F', 'B#': 'C', Cb: 'B', Fb: 'E' };
/** o que pode vir depois da nota: qualidade, extensões e alterações, inclusive no jeito brasileiro (7M, 7+, 5-, 4/7) */
const REST = /^(?:maj|min|dim|aug|sus|add|m|M|°|º|ø|Δ|\+|-|#|b|\d{1,2}|\(|\)|\/(?=[\d#b+-])|,(?=\d))*$/;
const NOTE = /^([A-G])(##|bb|#|b)?/;

/** Lê um acorde escrito de qualquer jeito comum; devolve null se não for acorde. */
export function readChord(raw: string): string | null {
  const t = raw.replace(/♯/g, '#').replace(/♭/g, 'b').trim();
  const m = NOTE.exec(t);
  if (!m || m[2]?.length === 2) return null;
  let rest = t.slice(m[0].length);
  let bass = '';
  const b = /\/([A-G][#b]?)$/.exec(rest);
  if (b) {
    bass = '/' + (NATURAL[b[1]] ?? b[1]);
    rest = rest.slice(0, b.index);
  }
  if (!REST.test(rest) || (rest.match(/\(/g)?.length ?? 0) !== (rest.match(/\)/g)?.length ?? 0)) return null;
  const root = m[1] + (m[2] ?? '');
  return (NATURAL[root] ?? root) + rest + bass;
}

/**
 * O acorde como o app toca e confere: sem o baixo invertido nem as extensões, que mudam a cor
 * mas não a função (D/F# → D, Bm7/11 → Bm7). Sempre devolve um acorde com forma no violão.
 */
export function playable(sym: string): string {
  const c = readChord(sym);
  if (!c) return sym;
  if (chordShape(c)) return c;
  const root = NOTE.exec(c)![0];
  const s = c.slice(root.length).replace(/\/[A-G][#b]?$/, '');
  const minor = /^(m(?!aj)|min|-)/.test(s);
  const nums = s.replace(/[()]/g, '');
  const maj7 = /7M|M7|maj7|7\+|Δ/.test(nums);
  let q: string;
  if (/^(dim|°|º|ø)/.test(s) || (minor && /b5|5-|-5/.test(nums))) q = 'dim';
  else if (minor) q = /7/.test(nums) && !maj7 ? 'm7' : 'm';
  else if (/sus2/.test(s) || s === '2') q = 'sus2';
  else if (/sus/.test(s) || /(^|\D)4(\D|$)/.test(nums)) q = 'sus4';
  else if (maj7) q = 'maj7';
  else if (/7/.test(nums) || /^(9|11|13)\D/.test(nums)) q = '7';
  else if (/^(add9|9)$/.test(nums) && chordShape(root + 'add9')) q = 'add9';
  else q = '';
  return root + q;
}

// ---- leitura do texto ----

export interface ParsedCifra {
  title?: string;
  artist?: string;
  key?: string;
  capo: number;
  tempo?: number;
  time?: CifraTime;
  sections: { name?: string; lines: string[] }[];
}

const SECTION_WORD =
  /^((?:primeira|segunda|terceira|quarta|última|[1-4][ªa]?)\s+parte|parte\s*[\dA-D]*|intro(?:du[çc][ãa]o)?|verso|estrofe|pr[ée][- ]?refr[ãa]o|refr[ãa]o|ponte|solo|interl[úu]dio|final|outro|dedilhado|riff|verse|pre[- ]?chorus|chorus|bridge|interlude|ending)\b[\s\d]*/i;
const TAB_LINE = /^\s*[EADGBeadgb]?\s*[|:]?[-\d|hpbrxt/\\~()\s.*]*-{2,}[-\d|hpbrxt/\\~()\s.*]*$/;
const NOISE = /^(?:[|:%.,;*•–—-]+|\|+:?|:?\|+|n\.?c\.?|\(?\s*x\s*\d+\s*\)?|\(?\s*\d+\s*x\s*\)?|\(|\))$/i;
const REPEAT = /\(?\s*(?:x\s*(\d)|(\d)\s*x)\s*\)?\s*$/i;
/** limite de segurança: uma cifra real tem bem menos que isto */
const MAX_CHORDS = 600;

function tokenChord(tok: string): string | null {
  const bare = tok.replace(/[,;.]+$/, '');
  return readChord(bare) ?? readChord(bare.replace(/^\(+/, '').replace(/\)+$/, ''));
}

/** Os acordes de uma linha só de acordes; null se a linha tiver outra coisa (letra, texto). */
function chordLine(src: string): CifraChord[] | null {
  let line = src;
  let times = 1;
  const rep = REPEAT.exec(line);
  if (rep) {
    times = Math.min(8, Math.max(1, Number(rep[1] ?? rep[2])));
    line = line.slice(0, rep.index);
  }
  const barred = line.split('|').filter((x) => x.trim()).length > 1;
  const out: CifraChord[] = [];
  for (const part of barred ? line.split('|') : [line]) {
    if (!part.trim()) continue;
    if (barred && /^\s*[%.]\s*$/.test(part)) {
      if (out.length) out[out.length - 1].bars += 1;
      continue;
    }
    const here: string[] = [];
    for (const tok of part.trim().split(/\s+/)) {
      const c = tokenChord(tok);
      if (c) here.push(c);
      else if (!NOISE.test(tok)) {
        // "G-D-Em" ou "G,D,Em" sem espaços
        const pieces = tok
          .split(/[-–—,>]+/)
          .filter(Boolean)
          .map(tokenChord);
        if (pieces.length < 2 || pieces.some((x) => !x)) return null;
        here.push(...(pieces as string[]));
      }
    }
    // entre barras, os acordes dividem o compasso
    const n = here.length;
    here.forEach((sym, i) => out.push({ sym, bars: !barred || n === 1 ? 1 : n === 2 ? 0.5 : n === 3 && i === 0 ? 0.5 : 0.25 }));
  }
  if (!out.length) return null;
  return Array.from({ length: times }, () => out.map((x) => ({ ...x }))).flat();
}

const fmt = (list: CifraChord[]) => list.map((c) => (c.bars === 1 ? c.sym : `${c.sym}:${c.bars}`)).join(' ');
export const formatLine = fmt;

export function parseLine(line: string): CifraChord[] {
  return line
    .split(/\s+/)
    .filter(Boolean)
    .map((tok) => {
      const [sym, d] = tok.split(':');
      const bars = Number(d);
      return { sym, bars: d && bars > 0 ? bars : 1 };
    });
}

const sameName = (a?: string, b?: string) => !!a && !!b && a.trim().toLowerCase() === b.trim().toLowerCase();

/** Lê o texto colado: acordes em cima da letra, ChordPro ("[G]letra") ou só os acordes. */
export function parseCifra(text: string): ParsedCifra {
  const out: ParsedCifra = { capo: 0, sections: [] };
  let cur: { name?: string; lines: string[] } | null = null;
  let total = 0;
  const section = (name?: string) => {
    cur = { name: name?.trim().slice(0, 40) || undefined, lines: [] };
    out.sections.push(cur);
  };
  const push = (list: CifraChord[]) => {
    const room = list.slice(0, Math.max(0, MAX_CHORDS - total));
    if (!room.length) return;
    if (!cur) section();
    cur!.lines.push(fmt(room));
    total += room.length;
  };

  for (const rawLine of text
    .replace(/\r\n?/g, '\n')
    .replace(/[\u00a0\t]/g, ' ')
    .replace(/[\u200b\ufeff]/g, '')
    .split('\n')) {
    let line = rawLine.trim();
    if (!line) continue;
    // ChordPro: {title: …}
    const dir = /^\{\s*([a-z_]+)\s*(?::\s*(.*?))?\s*\}$/i.exec(line);
    if (dir) {
      const [k, v] = [dir[1].toLowerCase(), dir[2] ?? ''];
      if (k === 'title' || k === 't') out.title = v;
      else if (k === 'artist' || k === 'subtitle' || k === 'st') out.artist = v;
      else if (k === 'key') out.key = readChord(v) ?? undefined;
      else if (k === 'capo') out.capo = Math.min(11, parseInt(v, 10) || 0);
      else if (k === 'tempo') out.tempo = parseInt(v, 10) || undefined;
      else if (k === 'time' && /^(4\/4|3\/4|2\/4|6\/8)$/.test(v)) out.time = v as CifraTime;
      else if (/^(soc|start_of_chorus)$/.test(k)) section(v || 'Refrão');
      else if (/^(sov|start_of_verse|sob|start_of_bridge)$/.test(k)) section(v || (k.includes('b') ? 'Ponte' : 'Verso'));
      continue;
    }
    const capo = /\bcapo(?:traste|tasto)?\b\D{0,20}(\d{1,2})/i.exec(line);
    if (capo) {
      out.capo = Math.min(11, Number(capo[1]));
      continue;
    }
    const tom = /^(?:tom|key)\s*:?\s+([A-G][#b]?m?)(?![a-zà-ú])/i.exec(line.replace(/:/, ': '));
    if (tom && !out.key) {
      out.key = readChord(tom[1][0].toUpperCase() + tom[1].slice(1)) ?? undefined;
      continue;
    }
    const bpm = /(\d{2,3})\s*bpm\b/i.exec(line);
    if (bpm) {
      out.tempo = Number(bpm[1]);
      continue;
    }
    if (TAB_LINE.test(line) || /^[EADGBe]\s*\|\s*[-\d]/.test(line)) continue;

    // "[Refrão]", "[Intro] G D": colchetes que não são acorde abrem uma parte
    const br = /^\[([^\]]+)\]\s*/.exec(line);
    if (br && !readChord(br[1])) {
      section(br[1]);
      line = line.slice(br[0].length).trim();
      if (!line) continue;
    } else if (!br) {
      const w = SECTION_WORD.exec(line);
      const after = w ? line.slice(w[0].length) : '';
      if (w && (/^\s*:/.test(after) || !after.trim() || chordLine(after))) {
        section(w[0]);
        line = after.replace(/^\s*:\s*/, '').trim();
        if (!line) continue;
      }
    }
    // acordes entre colchetes no meio da letra
    const inline = [...line.matchAll(/\[([^\]]+)\]/g)].map((x) => readChord(x[1])).filter((x): x is string => !!x);
    if (inline.length) {
      push(inline.map((sym) => ({ sym, bars: 1 })));
      continue;
    }
    const chords = chordLine(line);
    if (chords) push(chords);
  }

  // "[Refrão]" repetido só com a letra: usa os acordes da primeira vez
  out.sections.forEach((s, i) => {
    if (s.lines.length) return;
    const same = out.sections.slice(0, i).find((x) => x.lines.length && sameName(x.name, s.name));
    if (same) s.lines = [...same.lines];
  });
  out.sections = out.sections.filter((s) => s.lines.length);
  return out;
}

// ---- tom, capotraste e formas fáceis ----

const EASY_NAMES = ['C', 'C#', 'D', 'Eb', 'E', 'F', 'F#', 'G', 'Ab', 'A', 'Bb', 'B'];

function shifted(sym: string, shift: number): string {
  if (!shift) return sym;
  const c = parseChord(sym);
  if (!c) return sym;
  return EASY_NAMES[(((c.root - shift) % 12) + 12) % 12] + c.suffix;
}

export function allChords(sections: Cifra['sections']): CifraChord[] {
  return sections.flatMap((s) => s.lines.flatMap(parseLine));
}

/** O acorde que a pessoa toca, já simplificado e com o capotraste escolhido. */
export const playedChord = (sym: string, shift: number) => playable(shifted(playable(sym), shift));

/** Casa do capotraste que mais tira pestanas (0 = como está já é o mais fácil). */
export function easiestShift(sections: Cifra['sections'], capo = 0): number {
  const list = allChords(sections).map((c) => c.sym);
  if (!list.length) return 0;
  const cost = (shift: number) => list.reduce((a, c) => a + chordDifficulty(playedChord(c, shift)), 0) / list.length;
  const base = cost(0);
  let best = 0;
  let bestCost = base;
  for (let k = 1; k <= 7 && capo + k <= 9; k++) {
    const c = cost(k);
    if (c < bestCost - 0.05) {
      best = k;
      bestCost = c;
    }
  }
  return base - bestCost >= 0.15 ? best : 0;
}

/** Troca simples: quais acordes o app toca diferente do que está escrito. */
export function simplified(sections: Cifra['sections']): [string, string][] {
  const out = new Map<string, string>();
  for (const { sym } of allChords(sections)) if (playable(sym) !== sym) out.set(sym, playable(sym));
  return [...out];
}

/** A troca que mais pesa na música: aparece muito e usa formas difíceis. */
export function hardestChange(chords: string[]): [string, string] | null {
  const n = new Map<string, number>();
  for (let i = 1; i < chords.length; i++) {
    if (chords[i] === chords[i - 1]) continue;
    const k = [chords[i - 1], chords[i]].sort().join(' ');
    n.set(k, (n.get(k) ?? 0) + 1 + chordDifficulty(chords[i - 1]) + chordDifficulty(chords[i]));
  }
  const top = [...n].sort((a, b) => b[1] - a[1])[0];
  return top ? (top[0].split(' ') as [string, string]) : null;
}

/** Batidas que cabem no compasso. */
export function patternsFor(time: CifraTime) {
  const { beats, perBeat } = timeOf(time);
  return PATTERNS.filter((p) => patternBeats(p) === beats && p.perBeat === perBeat);
}

// ---- compassos ----

/** Distribui os acordes em compassos: cada um entra num tempo inteiro; a linha termina no fim de um compasso. */
export function layout(line: CifraChord[], beats: number): { beat: number; sym: string }[][] {
  const bars: { beat: number; sym: string }[][] = [];
  let pos = 0; // em compassos
  for (const c of line) {
    let bar = Math.floor(pos + 1e-9);
    let beat = Math.round((pos - bar) * beats);
    if (beat >= beats) {
      bar++;
      beat = 0;
    }
    while (bars.length <= bar) bars.push([]);
    const prev = bars[bar][bars[bar].length - 1];
    if (prev && beat <= prev.beat) beat = prev.beat + 1;
    if (beat < beats) bars[bar].push({ beat, sym: c.sym });
    pos += c.bars;
  }
  while (bars.length < Math.ceil(pos - 1e-9)) bars.push([]);
  return bars;
}

function levelOf(chords: string[]): number {
  const worst = Math.max(...chords.map(chordDifficulty));
  return worst === 2 ? 3 : worst === 1 || chords.length > 4 ? 2 : 1;
}

/** Texto curto sobre o capotraste, para tocar junto com a gravação. */
export function capoText(c: Pick<Cifra, 'capo' | 'shift'>): string {
  const n = c.capo + c.shift;
  return n ? `Para tocar junto com a gravação original, ponha o capotraste na ${n}ª casa.` : '';
}

/** Música de violão a partir da cifra guardada. */
export function cifraSpec(c: Cifra): GuitarSongSpec {
  const { beats } = timeOf(c.time);
  const played = [...new Set(allChords(c.sections).map((x) => playedChord(x.sym, c.shift)))];
  const options = patternsFor(c.time);
  const pattern = options.some((p) => p.id === c.pattern) ? getPattern(c.pattern)! : options[0];
  return {
    id: c.id,
    title: c.title,
    composer: c.artist || 'Cifra que você colou',
    description: `Só na sua conta. ${capoText(c)}`.trim(),
    level: levelOf(played),
    tempo: c.tempo,
    time: c.time,
    key: c.key ? shifted(c.key, c.capo + c.shift) : undefined,
    capo: c.capo + c.shift || undefined,
    pattern: pattern.id,
    patterns: options.map((p) => p.id),
    collection: 'minhas',
    sections: c.sections.map((s) => ({
      name: s.name,
      lines: s.lines.map((l) =>
        layout(parseLine(l), beats)
          .map((bar) => '|' + bar.map((x) => `[${playedChord(x.sym, c.shift)}${x.beat ? '@' + (x.beat + 1) : ''}] `).join(''))
          .join(''),
      ),
    })),
  };
}

// ---- teclado ----

const LETTERS = ['C', 'D', 'E', 'F', 'G', 'A', 'B'];
const LETTER_PC = [0, 2, 4, 5, 7, 9, 11];

/** Três notas do acorde na posição fundamental, para a mão esquerda (com sétima, sai a quinta). */
export function leftHandChord(sym: string): string[] {
  const c = parseChord(playable(sym));
  if (!c) return [];
  const s = c.suffix;
  // [grau da escala (0 = fundamental), semitons]
  const second: [number, number] = s === 'sus4' ? [3, 5] : s === 'sus2' ? [1, 2] : [2, isMinor(c) || s === 'dim' ? 3 : 4];
  const third: [number, number] = s === 'maj7' ? [6, 11] : s === '7' || s === 'm7' ? [6, 10] : [4, s === 'dim' ? 6 : 7];
  const tones: [number, number][] =
    s === '5'
      ? [
          [0, 0],
          [4, 7],
        ]
      : [[0, 0], second, third];
  const rootMidi = c.root >= 9 ? 36 + c.root : 48 + c.root; // de Lá 2 a Sol♯ 3
  const letter = LETTERS.indexOf(c.rootName[0]);
  const rootAlter = c.rootName[1] === '#' ? 1 : c.rootName[1] === 'b' ? -1 : 0;
  const octave = Math.floor((rootMidi - rootAlter) / 12) - 1;
  return tones.map(([deg, semis]) => {
    const li = letter + deg;
    const oct = octave + Math.floor(li / 7);
    const natural = (oct + 1) * 12 + LETTER_PC[li % 7];
    const alter = rootMidi + semis - natural;
    return LETTERS[li % 7] + (alter > 0 ? '#'.repeat(alter) : 'b'.repeat(-alter)) + oct;
  });
}

const FIFTHS: Record<string, number> = { C: 0, G: 1, D: 2, A: 3, E: 4, B: 5, 'F#': 6, 'C#': 7, F: -1, Bb: -2, Eb: -3, Ab: -4, Db: -5, Gb: -6 };
const RELATIVE: Record<string, string> = {
  A: 'C',
  E: 'G',
  B: 'D',
  'F#': 'A',
  'C#': 'E',
  'G#': 'B',
  'D#': 'F#',
  'A#': 'C#',
  D: 'F',
  G: 'Bb',
  C: 'Eb',
  F: 'Ab',
  Bb: 'Db',
  Eb: 'Gb',
};

function fifthsOf(chord: string): number | null {
  const c = parseChord(chord);
  if (!c) return null;
  return FIFTHS[isMinor(c) ? (RELATIVE[c.rootName] ?? '') : c.rootName] ?? null;
}

/** Armadura: a do tom escrito ou a que combina com mais acordes. */
export function keySigOf(key: string | undefined, chords: string[]): number {
  const known = key ? fifthsOf(key) : null;
  if (known !== null) return known;
  let best = 0;
  let bestScore = -1;
  for (const [name, f] of Object.entries(FIFTHS)) {
    if (Math.abs(f) > 5) continue;
    const root = parseChord(name)!.root;
    let score = -Math.abs(f) * 0.01;
    chords.forEach((sym, i) => {
      const c = parseChord(sym);
      if (!c) return;
      const deg = (c.root - root + 12) % 12;
      if (isMinor(c) ? [2, 4, 9].includes(deg) : [0, 5, 7].includes(deg)) score += 1;
      if ((i === 0 || i === chords.length - 1) && (isMinor(c) ? deg === 9 : deg === 0)) score += 0.6;
    });
    if (score > bestScore) {
      bestScore = score;
      best = f;
    }
  }
  return best;
}

/** Figuras (w h q, ponto) que somam n unidades de tempo. */
function figures(units: number, compound: boolean): string[] {
  if (compound) return Array.from({ length: units }, () => 'q.');
  const table: Record<number, string[]> = { 1: ['q'], 2: ['h'], 3: ['h.'], 4: ['w'] };
  return table[units];
}

/**
 * Partitura para o teclado: os acordes na mão esquerda, no tom original (o capotraste do violão
 * vira nota de verdade). A melodia fica por conta de quem toca, de ouvido.
 */
export function cifraPianoSong(c: Cifra): Song {
  const { beats, perBeat } = timeOf(c.time);
  const sounding = (sym: string) => (c.capo ? transposeChord(playable(sym), c.capo, true) : playable(sym));
  const measures: string[] = [];
  const names: string[] = [];
  let last = '';
  for (const s of c.sections)
    for (const l of s.lines)
      for (const bar of layout(parseLine(l), beats)) {
        const evs = bar.length && bar[0].beat === 0 ? bar : [{ beat: 0, sym: last }, ...bar];
        measures.push(
          evs
            .map((e, i) => {
              last = e.sym;
              names.push(sounding(e.sym));
              const notes = leftHandChord(sounding(e.sym)).join(' ');
              return figures((evs[i + 1]?.beat ?? beats) - e.beat, perBeat === 3)
                .map((f) => `(${notes})${f}`)
                .join(' ');
            })
            .join(' '),
        );
      }
  const distinct = [...new Set(names)];
  return buildSong({
    id: c.id,
    title: c.title,
    composer: c.artist || 'Cifra que você colou',
    description: `Acordes na mão esquerda: ${distinct.join(', ')}. Com eles firmes, tire a melodia de ouvido com a mão direita ou cante junto.`,
    level: distinct.length > 5 ? 3 : 2,
    tags: ['cifra', `${distinct.length} acordes`],
    tempo: perBeat === 3 ? c.tempo * 1.5 : c.tempo,
    time: c.time,
    key: keySigOf(c.key, names),
    lh: measures.join(' | '),
    source: 'generated',
  });
}
