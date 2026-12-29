---
title: "Listas suspensas: visual por base-select, Esc e testes no Windows"
author: MTsGaldino-DEV
date: 2026-12-29
branch: feat/perfis-permissoes
cost: { minutes: 4, tokens: 182255 }
touches:
  - app/src/index.css
---

## Decided
- O visual dos <select> fica em app/src/index.css com appearance: base-select; o elemento continua <select>, entao selectOption dos E2E segue valendo.

## Tried and ruled out
- Componente React proprio no lugar do <select>: reescreveria cerca de 25 usos, o teclado, a acessibilidade e os E2E.

## Watch out
- Com a lista aberta o Esc chega aos listeners de window: janela (Detalhes.tsx) e gaveta (Paineis.tsx) precisam ignorar alvo HTMLOptionElement.
- Vitest rodado com o caminho em "c:" minusculo derruba todas as suites ("reading 'config'"); rodar a partir de C:\ maiusculo.
- Chromium do Playwright nao esta baixado nesta maquina; channel 'msedge' funciona para capturas.
