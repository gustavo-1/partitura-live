import { resumeAudio } from '../audio/context';
import { playGuitarNote } from '../audio/guitar';
import { chordShape, shapeNotes } from './chords';

/** Toca o acorde agora (uma batida para baixo), para ouvir como deve soar. */
export async function strumChord(chord: string, variant = 0, opts: { up?: boolean; gapMs?: number } = {}) {
  const ctx = await resumeAudio();
  const shape = chordShape(chord, variant);
  if (!shape) return;
  const notes = shapeNotes(shape).filter((n): n is number => n !== null);
  const order = opts.up ? [...notes].reverse() : notes;
  const t0 = ctx.currentTime + 0.03;
  order.forEach((m, k) => playGuitarNote(m, t0 + (k * (opts.gapMs ?? 18)) / 1000, 2.2, opts.up ? 0.5 : 0.7));
}

/** Toca as cordas uma a uma (para comparar com o seu acorde corda por corda). */
export async function arpeggiateChord(chord: string, variant = 0, gapMs = 380) {
  const ctx = await resumeAudio();
  const shape = chordShape(chord, variant);
  if (!shape) return;
  const t0 = ctx.currentTime + 0.03;
  shapeNotes(shape)
    .filter((n): n is number => n !== null)
    .forEach((m, k) => playGuitarNote(m, t0 + (k * gapMs) / 1000, 1.2, 0.7));
}

export async function playNoteNow(midi: number) {
  await resumeAudio();
  playGuitarNote(midi, undefined, 1.4, 0.75);
}
