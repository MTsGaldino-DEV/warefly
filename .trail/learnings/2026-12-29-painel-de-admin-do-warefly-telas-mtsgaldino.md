---
title: "Painel de admin do Warefly: telas sem link e opções de reorganização"
author: MTsGaldino-DEV
date: 2026-12-29
branch: feat/perfis-permissoes
cost: { minutes: 2, tokens: 91373 }
touches:
  - app/src/App.tsx
  - app/src/lib/admin.ts
  - app/e2e/01-cadastros.spec.ts
  - MEMORIA_COMPARTILHADA.md
  - app/src/components/Layout.tsx
---

## Decided
- Matheus pediu (29/12/2026) ideias para o painel de admin: não gosta da interface, acha bagunçado e não quer estilo SAP. Ainda não escolheu; nada foi implementado.
- Propostas: A (recomendada) central com menu lateral agrupado em Pessoas, Estoque, Rotina e Controle; B abas no topo em dois níveis; C tirar Inventário, Mínimos e Automações da Administração.

## Tried and ruled out
- Análise só de código; nenhuma tela foi aberta no navegador.

## Watch out
- Sem link na interface, só por endereço: /admin/materiais, /admin/unidades, /admin/almoxarifados, /admin/saldo-inicial, /cadastros/grupos e /cadastros/equipes (com a importação por planilha). Conferir app/src/App.tsx contra ABAS_ADMIN em app/src/lib/admin.ts.
- O e2e app/e2e/01-cadastros.spec.ts abre essas telas pelo endereço: manter as rotas ou atualizar o teste.
