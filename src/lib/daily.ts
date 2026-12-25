/** Sorteio estável por dia ("2026-12-25"): muda a cada dia, mas não a cada visita. */
export function pickOfDay<T>(list: T[], day: string): T {
  let h = 0;
  for (const ch of day) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return list[h % list.length];
}
