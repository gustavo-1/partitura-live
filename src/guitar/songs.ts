import { parseSong, type GuitarSong, type GuitarSongSpec } from './song';

/**
 * Músicas de violão do app — todas em domínio público no Brasil e nos EUA (autor falecido há mais
 * de 70 anos, ou folclore), com arranjos próprios. Ver docs/plano-violao.md.
 * Para músicas com direitos autorais: importar a cifra (fica na conta da pessoa) ou tocar junto
 * com a gravação original.
 */
const SPECS: GuitarSongSpec[] = [
  {
    id: 'g-ode-alegria',
    title: 'Ode à Alegria (melodia)',
    composer: 'L. van Beethoven (9ª Sinfonia)',
    description: 'Primeira melodia na tablatura: só as cordas 1 e 2, casas 0 a 3.',
    level: 1,
    tempo: 76,
    time: '4/4',
    key: 'C',
    pattern: 't4',
    collection: 'estudo',
    tags: ['tablatura', 'melodia'],
    sections: [{ name: 'Acompanhamento', lines: ['|[C] |[G] |[C] |[G]', '|[C] |[G] |[C] |[G] [C@3]'] }],
    tab: '1/0q 1/0 1/1 1/3 | 1/3 1/1 1/0 2/3 | 2/1 2/1 2/3 1/0 | 1/0q. 2/3e 2/3h | 1/0q 1/0 1/1 1/3 | 1/3 1/1 1/0 2/3 | 2/1 2/1 2/3 1/0 | 2/3q. 2/1e 2/1h',
  },
  {
    id: 'g-ciranda',
    title: 'Ciranda, Cirandinha',
    composer: 'Tradicional (cantiga de roda)',
    description: 'Dois acordes, Ré e Lá com sétima, e uma troca de cada vez.',
    level: 1,
    tempo: 92,
    time: '2/4',
    key: 'D',
    pattern: 't2',
    patterns: ['t2', 'marchinha'],
    collection: 'brasil',
    lang: 'pt',
    tags: ['2 acordes', 'roda'],
    sections: [
      {
        lines: [
          '|[D]Ciranda, |cirandinha, |vamos todos |[A7]cirandar,',
          '|[A7]Vamos dar a |meia volta, |volta e meia |[D]vamos dar.',
          '|[D]O anel que |tu me destes |era vidro e se |[A7]quebrou,',
          '|[A7]O amor que |tu me tinhas |era pouco e se |[D]acabou.',
        ],
      },
    ],
  },
  {
    id: 'g-abre-alas',
    title: 'Ó Abre Alas',
    composer: 'Chiquinha Gonzaga (1899)',
    description: 'A primeira marchinha de carnaval. Sol e Ré com sétima.',
    level: 1,
    tempo: 96,
    time: '2/4',
    key: 'G',
    pattern: 't2',
    patterns: ['t2', 'marchinha'],
    collection: 'brasil',
    lang: 'pt',
    tags: ['2 acordes', 'marchinha', 'carnaval'],
    sections: [
      {
        lines: [
          '|[G]Ó abre |alas, que eu |quero pas- |sar,',
          '|[D7]Ó abre |alas, que eu |quero pas- |[G]sar.',
          '|[G]Eu sou da |Lira, não |posso ne- |gar,',
          '|[D7]Eu sou da |Lira, não |posso ne- |[G]gar.',
          '|[G]Rosa de |Ouro é que |vai ga- |nhar,',
          '|[D7]Rosa de |Ouro é que |vai ga- |[G]nhar.',
        ],
      },
    ],
  },
  {
    id: 'g-peixe-vivo',
    title: 'Peixe Vivo',
    composer: 'Tradicional (Minas Gerais)',
    description: 'Ré, Lá com sétima, Sol e Ré com sétima — e trocas no meio do compasso.',
    level: 2,
    tempo: 84,
    time: '2/4',
    key: 'D',
    pattern: 't2',
    patterns: ['t2', 'marchinha'],
    collection: 'brasil',
    lang: 'pt',
    tags: ['4 acordes', 'cantiga'],
    sections: [
      {
        lines: [
          '|[D]Como pode o |peixe [A7]vivo |viver fora da |água [D]fria?',
          '|[D]Como pode o |peixe [A7]vivo |viver fora da |água [D]fria?',
          '|[D7]Como pode- |[G]rei viver, |como pode- |rei [D]viver',
          '|[A7]sem a tua, |[D]sem a tua, |[A7]sem a tua compa- |[D]nhia?',
        ],
      },
      {
        name: 'Verso 2',
        lines: [
          '|[D]Os pastores |desta [A7]aldeia |já me fazem |zomba[D]ria',
          '|[D7]por me verem |[G]assim chorando |sem a tua |compa[D]nhia,',
          '|[A7]sem a tua, |[D]sem a tua, |[A7]sem a tua compa- |[D]nhia.',
        ],
      },
    ],
  },
  {
    id: 'g-amazing-grace',
    title: 'Amazing Grace',
    composer: 'John Newton (letra, 1779) · melodia “New Britain” (tradicional)',
    description: 'Valsa em 3/4 com Sol, Dó, Ré e Mi menor: polegar no baixo e duas batidas.',
    level: 2,
    tempo: 80,
    time: '3/4',
    key: 'G',
    pattern: 'valsa',
    patterns: ['valsa', 't3', 'arpejo-3'],
    collection: 'mundo',
    lang: 'en',
    tags: ['3/4', 'valsa', 'famosa'],
    sections: [
      {
        lines: [
          'A- |[G]mazing |grace, how |[C]sweet the |[G]sound that',
          '|[G]saved a |wretch like |[D]me. |I',
          '|[G]once was |lost, but |[C]now am |[G]found, was',
          '|[Em]blind, but |[D]now I |[G]see.',
        ],
      },
    ],
  },
  {
    id: 'g-oh-susanna',
    title: 'Oh! Susanna',
    composer: 'Stephen Foster (1848)',
    description: 'Sol, Dó e Ré: os três acordes do I–IV–V, com trocas no meio do compasso.',
    level: 2,
    tempo: 92,
    time: '4/4',
    key: 'G',
    pattern: 't4',
    patterns: ['t4', 'pop', 'baixo-alternado'],
    collection: 'mundo',
    lang: 'en',
    tags: ['I–IV–V', 'folk'],
    sections: [
      {
        name: 'Verso',
        lines: [
          'I |[G]come from Alabama with a |banjo on my [D]knee, I\'m |[G]goin\' to Louisiana, my |[D]true love for to [G]see.',
          'It |[G]rained all night the day I |left, the weather it was [D]dry, the |[G]sun so hot I froze to death, Su- |[D]sanna, don\'t you [G]cry.',
        ],
      },
      {
        name: 'Refrão',
        lines: ['|[C]Oh! Susanna, oh |[G]don\'t you cry for [D]me, for I |[G]come from Alabama with a |[D]banjo on my [G]knee.'],
      },
    ],
  },
  {
    id: 'g-will-the-circle',
    title: 'Will the Circle Be Unbroken',
    composer: 'Ada R. Habershon (letra, 1907) · Charles H. Gabriel (música)',
    description: 'Sol, Dó e Ré em 4/4, sem pressa: ótima para a batida do pop.',
    level: 2,
    tempo: 88,
    time: '4/4',
    key: 'G',
    pattern: 't4',
    patterns: ['t4', 'pop', 'baixo-alternado'],
    collection: 'mundo',
    lang: 'en',
    tags: ['I–IV–V', 'hino'],
    sections: [
      {
        name: 'Refrão',
        lines: ['|[G]Will the circle |be unbroken, |[C]by and by, by and |[G]by?', '|[G]Is a better |home awaiting |[D]in the sky, in the |[G]sky?'],
      },
      {
        name: 'Verso',
        lines: ['|[G]There are loved ones |in the glory, |[C]whose dear forms you |[G]often miss;', '|[G]When you close your |earthly story, |[D]will you join them |[G]in their bliss?'],
      },
      {
        name: 'Refrão',
        lines: ['|[G]Will the circle |be unbroken, |[C]by and by, by and |[G]by?', '|[G]Is a better |home awaiting |[D]in the sky, in the |[G]sky?'],
      },
    ],
  },
  {
    id: 'g-swing-low',
    title: 'Swing Low, Sweet Chariot',
    composer: 'Spiritual afro-americano (Wallace Willis, séc. XIX)',
    description: 'Sol, Dó e Ré com sétima, devagar e com trocas no meio do compasso.',
    level: 2,
    tempo: 72,
    time: '4/4',
    key: 'G',
    pattern: 't4',
    patterns: ['t4', 'pop'],
    collection: 'mundo',
    lang: 'en',
    tags: ['I–IV–V', 'spiritual'],
    sections: [
      {
        name: 'Refrão',
        lines: [
          '|[G]Swing low, [C]sweet |[G]chariot, |comin\' for to |[D7]carry me home.',
          '|[G]Swing low, [C]sweet |[G]chariot, |comin\' for to [D7]carry me |[G]home.',
        ],
      },
      {
        name: 'Verso',
        lines: [
          'I |[G]looked over Jordan, and |[C]what did I [G]see, |comin\' for to |[D7]carry me home?',
          'A |[G]band of angels |[C]comin\' after [G]me, |comin\' for to [D7]carry me |[G]home.',
        ],
      },
    ],
  },
];

let cache: GuitarSong[] | null = null;

export function guitarSongs(): GuitarSong[] {
  cache ??= SPECS.map(parseSong);
  return cache;
}

export function guitarSong(id: string): GuitarSong | undefined {
  return guitarSongs().find((s) => s.id === id);
}

export function guitarSpecs(): readonly GuitarSongSpec[] {
  return SPECS;
}

export const isGuitarSongId = (id: string) => id.startsWith('g-');
