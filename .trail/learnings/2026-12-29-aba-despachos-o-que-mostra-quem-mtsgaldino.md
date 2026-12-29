---
title: "Aba Despachos: o que mostra, quem ve e onde o despacho nasce"
author: MTsGaldino-DEV
date: 2026-12-29
branch: feat/perfis-permissoes
cost: { minutes: 1, tokens: 74394 }
touches:
  - app/src/visual/Paineis.tsx
  - app/src/visual/dados.ts
---

## Decided
- Pergunta de Matheus em 29/12/2026, so leitura: nenhum codigo mudou.
- A aba Despachos (case 'despachos' em app/src/visual/Paineis.tsx, ConteudoDaGaveta) so consulta e completa. Lista remessas do 211 para bases (enviadas na janela DIAS_HISTORICO, mais as em_transito/com_divergencia de qualquer data) e retiradas no local.
- Todos os cargos veem a aba, menos a equipe (filtro do MENU em Armazem.tsx).
- Detalhe em JanelaDespacho (Detalhes.tsx): linha do tempo, enviado x recebido, guia assinada, fotos, historico. Seriais: opera211. Forcar recebimento: so admin, sem portador e ainda nao recebido. Planilha TraceOne: opera211 ou gestao.
- O despacho nasce em JanelaAnalise (solicitacao aprovada, operador do 211) ou em JanelaNovoDespacho (avulso, RECURSOS.despachoAvulso ligado), aberta pelo PainelSaida ou pela janela da base.

## Tried and ruled out
- trail ask com a pergunta em portugues trouxe pouco; trail grep "espacho" devolve 300 hits e corta. Mais direto: ler o case 'despachos' em Paineis.tsx e JanelaDespacho em Detalhes.tsx.

## Watch out
- No banco o despacho se chama "remessa"; a conversao fica em montarDespachos (app/src/visual/dados.ts).
- "conferido" so vale 0 ou 100: depende de data_recebimento, nao e percentual por item.
- Remessa com portador_id e retirada no balcao: conta como ativa ate a guia assinada entrar.
