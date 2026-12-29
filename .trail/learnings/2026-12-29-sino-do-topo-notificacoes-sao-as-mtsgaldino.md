---
title: "Sino do topo: notificacoes sao as solicitacoes da fila"
author: MTsGaldino-DEV
date: 2026-12-29
branch: feat/perfis-permissoes
cost: { minutes: 10, tokens: 107030 }
touches:
  - app/src/visual/Armazem.test.tsx
  - app/src/visual/Armazem.tsx
  - app/src/visual/armazem.css
  - app/src/visual/sap/sap.css
---

## Decided
- 29/12/2026, pedido de Matheus: o sino (app/src/visual/Armazem.tsx, abrirSolicitacoes) abre a aba Solicitacoes (panoramica: gaveta; SAP: ZWF02) e cada solicitacao de filaDoCargo conta como uma notificacao (contador numerico, .botao-quadrado .contador).
- O sino deixou de avisar divergencias; elas continuam na aba Divergencias e no indicador. Sem estado lido/nao lido.

## Tried and ruled out
- Python nao existe na maquina Windows do projeto: script de edicao via python falha.
- `cat > arquivo` sem entrada no Bash da sessao trava o comando ate ser parado.

## Watch out
- Rodar vitest entrando por `cd /c/APPWEB && cd warefly/app`, com `< /dev/null` e timeout.
