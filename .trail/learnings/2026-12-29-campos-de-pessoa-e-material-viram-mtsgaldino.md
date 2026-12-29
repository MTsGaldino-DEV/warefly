---
title: Campos de pessoa e material viram lista pesquisavel
author: MTsGaldino-DEV
date: 2026-12-29
branch: feat/perfis-permissoes
cost: { minutes: 8, tokens: 87637 }
---

## Decided
- Pedido do Matheus: clicar no campo abre a lista de A a Z, com busca. Na de pessoas, matrícula
  CEMIG antes do nome. Rótulo: "Matrícula de quem está retirando". O valor gravado segue Engelmig.
- Lógica comum em components/useLista.ts; dentro de janela a lista entra no fluxo, para não ser cortada.

## Tried and ruled out
- Abrir a lista no foco: o campo da matrícula tem autoFocus e a lista cobria a janela ao abrir.
- Fechar no blur com atraso: com a lista no fluxo, a tela anda antes de o clique valer.

## Watch out
- O Esc da janela escuta em captura: ignora combobox com aria-expanded=true (Detalhes.tsx).
