import { describe, expect, it } from 'vitest';
import { allGuitarLessons } from '../src/guitar/curriculum';
import { emptyProgress, mergeProgress } from '../src/state/progress';
import { addDays, buildSession, dueItems, INTERVALS, nextDue, nextState, reviewItems, type GReviewState } from '../src/guitar/review';

const firstN = (n: number) => {
  const ids = new Set(
    allGuitarLessons()
      .slice(0, n)
      .map((x) => x.lesson.id),
  );
  return (id: string) => ids.has(id);
};

describe('revisão espaçada do violão', () => {
  it('nada para revisar sem lições concluídas', () => {
    expect(reviewItems(() => false)).toEqual([]);
  });

  it('acordes, trocas e batidas vêm das lições concluídas, sem repetir', () => {
    const items = reviewItems(() => true);
    const keys = items.map((i) => i.key);
    expect(new Set(keys).size).toBe(keys.length);
    expect(keys).toContain('chord:Em');
    expect(keys).toContain('chord:G');
    expect(keys).toContain('pair:A7|D');
    expect(keys).toContain('pattern:t4');
    // o par é o mesmo nos dois sentidos
    expect(items.filter((i) => i.kind === 'pair' && [i.a, i.b].sort().join() === 'A7,D')).toHaveLength(1);
    expect(reviewItems(firstN(2)).length).toBeLessThan(items.length);
  });

  it('acerto empurra a revisão (1, 2, 4, 8, 16 dias); erro volta para amanhã', () => {
    const d = '2026-12-12';
    let s: GReviewState | undefined;
    s = nextState(s, true, d);
    expect(s).toMatchObject({ box: 1, due: '2026-12-14', n: 1 });
    s = nextState(s, true, s.due);
    expect(s).toMatchObject({ box: 2, due: '2026-12-18' });
    for (let i = 0; i < 5; i++) s = nextState(s, true, s.due);
    expect(s.box).toBe(INTERVALS.length - 1);
    s = nextState(s, false, '2027-02-01');
    expect(s).toMatchObject({ box: 0, due: '2027-02-02' });
  });

  it('conta dias atravessando meses e anos', () => {
    expect(addDays('2026-12-30', 4)).toBe('2027-01-03');
    expect(addDays('2027-02-27', 2)).toBe('2027-03-01');
  });

  it('vencidos primeiro (mais atrasados e de caixa baixa), depois os novos', () => {
    const items = reviewItems(() => true);
    const st: Record<string, GReviewState> = {
      'chord:Em': { box: 3, due: '2026-12-01', n: 4, last: 0 },
      'chord:D': { box: 0, due: '2026-12-10', n: 2, last: 0 },
      'chord:G': { box: 1, due: '2026-12-20', n: 1, last: 0 },
    };
    const due = dueItems(items, st, '2026-12-12');
    expect(due[0].key).toBe('chord:Em');
    expect(due[1].key).toBe('chord:D');
    expect(due.map((i) => i.key)).not.toContain('chord:G');
  });

  it('a sessão intercala os tipos e tem no máximo 6 itens', () => {
    const s = buildSession(
      reviewItems(() => true),
      6,
    );
    expect(s).toHaveLength(6);
    expect(s.slice(0, 3).map((i) => i.kind)).toEqual(['chord', 'pair', 'pattern']);
  });

  it('próxima revisão: a data mais próxima, ou já (há item novo)', () => {
    const items = reviewItems(firstN(6));
    expect(items.length).toBeGreaterThan(1);
    expect(nextDue(items, {})).toBeNull();
    const st = Object.fromEntries(items.map((i, k) => [i.key, { box: 1, due: addDays('2026-12-12', k + 1), n: 1, last: 0 }]));
    expect(nextDue(items, st)).toBe('2026-12-13');
  });

  it('mesclar dois aparelhos: vale o registro mais recente de cada item', () => {
    const a = {
      ...emptyProgress,
      greview: { 'chord:G': { box: 3, due: '2026-12-20', n: 4, last: 200 }, 'chord:C': { box: 1, due: '2026-12-13', n: 1, last: 50 } },
    };
    const b = {
      ...emptyProgress,
      greview: { 'chord:G': { box: 0, due: '2026-12-13', n: 5, last: 300 }, 'pattern:t4': { box: 2, due: '2026-12-15', n: 2, last: 10 } },
    };
    const m = mergeProgress(a, b);
    expect(m.greview!['chord:G']).toMatchObject({ box: 0, last: 300 });
    expect(m.greview!['chord:C'].box).toBe(1);
    expect(m.greview!['pattern:t4'].box).toBe(2);
  });
});
