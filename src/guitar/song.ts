/**
 * Músicas de violão no formato de cifra, com compassos.
 *
 * Cada linha é uma sequência de compassos separados por "|"; "[Acorde]" marca onde o acorde
 * muda (em cima da sílaba, como na cifra). O texto antes do primeiro "|" é anacruse.
 *
 *   "A|[G]mazing |[G7]grace, how |[C]sweet the |[G]sound"
 *
 * Um acorde no começo do compasso entra no 1º tempo; no meio do texto, na metade do compasso
 * (ou no tempo indicado: "[D@3]"). Compasso sem acorde continua com o anterior.
 */
import { chordShape, shapeNotes, STANDARD_TUNING, type ChordShape } from './chords';
import { getPattern, type Stroke, type StrumPattern } from './strum';

export interface GuitarSongSpec {
  id: string;
  title: string;
  composer: string;
  description: string;
  level: number;
  tempo: number;
  time: '4/4' | '3/4' | '2/4' | '6/8';
  key?: string;
  capo?: number;
  /** batida padrão e alternativas (ids de PATTERNS) */
  pattern: string;
  patterns?: string[];
  collection: 'brasil' | 'mundo' | 'estudo' | 'minhas';
  lang?: 'pt' | 'en' | 'es';
  tags?: string[];
  sections: { name?: string; lines: string[] }[];
  /** melodia em tablatura: "1/0q 1/1 1/3 | 2/3h …" (corda/casa + duração w h q e, ponto) */
  tab?: string;
}

export interface CifraSeg {
  chord?: string;
  text: string;
}

export interface CifraBar {
  index: number;
  segs: CifraSeg[];
}

export interface CifraLine {
  section?: string;
  pickup?: string;
  bars: CifraBar[];
}

export interface BarInfo {
  index: number;
  /** mudanças de acorde no compasso (tempo a partir de 0) */
  changes: { beat: number; chord: string }[];
  line: number;
}

export interface TabNote {
  string: number; // 1..6
  fret: number;
  midi: number;
  beat: number; // início, em tempos desde o começo
  beats: number;
  bar: number;
  rest?: boolean;
}

export interface GuitarSong {
  spec: GuitarSongSpec;
  id: string;
  title: string;
  beatsPerBar: number;
  /** unidade do tempo no metrônomo: 2 colcheias por tempo (x/4) ou 3 (6/8) */
  perBeat: number;
  lines: CifraLine[];
  bars: BarInfo[];
  /** acordes na ordem em que aparecem */
  chords: string[];
  tab: TabNote[];
}

export function timeOf(t: GuitarSongSpec['time']): { beats: number; perBeat: number } {
  if (t === '6/8') return { beats: 2, perBeat: 3 };
  return { beats: Number(t.split('/')[0]), perBeat: 2 };
}

const MARK = /\[([^\]@]+)(?:@(\d+(?:\.\d+)?))?\]/g;

export function parseSong(spec: GuitarSongSpec): GuitarSong {
  const { beats, perBeat } = timeOf(spec.time);
  const lines: CifraLine[] = [];
  const bars: BarInfo[] = [];
  const chords: string[] = [];
  let lineNo = 0;
  for (const sec of spec.sections) {
    sec.lines.forEach((src, li) => {
      const parts = src.split('|');
      const line: CifraLine = { section: li === 0 ? sec.name : undefined, pickup: parts[0].trim() ? parts[0] : undefined, bars: [] };
      for (const part of parts.slice(1)) {
        const index = bars.length;
        const segs: CifraSeg[] = [];
        const changes: BarInfo['changes'] = [];
        let last = 0;
        MARK.lastIndex = 0;
        let m: RegExpExecArray | null;
        let pending: string | undefined;
        while ((m = MARK.exec(part))) {
          const text = part.slice(last, m.index);
          if (text || pending !== undefined) segs.push({ chord: pending, text });
          pending = m[1];
          const atStart = part.slice(0, m.index).trim() === '';
          const beat = m[2] ? Number(m[2]) - 1 : atStart ? 0 : Math.floor(beats / 2);
          if (!chordShape(m[1])) throw new Error(`${spec.id}: acorde sem forma cadastrada: ${m[1]}`);
          changes.push({ beat, chord: m[1] });
          if (!chords.includes(m[1])) chords.push(m[1]);
          last = m.index + m[0].length;
        }
        segs.push({ chord: pending, text: part.slice(last) });
        line.bars.push({ index, segs: segs.filter((s, i) => s.chord !== undefined || s.text !== '' || i === 0) });
        bars.push({ index, changes, line: lineNo });
      }
      lines.push(line);
      lineNo++;
    });
  }
  if (!bars.length || !bars[0].changes.length || bars[0].changes[0].beat !== 0) throw new Error(`${spec.id}: o primeiro compasso precisa começar com um acorde`);
  return { spec, id: spec.id, title: spec.title, beatsPerBar: beats, perBeat, lines, bars, chords, tab: spec.tab ? parseTab(spec.tab) : [] };
}

/** Acorde que soa num ponto (compasso, tempo dentro do compasso). */
export function chordAt(song: GuitarSong, bar: number, beat: number): string {
  for (let b = Math.min(bar, song.bars.length - 1); b >= 0; b--) {
    const ch = [...song.bars[b].changes].reverse().find((c) => b < bar || c.beat <= beat + 1e-9);
    if (ch) return ch.chord;
  }
  return song.bars[0].changes[0].chord;
}

const DUR: Record<string, number> = { w: 4, h: 2, q: 1, e: 0.5, s: 0.25 };

/** Tablatura com ritmo: "1/0q 1/1 2/3h. | rq 1/0e" (corda/casa, duração, ponto; r = pausa). */
export function parseTab(src: string): TabNote[] {
  const out: TabNote[] = [];
  let beat = 0;
  let bar = 0;
  let dur = 1;
  for (const tok of src.trim().split(/\s+/)) {
    if (tok === '|') {
      bar++;
      continue;
    }
    const m = /^(?:(\d)\/(\d{1,2})|r)([whqes])?(\.)?$/.exec(tok);
    if (!m) throw new Error(`nota de tablatura inválida: "${tok}"`);
    if (m[3]) dur = DUR[m[3]] * (m[4] ? 1.5 : 1);
    else if (m[4]) dur = dur * 1.5;
    if (m[1]) {
      const string = Number(m[1]);
      const fret = Number(m[2]);
      out.push({ string, fret, midi: STANDARD_TUNING[6 - string] + fret, beat, beats: dur, bar });
    } else out.push({ string: 0, fret: 0, midi: 0, beat, beats: dur, bar, rest: true });
    beat += dur;
  }
  return out;
}

// ---- linha do tempo: batida → notas por corda ----

export interface GNote {
  string: number; // índice 0 (6ª) .. 5 (1ª)
  midi: number;
  /** atraso do golpe (ms) — as cordas de uma batida não soam juntas */
  delayMs: number;
  vel: number;
  /** quanto soa (tempos) */
  beats: number;
}

export interface StrokeEvent {
  /** início, em tempos desde o começo da música */
  beat: number;
  bar: number;
  slot: number;
  stroke: Stroke;
  chord: string;
  notes: GNote[];
  /** golpe abafado: som percussivo */
  mute?: boolean;
}

export interface BuildOptions {
  /** variante escolhida por acorde (ex.: F com pestana) */
  variants?: Record<string, number>;
  /** ms entre cordas numa batida */
  strumGapMs?: number;
}

const STRING_FINGER: Record<string, number> = { i: 3, m: 4, a: 5 };

function stringsForStroke(stroke: Stroke, shape: ChordShape): number[] {
  const sounding = shape.frets.map((f, i) => (f === null ? -1 : i)).filter((i) => i >= 0);
  switch (stroke.kind) {
    case 'down':
      return sounding;
    case 'up':
      // para cima: só as agudas (até 4), da 1ª para baixo
      return sounding.filter((i) => i >= 2).slice(-4).reverse();
    case 'bass':
      return [shape.bass];
    case 'alt':
      return [shape.alt ?? shape.bass];
    case 'pluck': {
      const out: number[] = [];
      for (const f of stroke.fingers ?? []) {
        const s = f === 'p' ? shape.bass : STRING_FINGER[f];
        if (shape.frets[s] !== null) out.push(s);
      }
      return out;
    }
    default:
      return [];
  }
}

/** Gera os golpes (e as notas de cada corda) da música inteira com um padrão de batida. */
export function buildStrokes(song: GuitarSong, pattern: StrumPattern, opts: BuildOptions = {}): StrokeEvent[] {
  const gap = opts.strumGapMs ?? 12;
  const slotBeats = 1 / pattern.perBeat;
  const perBar = pattern.slots.length;
  const out: StrokeEvent[] = [];
  song.bars.forEach((_, bi) => {
    for (let s = 0; s < perBar; s++) {
      const stroke = pattern.slots[s];
      const inBar = s * slotBeats;
      const chord = chordAt(song, bi, inBar);
      const shape = chordShape(chord, opts.variants?.[chord] ?? 0)!;
      const strings = stringsForStroke(stroke, shape);
      const notesMidi = shapeNotes(shape);
      const base = stroke.kind === 'up' ? 0.5 : stroke.kind === 'bass' || stroke.kind === 'alt' ? 0.75 : stroke.kind === 'pluck' ? 0.6 : 0.68;
      const vel = Math.min(1, base * (stroke.accent ? 1.3 : 1));
      const spread = stroke.kind === 'down' || stroke.kind === 'up';
      const notes: GNote[] = strings.map((st, k) => ({ string: st, midi: notesMidi[st]!, delayMs: spread ? k * gap : 0, vel, beats: 0 }));
      out.push({ beat: bi * song.beatsPerBar + inBar, bar: bi, slot: s, stroke, chord, notes, mute: stroke.kind === 'mute' || undefined });
    }
  });
  // cada corda soa até ser tocada de novo, abafada, ou até o acorde mudar aquela corda
  const total = song.bars.length * song.beatsPerBar;
  const lastOn: (GNote | null)[] = Array(6).fill(null);
  const lastBeat: number[] = Array(6).fill(0);
  const lastChord: (string | null)[] = Array(6).fill(null);
  const close = (st: number, at: number) => {
    const n = lastOn[st];
    if (n) n.beats = Math.max(0.1, Math.min(at - lastBeat[st], 8));
    lastOn[st] = null;
  };
  for (const ev of out) {
    const shape = chordShape(ev.chord, opts.variants?.[ev.chord] ?? 0)!;
    for (let st = 0; st < 6; st++) {
      if (lastOn[st] && lastChord[st] !== ev.chord) {
        const prev = chordShape(lastChord[st]!, opts.variants?.[lastChord[st]!] ?? 0)!;
        if (prev.frets[st] !== shape.frets[st]) close(st, ev.beat);
      }
      if (ev.mute && lastOn[st]) close(st, ev.beat);
    }
    for (const n of ev.notes) {
      close(n.string, ev.beat);
      lastOn[n.string] = n;
      lastBeat[n.string] = ev.beat;
      lastChord[n.string] = ev.chord;
    }
  }
  for (let st = 0; st < 6; st++) close(st, total);
  return out;
}

/** Padrão a usar: o pedido (se for do mesmo compasso) ou o padrão da música. */
export function patternFor(song: GuitarSong, id?: string): StrumPattern {
  const want = id ? getPattern(id) : undefined;
  const ok = (p?: StrumPattern) => !!p && p.slots.length / p.perBeat === song.beatsPerBar && p.perBeat === song.perBeat;
  if (ok(want)) return want!;
  const def = getPattern(song.spec.pattern);
  if (ok(def)) return def!;
  throw new Error(`${song.id}: padrão de batida incompatível com ${song.spec.time}`);
}
