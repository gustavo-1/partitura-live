import { chordLongName } from '../guitar/chords';
import { stringFix } from '../guitar/chordHints';
import type { Judged } from '../guitar/timing';
import type { StrumPattern } from '../guitar/strum';
import { mean, median, secs, times, top, type CoachComment } from './comment';

export interface GuitarComment extends CoachComment {
  /** par de acordes para treinar no minuto de trocas */
  pair?: [string, string];
}

/** "Sol maior (G)": nome falado e cifra, para quem ainda não decorou as letras. */
const named = (c: string) => `${chordLongName(c)} (${c})`;

/** Um acorde do modo "Acorde a acorde". */
export interface ChordTry {
  chord: string;
  /** acorde anterior, se a pessoa veio direto dele */
  from: string | null;
  /** quanto levou para soar (s); null se não dá para confiar (ouviu o exemplo, por exemplo) */
  seconds: number | null;
  misses: number;
  /** cordas que quase não soaram quando acertou (0 = 6ª) */
  quiet: number[];
}

function quietComment(xs: { chord: string; quiet: number[] }[]): GuitarComment | null {
  const t = top(xs.flatMap((x) => x.quiet.map((q) => `${x.chord}|${q}`)));
  if (!t || t.n < 2) return null;
  const [chord, s] = t.key.split('|');
  const fix = stringFix(chord, Number(s));
  return fix && { topic: 'corda', tone: 'tip', text: `No ${named(chord)}, ${fix.string} quase não soou ${times(t.n)}. ${fix.fix}` };
}

/** Comentário do modo "Acorde a acorde". */
export function chordsComment(xs: ChordTry[]): GuitarComment | null {
  if (!xs.length) return null;
  // o acorde que mais precisou de novas tentativas
  const misses = new Map<string, number>();
  for (const x of xs) misses.set(x.chord, (misses.get(x.chord) ?? 0) + x.misses);
  const hard = [...misses].sort((a, b) => b[1] - a[1])[0];
  if (hard[1] >= 2) {
    const from = top(xs.filter((x) => x.chord === hard[0] && x.misses && x.from).map((x) => x.from!))?.key;
    return {
      topic: 'acorde',
      tone: 'tip',
      text: `O ${named(hard[0])} foi o que deu mais trabalho: ${times(hard[1])} não soou certo. ${
        from ? `Treine só a troca ${from} ↔ ${hard[0]}, devagar.` : 'Monte e desmonte esse acorde algumas vezes antes de recomeçar.'
      }`,
      pair: from ? [from, hard[0]] : undefined,
    };
  }
  // a troca bem mais lenta do que as outras
  const timed = xs.filter((x) => x.from && x.seconds !== null);
  const by = new Map<string, number[]>();
  for (const x of timed) {
    const k = `${x.from}|${x.chord}`;
    by.set(k, [...(by.get(k) ?? []), x.seconds!]);
  }
  if (timed.length >= 4 && by.size >= 2) {
    const slow = [...by].map(([k, v]) => ({ k, s: median(v) })).sort((a, b) => b.s - a.s)[0];
    const rest = median(timed.filter((x) => `${x.from}|${x.chord}` !== slow.k).map((x) => x.seconds!));
    if (slow.s >= 1.6 * rest && slow.s - rest >= 1.5) {
      const [a, b] = slow.k.split('|');
      return {
        topic: 'troca',
        tone: 'tip',
        text: `A troca de ${named(a)} para ${named(b)} está demorando mais: ${secs(slow.s)}, contra ${secs(rest)} nas outras. Treine só ela, devagar.`,
        pair: [a, b],
      };
    }
  }
  return quietComment(xs);
}

/** Uma troca do "Minuto de trocas". */
export interface Change {
  to: string;
  /** instante (s) desde o começo */
  t: number;
  /** tempo desde a troca anterior (s); null na primeira ou se a contagem foi corrigida à mão */
  gap: number | null;
  quiet: number[];
}

/** Comentário do "Minuto de trocas"; null deixa a mensagem geral. */
export function changesComment(a: string, b: string, xs: Change[], total: number, seconds: number, byMic: boolean): GuitarComment | null {
  if (!total)
    return byMic
      ? {
          topic: 'silencio',
          tone: 'tip',
          text: 'Não consegui ouvir nenhuma troca. Toque mais perto do microfone, uma batida firme em cada acorde, ou conte você mesmo.',
        }
      : null;
  const gaps = (to: string) => xs.filter((x) => x.to === to && x.gap !== null).map((x) => x.gap!);
  const toA = gaps(a);
  const toB = gaps(b);
  if (toA.length >= 3 && toB.length >= 3) {
    const [slow, sTo, fast] = median(toA) > median(toB) ? [median(toA), a, median(toB)] : [median(toB), b, median(toA)];
    const from = sTo === a ? b : a;
    if (slow >= 1.5 * fast && slow - fast >= 0.6)
      return {
        topic: 'lado',
        tone: 'tip',
        text: `Ir de ${from} para ${sTo} leva mais tempo (${secs(slow)}) do que voltar (${secs(fast)}). Repita só essa ida, sem tocar, pousando os dedos juntos.`,
      };
  }
  const first = xs.filter((x) => x.t < seconds / 2).length;
  const second = xs.length - first;
  if (first >= 6 && second <= first * 0.65)
    return {
      topic: 'cansaco',
      tone: 'tip',
      text: `Você fez ${first} trocas na primeira metade e ${second} na segunda. Aperte só o necessário para soar e solte a mão entre um treino e outro.`,
    };
  return quietComment(xs.map((x) => ({ chord: x.to, quiet: x.quiet })));
}

/** Um lugar da batida que falha quase sempre, enquanto o resto vai bem. */
export function strumSpot(js: Judged[], p: StrumPattern): GuitarComment | null {
  const slots = [...new Set(js.filter((j) => j.play).map((j) => j.slot))];
  if (slots.length < 3) return null;
  const rate = (xs: Judged[]) => mean(xs.map((j) => (j.verdict === 'ok' ? 0 : 1)));
  const at = (s: number) => js.filter((j) => j.play && j.slot === s);
  const worst = slots.map((s) => ({ s, r: rate(at(s)) })).sort((x, y) => y.r - x.r)[0];
  const rest = js.filter((j) => j.play && j.slot !== worst.s);
  const xs = at(worst.s);
  if (xs.length < 3 || worst.r < 0.75 || rate(rest) > 0.3) return null;
  const beat = Math.floor(worst.s / p.perBeat) + 1;
  const where = worst.s % p.perBeat === 0 ? `no tempo ${beat}` : `logo depois do tempo ${beat}`;
  const kind = xs[0].kind === 'up' ? 'para cima' : 'para baixo';
  const v = top(xs.filter((j) => j.verdict !== 'ok').map((j) => j.verdict))!.key;
  const what = v === 'miss' ? 'quase não foi ouvida' : v === 'early' ? 'saiu adiantada' : 'saiu atrasada';
  return {
    topic: 'lugar',
    tone: 'tip',
    text: `A batida ${kind} ${where} ${what} em ${xs.filter((j) => j.verdict !== 'ok').length} de ${xs.length} compassos; o resto está bom. Conte em voz alta e toque mais devagar prestando atenção nela.`,
  };
}
