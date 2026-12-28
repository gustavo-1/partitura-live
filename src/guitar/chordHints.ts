import { chordLongName, chordShape, STRING_NAMES, stringNumber } from './chords';
import type { ChordCheck } from './useChordCheck';

const corda = (s: number) => `${stringNumber(s)}ª corda (${STRING_NAMES[s]})`;

/** Qual corda é e o que fazer para ela soar. */
export function stringFix(chord: string, s: number): { string: string; fix: string } | null {
  const shape = chordShape(chord);
  if (!shape) return null;
  const fret = shape.frets[s] ?? 0;
  return {
    string: `a ${corda(s)}`,
    fix:
      fret > 0
        ? `Aperte a casa ${fret} com a ponta do dedo ${shape.fingers[s] ?? ''}, bem perto do traste.`
        : 'Ela é solta: algum dedo deve estar encostando nela. Deixe os dedos mais em pé, como um arco.',
  };
}

/** O que fazer quando uma corda não soou: presa (dedo mal apoiado) ou solta (um dedo encostando). */
export function quietHint(chord: string, quiet: number[]): string | null {
  const shape = chordShape(chord);
  if (!shape || !quiet.length) return null;
  const s = quiet[quiet.length - 1];
  const fret = shape.frets[s] ?? 0;
  const many = quiet.length > 1 ? `${quiet.map((q) => `${stringNumber(q)}ª`).join(' e ')} cordas quase não soaram` : `a ${corda(s)} quase não soou`;
  return fret > 0
    ? `Quase lá: ${many}. Aperte a casa ${fret} com a ponta do dedo ${shape.fingers[s] ?? ''}, bem perto do traste.`
    : `Quase lá: ${many}. Ela é solta: algum dedo deve estar encostando nela — deixe os dedos mais em pé, como um arco.`;
}

/** Mensagem quando o acorde não foi reconhecido. */
export function wrongHint(c: ChordCheck): string {
  if (!c.confident) return `Não reconheci o acorde. Toque todas as cordas do ${c.chord} de uma vez (sem as marcadas com x) e deixe soar.`;
  if (c.heard && c.heard !== c.chord)
    return `Soou mais como ${c.heard} (${chordLongName(c.heard)}). Confira no desenho onde vai cada dedo do ${c.chord}.`;
  return `Ainda não soou como ${c.chord}. Confira os dedos no desenho e toque só as cordas sem x.`;
}
