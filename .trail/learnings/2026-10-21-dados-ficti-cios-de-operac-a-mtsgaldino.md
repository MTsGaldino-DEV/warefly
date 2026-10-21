---
title: "Dados fictícios de operação: script por RPCs com datas simuladas"
author: MTsGaldino-DEV
date: 2026-10-21
branch: feat/perfis-permissoes
cost: { minutes: 35, tokens: 527357 }
touches:
  - supabase/snippets/2026-10-20_operacao_ficticia.sql
  - supabase/migrations/20261015100100_perfis_permissoes.sql
  - supabase/migrations/20261001100000_gestora_ajuste.sql
  - supabase/snippets/2026-10-19_dados_demonstracao.sql
  - supabase/snippets/2026-10-19_zerar_apos_demonstracao.sql
  - supabase/migrations/20261019100100_mvp_operacao.sql
---

## Decided
- supabase/snippets/2026-10-20_operacao_ficticia.sql monta um mês de operação fictícia passando pelas RPCs, entrando como cada pessoa (demo.como / demo.sai), para números SOL-/DSP-/ENT-/INV-, saldos, permissões e log saírem como no uso real.
- Datas: tudo roda numa transação só (now() constante). Depois de cada ação, demo.datar(d, minuto) move para o dia simulado as linhas cujo timestamp = now(); as colunas de data só mudam quando estão em fn_hoje(). Hoje nunca passa da hora atual.
- Os gatilhos movimentacoes_imutavel e eventos_imutavel ficam desligados só dentro da transação, para acertar as datas.
- Ordem no remoto: 2026-10-19_zerar_apos_demonstracao.sql e depois o script novo. Fotos e guias ficam só registradas em storage.objects; o arquivo de verdade tem que ser enviado depois pela Storage API.

## Tried and ruled out
- Calcular os argumentos das RPCs com interno.* enquanto a role é authenticated: dá permissão negada. Use funções demo.* security definer e grant select nas tabelas demo.
- `where k = demo.um(arr)` dentro de subquery: a função volátil é reavaliada a cada linha (devolve 0 ou várias). Sorteie numa subquery escalar.
- random() devolve double: as funções numeric precisam de random()::numeric.

## Watch out
- Domingos são pulados: d = 2, 9, 16, 23, 30 contando de 20/10/2026. Etapa marcada num domingo não acontece.
- rpc_registrar_ajuste 'implantacao' só funciona antes de qualquer outra movimentação no local.
- O banco remoto estava sem a migration 20261019120100_eventos (relation public.eventos does not exist): rode supabase db push antes dos scripts.
- No local, a service_role não lê as tabelas públicas pelo REST (no remoto lê).
