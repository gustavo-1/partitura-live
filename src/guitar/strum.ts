/**
 * Batidas e dedilhados.
 *
 * Um padrão ocupa um compasso, dividido em "casas" (colcheias, em geral). Notação:
 *   ↓  batida para baixo (do bordão para a 1ª corda, acorde inteiro)
 *   ↑  batida para cima (só as 3–4 cordas mais agudas)
 *   ·  a mão passa no ar, sem tocar (movimento constante: desce nos tempos, sobe nos "e")
 *   x  abafado ("chuck"): bate nas cordas com a mão abafando
 *   P  polegar no baixo do acorde · P2 polegar no 2º baixo (baixo alternado)
 *   p i m a  dedos (dedilhado): p = baixo, i = 3ª corda, m = 2ª, a = 1ª; "ima" = pinça
 *   >  antes do símbolo: acento
 *   -  pausa (a mão para)
 */

export type StrokeKind = 'down' | 'up' | 'ghost' | 'mute' | 'bass' | 'alt' | 'pluck' | 'rest';
export type Finger = 'p' | 'i' | 'm' | 'a';

export interface Stroke {
  kind: StrokeKind;
  accent?: boolean;
  /** dedos que tocam (dedilhado e pinça) */
  fingers?: Finger[];
  /** símbolo original (para mostrar) */
  sym: string;
}

export interface StrumPattern {
  id: string;
  name: string;
  /** fórmula de compasso [tempos, unidade] */
  time: [number, number];
  /** casas por tempo (2 = colcheias; 3 = compasso composto) */
  perBeat: number;
  slots: Stroke[];
  level: number;
  desc: string;
  /** dedilhado (dedos) ou batida */
  style: 'batida' | 'dedilhado';
}

export function parseStroke(tok: string): Stroke {
  let t = tok;
  let accent = false;
  if (t.startsWith('>')) {
    accent = true;
    t = t.slice(1);
  }
  const base = { sym: tok, accent: accent || undefined };
  if (t === '↓' || t === 'v' || t === 'D') return { ...base, kind: 'down' };
  if (t === '↑' || t === '^' || t === 'U') return { ...base, kind: 'up' };
  if (t === '·' || t === '.') return { kind: 'ghost', sym: tok };
  if (t === 'x' || t === 'X') return { ...base, kind: 'mute' };
  if (t === '-') return { kind: 'rest', sym: tok };
  if (t === 'P') return { ...base, kind: 'bass' };
  if (t === 'P2') return { ...base, kind: 'alt' };
  if (t === 'ima' || t === 'pinça') return { ...base, kind: 'pluck', fingers: ['i', 'm', 'a'] };
  const fingers = t.split('+');
  if (fingers.every((f) => ['p', 'i', 'm', 'a'].includes(f))) return { ...base, kind: 'pluck', fingers: fingers as Finger[] };
  throw new Error(`símbolo de batida desconhecido: "${tok}"`);
}

export function parsePattern(text: string): Stroke[] {
  return text.trim().split(/\s+/).map(parseStroke);
}

const P = (
  id: string,
  name: string,
  time: [number, number],
  perBeat: number,
  text: string,
  level: number,
  desc: string,
  style: StrumPattern['style'] = 'batida',
): StrumPattern => ({ id, name, time, perBeat, slots: parsePattern(text), level, desc, style });

export const PATTERNS: StrumPattern[] = [
  P('t4', 'Só nos tempos', [4, 4], 2, '↓ · ↓ · ↓ · ↓ ·', 1, 'Uma batida para baixo em cada tempo. A mão sobe no ar entre elas — ela nunca para.'),
  P('t3', 'Só nos tempos (3)', [3, 4], 2, '↓ · ↓ · ↓ ·', 1, 'Três batidas para baixo por compasso, como numa valsa.'),
  P('t2', 'Só nos tempos (2)', [2, 4], 2, '↓ · ↓ ·', 1, 'Duas batidas para baixo por compasso, como numa marcha.'),
  P('colcheias', 'Colcheias ↓↑', [4, 4], 2, '↓ ↑ ↓ ↑ ↓ ↑ ↓ ↑', 2, 'Desce no tempo, sobe no "e": o movimento constante, agora encostando nas cordas na volta.'),
  P('pop', 'Batida do pop', [4, 4], 2, '↓ · ↓ ↑ · ↑ ↓ ↑', 2, 'A batida mais usada em pop, rock e MPB. A mão continua indo e voltando; só deixa de encostar onde tem "·".'),
  P('valsa', 'Valsa', [3, 4], 2, 'P · ↓ · ↓ ·', 1, 'Polegar no baixo no 1, depois duas batidas: "baixo, tchá, tchá".'),
  P('marchinha', 'Marchinha', [2, 4], 2, '↓ · ↓ ↑', 2, 'A batida das marchinhas de carnaval: "tum, tum-tchá".'),
  P('toada', 'Toada', [4, 4], 2, 'P · ↓ · P · ↓ ·', 2, 'Polegar no baixo no 1 e no 3, batida no 2 e no 4: o jeito sertanejo raiz de acompanhar.'),
  P(
    'abafado',
    'Batida abafada',
    [4, 4],
    2,
    '↓ · x · ↓ ↑ x ↑',
    3,
    'No 2 e no 4, a mão desce e abafa as cordas com a lateral da palma: um "tcha" seco, sem notas. "Tum, tcha, tum-tum, tcha".',
  ),
  P('baixo-alternado', 'Baixo alternado', [4, 4], 2, 'P · ↓ ↑ P2 · ↓ ↑', 3, 'Polegar alternando entre dois baixos, com batidas entre eles: o "tum-tchá" do folk e do country.'),
  P('arpejo', 'Arpejo p-i-m-a', [4, 4], 2, 'p i m a m i m i', 2, 'Dedilhado: polegar no baixo, depois indicador, médio e anelar nas três primeiras cordas, e volta.', 'dedilhado'),
  P('arpejo-3', 'Arpejo em 3', [3, 4], 2, 'p i m a m i', 2, 'Dedilhado em três tempos, para valsas e baladas lentas.', 'dedilhado'),
  P('arpejo-68', 'Arpejo em 6/8', [6, 8], 3, 'p i m a m i', 2, 'Dedilhado em seis colcheias, contado "1 2 3 4 5 6".', 'dedilhado'),
];

export function getPattern(id: string): StrumPattern | undefined {
  return PATTERNS.find((p) => p.id === id);
}

/** Tempos (da unidade de pulsação) em um compasso do padrão. */
export function patternBeats(p: StrumPattern): number {
  return p.slots.length / p.perBeat;
}

/** Rótulo de contagem de cada casa: "1 e 2 e…" (ou "1 2 3 4 5 6" no compasso composto). */
export function countLabels(p: StrumPattern): string[] {
  if (p.perBeat === 3) return p.slots.map((_, i) => String(i + 1));
  return p.slots.map((_, i) => (i % p.perBeat === 0 ? String(i / p.perBeat + 1) : p.perBeat === 2 ? 'e' : ['', 'e', '&', 'a'][i % 4]));
}

/** No movimento constante, a mão desce nos tempos e sobe nos "e" (colcheias). */
export function handDirection(slot: number): 'down' | 'up' {
  return slot % 2 === 0 ? 'down' : 'up';
}
