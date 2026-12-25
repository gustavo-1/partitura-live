/**
 * Revisão espaçada do violão (caixas de Leitner; Leitner 1972, Cepeda et al. 2006): acordes
 * (montar de memória), trocas (um par de acordes) e batidas (no tempo). Os itens vêm das lições
 * já concluídas; cada acerto empurra a próxima revisão para mais longe (1, 2, 4, 8, 16 dias),
 * cada erro traz o item de volta para amanhã. A sessão mistura os tipos (prática intercalada).
 */
import { allGuitarLessons } from './curriculum';
import { getPattern } from './strum';
import { chordShape } from './chords';

export type GItemKind = 'chord' | 'pair' | 'pattern';

export interface GItem {
  key: string;
  kind: GItemKind;
  chord?: string;
  a?: string;
  b?: string;
  pattern?: string;
  /** de qual lição veio (para a ordem) */
  order: number;
}

export interface GReviewState {
  box: number;
  /** próxima revisão (AAAA-MM-DD) */
  due: string;
  n: number;
  last: number;
}

/** Dias até a próxima revisão para cada caixa (0..4). */
export const INTERVALS = [1, 2, 4, 8, 16];

export const pairKey = (a: string, b: string) => 'pair:' + [a, b].sort().join('|');

/** Itens das lições concluídas, sem repetir. */
export function reviewItems(done: (lessonId: string) => boolean): GItem[] {
  const out = new Map<string, GItem>();
  for (const { lesson, index } of allGuitarLessons()) {
    if (!done(lesson.id)) continue;
    for (const c of lesson.teaches ?? [])
      if (chordShape(c) && !out.has('chord:' + c)) out.set('chord:' + c, { key: 'chord:' + c, kind: 'chord', chord: c, order: index });
    for (const a of lesson.activities) {
      if (a.type === 'changes') {
        const k = pairKey(a.a, a.b);
        if (!out.has(k)) out.set(k, { key: k, kind: 'pair', a: a.a, b: a.b, order: index });
      } else if (a.type === 'strum' && getPattern(a.pattern)) {
        const k = 'pattern:' + a.pattern;
        if (!out.has(k)) out.set(k, { key: k, kind: 'pattern', pattern: a.pattern, chord: a.chords[0], order: index });
      }
    }
  }
  return [...out.values()];
}

export function addDays(day: string, n: number): string {
  const [y, m, d] = day.split('-').map(Number);
  const dt = new Date(y, m - 1, d + n);
  return `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-${String(dt.getDate()).padStart(2, '0')}`;
}

export function nextState(prev: GReviewState | undefined, correct: boolean, day: string, now = Date.now()): GReviewState {
  // o primeiro acerto de um item novo já vai para a caixa 1 (2 dias)
  const box = correct ? Math.min(INTERVALS.length - 1, (prev?.box ?? 0) + 1) : 0;
  return { box, due: addDays(day, INTERVALS[box]), n: (prev?.n ?? 0) + 1, last: now };
}

/** Itens para revisar hoje: os vencidos (e os novos), os mais atrasados e de caixa baixa primeiro. */
export function dueItems(items: GItem[], states: Record<string, GReviewState> | undefined, day: string): GItem[] {
  const st = states ?? {};
  return items
    .filter((it) => !st[it.key] || st[it.key].due <= day)
    .sort((x, y) => {
      const a = st[x.key];
      const b = st[y.key];
      if (!a !== !b) return a ? -1 : 1; // já vistos (vencidos) antes dos novos
      if (a && b && a.due !== b.due) return a.due < b.due ? -1 : 1;
      if (a && b && a.box !== b.box) return a.box - b.box;
      return x.order - y.order;
    });
}

/**
 * Monta a sessão: até `max` itens, alternando os tipos sempre que possível (acorde, troca,
 * batida, acorde…) — intercalar ajuda a reter mais do que treinar um tipo de cada vez.
 */
export function buildSession(due: GItem[], max = 6): GItem[] {
  const queues: Record<GItemKind, GItem[]> = { chord: [], pair: [], pattern: [] };
  for (const it of due) queues[it.kind].push(it);
  const out: GItem[] = [];
  const kinds: GItemKind[] = ['chord', 'pair', 'pattern'];
  let k = 0;
  while (out.length < max && kinds.some((t) => queues[t].length)) {
    const t = kinds[k++ % kinds.length];
    const next = queues[t].shift();
    if (next) out.push(next);
  }
  return out;
}

/** Quando é a próxima revisão (a mais próxima de todas), ou null se não há itens. */
export function nextDue(items: GItem[], states: Record<string, GReviewState> | undefined): string | null {
  const st = states ?? {};
  let best: string | null = null;
  for (const it of items) {
    const d = st[it.key]?.due;
    if (!d) return null; // há item novo: já está vencido
    if (!best || d < best) best = d;
  }
  return best;
}
