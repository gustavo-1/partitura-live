/** Notas-guia: posições na pauta, caminho a partir da nota-guia, etapas e critério de domínio. */
import { describe, expect, it } from 'vitest';
import { diatonic, explain, mastered, nearestLandmark, stagePool, staffPlace, stepPath, whiteOf } from '../src/music/landmarks';

describe('pauta como escada de teclas brancas', () => {
  it('degraus e teclas', () => {
    expect(diatonic(60)).toBe(28);
    expect(whiteOf(28)).toBe(60);
    expect(whiteOf(32)).toBe(67);
    expect(stepPath(67, 71)).toEqual([67, 69, 71]); // Sol → Lá → Si
    expect(stepPath(53, 50)).toEqual([53, 52, 50]); // Fá → Mi → Ré
  });

  it('lugar na pauta em palavras', () => {
    expect(staffPlace(64, 'treble')).toBe('1ª linha');
    expect(staffPlace(67, 'treble')).toBe('2ª linha');
    expect(staffPlace(72, 'treble')).toBe('3º espaço');
    expect(staffPlace(60, 'treble')).toBe('1ª linha suplementar de baixo');
    expect(staffPlace(62, 'treble')).toBe('logo abaixo da 1ª linha');
    expect(staffPlace(81, 'treble')).toBe('1ª linha suplementar de cima');
    expect(staffPlace(43, 'bass')).toBe('1ª linha');
    expect(staffPlace(53, 'bass')).toBe('4ª linha');
    expect(staffPlace(48, 'bass')).toBe('2º espaço');
    expect(staffPlace(60, 'bass')).toBe('1ª linha suplementar de cima');
    expect(staffPlace(59, 'bass')).toBe('logo acima da 5ª linha');
    expect(staffPlace(36, 'bass')).toBe('2ª linha suplementar de baixo');
  });
});

describe('nota-guia mais perto e explicação', () => {
  it('escolhe a mais perto (e, no empate, a de dentro da pauta)', () => {
    expect(nearestLandmark(71, 'treble').midi).toBe(72); // Si: 1 abaixo do Dó agudo
    expect(nearestLandmark(69, 'treble').midi).toBe(67); // Lá: 1 acima do Sol
    expect(nearestLandmark(64, 'treble').midi).toBe(67); // Mi: empate Dó central × Sol → Sol
    expect(nearestLandmark(57, 'bass').midi).toBe(53); // Lá3: 2 acima do Fá
    expect(nearestLandmark(45, 'bass').midi).toBe(43); // Lá2: 1 acima do Sol do pé
  });

  it('explica o caminho em degraus', () => {
    const e = explain(71, 'treble', 'solfege');
    expect(e.steps).toBe(-1);
    expect(e.text).toContain('Dó agudo');
    expect(e.text).toContain('desça 1 degrau: Dó → Si');
    const f = explain(57, 'bass', 'solfege');
    expect(f.steps).toBe(2);
    expect(f.text).toContain('Fá da clave');
    expect(f.text).toContain('Fá → Sol → Lá');
    expect(f.text).toContain('pulam uma tecla');
    expect(explain(53, 'bass', 'letters').text).toMatch(/^É o F da clave/);
  });
});

describe('etapas', () => {
  it('cada etapa só traz notas novas perto das notas-guia', () => {
    expect(stagePool('treble', 0)).toEqual([60, 67, 72, 77]);
    expect(stagePool('bass', 0)).toEqual([43, 48, 53, 60]);
    expect(stagePool('treble', 1)).toEqual([60, 62, 65, 67, 69, 71, 72, 74, 76, 77, 79]);
    expect(stagePool('bass', 3)).toEqual([41, 43, 45, 47, 48, 50, 52, 53, 55, 57, 59, 60]);
    expect(stagePool('treble', 4)[0]).toBe(57);
    expect(stagePool('treble', 4).at(-1)).toBe(84);
    for (let s = 1; s < 5; s++) for (const m of stagePool('bass', s - 1)) expect(stagePool('bass', s)).toContain(m);
  });

  it('domínio: 11 de 12 certas e sem demorar', () => {
    const ok = (ms: number) => ({ ok: true, ms });
    expect(mastered(Array(11).fill(ok(1500)))).toBe(false); // poucas
    expect(mastered([...Array(11).fill(ok(1500)), { ok: false, ms: 900 }])).toBe(true);
    expect(mastered([...Array(10).fill(ok(1500)), { ok: false, ms: 900 }, { ok: false, ms: 900 }])).toBe(false);
    expect(mastered(Array(12).fill(ok(5000)))).toBe(false); // certas, mas lentas
  });
});

describe('progresso das notas-guia entre aparelhos', () => {
  it('fica com a etapa mais adiantada de cada clave', async () => {
    const { mergeProgress, emptyProgress } = await import('../src/state/progress');
    const a = { ...emptyProgress, guide: { treble: 3 }, updatedAt: 1 };
    const b = { ...emptyProgress, guide: { treble: 1, bass: 2 }, updatedAt: 2 };
    expect(mergeProgress(a, b).guide).toEqual({ treble: 3, bass: 2 });
    expect(mergeProgress(emptyProgress, emptyProgress).guide).toEqual({ treble: 0, bass: 0 });
  });
});
