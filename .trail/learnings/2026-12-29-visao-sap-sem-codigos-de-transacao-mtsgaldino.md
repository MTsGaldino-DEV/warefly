---
title: Visao SAP sem codigos de transacao na tela
author: MTsGaldino-DEV
date: 2026-12-29
branch: feat/perfis-permissoes
cost: { minutes: 11, tokens: 30639 }
---

## Decided
- Matheus pediu para tirar os códigos ZWF: não fazem sentido para quem usa. Saíram do menu,
  o campo "Transação" saiu da barra e o arquivo do Excel leva o nome da tela.
- ZWF01..ZWF07 continuam só como identificadores internos no código.

## Tried and ruled out
- Campo de comando no estilo SAP GUI com códigos inventados: recusado depois de ir para produção.

## Watch out
- Não voltar a mostrar esses códigos sem pedido.
