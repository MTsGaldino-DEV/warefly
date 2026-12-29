---
title: "Visao SAP: janelas e gaveta no estilo SAP"
author: MTsGaldino-DEV
date: 2026-12-29
branch: feat/perfis-permissoes
cost: { minutes: 9, tokens: 62416 }
touches:
  - app/src/visual/Armazem.test.tsx
  - app/src/visual/Armazem.tsx
  - app/src/visual/armazem.css
  - app/src/visual/sap/FiltroColuna.tsx
  - app/src/visual/sap/GradeAlv.tsx
  - app/src/visual/sap/VisaoSap.test.tsx
  - app/src/visual/sap/VisaoSap.tsx
  - app/src/visual/sap/grade.test.ts
  - app/src/visual/sap/grade.ts
  - app/src/visual/sap/sap.css
---

## Decided
- Matheus pediu que o que abre na visão SAP também seja estilo SAP. Feito só com CSS escopado em
  `.armazem.modo-sap` (sap/janelas.css), sem duplicar formulários.

## Tried and ruled out
- Refazer os formulários em layout próprio da SAP: mais código e duas regras de gravação para manter.

## Watch out
- Classe nova em janela da panorâmica pode precisar de regra em janelas.css para não destoar na SAP.
- No celular, `.janela-corpo.duas-colunas` não empilha na panorâmica: o resumo cobre o formulário.
