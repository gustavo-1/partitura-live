/**
 * Trilha do violão (fase 1: unidades 1–3). Princípios (ver docs/plano-violao.md):
 *  - ouvir e ver o modelo antes de tocar;
 *  - cada troca de acorde treinada sozinha (minuto de trocas) antes de entrar na música;
 *  - batida em movimento constante, contando "1 e 2 e" em voz alta;
 *  - músicas reais desde a 2ª unidade; aquecimento com acordes de lições anteriores.
 */

export type GActivity =
  | { type: 'info'; title?: string; text: string; chords?: string[]; pattern?: string; tab?: string; strings?: boolean }
  | { type: 'quiz'; question: string; options: string[]; answer: number; explain?: string; chord?: string; pattern?: string; tab?: string }
  | { type: 'tune'; text?: string }
  | { type: 'chord'; chord: string; text?: string }
  | { type: 'changes'; a: string; b: string; seconds?: number; text?: string }
  | { type: 'strum'; pattern: string; chords: string[]; tempo: number; text?: string }
  | { type: 'song'; songId: string; text?: string };

export interface GLesson {
  id: string;
  title: string;
  summary: string;
  /** acordes ensinados nesta lição (para o aquecimento das próximas) */
  teaches?: string[];
  activities: GActivity[];
}

export interface GUnit {
  id: string;
  title: string;
  description: string;
  color: string;
  lessons: GLesson[];
}

export const GUITAR_CURRICULUM: GUnit[] = [
  {
    id: 'vu1',
    title: 'Primeiros passos',
    description: 'O violão, as cordas, a afinação e como ler diagramas e tablatura.',
    color: '#f59e0b',
    lessons: [
      {
        id: 'v-1-1',
        title: 'Conheça o violão',
        summary: 'Partes, postura e os nomes dos dedos da mão direita.',
        activities: [
          {
            type: 'info',
            title: 'Seis cordas, muitas casas',
            text: 'O violão tem **6 cordas**. A mais grossa (a de cima, quando você segura o violão) é a **6ª corda**; a mais fina (a de baixo) é a **1ª**.\n\nNo braço, as barrinhas de metal são os **trastes**; o espaço entre dois trastes é uma **casa**. A mão esquerda aperta as cordas nas casas; a mão direita toca as cordas sobre a boca do violão.',
            strings: true,
          },
          {
            type: 'info',
            title: 'Postura',
            text: 'Sente na frente da cadeira, com o violão apoiado na **perna direita** e encostado no corpo; o braço do violão aponta um pouco para cima.\n\nOmbros e punhos soltos: tocar não precisa de força. Na mão esquerda, use a **ponta dos dedos**, logo atrás do traste — assim o som sai limpo com pouca força.',
          },
          {
            type: 'info',
            title: 'Os dedos da mão direita',
            text: 'Nos dedilhados, cada dedo da mão direita tem uma letra: **p** = polegar, **i** = indicador, **m** = médio, **a** = anelar.\n\nO polegar toca os **baixos** (6ª, 5ª e 4ª cordas); i, m e a tocam as **agudas** (3ª, 2ª e 1ª). Na batida, você pode usar o indicador (as unhas para baixo, a ponta para cima) ou o polegar.',
          },
          { type: 'quiz', question: 'Qual é a 1ª corda?', options: ['A mais grossa', 'A mais fina', 'A do meio'], answer: 1, explain: 'A numeração começa pela mais fina (som agudo): 1ª. A mais grossa é a 6ª.' },
          { type: 'quiz', question: 'O que é uma “casa”?', options: ['O espaço entre dois trastes', 'O furo redondo do violão', 'A peça onde se gira para afinar'], answer: 0 },
          { type: 'quiz', question: 'Na mão direita, a letra “p” é…', options: ['o polegar', 'o mínimo', 'a palheta'], answer: 0 },
        ],
      },
      {
        id: 'v-1-2',
        title: 'Nomes das cordas e afinação',
        summary: 'Mi, Lá, Ré, Sol, Si, Mi — e o afinador.',
        activities: [
          {
            type: 'info',
            title: 'Mi, Lá, Ré, Sol, Si, Mi',
            text: 'Da mais grossa (6ª) para a mais fina (1ª), as cordas soltas são: **Mi, Lá, Ré, Sol, Si, Mi**. Nas cifras elas aparecem pelas letras: **E, A, D, G, B, E**.\n\nToque em cada corda abaixo para ouvir o som dela.',
            strings: true,
          },
          { type: 'tune', text: 'Antes de tocar, afine. Toque cada corda solta, uma de cada vez, e gire a tarraxa até o ponteiro ficar no meio (verde).' },
          { type: 'quiz', question: 'Qual é a 5ª corda?', options: ['Lá', 'Ré', 'Mi'], answer: 0 },
          { type: 'quiz', question: 'Qual é a 3ª corda?', options: ['Si', 'Sol', 'Ré'], answer: 1 },
          { type: 'quiz', question: 'A corda estava “grave demais” no afinador. O que fazer?', options: ['Apertar a tarraxa (esticar a corda)', 'Afrouxar a tarraxa', 'Tocar mais forte'], answer: 0, explain: 'Corda mais esticada = som mais agudo. Aperte devagar, ouvindo.' },
        ],
      },
      {
        id: 'v-1-3',
        title: 'Lendo diagrama e tablatura',
        summary: 'Os dois desenhos que mostram onde pôr os dedos.',
        activities: [
          {
            type: 'info',
            title: 'Diagrama de acorde',
            text: 'É o braço do violão em pé: as linhas **verticais são as cordas** (6ª à esquerda, 1ª à direita) e as **horizontais são os trastes**; a linha grossa em cima é o começo do braço.\n\nA bolinha mostra onde apertar e o número diz **qual dedo**: **1** indicador, **2** médio, **3** anelar, **4** mínimo. **○** = corda solta (toca sem apertar). **×** = não tocar essa corda.',
            chords: ['Em', 'D'],
          },
          {
            type: 'info',
            title: 'Tablatura',
            text: 'Na tablatura, cada linha é uma corda — **a de cima é a 1ª** (a mais fina). O número diz a **casa**: 0 = corda solta, 3 = terceira casa.\n\nAs hastes embaixo dos números mostram o **ritmo**, como na partitura: semínima (um tempo), mínima (dois)… Tablatura sem ritmo não diz quanto tempo cada nota dura — por isso aqui ela sempre vem com as hastes.',
            tab: '1/0q 1/1 1/3 2/3 | 2/1h 2/0h',
          },
          { type: 'quiz', question: 'No diagrama de Mi menor, quais dedos apertam as cordas?', options: ['Médio (2) e anelar (3)', 'Indicador (1) e médio (2)', 'Só o indicador (1)'], answer: 0, chord: 'Em' },
          { type: 'quiz', question: 'No diagrama de Ré, o “×” nas duas primeiras cordas da esquerda quer dizer…', options: ['Não tocar a 6ª e a 5ª cordas', 'Apertar com o dedo 10', 'Tocar mais forte'], answer: 0, chord: 'D' },
          { type: 'quiz', question: 'Na tablatura, um 3 na linha de cima é…', options: ['1ª corda, casa 3', '6ª corda, casa 3', '3ª corda solta'], answer: 0, tab: '1/3w' },
        ],
      },
      {
        id: 'v-1-4',
        title: 'Primeiras notas: cordas 1 e 2',
        summary: 'Uma melodia inteira na tablatura, só com as duas cordas mais finas.',
        activities: [
          {
            type: 'info',
            title: 'Um dedo por casa',
            text: 'Para começar, uma regra simples: **casa 1 = dedo 1, casa 3 = dedo 3**.\n\nNa **1ª corda**: solta = Mi, casa 1 = Fá, casa 3 = Sol. Na **2ª corda**: solta = Si, casa 1 = Dó, casa 3 = Ré.\n\nToque com o polegar ou com o indicador da mão direita, uma nota de cada vez, deixando soar.',
            tab: '1/0q 1/1 1/3 r | 2/0q 2/1 2/3 r',
          },
          { type: 'song', songId: 'g-ode-alegria', text: 'Primeiro ouça; depois use “Nota a nota”: o app espera você tocar cada nota (pelo microfone) antes de seguir.' },
          { type: 'quiz', question: 'Na 2ª corda, a casa 1 é…', options: ['Dó', 'Fá', 'Si'], answer: 0, tab: '2/1w' },
        ],
      },
    ],
  },
  {
    id: 'vu2',
    title: 'Primeiros acordes',
    description: 'Mi menor, Ré e Lá com sétima, a batida que não para e a primeira música.',
    color: '#10b981',
    lessons: [
      {
        id: 'v-2-1',
        title: 'Mi menor e a primeira batida',
        summary: 'Dois dedos, seis cordas — e a mão que sobe e desce sem parar.',
        teaches: ['Em'],
        activities: [
          { type: 'chord', chord: 'Em', text: 'Dedo 2 na casa 2 da 5ª corda, dedo 3 na casa 2 da 4ª. Todas as cordas soam. Ouça primeiro, depois monte e toque corda por corda.' },
          {
            type: 'info',
            title: 'A mão que não para',
            text: 'A mão direita funciona como um **pêndulo**: desce em todo tempo (**1, 2, 3, 4**) e sobe em todo “**e**”, mesmo quando não toca. Assim o ritmo fica firme e, mais tarde, qualquer batida vira só uma questão de **quando encostar** nas cordas.\n\nConte em voz alta: “**1 e 2 e 3 e 4 e**”. Para baixo nos números; nos “e” a mão sobe no ar (seta apagada).',
            pattern: 't4',
          },
          { type: 'strum', pattern: 't4', chords: ['Em', 'Em', 'Em', 'Em'], tempo: 70, text: 'Ouça, depois toque junto contando alto. Foco no som: todas as cordas soando, sem trastejar.' },
        ],
      },
      {
        id: 'v-2-2',
        title: 'Ré maior',
        summary: 'Três dedos em triângulo, só as 4 cordas mais finas.',
        teaches: ['D'],
        activities: [
          { type: 'chord', chord: 'D', text: 'Um triângulo: dedo 1 na casa 2 da 3ª corda, dedo 3 na casa 3 da 2ª, dedo 2 na casa 2 da 1ª. Toque só da 4ª corda para baixo (as duas grossas ficam de fora).' },
          { type: 'strum', pattern: 't4', chords: ['D', 'D', 'D', 'D'], tempo: 70, text: 'Mesma batida, agora com Ré. Comece a batida na 4ª corda.' },
          { type: 'quiz', question: 'No Ré, quais cordas você toca?', options: ['Da 4ª à 1ª', 'Todas as seis', 'Só a 1ª e a 2ª'], answer: 0, chord: 'D' },
        ],
      },
      {
        id: 'v-2-3',
        title: 'Lá com sétima e a primeira troca',
        summary: 'Dois dedos e o minuto de trocas.',
        teaches: ['A7'],
        activities: [
          { type: 'chord', chord: 'A7', text: 'Dedo 2 na casa 2 da 4ª corda, dedo 3 na casa 2 da 2ª. Toque da 5ª corda para baixo.' },
          {
            type: 'info',
            title: 'Treine a troca, não só o acorde',
            text: 'O difícil não é cada acorde: é **trocar de um para o outro sem parar a batida**. Por isso vamos treinar a troca sozinha: Ré → Lá com sétima → Ré…, o mais limpo que conseguir, durante **um minuto**.\n\nDicas: mova os dedos **juntos**, como um bloco; olhe para onde os dedos vão, não para onde estão; e prefira trocar devagar e certo a rápido e sujo.',
            chords: ['D', 'A7'],
          },
          { type: 'changes', a: 'D', b: 'A7', seconds: 60 },
          { type: 'strum', pattern: 't4', chords: ['D', 'D', 'A7', 'A7', 'D', 'D', 'A7', 'D'], tempo: 66, text: 'Agora com a batida: dois compassos de cada. Troque no “4 e” — a mão direita não para.' },
        ],
      },
      {
        id: 'v-2-4',
        title: 'Ciranda, Cirandinha',
        summary: 'A primeira música inteira, com Ré e Lá com sétima.',
        activities: [
          { type: 'song', songId: 'g-ciranda', text: 'Ouça uma vez acompanhando a cifra. Depois “Tocar junto”, cantando. Se a troca atrasar, baixe o bpm.' },
          { type: 'quiz', question: 'Em “vamos todos cirandar”, a troca vai para…', options: ['Lá com sétima (A7)', 'Mi menor (Em)', 'Sol (G)'], answer: 0 },
        ],
      },
      {
        id: 'v-2-5',
        title: 'Dedos doloridos e trocas no ar',
        summary: 'O que é normal nas primeiras semanas e como treinar sem violão.',
        activities: [
          {
            type: 'info',
            title: 'É normal doer um pouco',
            text: 'Nas primeiras semanas a ponta dos dedos fica sensível: a pele está engrossando (calo). Isso passa. Enquanto isso:\n\n• Pratique **pouco e todo dia** (10–15 minutos rendem mais do que uma hora no fim de semana).\n• Pare se doer de verdade ou se aparecer bolha.\n• Aperte só o suficiente: logo atrás do traste, o som sai limpo com pouca força.',
          },
          {
            type: 'info',
            title: 'Treino mental: trocas no ar',
            text: 'Imaginar o movimento com atenção também treina (com efeito menor que tocar, mas real). Sem o violão: faça o formato do Ré na mão, depois o do Lá com sétima, no ar, devagar, “vendo” as casas.\n\nOu ouça a música e imagine os dedos trocando no momento certo.',
            chords: ['D', 'A7', 'Em'],
          },
          { type: 'changes', a: 'Em', b: 'D', seconds: 60 },
          { type: 'quiz', question: 'O que rende mais nas primeiras semanas?', options: ['10–15 minutos todo dia', 'Uma hora só no sábado', 'Tocar até doer muito'], answer: 0 },
        ],
      },
    ],
  },
  {
    id: 'vu3',
    title: 'Sol, Dó e Ré',
    description: 'Os três acordes que tocam centenas de músicas, a valsa e as primeiras músicas famosas.',
    color: '#6366f1',
    lessons: [
      {
        id: 'v-3-1',
        title: 'Sol maior',
        summary: 'Três dedos espalhados, todas as cordas.',
        teaches: ['G'],
        activities: [
          { type: 'chord', chord: 'G', text: 'Dedo 2 na casa 3 da 6ª corda, dedo 1 na casa 2 da 5ª, dedo 3 na casa 3 da 1ª. Todas as cordas soam.' },
          { type: 'strum', pattern: 't4', chords: ['G', 'G', 'G', 'G'], tempo: 70 },
          { type: 'changes', a: 'G', b: 'D', seconds: 60 },
        ],
      },
      {
        id: 'v-3-2',
        title: 'Ré com sétima e Ó Abre Alas',
        summary: 'Uma marchinha de 1899 com dois acordes.',
        teaches: ['D7'],
        activities: [
          { type: 'chord', chord: 'D7', text: 'Um triângulo invertido: dedo 2 na casa 2 da 3ª corda, dedo 1 na casa 1 da 2ª, dedo 3 na casa 2 da 1ª. Da 4ª corda para baixo.' },
          { type: 'changes', a: 'G', b: 'D7', seconds: 60 },
          { type: 'song', songId: 'g-abre-alas', text: 'Chiquinha Gonzaga compôs esta marchinha em 1899 — a primeira do carnaval. Comece com “Só nos tempos”; depois experimente a batida de marchinha.' },
        ],
      },
      {
        id: 'v-3-3',
        title: 'Dó maior',
        summary: 'Uma escadinha: casas 1, 2 e 3.',
        teaches: ['C'],
        activities: [
          { type: 'chord', chord: 'C', text: 'Dedo 3 na casa 3 da 5ª corda, dedo 2 na casa 2 da 4ª, dedo 1 na casa 1 da 2ª. Não toque a 6ª corda.' },
          { type: 'changes', a: 'C', b: 'G', seconds: 60 },
          { type: 'strum', pattern: 't4', chords: ['G', 'G', 'C', 'C', 'G', 'G', 'C', 'G'], tempo: 66 },
        ],
      },
      {
        id: 'v-3-4',
        title: 'Valsa: polegar e batida',
        summary: 'Três tempos: baixo, tchá, tchá — e Amazing Grace.',
        activities: [
          {
            type: 'info',
            title: 'Baixo e batida',
            text: 'Na valsa, o compasso tem **3 tempos**. No 1, o **polegar** toca só o **baixo** do acorde (a corda mais grossa que faz parte dele); no 2 e no 3, duas batidas para baixo: “**baixo, tchá, tchá**”.\n\nO baixo muda com o acorde: no Sol é a 6ª corda; no Dó, a 5ª; no Ré, a 4ª.',
            pattern: 'valsa',
            chords: ['G', 'C', 'D'],
          },
          { type: 'strum', pattern: 'valsa', chords: ['G', 'G', 'C', 'G', 'G', 'G', 'D', 'D'], tempo: 80 },
          { type: 'song', songId: 'g-amazing-grace', text: 'Um hino conhecido no mundo todo, com Sol, Dó, Ré e Mi menor.' },
        ],
      },
      {
        id: 'v-3-5',
        title: 'I–IV–V: três acordes, centenas de músicas',
        summary: 'Sol, Dó e Ré juntos — e Oh! Susanna.',
        activities: [
          {
            type: 'info',
            title: 'A família de Sol',
            text: 'Sol, Dó e Ré formam a “família” do tom de Sol: são o **I**, o **IV** e o **V** graus. Essa combinação aparece em centenas de músicas — do folk ao rock e ao forró.\n\nQuando você souber trocar bem entre os três, muitas músicas que você conhece ficam tocáveis (com o capotraste, até em outros tons).',
            chords: ['G', 'C', 'D'],
          },
          { type: 'changes', a: 'C', b: 'D', seconds: 60 },
          { type: 'song', songId: 'g-oh-susanna', text: 'Aqui o Ré entra no meio do compasso: troque no “2 e”.' },
        ],
      },
      {
        id: 'v-3-6',
        title: 'Will the Circle Be Unbroken',
        summary: 'Sol, Dó e Ré sem pressa — e a batida do pop, se quiser.',
        activities: [
          { type: 'song', songId: 'g-will-the-circle', text: 'Comece com “Só nos tempos”. Quando estiver firme, experimente a “Batida do pop” — a mão continua no mesmo pêndulo.' },
        ],
      },
      {
        id: 'v-3-7',
        title: 'Swing Low, Sweet Chariot',
        summary: 'Trocas no meio do compasso, devagar.',
        activities: [{ type: 'song', songId: 'g-swing-low', text: 'O Dó entra no “3” do primeiro compasso: troque e volte para o Sol logo em seguida.' }],
      },
      {
        id: 'v-3-8',
        title: 'Peixe Vivo',
        summary: 'Ré, Lá com sétima, Ré com sétima e Sol numa cantiga mineira.',
        activities: [
          { type: 'changes', a: 'D7', b: 'G', seconds: 60 },
          { type: 'song', songId: 'g-peixe-vivo', text: 'As trocas caem no meio do compasso (no “2”). Cante junto — ajuda a sentir onde o acorde muda.' },
        ],
      },
    ],
  },
];

export function allGuitarLessons(): { unit: GUnit; lesson: GLesson; index: number }[] {
  const out: { unit: GUnit; lesson: GLesson; index: number }[] = [];
  for (const unit of GUITAR_CURRICULUM) for (const lesson of unit.lessons) out.push({ unit, lesson, index: out.length });
  return out;
}

export function findGuitarLesson(id: string) {
  return allGuitarLessons().find((x) => x.lesson.id === id);
}

/** Aquecimento: reconhecer acordes de lições anteriores (prática de recuperação). */
export function guitarWarmup(lessonId: string, seed = Date.now()): GActivity[] {
  const all = allGuitarLessons();
  const idx = all.findIndex((x) => x.lesson.id === lessonId);
  const learned = all.slice(0, Math.max(0, idx)).flatMap((x) => x.lesson.teaches ?? []);
  if (learned.length < 2) return [];
  let r = seed % 2147483647 || 1;
  const rand = () => (r = (r * 16807) % 2147483647) / 2147483647;
  const pick = [...learned].sort(() => rand() - 0.5).slice(0, 2);
  return pick.map((chord) => {
    const others = learned.filter((c) => c !== chord).sort(() => rand() - 0.5).slice(0, 2);
    const options = [chord, ...others].sort(() => rand() - 0.5);
    return { type: 'quiz', question: 'Que acorde é este?', options, answer: options.indexOf(chord), chord } as GActivity;
  });
}
