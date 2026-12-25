# Instruções para agentes

- Trabalhe numa branch e abra PR para a `main`. **Não faça merge sem o pedido explícito do dono.**
- **Nunca rode `firebase deploy`** nem publique pelo computador: o merge na `main` publica (veja `DEPLOY.md`).
- Antes de enviar: `npm test` e `npm run build` (typecheck + build). Mudou `firestore.rules`? Rode `npm run test:rules` e **avise no PR** que as regras mudam na hora do merge.
- Ao pedir revisão, inclua o link de teste da branch (Actions → Link de teste, ou https://github.com/gustavo-1/partitura-live/deployments/teste).
- O link de teste usa dados de exemplo (`src/lib/teste.ts`) e nunca o banco real. Se mudar o formato do progresso, atualize esses dados.
- Repositório público: não envie arquivos MIDI de usuários nem músicas com direitos autorais para o catálogo embutido.
- Responda ao dono em português, em linguagem simples.
