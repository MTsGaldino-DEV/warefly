---
title: "Revisão da visão SAP: releitura durante gravação duplica retirada"
author: MTsGaldino-DEV
date: 2026-12-29
branch: feat/perfis-permissoes
cost: { minutes: 15, tokens: 63547 }
touches:
  - app/src/visual/Armazem.test.tsx
  - app/src/visual/Armazem.tsx
  - app/src/visual/armazem.css
  - app/src/visual/sap/VisaoSap.test.tsx
  - app/src/visual/sap/VisaoSap.tsx
  - app/src/visual/sap/telas.test.ts
  - app/src/visual/sap/telas.ts
  - app/src/visual/sap/GradeAlv.tsx
  - app/src/visual/sap/sap.css
  - docs/superpowers/plans/2026-12-29-warefly-visao-sap.md
---

## Decided
- A visão SAP não relê (F8/Atualizar) com janela, gaveta ou guia aberta, nem durante uma leitura.
- Até 1240px o menu do topo desce para a segunda linha: com a pílula não cabe tudo numa.
- Trocar de visão mantém a gaveta da reserva (tem formulário) e fecha as outras.

## Tried and ruled out
- Usar capacidade() em pedido já aprovado: o disponível do 211 já desconta a reserva do próprio pedido e a tela diz "Sem estoque".

## Watch out
- DadosArmazem: recarregar() devolve null se outra leitura passar na frente; registrarRetirada, criarDespacho e afins fazem (await recarregar())?.find, a tela trata como falha depois de a RPC ter gravado, e um novo clique grava em dobro (novoId novo a cada vez). Não corrigido na origem.
- Conferir o topo em 801 a 1200px ao acrescentar botão: .armazem tem overflow hidden e o que sobra some.
