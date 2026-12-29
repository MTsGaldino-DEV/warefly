---
title: Planilha TraceOne saiu da tela; nao pertence a aba Despachos
author: MTsGaldino-DEV
date: 2026-12-29
branch: feat/perfis-permissoes
cost: { minutes: 3, tokens: 18883 }
touches:
  - app/src/visual/Paineis.tsx
  - app/src/lib/traceone.ts
---

## Decided
- Em 29/12/2026 Matheus pediu para retirar, por enquanto, a planilha de medidores do TraceOne. Regra dele: nao faz sentido encontra-la na aba Despachos.
- Removidos o componente ExportarTraceOne (app/src/visual/Paineis.tsx) e a legenda sobre TraceOne em SeriaisDoDocumento (Detalhes.tsx).
- Mantidos: registro de seriais no documento, app/src/lib/traceone.ts com testes, seriaisTraceOne no DadosArmazem e a RPC fn_seriais_traceone. Nenhuma migration.

## Tried and ruled out
- Esconder com uma chave em RECURSOS: ao religar, o botao voltaria para Despachos. Para retomar, recuperar ExportarTraceOne do historico do Git e escolher outro lugar.

## Watch out
- Isto substitui a parte do learning da aba Despachos (29/12) que cita a planilha TraceOne como acao da aba.
- lib/traceone.ts e seriaisTraceOne estao sem uso na tela de proposito; nao apagar como codigo morto sem perguntar.
- Esta maquina nao tem Python; scripts de edicao em Node.
