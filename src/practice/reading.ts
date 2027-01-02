/**
 * "Ler": tocar a música lendo a partitura, com ajuda que só aparece quando a pessoa trava.
 *
 * Em vez de mostrar a tecla (como a cascata), a primeira dica diz de onde partir: a nota que acabou de ser tocada,
 * quando está perto (leitura por intervalos), ou a nota-guia mais próxima. A resposta só vem na segunda dica.
 */
import { explain, diatonic, landmarkName, nearestLandmark, staffPlace, stepPath, type GuideClef } from '../music/landmarks';
import { keySigAlters, midiName, pitchName, pitchToMidi, type NamingStyle } from '../music/theory';
import type { Hand, Pitch, PlayEvent, PracticeStep, Song } from '../music/types';

/** Tempo parado na mesma nota até cada dica aparecer sozinha (as mãos ficam no piano). */
export const HINT_MS = [5000, 12000] as const;

export interface ReadTarget {
  ev: PlayEvent;
  clef: GuideClef;
  pitch: Pitch;
  /** tecla branca da posição na pauta (sem o sustenido/bemol) */
  natural: number;
}

export function pitchOf(song: Song, ev: PlayEvent): Pitch | undefined {
  return song.notes.find((n) => n.id === ev.elId)?.keys[ev.keyIndex];
}

export function readTarget(song: Song, ev: PlayEvent): ReadTarget | null {
  const pitch = pitchOf(song, ev);
  if (!pitch) return null;
  return { ev, pitch, clef: song.clefs[ev.staff] ?? (ev.staff === 0 ? 'treble' : 'bass'), natural: pitchToMidi(pitch.step, 0, pitch.octave) };
}

/** Qual nota ler agora: de baixo para cima quando há mais de uma. */
export function pickTarget(song: Song, expected: PlayEvent[]): ReadTarget | null {
  const ev = [...expected].sort((a, b) => a.midi - b.midi)[0];
  return ev ? readTarget(song, ev) : null;
}

export interface ReadHint {
  /** nota de onde partir (tecla branca); igual ao alvo quando ele é a própria nota-guia ou uma repetição */
  from: number;
  /** teclas brancas do caminho, com as duas pontas */
  path: number[];
  /** 1ª dica: de onde partir e quantos degraus, sem dizer a resposta */
  start: string;
  /** 2ª dica: o caminho com os nomes e a resposta */
  full: string;
}

function accidentalText(song: Song, t: ReadTarget): string {
  const inKey = keySigAlters(song.measures[t.ev.measure]?.keySig ?? song.keySig)[t.pitch.step];
  const { alter } = t.pitch;
  if (alter === 0) return inKey ? ' O bequadro (♮) cancela a armadura: use a tecla branca.' : '';
  const name = { 1: 'sustenido (♯)', [-1]: 'bemol (♭)', 2: 'dobrado sustenido', [-2]: 'dobrado bemol' }[alter] ?? 'acidente';
  const side = alter > 0 ? 'direita' : 'esquerda';
  const where = inKey === alter ? ', que vem do começo da pauta (armadura)' : '';
  return ` Depois aplique o ${name}${where}: ${Math.abs(alter) === 1 ? 'a tecla colada' : 'duas teclas'} à ${side}.`;
}

/**
 * @param step passo atual (as outras notas do acorde) e @param prev passo anterior:
 * uma nota vizinha já lida vale mais do que contar desde a nota-guia.
 */
export function readHint(song: Song, t: ReadTarget, step: PracticeStep | undefined, prev: PracticeStep | undefined, naming: NamingStyle): ReadHint {
  const d = diatonic(t.natural);
  const acc = accidentalText(song, t);
  const answer = `${pitchName(t.pitch, naming)} (${staffPlace(t.natural, t.clef)})`;
  const landmark = nearestLandmark(t.natural, t.clef);
  const guideDist = Math.abs(diatonic(landmark.midi) - d);

  const near = (evs: PlayEvent[] | undefined) =>
    (evs ?? [])
      .filter((e) => e.staff === t.ev.staff && e !== t.ev)
      .map((e) => readTarget(song, e))
      .filter((x) => x !== null)
      .map((x) => ({ x, steps: d - diatonic(x.natural) }))
      .sort((a, b) => Math.abs(a.steps) - Math.abs(b.steps))[0];
  const below = near(step?.events.filter((e) => e.midi < t.ev.midi));
  const before = near(prev?.events);
  const ref = below && Math.abs(below.steps) <= 2 ? { ...below, label: 'da nota de baixo do acorde' } : before && { ...before, label: 'da nota anterior' };

  if (ref && ref.steps === 0) {
    const same = ref.x.pitch.alter === t.pitch.alter;
    return {
      from: t.natural,
      path: [t.natural],
      start: same ? `Está na mesma altura ${ref.label}: é a mesma tecla.` : `Está na mesma altura ${ref.label}, mas o sinal mudou.${acc}`,
      full: `É ${answer}.${acc}`,
    };
  }
  if (guideDist === 0) {
    const e = explain(t.natural, t.clef, naming);
    return { from: t.natural, path: [t.natural], start: `É uma nota-guia: ${landmark.where}. Ela está marcada no teclado.${acc}`, full: `${e.text}${acc}` };
  }
  const useRef = !!ref && Math.abs(ref.steps) <= 2;
  const from = useRef ? ref.x.natural : landmark.midi;
  const steps = d - diatonic(from);
  const n = Math.abs(steps);
  const origin = useRef ? `Parta ${ref.label} (${midiName(from, naming)})` : `Parta do ${landmarkName(landmark, naming)} (${landmark.where.replace(/ \(.*\)/, '')})`;
  const how = n === 1 ? ' É a tecla branca vizinha.' : n === 2 ? ' Pule uma tecla branca.' : '';
  const path = stepPath(from, t.natural);
  return {
    from,
    path,
    start: `${origin} e ${steps > 0 ? 'suba' : 'desça'} ${n} ${n === 1 ? 'degrau' : 'degraus'}.${how}${acc}`,
    full: `${path.map((m) => midiName(m, naming)).join(' → ')}. É ${answer}.${acc}`,
  };
}

/* ---- resumo da leitura ---- */

export interface ReadEntry {
  clef: GuideClef;
  natural: number;
  /** achou a tecla de primeira e sem ver a resposta */
  ok: boolean;
}

export interface ReadSummary {
  total: number;
  ok: number;
  /** clave com mais notas difíceis e quais são elas, da mais errada para a menos */
  hard: { clef: GuideClef; notes: number[] } | null;
}

export function summarize(log: ReadEntry[]): ReadSummary {
  const misses = { treble: new Map<number, number>(), bass: new Map<number, number>() };
  for (const e of log) if (!e.ok) misses[e.clef].set(e.natural, (misses[e.clef].get(e.natural) ?? 0) + 1);
  const size = (c: GuideClef) => [...misses[c].values()].reduce((a, b) => a + b, 0);
  const clef: GuideClef = size('bass') > size('treble') ? 'bass' : 'treble';
  const notes = [...misses[clef]].sort((a, b) => b[1] - a[1] || a[0] - b[0]).map(([m]) => m);
  return { total: log.length, ok: log.filter((e) => e.ok).length, hard: notes.length ? { clef, notes: notes.slice(0, 6) } : null };
}

/** Notas que mais aparecem na parte de uma mão (posições na pauta, sem acidentes), do grave para o agudo. */
export function songNotes(song: Song, events: PlayEvent[], hand: Hand, max = 8): { clef: GuideClef; notes: number[] } | null {
  const count = { treble: new Map<number, number>(), bass: new Map<number, number>() };
  for (const ev of events) {
    if (ev.hand !== hand) continue;
    const t = readTarget(song, ev);
    if (t) count[t.clef].set(t.natural, (count[t.clef].get(t.natural) ?? 0) + 1);
  }
  const clef: GuideClef = count.bass.size > count.treble.size ? 'bass' : 'treble';
  const notes = [...count[clef]].sort((a, b) => b[1] - a[1] || a[0] - b[0]).slice(0, max);
  return notes.length ? { clef, notes: notes.map(([m]) => m).sort((a, b) => a - b) } : null;
}

const noteToken = (m: number) => {
  const names = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
  return names[m % 12] + (Math.floor(m / 12) - 1);
};

/** Endereço do treino de cartões só com estas notas; no fim ele oferece voltar para a música, lendo. */
export function drillUrl(songId: string, clef: GuideClef, notes: number[], hand?: string): string {
  const q = new URLSearchParams({ clave: clef, notas: notes.map(noteToken).join(','), musica: songId });
  if (hand) q.set('mao', hand);
  return `/treino/leitura?${q.toString()}`;
}

export function readUrl(songId: string, hand?: string | null): string {
  return `/tocar/${encodeURIComponent(songId)}?ler=1&mode=wait${hand ? `&hands=${hand}` : ''}`;
}
