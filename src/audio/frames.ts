/** Intervalo entre análises do microfone (s). */
export const HOP = 0.016;
/** Quadros atrasados que vale a pena recuperar depois de uma travada. */
const MAX_LATE = 6;

/**
 * Instantes a analisar agora. Se o celular travou (redesenhando a partitura, por exemplo), o som
 * desse meio-tempo continua guardado: em vez de pular o ataque da nota, analisa também o que ficou
 * para trás, do mais antigo para o mais novo.
 * @param last instante da última análise
 * @param now instante atual (relógio de áudio)
 * @param back quantos segundos de som estão guardados além da janela de análise
 */
export function dueFrames(last: number, now: number, back: number): number[] {
  const gap = now - last;
  if (gap <= 0) return [];
  const n = Math.min(MAX_LATE, Math.max(1, Math.round(gap / (HOP * 1.5))));
  const step = Math.min(gap / n, back / Math.max(1, n - 1));
  return Array.from({ length: n }, (_, i) => now - step * (n - 1 - i));
}
