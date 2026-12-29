---
title: "Visao SAP: SAP GUI classico escolhido e o que so existe nos paineis do mapa"
author: MTsGaldino-DEV
date: 2026-12-29
branch: feat/perfis-permissoes
cost: { minutes: 2, tokens: 55935 }
touches:
  - docs/superpowers/specs/2026-12-29-warefly-visao-sap-design.md
  - app/src/visual/Paineis.tsx
---

## Decided
- Em 29/12/2026 Matheus escolheu o SAP GUI classico (nao Fiori) para a visao alternavel por pilula. Substitui a pendencia da nota anterior do mesmo dia.
- Desenho em docs/superpowers/specs/2026-12-29-warefly-visao-sap-design.md, aguardando aprovacao. Nada alterado no app.

## Tried and ruled out
- Rota separada /sap (alternar recarrega dados) e trocar so o CSS da gaveta (continua em cartoes): descartados no desenho.

## Watch out
- Novo despacho, nova retirada e historico de retiradas so saem do PainelSaida (Paineis.tsx): sem o mapa, a visao SAP precisa oferece-los.
- Arquivar/reativar reserva so existe na gaveta 'reserva' (ArquivarReserva), nao na JanelaReservas.
- JanelaDetalhe exige o ref palco e estilos de .armazem.
