---
title: "Início no celular: mapa abaixo do painel"
author: MTsGaldino-DEV
date: 2026-12-30
branch: feat/perfis-permissoes
cost: { minutes: 28, tokens: 271947 }
touches:
  - app/src/visual/armazem.css
  - app/src/visual/Armazem.test.tsx
  - app/src/visual/Armazem.tsx
  - app/src/visual/DadosArmazem.test.tsx
  - app/src/visual/DadosArmazem.tsx
---

## Decided
- Até 800 px (`telaEstreita.ts` e o `@media` de `armazem.css`, mesmo corte): painel, mapa e cartões um abaixo do outro. O painel tem 80dvh e rola por dentro, senão o mapa da gestora fica a mais de 6.000 px.
- Mapa estreito: grupos em fileiras de dois (`posicoesMapa.ts`), 3256 acima do 211, peças sem arraste e posições salvas ignoradas. A disposição da tela larga não mudou.
- Janela, gaveta e véus são `position: fixed` no celular. Janela de duas colunas empilha.

## Tried and ruled out
- Só trocar a ordem com CSS e enquadrar o desenho largo: as 11 bases numa linha ficam com cerca de 1/4 do tamanho, ilegíveis.

## Watch out
- O `@media (max-width: 800px)` vem antes de `.janela`, `.mapa-camada`, `.barra-base` e `.aviso-palco` no arquivo: lá dentro é preciso prefixar com `.armazem-palco` para vencer.
- O popover do despacho usa coordenada relativa a `.armazem-palco`, não a `.react-flow`: no celular o mapa não começa no topo do palco.
- jsdom descarta `left: min(...)`; confira o popover no navegador.
