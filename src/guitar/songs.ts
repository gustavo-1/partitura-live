import { parseSong, type GuitarSong, type GuitarSongSpec } from './song';

/**
 * Músicas de violão do app — todas em domínio público (autor falecido há mais de 70 anos, ou
 * folclore), com arranjos próprios. Ver docs/plano-violao.md. A letra em português de Noite Feliz
 * (Frei Pedro Sinzig, morto em 1952) está em domínio público no Brasil desde 2023.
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
  // ---------- fase 2: unidades 4–6 ----------
  {
    id: 'g-estudo-quatro',
    title: 'Estudo: I–V–vi–IV',
    composer: 'Estudo do app',
    description: 'Sol, Ré, Mi menor e Dó em laço: a progressão mais tocada do pop, sem letra, para treinar a batida.',
    level: 2,
    tempo: 76,
    time: '4/4',
    key: 'G',
    pattern: 'pop',
    patterns: ['pop', 't4', 'colcheias', 'abafado'],
    collection: 'estudo',
    tags: ['4 acordes', 'estudo'],
    sections: [{ lines: ['|[G] |[D] |[Em] |[C]', '|[G] |[D] |[Em] |[C]', '|[G] |[D] |[Em] |[C]', '|[G] |[D] |[C] |[G]'] }],
  },
  {
    id: 'g-saints',
    title: 'When the Saints Go Marching In',
    composer: 'Spiritual afro-americano (tradicional)',
    description: 'O clássico de Nova Orleans com Sol, Sol com sétima, Dó e Ré com sétima. Ótima para colcheias.',
    level: 2,
    tempo: 100,
    time: '4/4',
    key: 'G',
    pattern: 'colcheias',
    patterns: ['colcheias', 't4', 'pop'],
    collection: 'mundo',
    lang: 'en',
    tags: ['colcheias', 'famosa'],
    sections: [
      {
        lines: [
          'Oh, when the |[G]saints |go marching |in, |oh, when the',
          '|saints |go marching |[D7]in, |oh, Lord, I',
          '|[G]want |[G7]to be in that |[C]number, |when the',
          '|[G]saints go |[D7]marching |[G]in. |',
        ],
      },
    ],
  },
  {
    id: 'g-red-river',
    title: 'Red River Valley',
    composer: 'Canção de caubói (tradicional, séc. XIX)',
    description: 'Sol, Ré com sétima e Dó, com acordes longos: bom para firmar a batida do pop ou a abafada.',
    level: 2,
    tempo: 88,
    time: '4/4',
    key: 'G',
    pattern: 'pop',
    patterns: ['pop', 'colcheias', 'abafado', 'baixo-alternado'],
    collection: 'mundo',
    lang: 'en',
    tags: ['folk', 'acordes longos'],
    sections: [
      {
        name: 'Verso',
        lines: [
          'From this |[G]valley they |say you are |going, we |will',
          '|miss your bright |eyes and sweet |[D7]smile, for they |say you are',
          '|taking the |[G]sunshine that |has |[C]brightened our',
          '|[D7]pathway a- |[G]while. | |',
        ],
      },
      {
        name: 'Refrão',
        lines: [
          'Come and |[G]sit by my |side if you |love me, do |not',
          '|hasten to |bid me a- |[D7]dieu, but re- |[G]member the',
          '|Red River |[C]Valley and the |[D7]cowboy who |loved you so',
          '|[G]true. | | |',
        ],
      },
    ],
  },
  {
    id: 'g-marcha-soldado',
    title: 'Marcha Soldado',
    composer: 'Tradicional (cantiga de roda)',
    description: 'A marchinha das brincadeiras de criança: Ré e Lá com sétima, “tum, tum-tchá”.',
    level: 2,
    tempo: 100,
    time: '2/4',
    key: 'D',
    pattern: 'marchinha',
    patterns: ['marchinha', 't2'],
    collection: 'brasil',
    lang: 'pt',
    tags: ['marchinha', 'roda'],
    sections: [
      {
        lines: [
          '|[D]Marcha sol- |dado, ca- |beça de pa- |[A7]pel; se não mar-',
          '|char di- |reito, vai |preso pro quar- |[D]tel.',
          '|[D]O quartel pe- |gou fogo, a po- |lícia deu si- |[A7]nal: a-',
          '|code, acode, a- |code a ban- |deira nacio- |[D]nal.',
        ],
      },
    ],
  },
  {
    // letra em português de Frei Pedro Sinzig (1876–1952): domínio público no Brasil desde 2023
    id: 'g-noite-feliz',
    title: 'Noite Feliz',
    composer: 'Franz X. Gruber (música, 1818) · letra em português de Frei Pedro Sinzig',
    description: 'A canção de Natal mais cantada do mundo, em valsa: Sol, Ré com sétima e Dó.',
    level: 2,
    tempo: 90,
    time: '3/4',
    key: 'G',
    pattern: 'valsa',
    patterns: ['valsa', 't3', 'arpejo-3'],
    collection: 'brasil',
    lang: 'pt',
    tags: ['3/4', 'valsa', 'natal'],
    sections: [
      {
        lines: [
          '|[G]Noite fe- |liz! |Noite fe- |liz!',
          '|[D7]Ó Se- |nhor, |[G]Deus de a- |mor,',
          '|[C]Pobrezi- |nho nasceu |[G]em Be- |lém.',
          '|[C]Eis na la- |pa Jesus, |[G]nosso |bem!',
          '|[D7]Dorme em |paz, ó Je- |[G]sus! |',
          '|[G]Dorme em |[D7]paz, ó Je- |[G]sus! |',
        ],
      },
    ],
  },
  {
    id: 'g-cravo-rosa',
    title: 'O Cravo e a Rosa',
    composer: 'Tradicional (cantiga de roda)',
    description: 'Sol e Ré com sétima na toada: polegar no baixo no 1 e no 3, batida no 2 e no 4.',
    level: 2,
    tempo: 80,
    time: '4/4',
    key: 'G',
    pattern: 'toada',
    patterns: ['toada', 't4', 'pop'],
    collection: 'brasil',
    lang: 'pt',
    tags: ['toada', 'roda'],
    sections: [
      {
        lines: [
          '|[G]O cravo bri- |gou com a [D7]rosa, de- |baixo de uma |sa-[G]cada.',
          '|[G]O cravo sa- |iu fe-[D7]rido e a |rosa despeda- |[G]çada.',
          '|[G]O cravo fi- |cou do-[D7]ente, a |rosa foi visi- |[G]tar.',
          '|[G]O cravo te- |ve um des-[D7]maio e a |rosa pôs-se a cho- |[G]rar.',
        ],
      },
    ],
  },
  {
    id: 'g-greensleeves',
    title: 'Greensleeves',
    composer: 'Tradicional inglesa (séc. XVI)',
    description: 'Lá menor, Sol, Mi e Dó em 3/4: o primeiro dedilhado de uma música inteira.',
    level: 3,
    tempo: 80,
    time: '3/4',
    key: 'Am',
    pattern: 'arpejo-3',
    patterns: ['arpejo-3', 't3', 'valsa'],
    collection: 'mundo',
    lang: 'en',
    tags: ['3/4', 'dedilhado', 'famosa'],
    sections: [
      {
        name: 'Verso',
        lines: [
          'A- |[Am]las, my |[G]love, you |[Am]do me |[E]wrong to',
          '|[Am]cast me |[G]off dis- |[Am]court- [E@3]eous- |[Am]ly. For',
          '|[Am]I have |[G]loved you |[Am]well and |[E]long, de-',
          '|[Am]lighting |[G]in your |[E]compa- |[Am]ny.',
        ],
      },
      {
        name: 'Refrão',
        lines: [
          '|[C]Greensleeves was |[G]all my |[Am]joy, |[E]and',
          '|[C]Greensleeves was |[G]my de- |[Am]light, [E@3] |[Am]',
          '|[C]Greensleeves was my |[G]heart of |[Am]gold, |[E]and',
          '|[C]who but my |[G]lady |[Am]Green- [E@3] |[Am]sleeves?',
        ],
      },
    ],
  },
  {
    id: 'g-scarborough',
    title: 'Scarborough Fair',
    composer: 'Balada tradicional inglesa',
    description: 'Lá menor, Sol, Dó e Ré em dedilhado de 3 tempos: o Ré maior dá a cor antiga da melodia.',
    level: 3,
    tempo: 84,
    time: '3/4',
    key: 'Am',
    pattern: 'arpejo-3',
    patterns: ['arpejo-3', 't3', 'valsa'],
    collection: 'mundo',
    lang: 'en',
    tags: ['3/4', 'dedilhado'],
    sections: [
      {
        lines: [
          'Are you |[Am]going to |[G]Scarborough |[Am]Fair? |',
          '|[C]Parsley, |[Am]sage, rose- |[D]mary and |[Am]thyme. Re-',
          '|[Am]member |[C]me to one |[G]who lives |[Am]there, she',
          '|[G]once was a |[Am]true love of |[G]mine. |[Am]',
        ],
      },
      {
        lines: [
          'Tell her to |[Am]make me a |[G]cambric |[Am]shirt, |',
          '|[C]Parsley, |[Am]sage, rose- |[D]mary and |[Am]thyme, with-',
          '|[Am]out no |[C]seams nor |[G]needle- |[Am]work, then',
          "|[G]she'll be a |[Am]true love of |[G]mine. |[Am]",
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
