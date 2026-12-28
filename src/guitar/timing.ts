/**
 * Treino de batida no tempo: onde cada batida deveria cair e como a batida ouvida se compara.
 * Lógica pura (testável); a tela agenda os cliques e ouve o microfone.
 */
import type { StrokeKind, StrumPattern } from './strum';

export interface Expected {
  bar: number;
  slot: number;
  /** instante esperado (relógio de áudio, s) */
  t: number;
  kind: StrokeKind;
  /** a mão encosta nas cordas aqui (false = movimento no ar ou pausa) */
  play: boolean;
}

export type Verdict = 'ok' | 'early' | 'late' | 'miss' | 'extra' | 'quiet';

export interface Judged extends Expected {
  verdict: Verdict;
  /** diferença (s) entre a batida ouvida e o instante certo; negativa = adiantou */
  offset: number | null;
}

/** Dentro disso a batida está no tempo (s). Para iniciantes, ±50 ms já soa junto. */
export const ON_TIME = 0.05;

export const slotSeconds = (p: StrumPattern, bpm: number) => 60 / bpm / p.perBeat;

/** As casas de `bars` compassos do padrão, a partir de `start` (s). */
export function timeline(p: StrumPattern, bpm: number, bars: number, start: number): Expected[] {
  const d = slotSeconds(p, bpm);
  const out: Expected[] = [];
  for (let b = 0; b < bars; b++)
    p.slots.forEach((s, i) => {
      out.push({ bar: b, slot: i, t: start + (b * p.slots.length + i) * d, kind: s.kind, play: s.kind !== 'ghost' && s.kind !== 'rest' });
    });
  return out;
}

/** Janela de busca em volta de cada casa (s): até 45% da distância para a casa vizinha. */
export function searchWindow(p: StrumPattern, bpm: number, play: boolean): number {
  const d = slotSeconds(p, bpm);
  return play ? Math.min(0.13, d * 0.45) : Math.min(0.07, d * 0.3);
}

export function verdictFor(e: Expected, offset: number | null): Verdict {
  if (!e.play) return offset === null ? 'quiet' : 'extra';
  if (offset === null) return 'miss';
  if (offset < -ON_TIME) return 'early';
  if (offset > ON_TIME) return 'late';
  return 'ok';
}

export interface TimingSummary {
  /** batidas que deviam soar */
  total: number;
  ok: number;
  early: number;
  late: number;
  miss: number;
  /** batidas onde era só o movimento no ar */
  extra: number;
  /** média e desvio dos desvios (s) das batidas ouvidas */
  mean: number;
  sd: number;
  /** nota 0..1 */
  score: number;
  /** faltaram mais batidas para cima do que para baixo */
  missedUps: boolean;
}

export function summarize(js: Judged[]): TimingSummary {
  const played = js.filter((j) => j.play);
  const offs = played.map((j) => j.offset).filter((o): o is number => o !== null);
  const mean = offs.length ? offs.reduce((a, b) => a + b, 0) / offs.length : 0;
  const sd = offs.length ? Math.sqrt(offs.reduce((a, b) => a + (b - mean) ** 2, 0) / offs.length) : 0;
  const count = (v: Verdict) => js.filter((j) => j.verdict === v).length;
  const ok = count('ok');
  const near = played.filter((j) => j.offset !== null && Math.abs(j.offset) > ON_TIME && Math.abs(j.offset) <= ON_TIME * 2).length;
  const extra = count('extra');
  const total = played.length;
  const ups = played.filter((j) => j.kind === 'up');
  const downs = played.filter((j) => j.kind !== 'up');
  const rate = (xs: Judged[]) => (xs.length ? xs.filter((j) => j.verdict === 'miss').length / xs.length : 0);
  return {
    total,
    ok,
    early: count('early'),
    late: count('late'),
    miss: count('miss'),
    extra,
    mean,
    sd,
    score: total ? Math.max(0, Math.min(1, (ok + 0.5 * near) / total - 0.05 * extra)) : 0,
    missedUps: ups.length > 0 && rate(ups) > 0.3 && rate(ups) > rate(downs) + 0.2,
  };
}

/** Dicas a partir do resultado (a mais importante primeiro). */
export function timingTips(s: TimingSummary): string[] {
  const tips: string[] = [];
  if (s.missedUps) tips.push('As batidas para cima faltaram: na volta, encoste de leve nas 3 ou 4 cordas mais finas.');
  else if (s.total && s.miss / s.total > 0.4) tips.push('Muitas batidas não foram ouvidas: chegue mais perto do microfone ou toque um pouco mais forte.');
  if (s.extra) tips.push('Você tocou onde era só o movimento no ar (·): a mão passa, mas sem encostar nas cordas.');
  const ms = Math.round(Math.abs(s.mean) * 1000);
  if (s.mean < -0.025) tips.push(`Você tende a adiantar (${ms} ms em média): espere o clique, sem pressa.`);
  else if (s.mean > 0.025) tips.push(`Você tende a atrasar (${ms} ms em média): comece o movimento um pouco antes.`);
  if (s.sd > 0.04) tips.push('As batidas variaram bastante: baixe o bpm e mantenha a mão indo e voltando sem parar.');
  if (!tips.length)
    tips.push(s.score >= 0.9 ? 'Batida firme e no tempo! Suba 5 bpm ou experimente outra batida.' : 'Bom! Repita mais uma vez no mesmo bpm.');
  return tips;
}

function median(v: number[]): number {
  const xs = [...v].sort((a, b) => a - b);
  const m = xs.length >> 1;
  return xs.length % 2 ? xs[m] : (xs[m - 1] + xs[m]) / 2;
}

/**
 * Calibração do atraso (s): mediana da diferença entre as batidas ouvidas e os cliques.
 * Inclui o atraso do áudio do aparelho e a tendência natural de adiantar um pouco (Repp 2005).
 * Devolve null se houver poucas batidas ou se elas variaram demais para confiar.
 */
export function calibrate(offsets: (number | null)[]): number | null {
  const xs = offsets.filter((o): o is number => o !== null);
  if (xs.length < 5) return null;
  const med = median(xs);
  if (median(xs.map((x) => Math.abs(x - med))) > 0.06) return null;
  return med;
}
