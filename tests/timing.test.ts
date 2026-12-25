import { describe, expect, it } from 'vitest';
import { getPattern } from '../src/guitar/strum';
import { calibrate, searchWindow, slotSeconds, summarize, timeline, timingTips, verdictFor, type Judged } from '../src/guitar/timing';

const pop = getPattern('pop')!; // ↓ · ↓ ↑ · ↑ ↓ ↑

describe('treino de batida no tempo', () => {
  it('monta a linha do tempo do padrão (casas que tocam e casas no ar)', () => {
    const tl = timeline(pop, 60, 2, 10);
    expect(tl).toHaveLength(16);
    expect(slotSeconds(pop, 60)).toBeCloseTo(0.5);
    expect(tl[3]).toMatchObject({ bar: 0, slot: 3, kind: 'up', play: true });
    expect(tl[3].t).toBeCloseTo(11.5);
    expect(tl[1].play).toBe(false);
    expect(tl[8].t).toBeCloseTo(14);
  });

  it('a janela de busca não alcança a casa vizinha', () => {
    for (const bpm of [50, 80, 120, 160]) {
      const d = slotSeconds(pop, bpm);
      expect(searchWindow(pop, bpm, true)).toBeLessThan(d / 2);
      expect(searchWindow(pop, bpm, false)).toBeLessThan(d / 2);
    }
  });

  it('classifica no tempo, adiantado, atrasado, faltou e tocou no ar', () => {
    const [down, ghost] = timeline(pop, 80, 1, 0);
    expect(verdictFor(down, 0.02)).toBe('ok');
    expect(verdictFor(down, -0.07)).toBe('early');
    expect(verdictFor(down, 0.09)).toBe('late');
    expect(verdictFor(down, null)).toBe('miss');
    expect(verdictFor(ghost, 0.01)).toBe('extra');
    expect(verdictFor(ghost, null)).toBe('quiet');
  });

  it('resume e dá dicas: adiantar, batidas para cima faltando, tocar no ar', () => {
    const tl = timeline(pop, 80, 2, 0);
    const js: Judged[] = tl.map((e) => {
      const offset = !e.play ? (e.slot === 1 ? 0 : null) : e.kind === 'up' ? null : -0.04;
      return { ...e, offset, verdict: verdictFor(e, offset) };
    });
    const s = summarize(js);
    expect(s.total).toBe(12);
    expect(s.miss).toBe(6);
    expect(s.extra).toBe(2);
    expect(s.ok).toBe(6);
    expect(s.missedUps).toBe(true);
    expect(s.mean).toBeCloseTo(-0.04);
    const tips = timingTips(s).join(' ');
    expect(tips).toMatch(/para cima/);
    expect(tips).toMatch(/no ar/);
    expect(tips).toMatch(/adiantar/);
  });

  it('nota máxima quando tudo cai no tempo', () => {
    const tl = timeline(getPattern('t4')!, 70, 4, 0);
    const js = tl.map((e) => ({ ...e, offset: e.play ? 0.01 : null, verdict: verdictFor(e, e.play ? 0.01 : null) }));
    const s = summarize(js);
    expect(s.score).toBe(1);
    expect(timingTips(s)[0]).toMatch(/firme/);
  });

  it('calibra pelo meio das batidas e recusa medidas espalhadas demais', () => {
    expect(calibrate([0.08, 0.09, 0.1, 0.085, 0.3, 0.095, null])).toBeCloseTo(0.09, 2);
    expect(calibrate([0.1, 0.1, null, null])).toBeNull();
    expect(calibrate([-0.2, 0.2, 0.0, -0.15, 0.25, 0.1])).toBeNull();
  });
});
