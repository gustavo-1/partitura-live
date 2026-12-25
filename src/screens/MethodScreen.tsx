import { back } from '../lib/router';
import { Icon } from '../components/Icon';

interface Principle {
  icon: string;
  title: string;
  evidence: string;
  inApp: string[];
  refs: number[];
}

const PRINCIPLES: Principle[] = [
  {
    icon: '🎯',
    title: 'Prática deliberada: o “como” importa mais que o “quanto”',
    evidence:
      'Uma meta-análise com 13 estudos encontrou relação forte entre prática deliberada e desempenho musical (r ≈ 0,61). Num estudo com pianistas, o tempo de prática não previu a qualidade no dia seguinte: o que fez diferença foi identificar o erro, isolar o trecho, ajustar o andamento e repetir até ficar estável — e tocar errado muitas vezes piorou o resultado.',
    inApp: [
      'Plano de estudo por trechos, mãos separadas antes de juntas, começando devagar.',
      'Depois de cada execução, o app aponta os compassos com mais erros.',
      'Prática focada: repetir o trecho até sair 3 vezes seguidas sem erro, e só então acelerar.',
    ],
    refs: [1, 2, 3],
  },
  {
    icon: '🧠',
    title: 'Lembrar (sem olhar) e espaçar no tempo',
    evidence:
      'Tentar lembrar uma informação fixa mais do que reler (efeito de testagem), e revisões espaçadas em dias diferentes fazem a memória durar muito mais do que estudar tudo de uma vez.',
    inApp: [
      'Revisão do dia: leitura das notas no ponto de revisar (sistema de caixas de Leitner), conceitos, ritmo e ouvido.',
      'Cada lição começa com um aquecimento de 2 perguntas de lições anteriores.',
      'Notas que você erra ou demora para ler voltam antes; as que você domina voltam depois de mais dias.',
    ],
    refs: [4, 5],
  },
  {
    icon: '🔀',
    title: 'Misturar assuntos (prática intercalada)',
    evidence:
      'Em clarinetistas, praticar trechos intercalados (em vez de um bloco de cada) levou a execuções mais bem avaliadas no dia seguinte, mesmo parecendo mais difícil na hora. Os resultados em música ainda são mistos, por isso o app mistura na revisão e mantém blocos no aprendizado de algo novo.',
    inApp: ['A revisão do dia alterna leitura, conceitos, ritmo e ouvido.', 'Leitura com as duas claves misturadas no treino de notas.'],
    refs: [6],
  },
  {
    icon: '👂',
    title: 'Som antes do símbolo',
    evidence:
      'Kodály, Gordon (Music Learning Theory) e outros defendem ouvir e cantar antes de ler. Estudos com iniciantes associam estratégias de “som antes do símbolo” e tocar de ouvido a melhor ritmo e leitura à primeira vista — evidência promissora, mas ainda com estudos pequenos.',
    inApp: [
      'Atividades “ouça e toque de volta” na trilha e no treino “Tocar de ouvido”.',
      'Depois de acertar de ouvido, você vê como a melodia se escreve na pauta.',
      'Toda música começa pela etapa “Ouça”, acompanhando a partitura com os olhos.',
    ],
    refs: [7, 8, 9],
  },
  {
    icon: '📖',
    title: 'Ler por padrões, não nota por nota',
    evidence:
      'Bons leitores olham à frente do que tocam (a “distância olho-mão”) e reconhecem grupos de notas — intervalos, acordes, escalas — com menos fixações. Prática específica de leitura explica boa parte da diferença entre leitores, e a memória de trabalho também conta.',
    inApp: [
      'Leitura por intervalos (passo/salto, direção) e notas-guia (Dó central, Sol, Fá).',
      'Treino de notas-guia: um mapa que liga cada linha e espaço da pauta à tecla, e etapas que só avançam com domínio (11 de 12 certas, sem demorar) — das notas-guia às vizinhas, aos saltos, à pauta inteira e às linhas suplementares.',
      'Leitura à primeira vista com melodias novas geradas no seu nível, todos os dias.',
      'Nas etapas finais de cada música, as dicas no teclado somem: você lê a partitura de verdade.',
    ],
    refs: [10, 11, 12, 18, 19],
  },
  {
    icon: '🔁',
    title: 'Feedback na medida certa',
    evidence:
      'Feedback imediato acelera o começo, mas ajuda demais pode virar muleta (hipótese da orientação). A evidência é mista: em vez de esconder o feedback, o app retira as dicas visuais aos poucos e mantém o aviso de certo/errado.',
    inApp: ['Modo “espera”: o app aguarda cada nota, sem pressão de tempo.', 'Dicas no teclado ligadas no início e desligadas nas etapas finais do plano.'],
    refs: [13, 14],
  },
  {
    icon: '🌱',
    title: 'Motivação que dura: metas próximas, autonomia e companhia',
    evidence:
      'Metas próximas e alcançáveis aumentam a confiança e o interesse (Bandura & Schunk). Uma meta-análise sobre gamificação no ensino encontrou efeitos pequenos a moderados e melhores resultados quando competição vem junto com colaboração. A Teoria da Autodeterminação destaca competência, autonomia e vínculo.',
    inApp: [
      'Meta diária em minutos que você escolhe, missões do dia focadas em prática de qualidade.',
      'Proteção de sequência (ganha cumprindo as missões): um dia sem prática não apaga seu esforço.',
      'Liga semanal que recomeça para todos na segunda + uma meta coletiva do grupo de amigos.',
    ],
    refs: [15, 16, 17],
  },
];

/** O mesmo raciocínio aplicado ao violão (plano completo em docs/plano-violao.md). */
const GUITAR: Principle[] = [
  {
    icon: '🎶',
    title: 'Música de verdade desde o começo',
    evidence:
      'Quem aprende música popular costuma aprender tocando as músicas de que gosta, de ouvido e junto com gravações. Perder a vontade nos primeiros meses é o maior risco: estudos com iniciantes mostram que sentir progresso e autonomia pesa mais do que talento para continuar.',
    inApp: [
      'Primeira música inteira já na unidade 2, com dois acordes.',
      'O app toca junto (som de violão de nylon), na velocidade que você escolher.',
    ],
    refs: [24, 25, 16],
  },
  {
    icon: '⚡',
    title: 'Treinar a troca de acordes isolada',
    evidence:
      'Prática eficaz isola a parte difícil e repete até ficar estável. No violão, a parte difícil quase sempre é a troca entre dois acordes. Treinar em dias diferentes ajudou mais do que repetir no mesmo dia (já pausas curtas dentro de um mesmo treino não mostraram esse efeito).',
    inApp: [
      'Minuto de trocas: quantas trocas limpas em 60 segundos; o app guarda o recorde de cada par e sugere o mais lento.',
      'Dedos que não saem do lugar entre dois acordes aparecem como âncora no diagrama.',
    ],
    refs: [2, 20, 27, 21],
  },
  {
    icon: '👀',
    title: 'Ver e ouvir o modelo antes de tocar',
    evidence:
      'Observar um modelo antes de praticar melhora o aprendizado de movimentos, e ensaiar mentalmente ajuda — menos do que tocar, mais do que nada.',
    inApp: [
      'Toda música e toda batida começam em “Ouvir”, com a batida acendendo no tempo.',
      'Lição de “trocas no ar” para os dias de dedo dolorido.',
    ],
    refs: [23, 22],
  },
  {
    icon: '🔁',
    title: 'Lembrar de memória, em dias diferentes',
    evidence:
      'Tentar lembrar (em vez de olhar de novo) fixa mais o que foi aprendido, e revisões espaçadas em dias diferentes duram mais do que repetir tudo de uma vez. Em música, os resultados sobre espaçamento ainda são mistos, por isso as revisões são curtas e misturam acordes, trocas e batidas.',
    inApp: [
      'Revisão do violão: o acorde aparece só pelo nome e você monta de memória; o microfone confere (olhar o desenho conta como erro).',
      'Cada acerto empurra a próxima revisão (1, 2, 4, 8, 16 dias); um erro traz o item de volta amanhã.',
    ],
    refs: [4, 5, 21, 6],
  },
  {
    icon: '🎙️',
    title: 'Ouvir a si mesmo',
    evidence:
      'Enquanto se toca, a atenção está nas mãos e muita coisa passa despercebida. Num estudo com violonistas universitários, rever a gravação da própria prática ajudou a notar problemas e a escolher como estudar (estudo pequeno: evidência inicial).',
    inApp: [
      '“Gravar enquanto toco” no modo Tocar junto: ouça, compare com o modo Ouvir e marque o que deu certo; a gravação fica só no aparelho.',
    ],
    refs: [32],
  },
  {
    icon: '🎤',
    title: 'O que o microfone consegue (e o que não)',
    evidence:
      'A altura de uma nota é medida com precisão (o afinador usa o método MPM). O acorde é reconhecido pelo perfil das 12 notas que soam, comparado com os acordes parecidos; o tempo de cada batida, pelo aumento repentino de energia no espectro. Mesmo músicos experientes variam algumas dezenas de milissegundos ao tocar junto com um metrônomo, por isso ±50 ms conta como “no tempo”. Já a direção da batida, para baixo ou para cima, não dá para ouvir com segurança num microfone de celular.',
    inApp: [
      'Reconhece o acorde tocado e aponta a corda que não soou; “Acorde a acorde” só segue a música quando ouve o acorde certo; o minuto de trocas é contado pelo microfone.',
      'Batida no tempo: o app mede o atraso do seu aparelho e mostra cada batida no tempo, adiantada, atrasada, faltando ou “no ar”. A direção ele não julga.',
    ],
    refs: [26, 28, 29, 30, 31],
  },
];

const REFS: { n: number; text: string; url?: string }[] = [
  { n: 1, text: 'Platz, F. et al. (2014). The influence of deliberate practice on musical achievement: a meta-analysis. Frontiers in Psychology, 5, 646.', url: 'https://doi.org/10.3389/fpsyg.2014.00646' },
  { n: 2, text: "Duke, R. A., Simmons, A. L., & Cash, C. D. (2009). It's not how much; it's how. Journal of Research in Music Education, 56(4), 310–321.", url: 'https://doi.org/10.1177/0022429408328851' },
  { n: 3, text: 'Ericsson, K. A., Krampe, R. T., & Tesch-Römer, C. (1993). The role of deliberate practice in the acquisition of expert performance. Psychological Review, 100(3), 363–406.' },
  { n: 4, text: 'Roediger, H. L., & Karpicke, J. D. (2006). Test-enhanced learning. Psychological Science, 17(3), 249–255.' },
  { n: 5, text: 'Cepeda, N. J. et al. (2006). Distributed practice in verbal recall tasks: a review and quantitative synthesis. Psychological Bulletin, 132(3), 354–380.' },
  { n: 6, text: 'Carter, C. E., & Grahn, J. A. (2016). Optimizing music learning: exploring how blocked and interleaved practice schedules affect advanced performance. Frontiers in Psychology, 7, 1251.', url: 'https://doi.org/10.3389/fpsyg.2016.01251' },
  { n: 7, text: 'Gordon, E. E. (2012). Learning Sequences in Music: A Contemporary Music Learning Theory. GIA.' },
  { n: 8, text: 'McPherson, G. E., Bailey, M., & Sinclair, K. E. (1997). Path analysis of a theoretical model to describe the relationship among five types of musical performance. Journal of Research in Music Education, 45(1).' },
  { n: 9, text: 'Mills, J., & McPherson, G. E. (2006). Musical literacy. In McPherson (Ed.), The Child as Musician. Oxford University Press.' },
  { n: 10, text: 'Perra, J. et al. (2021). Review on eye-hand span in sight-reading of music. Journal of Eye Movement Research, 14(4).', url: 'https://doi.org/10.16910/jemr.14.4.4' },
  { n: 11, text: 'Meinz, E. J., & Hambrick, D. Z. (2010). Deliberate practice is necessary but not sufficient to explain individual differences in piano sight-reading skill. Psychological Science, 21(7), 914–919.' },
  { n: 12, text: 'Zhukov, K., Viney, L., Riddle, G., Teniswood-Harvey, A., & Fujimura, K. (2016). Improving sight-reading skills in advanced pianists: a hybrid approach. Psychology of Music, 44(2).' },
  { n: 13, text: 'Salmoni, A. W., Schmidt, R. A., & Walter, C. B. (1984). Knowledge of results and motor learning: a review and critical reappraisal. Psychological Bulletin, 95(3), 355–386.' },
  { n: 14, text: 'Wulf, G., & Shea, C. H. (2004). Understanding the role of augmented feedback. In Skill Acquisition in Sport. Routledge.' },
  { n: 15, text: 'Bandura, A., & Schunk, D. H. (1981). Cultivating competence, self-efficacy, and intrinsic interest through proximal self-motivation. Journal of Personality and Social Psychology, 41(3), 586–598.' },
  { n: 16, text: 'Sailer, M., & Homner, L. (2020). The gamification of learning: a meta-analysis. Educational Psychology Review, 32, 77–112.', url: 'https://doi.org/10.1007/s10648-019-09498-w' },
  { n: 17, text: 'Ryan, R. M., & Deci, E. L. (2000). Self-determination theory and the facilitation of intrinsic motivation, social development, and well-being. American Psychologist, 55(1), 68–78.' },
  { n: 18, text: 'Clark, F., Goss, L., & Holland, S. The Music Tree (método de piano). Alfred/Summy-Birchard — leitura a partir de notas de referência (landmarks) e por intervalos.' },
  { n: 19, text: 'Bloom, B. S. (1968). Learning for mastery. Evaluation Comment, 1(2), 1–12 — avançar só depois de dominar a etapa.' },
  { n: 20, text: 'Macnamara, B. N., Hambrick, D. Z., & Oswald, F. L. (2014). Deliberate practice and performance in music, games, sports, education, and professions: a meta-analysis. Psychological Science, 25(8).', url: 'https://doi.org/10.1177/0956797614535810' },
  { n: 21, text: "Wiseheart, M., D'Souza, A. A., & Chae, J. (2017). Lack of spacing effects during piano learning. PLoS ONE, 12(8) — o espaçamento em música ainda tem resultados mistos.", url: 'https://doi.org/10.1371/journal.pone.0182986' },
  { n: 22, text: 'Driskell, J. E., Copper, C., & Moran, A. (1994). Does mental practice enhance performance? Journal of Applied Psychology, 79(4), 481–492.', url: 'https://doi.org/10.1037/0021-9010.79.4.481' },
  { n: 23, text: 'Ashford, D., Bennett, S. J., & Davids, K. (2006). Observational modeling effects for movement dynamics and movement outcome measures across differing task constraints: a meta-analysis. Journal of Motor Behavior, 38(3).' },
  { n: 24, text: 'Green, L. (2002). How Popular Musicians Learn: A Way Ahead for Music Education. Ashgate.' },
  { n: 25, text: 'Evans, P., McPherson, G. E., & Davidson, J. W. (2013). The role of psychological needs in ceasing music and music learning activities. Psychology of Music, 41(5).' },
  { n: 26, text: 'McLeod, P., & Wyvill, G. (2005). A smarter way to find pitch. Proceedings of the International Computer Music Conference.' },
  { n: 27, text: "Simmons, A. L. (2012). Distributed practice and procedural memory consolidation in musicians' skill learning. Journal of Research in Music Education, 59(4), 357–368.", url: 'https://doi.org/10.1177/0022429411424798' },
  { n: 28, text: 'Fujishima, T. (1999). Realtime chord recognition of musical sound: a system using Common Lisp Music. Proceedings of the International Computer Music Conference.' },
  { n: 29, text: 'Dixon, S. (2006). Onset detection revisited. Proceedings of the 9th International Conference on Digital Audio Effects (DAFx).' },
  { n: 30, text: 'Böck, S., & Widmer, G. (2013). Maximum filter vibrato suppression for onset detection. Proceedings of the 16th International Conference on Digital Audio Effects (DAFx).' },
  { n: 31, text: 'Repp, B. H. (2005). Sensorimotor synchronization: a review of the tapping literature. Psychonomic Bulletin & Review, 12(6), 969–992.', url: 'https://doi.org/10.3758/BF03206433' },
  { n: 32, text: 'Boucher, M., Creech, A., & Dubé, F. (2020). Video feedback and the choice of strategies of college-level guitarists during individual practice. Musicae Scientiae.', url: 'https://doi.org/10.1177/1029864918817577' },
];

export default function MethodScreen() {
  return (
    <div className="method">
      <div className="page-header">
        <button className="btn ghost icon" onClick={() => back('/')} aria-label="Voltar">
          <Icon name="back" />
        </button>
        <h1 style={{ flex: 1 }}>Como o app ensina</h1>
      </div>
      <p className="muted">
        O Partitura Live junta métodos clássicos de piano (Faber, Alfred, Bastien, Kodály) com o que a pesquisa em aprendizagem e em educação
        musical mostra que funciona. Aqui está o resumo — com as fontes.
      </p>

      <div className="card routine">
        <h3>
          <Icon name="calendar" size={18} /> Uma boa rotina de 15 minutos
        </h3>
        <ol>
          <li>
            <b>3 min · Revisão do dia</b> — relembrar o que já viu (notas, conceitos, ritmo).
          </li>
          <li>
            <b>7 min · Algo novo</b> — a próxima lição ou a próxima etapa da sua música, devagar.
          </li>
          <li>
            <b>3 min · Primeira vista</b> — ler uma melodia nova sem parar.
          </li>
          <li>
            <b>2 min · Por prazer</b> — tocar de ouvido ou uma música que você já sabe.
          </li>
        </ol>
        <p className="small muted" style={{ marginBottom: 0 }}>
          Praticar um pouco todo dia rende mais do que uma sessão longa por semana. As missões do dia seguem essa ordem.
        </p>
      </div>

      {PRINCIPLES.map((p) => (
        <div key={p.title} className="card principle">
          <h3>
            <span className="p-ic">{p.icon}</span> {p.title}
          </h3>
          <p className="small">{p.evidence}</p>
          <div className="tiny muted upper">No app</div>
          <ul className="small">
            {p.inApp.map((x) => (
              <li key={x}>{x}</li>
            ))}
          </ul>
          <div className="tiny muted">Fontes: {p.refs.map((n) => `[${n}]`).join(' ')}</div>
        </div>
      ))}

      <h2 style={{ marginTop: 26 }}>🎸 No violão</h2>
      <p className="muted small">
        Os mesmos princípios, aplicados ao instrumento: cifra com diagramas e batida como leitura padrão, tablatura sempre com ritmo, e a mão direita em
        movimento contínuo (sobe e desce sempre) contando “1 e 2 e”.
      </p>
      {GUITAR.map((p) => (
        <div key={p.title} className="card principle">
          <h3>
            <span className="p-ic">{p.icon}</span> {p.title}
          </h3>
          <p className="small">{p.evidence}</p>
          <div className="tiny muted upper">No app</div>
          <ul className="small">
            {p.inApp.map((x) => (
              <li key={x}>{x}</li>
            ))}
          </ul>
          <div className="tiny muted">Fontes: {p.refs.map((n) => `[${n}]`).join(' ')}</div>
        </div>
      ))}

      <div className="card">
        <h3>Referências</h3>
        <ol className="refs small">
          {REFS.map((r) => (
            <li key={r.n} value={r.n}>
              {r.text}{' '}
              {r.url && (
                <a href={r.url} target="_blank" rel="noopener noreferrer">
                  link
                </a>
              )}
            </li>
          ))}
        </ol>
        <p className="tiny muted" style={{ marginBottom: 0 }}>
          Onde a evidência é mista ou vem de estudos pequenos (prática intercalada em música, “som antes do símbolo”, frequência de feedback), o
          app usa a ideia com moderação e dá a você o controle.
        </p>
      </div>
    </div>
  );
}
