---
title: "Visao SAP: topo, Nova retirada na barra e filtro de coluna"
author: MTsGaldino-DEV
date: 2026-12-29
branch: feat/perfis-permissoes
cost: { minutes: 25, tokens: 246131 }
---

## Decided
- Pedido do Matheus: na visão SAP o topo também é estilo SAP (nada com o ar da panorâmica).
- "Nova retirada" fica na barra de ferramentas, em todas as transações, para quem pode retirar.
- Filtro de coluna como no Excel, com a ideia da Visão de Dono: nada marcado mostra tudo.
  A caixa vai num portal com position fixed, para a grade com rolagem não cortar.

## Tried and ruled out
- Opção ligada da pílula em azul claro sobre a barra azul clara: parecia que a outra estava ligada.

## Watch out
- As janelas abertas pela SAP (ex.: nova retirada) ainda têm o visual da panorâmica.
