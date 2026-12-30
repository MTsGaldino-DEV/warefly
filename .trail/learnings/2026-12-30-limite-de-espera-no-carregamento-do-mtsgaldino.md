---
title: Limite de espera no carregamento do Início
author: MTsGaldino-DEV
date: 2026-12-30
branch: feat/perfis-permissoes
cost: { minutes: 11, tokens: 132339 }
touches:
  - app/e2e/01-cadastros.spec.ts
  - app/e2e/05-automacao.spec.ts
  - app/e2e/07-inventario.spec.ts
  - app/e2e/10-apresentacao.spec.ts
  - app/src/App.tsx
  - app/src/components/Gaveta.test.tsx
  - app/src/components/Gaveta.tsx
  - app/src/components/Layout.tsx
  - app/src/index.css
  - app/src/lib/admin.test.ts
---

## Decided
- `recarregar` (DadosArmazem) avisa depois de 15 s sem resposta (`LIMITE_ESPERA_MS`) e o Início mostra "Tentar de novo".
- O limite só muda o aviso: a leitura continua. Resposta atrasada ainda preenche a tela.
- "Carregando o almoxarifado" só aparece com `carregando` ligado. Carga concluída sem nenhuma base mostra "Nenhuma base apareceu para o seu usuário".

## Tried and ruled out
- Encerrar a espera de `recarregar` no limite (Promise.race ou AbortSignal): quem gravou recebe `undefined`, a janela não abre o documento e o formulário volta preenchido e liberado. A pessoa grava em dobro.

## Watch out
- Janela presa em "gravando" por releitura sem resposta continua assim até fechar; o documento já está gravado.
- O limite não cobre "Abrindo o Warefly…" (SessaoContext) nem as telas da Administração.
- Para reproduzir: prender `**/rest/v1/reservas*` com `page.route` no Playwright e não responder.
