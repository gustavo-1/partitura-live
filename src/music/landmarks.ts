/**
 * Notas-guia: um jeito de ler a pauta sem decorar nota por nota.
 *
 *  1. A pauta é uma escada de teclas brancas: cada degrau (linha → espaço → linha…) é a tecla branca seguinte.
 *  2. Decora-se só algumas notas com uma marca visual (a clave de Sol enrola no Sol, os pontos da clave de Fá
 *     cercam o Fá, o Dó central é a linha do meio…).
 *  3. Qualquer outra nota: parte da nota-guia mais perto e conta os degraus.
 *
 * É a abordagem de métodos como The Music Tree (Frances Clark) e Piano Adventures (Faber): leitura por
 * notas de referência e por intervalos, em vez de frases para decorar ("Mi Sol Si Ré Fá") contadas da 1ª linha.
 */
import { midiName, pitchToMidi, spellMidi, STEPS, type NamingStyle } from './theory';

export type GuideClef = 'treble' | 'bass';

/** Degrau (índice diatônico): Dó0 = 0, Ré0 = 1… Dó central (Dó4) = 28. Teclas pretas contam como a branca de baixo. */
export function diatonic(midi: number): number {
  const p = spellMidi(midi, 0);
  return p.octave * 7 + STEPS.indexOf(p.step);
}

/** Tecla branca de um degrau. */
export function whiteOf(d: number): number {
  const oct = Math.floor(d / 7);
  return pitchToMidi(STEPS[((d % 7) + 7) % 7], 0, oct);
}

/** 1ª linha (a de baixo) de cada pauta, em degraus: Mi4 na clave de Sol, Sol2 na de Fá. */
export const BOTTOM_LINE: Record<GuideClef, number> = { treble: 30, bass: 18 };
export const MIDDLE_C = 60;

export interface Landmark {
  midi: number;
  clef: GuideClef | 'both';
  /** complemento do nome: "central", "da clave"… */
  suffix: string;
  /** onde fica, em palavras */
  where: string;
  /** por que é fácil de achar */
  tip: string;
}

export const LANDMARKS: Landmark[] = [
  {
    midi: 60,
    clef: 'both',
    suffix: 'central',
    where: 'a linha pequena entre as duas pautas',
    tip: 'É o meio do mapa: na pauta, a linha que falta entre a clave de Sol e a de Fá; no teclado, o Dó mais perto do centro (o do pontinho).',
  },
  {
    midi: 67,
    clef: 'treble',
    suffix: 'da clave',
    where: '2ª linha da clave de Sol',
    tip: 'A clave de Sol começa enrolando nessa linha — por isso ela se chama clave de Sol.',
  },
  {
    midi: 72,
    clef: 'treble',
    suffix: 'agudo',
    where: '3º espaço da clave de Sol (o espaço do meio)',
    tip: 'Uma oitava acima do Dó central: no teclado, o próximo Dó para a direita.',
  },
  {
    midi: 77,
    clef: 'treble',
    suffix: 'do topo',
    where: '5ª linha (a de cima) da clave de Sol',
    tip: 'Espelho do Sol da 1ª linha da clave de Fá: as duas linhas de fora do mapa.',
  },
  {
    midi: 53,
    clef: 'bass',
    suffix: 'da clave',
    where: '4ª linha da clave de Fá',
    tip: 'Os dois pontinhos da clave de Fá ficam um acima e outro abaixo dessa linha — por isso ela se chama clave de Fá.',
  },
  {
    midi: 48,
    clef: 'bass',
    suffix: 'grave',
    where: '2º espaço da clave de Fá',
    tip: 'Uma oitava abaixo do Dó central: no teclado, o próximo Dó para a esquerda.',
  },
  {
    midi: 43,
    clef: 'bass',
    suffix: 'do pé',
    where: '1ª linha (a de baixo) da clave de Fá',
    tip: 'Espelho do Fá da 5ª linha da clave de Sol: as duas linhas de fora do mapa.',
  },
];

export function landmarksOf(clef: GuideClef): Landmark[] {
  return LANDMARKS.filter((l) => l.clef === clef || l.clef === 'both').sort((a, b) => a.midi - b.midi);
}

export function landmarkAt(midi: number): Landmark | undefined {
  return LANDMARKS.find((l) => l.midi === midi);
}

export function landmarkName(l: Landmark, naming: NamingStyle): string {
  return `${midiName(l.midi, naming)} ${l.suffix}`;
}

const ORD = ['', '1ª', '2ª', '3ª', '4ª', '5ª'];
const ORDM = ['', '1º', '2º', '3º', '4º'];

/** Onde a nota fica na pauta, em palavras ("2ª linha", "3º espaço", "1ª linha suplementar de baixo"…). */
export function staffPlace(midi: number, clef: GuideClef): string {
  const rel = diatonic(midi) - BOTTOM_LINE[clef];
  if (rel >= 0 && rel <= 8) return rel % 2 === 0 ? `${ORD[rel / 2 + 1]} linha` : `${ORDM[(rel - 1) / 2 + 1]} espaço`;
  if (rel === -1) return 'logo abaixo da 1ª linha';
  if (rel === 9) return 'logo acima da 5ª linha';
  if (rel < 0) {
    const k = rel % 2 === 0 ? -rel / 2 : (-rel - 1) / 2;
    return rel % 2 === 0 ? `${ORD[k] ?? k + 'ª'} linha suplementar de baixo` : `abaixo da ${ORD[k] ?? k + 'ª'} linha suplementar de baixo`;
  }
  const k = rel % 2 === 0 ? (rel - 8) / 2 : (rel - 9) / 2;
  return rel % 2 === 0 ? `${ORD[k] ?? k + 'ª'} linha suplementar de cima` : `acima da ${ORD[k] ?? k + 'ª'} linha suplementar de cima`;
}

/** A nota-guia mais perto (em degraus); no empate, a da própria clave (dentro da pauta) ganha do Dó central. */
export function nearestLandmark(midi: number, clef: GuideClef): Landmark {
  const d = diatonic(midi);
  return landmarksOf(clef)
    .map((l) => ({ l, dist: Math.abs(diatonic(l.midi) - d), own: l.clef === clef ? 0 : 1 }))
    .sort((a, b) => a.dist - b.dist || a.own - b.own)[0].l;
}

/** Teclas brancas do caminho entre duas notas, incluindo as duas pontas. */
export function stepPath(from: number, to: number): number[] {
  const a = diatonic(from);
  const b = diatonic(to);
  const dir = b >= a ? 1 : -1;
  const out: number[] = [];
  for (let d = a; d !== b + dir; d += dir) out.push(whiteOf(d));
  return out;
}

export interface Explanation {
  landmark: Landmark;
  steps: number; // com sinal: + sobe, − desce
  path: number[];
  text: string;
}

/** Como achar a nota partindo da nota-guia mais perto. */
export function explain(midi: number, clef: GuideClef, naming: NamingStyle): Explanation {
  const landmark = nearestLandmark(midi, clef);
  const steps = diatonic(midi) - diatonic(landmark.midi);
  const path = stepPath(landmark.midi, midi);
  const lname = landmarkName(landmark, naming);
  let text: string;
  if (steps === 0) text = `É o ${lname}: ${landmark.where}. ${landmark.tip}`;
  else {
    const n = Math.abs(steps);
    const how =
      n === 1
        ? ' Um degrau (linha → espaço vizinho) é a tecla branca vizinha.'
        : n === 2
          ? ' Dois degraus (de linha para linha, ou de espaço para espaço) pulam uma tecla branca.'
          : '';
    text = `Parta do ${lname} (${landmark.where}) e ${steps > 0 ? 'suba' : 'desça'} ${n} ${n === 1 ? 'degrau' : 'degraus'}: ${path
      .map((m) => midiName(m, naming))
      .join(' → ')}.${how}`;
  }
  return { landmark, steps, path, text };
}

export interface GuideStage {
  id: string;
  title: string;
  desc: string;
}

export const STAGES: GuideStage[] = [
  { id: 'guias', title: 'Notas-guia', desc: 'Só as notas-guia: grave onde ficam e por quê.' },
  { id: 'vizinhas', title: 'Vizinhas', desc: 'As notas logo acima e abaixo de cada nota-guia (1 degrau = tecla vizinha).' },
  { id: 'saltos', title: 'Saltos', desc: 'Até 2 degraus das notas-guia (linha → linha = pula uma tecla).' },
  { id: 'pauta', title: 'Pauta inteira', desc: 'Todas as notas da pauta, partindo da nota-guia mais perto.' },
  { id: 'suplementares', title: 'Suplementares', desc: 'Também as notas acima e abaixo da pauta.' },
];

/** Degraus de cada clave: pauta (com o Dó central) e com as linhas suplementares. */
const RANGE: Record<GuideClef, { staff: [number, number]; ledger: [number, number] }> = {
  treble: { staff: [28, 39], ledger: [26, 42] }, // Dó4–Sol5 · Lá3–Dó6
  bass: { staff: [17, 28], ledger: [14, 30] }, // Fá2–Dó4 · Dó2–Mi4
};

/** Notas (teclas brancas) sorteadas em cada etapa. */
export function stagePool(clef: GuideClef, stage: number): number[] {
  const [lo, hi] = stage >= 4 ? RANGE[clef].ledger : RANGE[clef].staff;
  const ds = new Set<number>();
  if (stage >= 3) for (let d = lo; d <= hi; d++) ds.add(d);
  else {
    const reach = Math.min(stage, 2);
    for (const l of landmarksOf(clef)) {
      const c = diatonic(l.midi);
      for (let k = -reach; k <= reach; k++) if (c + k >= lo && c + k <= hi) ds.add(c + k);
    }
  }
  return [...ds].sort((a, b) => a - b).map(whiteOf);
}

/** Faixa de degraus mostrada/clicável na pauta para uma etapa. */
export function stageRange(clef: GuideClef, stage: number): [number, number] {
  return stage >= 4 ? RANGE[clef].ledger : RANGE[clef].staff;
}

export interface Attempt {
  ok: boolean;
  ms: number;
}

export const MASTERY = { window: 12, minCorrect: 11, maxMedianMs: 3500 };

/** Domínio da etapa: 11 de 12 certas e mediana de até 3,5 s (precisão e fluência, não só acertar devagar). */
export function mastered(attempts: Attempt[]): boolean {
  const last = attempts.slice(-MASTERY.window);
  if (last.length < MASTERY.window) return false;
  if (last.filter((a) => a.ok).length < MASTERY.minCorrect) return false;
  const ms = last.map((a) => a.ms).sort((a, b) => a - b);
  const med = (ms[5] + ms[6]) / 2;
  return med <= MASTERY.maxMedianMs;
}
