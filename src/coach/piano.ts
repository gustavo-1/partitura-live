import { midiName, type NamingStyle } from '../music/theory';
import type { Hand } from '../music/types';
import type { PassResult } from '../practice/engine';
import { mean, times, top, type CoachComment } from './comment';

export type PianoAction =
  | { kind: 'measures'; measures: number[]; label: string }
  | { kind: 'hand'; hand: Hand; label: string }
  | { kind: 'tempo'; factor: number; label: string }
  | { kind: 'mode'; mode: 'tempo'; label: string };

export interface PianoComment extends CoachComment {
  action?: PianoAction;
}

const pct = (f: number) => `${Math.round(f * 100)}%`;
const HAND: Record<Hand, string> = { R: 'direita', L: 'esquerda' };

/** Os compassos com mais erros (até 3), em ordem. */
export function worstMeasures(errors: Record<number, number>): number[] {
  return Object.entries(errors)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 3)
    .map(([m]) => Number(m))
    .sort((a, b) => a - b);
}

const practice = (measures: number[]): PianoAction => ({
  kind: 'measures',
  measures,
  label: measures.length === 1 ? `Praticar o compasso ${measures[0] + 1}` : `Praticar do ${measures[0] + 1} ao ${measures[measures.length - 1] + 1}`,
});

/**
 * O comentário mais útil sobre uma passada no piano. A primeira regra que se aplica vence:
 * uma coisa de cada vez é mais fácil de corrigir do que uma lista.
 */
export function pianoComment(r: PassResult, ctx: { naming: NamingStyle; keySig: number }): PianoComment | null {
  if (r.mode === 'listen') return null;
  const s = r.stats;
  const heard = s.hits + s.wrong;
  if (!s.steps && !heard) return null;
  if (r.mode === 'tempo' && !s.hits)
    return {
      topic: 'silencio',
      tone: 'tip',
      text: 'Não ouvi nenhuma nota da música. Confira se o microfone ou o teclado está ligado e tente de novo.',
    };

  // muitas notas passaram sem ser tocadas: o andamento está rápido demais
  if (r.mode === 'tempo' && s.missed / (s.hits + s.missed) > 0.4 && s.missed >= 4) {
    const slower = Math.max(0.4, Math.round((r.tempoFactor - 0.2) * 20) / 20);
    const can = slower < r.tempoFactor - 0.04;
    return {
      topic: 'rapido',
      tone: 'tip',
      text: `Muitas notas passaram sem você conseguir tocar. ${can ? `Tente a ${pct(slower)} do andamento e suba aos poucos.` : 'Tente antes no modo Espera, sem pressa.'}`,
      action: can ? { kind: 'tempo', factor: slower, label: `Tocar a ${pct(slower)}` } : undefined,
    };
  }

  // a mesma nota trocada por outra, sempre a mesma (uma vez por lugar da música)
  const swaps = new Map<string, Set<number>>();
  for (const m of r.mistakes)
    if (m.want !== undefined && m.got !== undefined) {
      const k = `${m.want}:${m.got}`;
      if (!swaps.has(k)) swaps.set(k, new Set());
      swaps.get(k)!.add(m.step);
    }
  const swap = [...swaps].sort((a, b) => b[1].size - a[1].size)[0];
  if (swap && swap[1].size >= 2) {
    const [want, got] = swap[0].split(':').map(Number);
    const name = (m: number, oct = false) => midiName(m, ctx.naming, oct, ctx.keySig);
    const ms = [...new Set(r.mistakes.filter((m) => m.want === want && m.got === got).map((m) => m.measure))].sort((a, b) => a - b);
    const d = Math.abs(want - got);
    const text =
      d === 12
        ? `${times(swap[1].size)} o ${name(want)} saiu uma oitava ${got > want ? 'acima' : 'abaixo'}. Confira a posição da mão antes de começar.`
        : `Você tocou ${name(got)} no lugar de ${name(want)} ${times(swap[1].size)}. ${
            d <= 2
              ? 'São vizinhas: olhe se a nota está na linha ou no espaço.'
              : 'Antes de recomeçar, ache essa nota no teclado e toque algumas vezes.'
          }`;
    return { topic: 'nota', tone: 'tip', text, action: practice(ms) };
  }

  // uma das mãos erra bem mais do que a outra
  if (r.hands.length === 2) {
    const err = (h: Hand) => r.mistakes.filter((m) => m.hand === h).length;
    const rate = (h: Hand) => (r.handNotes[h] ? err(h) / r.handNotes[h] : 0);
    const h: Hand = rate('L') > rate('R') ? 'L' : 'R';
    const o: Hand = h === 'L' ? 'R' : 'L';
    if (r.handNotes[h] >= 4 && r.handNotes[o] >= 4 && err(h) >= 4 && rate(h) >= 2 * rate(o))
      return {
        topic: 'mao',
        tone: 'tip',
        text: `A mão ${HAND[h]} teve ${err(h)} erros, e a ${HAND[o]}, ${err(o)}. Toque só a ${HAND[h]} uma vez e depois junte as duas.`,
        action: { kind: 'hand', hand: h, label: `Só a mão ${HAND[h]}` },
      };
  }

  // boa parte dos erros num compasso só
  const total = r.mistakes.length;
  const spot = top(r.mistakes.map((m) => String(m.measure)));
  const measures = new Set(r.mistakes.map((m) => m.measure));
  if (spot && spot.n >= 3 && spot.n / total >= 0.5) {
    const m = Number(spot.key);
    return {
      topic: 'compasso',
      tone: 'tip',
      text: `${measures.size === 1 ? 'Todos os erros foram' : `De ${total} erros, ${spot.n} foram`} no compasso ${m + 1}. Repita só ele, devagar, até sair 3 vezes seguidas sem erro.`,
      action: practice([m]),
    };
  }

  // ritmo: adiantar, atrasar ou ir mudando ao longo da música
  if (r.mode === 'tempo' && s.timing.length >= 8 && r.accuracy >= 0.6) {
    const third = Math.floor(s.timing.length / 3);
    const drift = mean(s.timing.slice(-third)) - mean(s.timing.slice(0, third));
    const avg = mean(s.timing);
    if (Math.abs(drift) > 0.08)
      return {
        topic: 'ritmo',
        tone: 'tip',
        text:
          drift < 0
            ? 'Você foi se adiantando ao longo da música. Conte os tempos em voz alta, junto com o metrônomo.'
            : 'Você foi ficando para trás ao longo da música. Baixe um pouco o andamento e tente manter até o fim.',
      };
    if (Math.abs(avg) > 0.06)
      return {
        topic: 'ritmo',
        tone: 'tip',
        text:
          avg < 0
            ? 'Suas notas saem um pouco antes do tempo. Espere o clique do metrônomo, sem pressa.'
            : 'Suas notas saem um pouco depois do tempo. Leia uma nota à frente da que você está tocando.',
      };
  }

  if (r.accuracy < 0.95) {
    const worst = worstMeasures(r.measureErrors);
    if (!worst.length) return null;
    return {
      topic: 'trechos',
      tone: 'tip',
      text: `${worst.length === 1 ? 'O compasso com mais erros foi o' : 'Os compassos com mais erros foram'} ${worst
        .map((m) => m + 1)
        .join(', ')
        .replace(/, (\d+)$/, ' e $1')}. Isole esse trecho e vá mais devagar.`,
      action: practice(worst),
    };
  }
  if (r.mode === 'wait')
    return {
      topic: 'pronto',
      tone: 'ok',
      text: 'As notas estão firmes. Agora toque no tempo, com o metrônomo.',
      action: { kind: 'mode', mode: 'tempo', label: 'Tocar no tempo' },
    };
  if (r.tempoFactor < 0.98) {
    const up = Math.min(1, Math.round((r.tempoFactor + 0.1) * 20) / 20);
    return {
      topic: 'subir',
      tone: 'ok',
      text: `Saiu bem a ${pct(r.tempoFactor)}. Já dá para subir para ${pct(up)}.`,
      action: { kind: 'tempo', factor: up, label: `Tocar a ${pct(up)}` },
    };
  }
  return { topic: 'completo', tone: 'ok', text: 'Notas e ritmo no lugar, no andamento da música. Toque de novo amanhã para fixar.' };
}
