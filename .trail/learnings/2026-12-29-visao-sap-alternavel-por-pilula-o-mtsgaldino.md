---
title: "Visao SAP alternavel por pilula: o que foi proposto e o que falta escolher"
author: MTsGaldino-DEV
date: 2026-12-29
branch: feat/perfis-permissoes
cost: { minutes: 1, tokens: 33957 }
touches:
  - app/src/visual/Armazem.tsx
  - MEMORIA_COMPARTILHADA.md
---

## Decided
- Em 29/12/2026 Matheus pediu uma visao estilo SAP alternavel por um botao em pilula com a visao panoramica. A panoramica continua; isto substitui a ideia de 28/12 de trocar a interface inteira.
- Proposto e AINDA NAO aprovado: a pilula troca a operacao inteira (nao so o mapa), mesmos dados, permissoes e banco, janelas atuais (JanelaDetalhe) reaproveitadas, escolha lembrada no navegador.
- Aguardando: SAP GUI classico (recomendado, supondo que o almoxarifado usa MB52/MIGO) ou SAP Fiori.

## Tried and ruled out
- Nada implementado nem testado nesta etapa.

## Watch out
- O ponto de troca e app/src/visual/Armazem.tsx: menu em pilulas, mapa, gaveta e janela sao estado local de Inicio().
- A visibilidade do menu por cargo (poderes) esta no filtro de MENU em Armazem.tsx; a visao SAP precisa da mesma regra.
- O conteudo da Gaveta (Paineis.tsx) e em cartoes: a visao densa precisa de tabelas novas.
