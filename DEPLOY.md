# Como publicar o Partitura Live

Ninguém publica pelo computador. Quem publica é o GitHub:

- **Merge na `main` = produção.** O site (https://partitura.tomaello.com.br, também em https://partitura-live-2jo.web.app) e as regras do banco (`firestore.rules`) só são publicados depois que os testes passam.
- **Toda branch enviada ganha um link de teste**, sem precisar abrir PR. O link usa **dados de exemplo salvos no navegador** e não fala com o banco real.
- A `main` só recebe código por PR com o teste "Verificar" aprovado.
- O GitHub entra no Google sem chave guardada (Workload Identity): só a `main` consegue publicar em produção.

## Passo a passo

1. Crie uma branch e envie (`git push`).
2. Em 2 a 3 minutos aparece o link de teste:
   - em **Actions → Link de teste →** a execução da sua branch → "Abrir a versão de teste"; ou
   - em https://github.com/gustavo-1/partitura-live/deployments/teste.

   O link vale por 7 dias. A faixa amarela no topo mostra que é teste e de qual branch; "Recomeçar" volta aos dados de exemplo.
3. Abra um PR para a `main`. O teste **Verificar** roda testes, typecheck e build.
4. Quando estiver tudo certo, faça o **merge**. Só aprovar não publica.
5. Acompanhe em **Actions → Verificar e publicar → Publicar no Firebase**. O último passo confere, arquivo por arquivo, se o site no ar ficou igual ao da `main`.

## O que cada mudança publica

| Mudança | Link de teste | Merge na main |
|---|---|---|
| Telas, músicas, lições (`src/`, `public/`) | sim, com dados de exemplo | site |
| Regras do banco (`firestore.rules`) | não (o link não usa o banco) | regras, na hora |
| Índices do Firestore | não | **não são publicados** (o app não usa `firestore.indexes.json`) |
| Configuração do Firebase (segredo `FIREBASE_CONFIG`) | não (o teste nunca usa a real) | site, na próxima publicação |

## Testar no computador

- `npm run previa`: a mesma versão do link de teste, em http://localhost:4173.
- `npm run local`: emuladores do Firebase (projeto `demo-partitura`, nada real) com o app ligado a eles, para testar login, amigos e regras. Precisa de Java 21 ou mais novo.
- `npm run test:rules`: testes automáticos das regras no emulador.

## Desfazer

No PR que causou o problema, clique em **Revert** e faça o merge do PR novo. Volta o site e as regras; os dados do banco não mudam.

## Quando algo falha

| Sintoma | O que fazer |
|---|---|
| Falha em "google-github-actions/auth" | A autorização no Google não foi feita ou é recente. Espere 2 a 3 minutos e reexecute. Se continuar, o dono do projeto roda de novo `scripts/configurar-publicacao.sh` no Cloud Shell. |
| "Verificar" vermelho | Abra a execução e veja qual teste falhou; rode `npm test` e `npm run build` no computador. |
| PR de fork sem link de teste | Esperado: forks não recebem acesso. Use `npm run previa`. |
| Branch antiga sem link | Ela não tem o workflow: atualize com a `main`. |
| Link de teste vazio | Os dados de exemplo (`src/lib/teste.ts`) ficaram para trás: atualize. |
| Regra nova travou o app | Regras valem na hora: reverta o PR. Antes, teste com `npm run test:rules` ou `npm run local`. |
| "Conferir se o site no ar..." vermelho | Algum arquivo não chegou. Reexecute o job; se persistir, veja quais linhas dizem `DIFERENTE`. |

## Trocar a chave do Firebase

A configuração fica em Settings → Secrets and variables → Actions → `FIREBASE_CONFIG` (JSON numa linha), nunca no repositório. Sem ela a publicação para antes de mexer no site.

1. Em https://console.cloud.google.com/apis/credentials?project=partitura-live-2jo crie a chave nova, restrita aos sites do app e às APIs Identity Toolkit, Token Service, Cloud Firestore e Cloud Datastore. Entre os sites, inclua `partitura-live-2jo.firebaseapp.com`, usado na janela de login do Google.
2. Atualize `FIREBASE_CONFIG` com a chave nova e reexecute "Verificar e publicar" na `main`.
3. Confira o login no site. Só depois de alguns dias apague a chave antiga: apps instalados e abas abertas ainda a usam até atualizar.

## Domínio

`partitura.tomaello.com.br` aponta para o Hosting por um CNAME para `partitura-live-2jo.web.app`, configurado no Registro.br (DNS do domínio `tomaello.com.br`). O certificado HTTPS é renovado sozinho pelo Firebase. O domínio também está em Authentication → Domínios autorizados, para o login com Google funcionar nele.

## Configuração única (já feita uma vez pelo dono do projeto)

`scripts/configurar-publicacao.sh`, rodado no Google Cloud Shell com a conta dona do projeto, cria duas contas de serviço:

- `github-publicar`: só pela `main`; publica site e regras.
- `github-teste`: qualquer branch; cria links de teste, sem acesso ao banco nem às regras.

Limite: o papel do Hosting da conta de teste também permitiria publicar no site principal. Por isso, só pessoas de confiança recebem acesso de escrita ao repositório.

A proteção da `main` está em `.github/regras-da-main.json` (Settings → Rules).

**Alternativa manual — GitHub Pages:** `.github/workflows/deploy.yml` (Actions → Deploy (GitHub Pages) → Run workflow) publica em `https://gustavo-1.github.io/partitura-live/`.
