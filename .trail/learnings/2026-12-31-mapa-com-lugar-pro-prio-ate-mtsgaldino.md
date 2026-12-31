---
title: Mapa com lugar próprio até 1240 px
author: MTsGaldino-DEV
date: 2026-12-31
branch: feat/perfis-permissoes
cost: { minutes: 15, tokens: 32086 }
touches:
  - app/src/visual/Detalhes.tsx
  - app/src/visual/Mapa.tsx
  - app/src/visual/Paineis.tsx
  - app/src/visual/armazem.css
  - app/src/visual/posicoesMapa.test.ts
  - app/src/visual/posicoesMapa.ts
  - app/src/visual/telaEstreita.test.tsx
  - app/src/visual/telaEstreita.ts
---

## Decided
- De 801 a 1240 px a panorâmica tem painel à esquerda, mapa à direita (560 px ou mais) e cartões embaixo do mapa; a página rola se faltar altura. Acima de 1240 nada mudou.
- `CONSULTA_ESTREITA` passou de 800 para 1240 px: vale para o mapa (grupos em fileiras de dois, sem arrastar peças) e para a janela (sem arrastar). O empilhado do celular continua em 800, só no CSS.
- As regras da faixa usam `.armazem:not(.modo-sap)`: a visão SAP não muda.

## Tried and ruled out
- Só mudar o enquadramento ou o zoom mínimo: em 1024 px o painel e os cartões deixam uns 600x300 livres, e as 11 bases ficariam ilegíveis.

## Watch out
- Contar só peça fora do `.react-flow` engana: antes, em 1024 px dava zero fora e quase todas estavam atrás do painel e dos cartões. Medir também a sobreposição.
