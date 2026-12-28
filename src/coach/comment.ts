/** Comentário curto do fim do exercício: uma observação sobre o que foi medido e um próximo passo. */
export interface CoachComment {
  /** qual regra falou (para os testes e para não repetir a mesma informação na tela) */
  topic: string;
  text: string;
  /** ok = elogio; tip = algo para melhorar */
  tone: 'ok' | 'tip';
}

export const secs = (s: number) => `${s.toLocaleString('pt-BR', { maximumFractionDigits: 1 })} s`;
export const times = (n: number) => (n === 1 ? '1 vez' : `${n} vezes`);
export const mean = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : 0);
export function median(xs: number[]): number {
  if (!xs.length) return 0;
  const v = [...xs].sort((a, b) => a - b);
  const m = v.length >> 1;
  return v.length % 2 ? v[m] : (v[m - 1] + v[m]) / 2;
}
/** O item que mais se repete numa lista de chaves. */
export function top(keys: string[]): { key: string; n: number } | null {
  const c = new Map<string, number>();
  for (const k of keys) c.set(k, (c.get(k) ?? 0) + 1);
  let best: { key: string; n: number } | null = null;
  for (const [key, n] of c) if (!best || n > best.n) best = { key, n };
  return best;
}
