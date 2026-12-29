---
title: "Cartoes do supervisor: lista encurta conforme a altura da tela"
author: MTsGaldino-DEV
date: 2026-12-29
branch: feat/perfis-permissoes
cost: { minutes: 27, tokens: 289006 }
touches:
  - app/src/visual/Armazem.test.tsx
  - app/src/visual/Armazem.tsx
  - app/src/visual/armazem.css
  - app/src/visual/menu.ts
  - app/src/visual/sap/VisaoSap.tsx
  - app/src/visual/sap/VisaoSap.test.tsx
  - app/src/visual/sap/sap.css
  - MEMORIA_COMPARTILHADA.md
  - app/src/App.tsx
  - app/src/components/Layout.tsx
---

## Decided
- Resolve o que a nota "Cartoes do supervisor na panoramica" deixou aberto: `.lista-minimo` mostra 8 itens, 6 ate 960 px de altura e 4 ate 820 px (armazem.css). O total segue no numero grande.
- Medido com supervisor e gestora: nada coberto em 1366x768, 1440x900 e 1920.
## Tried and ruled out
- Mudar AJUSTE do Mapa.tsx: afetaria todos os cargos; a causa era so a altura dos cartoes do supervisor.
## Watch out
- Com menos de ~720 px de altura util ainda ha sobreposicao pequena, tambem na gestora: o mapa tem zoom minimo de 0.5.
