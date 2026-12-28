# Plano de adesão: como fazer o app caber na rotina

Estado (dezembro de 2026): **Fase A implementada.**

- Meta padrão de 2 min, com opções 2/5/10/20.
- Cartão "Quanto tempo você tem agora?" com o instrumento ou só com o celular.
- Cartão "Faça caber na rotina": horário combinado que vai para o Google Agenda ou para um arquivo .ics, a dica de deixar o instrumento à vista e o botão de instalar o app.
- Os treinos sem instrumento já contavam para a meta e a sequência; o modo sem microfone já existia no violão (autoavaliação) e no teclado (teclado da tela). Agora o app avisa isso.

Fases B, C e D ainda não foram feitas.

## 1. O problema

O app é bem feito como curso, mas pouca gente volta a ele no dia a dia. O dono e outras pessoas que usam relatam o mesmo:

- é raro o momento em que dá para pegar o violão ou o teclado, abrir o site, ajeitar o microfone e começar;
- o app não se mostra útil no dia a dia, fora desses momentos;
- as músicas (folclore e clássico) não puxam ninguém para tocar.

## 2. O que medimos no app

Percurso de uma pessoa nova, num celular de 390 px, com microfone simulado:

| Etapa | O que acontece | Custo |
|---|---|---|
| Boas-vindas | 6 perguntas numa folha só (instrumento, nomes das notas, teclas, meta, microfone, conta) | ~1 min, uma vez |
| Tela inicial | Botão "Começar" logo no topo | 1 toque |
| Primeira lição | Pergunta de múltipla escolha logo no 2º passo | 1 toque |

Conclusão: **dentro do app o atrito já é pequeno** (1 toque até o primeiro exercício). O custo está **fora** do app:

1. **Preparação física:** tirar o violão da capa ou ligar o teclado, achar um lugar quieto, apoiar o celular perto. Isso pesa mais do que qualquer tela.
2. **A meta padrão é 15 minutos por dia.** Para quem trabalha ou estuda, 15 min parecem um compromisso; o mais comum é adiar.
3. **Nenhum lembrete.** O app não chama a pessoa em nenhum momento: sem notificação, sem calendário, sem e-mail. Depende de a pessoa lembrar sozinha.
4. **Nada útil sem instrumento.** Leitura, ouvido e ritmo existem, mas ficam escondidos em "Treino rápido" e não contam como "o treino do dia". Em 90% dos momentos livres (ônibus, fila, intervalo) a pessoa está sem o instrumento, e aí o app não serve.
5. **A trilha é linear e "de curso".** Ela ensina bem, mas a recompensa (tocar algo de que você gosta) demora. Adultos largam instrumento principalmente quando não tocam o que querem.
6. **Repertório:** só domínio público e originais. É uma limitação legal real (o repositório é público), mas há saídas (seção 5).

## 3. O que diz a pesquisa (curto)

- **Hábitos se formam por pista + repetição no mesmo contexto**, não por força de vontade. Em média levam ~66 dias, e faltar um dia não atrapalha (Lally et al., 2010).
- **Intenções de implementação** ("quando X acontecer, vou fazer Y, em tal lugar") dobram a chance de a pessoa agir; efeito médio a grande (d ≈ 0,65; Gollwitzer & Sheeran, 2006).
- **Começar ridiculamente pequeno** reduz a barreira e muitas vezes a pessoa continua por mais tempo (Fogg, *Tiny Habits*, 2019). "Só 1 minuto" vence "15 minutos".
- **Ambiente:** deixar o instrumento à vista e fora da capa é uma das mudanças mais eficazes (Wood & Neal, 2007; Wood, 2019).
- **Autonomia e repertório:** motivação em música cresce quando a pessoa escolhe o que toca e se sente competente (Evans, 2015, teoria da autodeterminação). Compromisso de longo prazo prevê progresso mais do que talento (McPherson & Davidson, 2002).
- **Prática mental e de leitura sem o instrumento ajudam**, com efeito menor do que a prática física, mas real (Driskell et al., 1994). Ou seja, os minutos sem instrumento valem a pena se forem bem escolhidos.
- **Sequências (streaks)** funcionam, mas punir a quebra desanima. Metas semanais flexíveis e "proteções" seguram melhor quem tem rotina irregular.

## 4. Mudanças propostas, por prioridade

Esforço: P = pequeno (até 1 dia), M = médio (alguns dias), G = grande.

### Fase A: caber na rotina (maior impacto, pouco esforço)

1. **Meta mínima de 2 minutos (P).** A meta padrão vira "2 min" e as opções viram 2 / 5 / 10 / 20 min. A tela inicial passa a mostrar "Bastam 2 minutos hoje" no lugar de "Meta: 15 minutos". Quem passar do mínimo ganha um bônus, sem culpa por fazer pouco.
2. **"Hoje eu tenho…" na tela inicial (M).** Um seletor de dois toques:
   - *Com o instrumento:* 2 min, 5 min ou 10 min;
   - *Só o celular:* 2 min.

   O app monta a sessão sozinho, sem que a pessoa escolha o que fazer (escolher cansa):
   - *2 min com instrumento:* uma revisão ou um minuto de trocas;
   - *5 min:* uma lição curta;
   - *10 min:* lição + uma música;
   - *Só o celular:* leitura de notas, ouvido, ritmo batendo na tela, ou desenhos de acordes de memória.
3. **O treino sem instrumento conta para a sequência e para a meta (P).** Hoje ele vale menos do que tocar. Proposta: vale para manter a sequência, e um selo diferente mostra os dias em que você tocou de verdade.
4. **Lembrete combinado com a própria pessoa (P a M).** Ao terminar a primeira lição, o app pergunta "Quando e onde você costuma ter 2 minutos?". Exemplos de resposta: "Depois do almoço", "Antes de dormir, na sala".
   - **Sem servidor (P):** botão "Adicionar ao meu calendário", que gera um evento recorrente (.ics ou link do Google Agenda) com o link direto para a sessão do dia. Funciona em qualquer celular, sem permissão de notificação.
   - **Com notificação (M):** push pelo app instalado (PWA), usando o Firebase Cloud Messaging. Notificação dá mais retorno, mas pede permissão e um servidor que dispare os envios.
5. **Microfone opcional por sessão (P).** Um botão "Tocar sem microfone": o app toca junto e pede autoavaliação, como no violão. Cobre o lugar barulhento, o fone, o quarto com alguém dormindo. O microfone continua sendo o padrão quando há silêncio.
6. **Dica de ambiente no primeiro dia (P).** "Deixe o violão fora da capa, num suporte à vista; o teclado ligado na tomada." Junto, um card "Instale o app na tela inicial" (o PWA já existe, mas o app nunca oferece instalar).

### Fase B: tornar útil no dia a dia (repertório e propósito)

7. **Trilha "Toque músicas que você conhece" com cifra (M a G).** *(Colar a cifra: feito, no violão e no teclado.)* A maior parte da música popular se toca com 4 acordes. Sequências de acordes não têm proteção de direito autoral (letra e melodia têm). Então:
   - **Violão:** a pessoa cola uma cifra (de qualquer site) ou digita só os acordes. O app lê os acordes (sem guardar a letra no catálogo público) e a pessoa toca junto com a gravação original no YouTube ou no Spotify, no tempo dela.
   - **Teclado:** o mesmo, com acordes na mão esquerda e a melodia de ouvido. É assim que a maioria dos adultos toca pop no teclado.
   - Tudo fica na conta da pessoa (privado por padrão), como já acontece com a importação de MIDI.
8. **Músicas novas em domínio público que não soam "clássicas" (M).** Ragtime (Joplin), primeiros standards de jazz (Gershwin até 1930), choro e samba antigos (Tico-Tico no Fubá, Nazareth, Chiquinha Gonzaga, Sinhô) e folk que viralizou (Wellerman, Bella Ciao, House of the Rising Sun). A lista vem do agente de busca, com a checagem jurídica (seção 5).
9. **Importar ficou escondido; trazer para a frente (P).** Um card "Quer tocar uma música específica?" leva para Importar e para a cifra, com fontes legais de arquivo.

### Fase C: feedback mais útil (ideia do dono: um agente barato)

10. **Comentário de professor ao fim da sessão, com Claude Haiku 5.5 (M).**
    - **Como:** o app já mede tudo no aparelho: notas certas e erradas, atraso de cada batida, acordes com corda abafada, trocas por minuto, histórico. Ao fim da sessão, ele manda só esse **resumo em números** (nunca o áudio) para uma função no servidor, que pede ao Haiku 2–3 frases de orientação e um próximo passo concreto. Exemplos:
      - "Você adianta a batida no 'e' do 2: tente contar em voz alta, a 60 bpm";
      - "Am→F ainda é a troca lenta: faça 1 minuto só dela amanhã".
    - **Custo:** o Haiku 5.5 custa US$ 0,10 por milhão de tokens de entrada e US$ 0,50 por milhão de saída. Uma sessão gasta uns 1.500 tokens de entrada e 200 de saída, ≈ US$ 0,0003 (três centésimos de centavo). Mil sessões custam ~US$ 0,30.
    - **O que precisa:**
      - plano Blaze no Firebase para ter Cloud Functions (paga por uso; nesse volume fica praticamente na cota grátis);
      - uma chave da API da Anthropic, guardada como segredo da função e nunca no app;
      - um limite de chamadas por usuário por dia, para ninguém gastar a chave.
    - **Cuidados:** o modelo só vê números e o nome da música, nunca áudio nem dados pessoais. Ele precisa ser instruído a não inventar o que não está nos dados. E o app continua funcionando sem isso (offline, sem conta).
    - **Por que vale:** feedback específico e acionável é o que mais melhora a prática deliberada (Duke, Simmons & Cash, 2009). O app já gera os dados; falta a parte de transformar números em orientação. Um texto feito por regras pode cobrir o básico antes, de graça; o Haiku entra para variar a linguagem e juntar vários sinais numa dica só.
    - **Primeira etapa feita, sem IA e sem custo:** comentário curto por regras (`src/coach/`), no fim das músicas do piano, do "Acorde a acorde", do minuto de trocas, da batida no tempo e do "Tocar junto". Uma observação por vez e, quando dá, um botão com o próximo passo. O Haiku só entra se as frases ficarem repetitivas, e depois de combinar o custo.
    - **Mais tarde:** um "plano da semana" gerado do mesmo jeito: o que revisar, que música tentar, quanto tempo.

### Fase D: social leve (já há amigos e chat)

11. **Desafio da semana com um amigo (M):** os dois praticam 3 dias na semana e veem um ao outro marcando. Ter alguém a quem prestar contas é um dos melhores preditores de manter o hábito.
12. **Mandar a gravação para um amigo (P):** a gravação do "Tocar junto" já existe; falta um botão "Enviar para…" no chat.

## 5. Repertório: o que é possível legalmente

O repositório e o catálogo são públicos. Então:

- **Catálogo embutido:** só domínio público nos EUA **e** no Brasil, ou arranjos próprios. Precisa ter sido publicado até 1930 nos EUA (1931 entra em janeiro de 2027) e todos os compositores precisam ter morrido até 1955 (vida + 70 anos no Brasil). Usamos só melodia e harmonia, nunca a letra.
- **Músicas atuais:** pela importação de MIDI/MusicXML e pela cifra, sempre na conta da própria pessoa. O app pode indicar onde comprar ou baixar arquivos licenciados.
- **Cifras (sequências de acordes):** acordes em si não são protegidos. Guardar a letra no catálogo público, não pode.

A lista de candidatas e de fontes está em `docs/repertorio-candidatas.md` (gerada pelo agente de busca e revisada).

## 6. Como saber se funcionou

Métricas simples, calculadas só no aparelho, com uma tela "Seu ritmo" em Progresso:

- **dias praticados por semana** (meta realista: 3 ou mais);
- **tempo até a primeira nota** (de abrir o app até tocar);
- **sessões sem instrumento × com instrumento**;
- **sequência de semanas com 3 dias ou mais** (melhor que sequência diária para rotina irregular).

Para saber de outros usuários, um contador agregado e anônimo no Firestore (dias ativos por semana), opcional e explicado na tela de privacidade.

## 7. Ordem sugerida

1. **Primeiro:** Fase A, itens 1, 3, 5 e 6 (pequenos), e 4 na versão calendário. Dá para ver efeito em 2 semanas.
2. **Depois:** o item 2 ("Hoje eu tenho…").
3. **Em seguida:** item 8 (músicas novas da lista) e item 7 (cifra de qualquer música, primeiro no violão).
4. **Por último:** item 10 (feedback com Haiku), depois de ativar o plano Blaze e criar a chave.

## Referências

- Driskell, J. E., Copper, C., & Moran, A. (1994). Does mental practice enhance performance? *Journal of Applied Psychology*, 79(4), 481–492.
- Duke, R. A., Simmons, A. L., & Cash, C. D. (2009). It's not how much; it's how. *Journal of Research in Music Education*, 56(4), 310–321.
- Evans, P. (2015). Self-determination theory: An approach to motivation in music education. *Musicae Scientiae*, 19(1), 65–83.
- Fogg, B. J. (2019). *Tiny Habits*. Houghton Mifflin Harcourt.
- Gollwitzer, P. M., & Sheeran, P. (2006). Implementation intentions and goal achievement: A meta-analysis. *Advances in Experimental Social Psychology*, 38, 69–119.
- Lally, P., van Jaarsveld, C. H. M., Potts, H. W. W., & Wardle, J. (2010). How are habits formed. *European Journal of Social Psychology*, 40(6), 998–1009.
- McPherson, G. E., & Davidson, J. W. (2002). Musical practice: Mother and child interactions during the first year of learning an instrument. *Music Education Research*, 4(1), 141–156.
- Wood, W., & Neal, D. T. (2007). A new look at habits and the habit-goal interface. *Psychological Review*, 114(4), 843–863.
- Wood, W. (2019). *Good Habits, Bad Habits*. Farrar, Straus and Giroux.
