---
title: "Cartoes do supervisor na panoramica: vazamento e mapa coberto"
author: MTsGaldino-DEV
date: 2026-12-29
branch: feat/perfis-permissoes
cost: { minutes: 29, tokens: 203078 }
touches:
  - app/src/visual/sap/VisaoSap.test.tsx
  - app/src/visual/sap/VisaoSap.tsx
  - app/src/visual/sap/sap.css
  - app/e2e/08-inicio.spec.ts
  - app/src/components/ColaboradorBusca.test.tsx
  - app/src/components/ColaboradorBusca.tsx
  - app/src/components/MaterialBusca.tsx
  - app/src/components/useLista.ts
  - app/src/index.css
  - app/src/pages/admin/Inventario.test.tsx
---

## Decided
- O cartao "Acompanhamento das suas bases" (CartoesSupervisor) reusa Indicadores do cabecalho. Corrigido so por CSS: `.cartao-grafico .indicadores` em coluna. Cabecalho intacto. Sem commit ao salvar esta nota.
## Tried and ruled out
- Confiar no titulo da pagina como prova de que o Inicio abriu: ele aparece antes dos dados. Esperar "Carregando o almoxarifado" sumir.
## Watch out
- Em 1366x768 os cartoes do supervisor cobrem as bases do mapa (lista de ate 8 itens abaixo do minimo). Nao corrigido.
- Vitest em paralelo pleno deu 2 falhas (uma por timeout de 5 s); com --maxWorkers=2 passaram 139 de 139.
- O 403 em fn_separado_211 para supervisor e a regra do banco, nao defeito.
