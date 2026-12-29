---
title: "Visao SAP: plano pronto e armadilha de remontar a janela ao alternar"
author: MTsGaldino-DEV
date: 2026-12-29
branch: feat/perfis-permissoes
cost: { minutes: 5, tokens: 94384 }
touches:
  - docs/superpowers/specs/2026-12-29-warefly-visao-sap-design.md
  - docs/superpowers/plans/2026-12-29-warefly-visao-sap.md
---

## Decided
- Em 29/12/2026 Matheus aprovou o desenho; plano em docs/superpowers/plans/2026-12-29-warefly-visao-sap.md. Nada implementado ainda.
- Telas como funcoes puras (visual/sap/telas.ts: colunas, linhas, acoes, gating por cargo) e um unico componente que desenha.

## Tried and ruled out
- Dar a cada visao o seu proprio palco: ao alternar, o React recria JanelaDetalhe e o formulario aberto se perde.

## Watch out
- Gaveta e JanelaDetalhe precisam ficar na mesma posicao da arvore nas duas visoes (um so .armazem-palco em Armazem.tsx).
