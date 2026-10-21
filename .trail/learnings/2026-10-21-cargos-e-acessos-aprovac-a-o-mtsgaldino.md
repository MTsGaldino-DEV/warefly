---
title: "Cargos e acessos: aprovação da gestora, devolução do 211, aplicado e seriais"
author: MTsGaldino-DEV
date: 2026-10-21
branch: feat/perfis-permissoes
cost: { minutes: 111, tokens: 730414 }
touches:
  - supabase/migrations/20261021100000_cargos_acesso.sql
  - supabase/tests/database/01_warefly.test.sql
  - supabase/tests/database/12_cargos_acesso.test.sql
  - app/src/visual/DadosArmazem.tsx
  - app/src/visual/modelo.ts
  - app/src/lib/traceone.ts
  - app/src/lib/traceone.test.ts
  - app/src/visual/Paineis.tsx
  - supabase/snippets/2026-10-21_logins_teste_online.sql
  - docs/logins-de-teste.md
---

## Decided
- Solicitação: só a gestora (fn_gere_local do atendente) ou admin aprova e cancela. O operador do 211 vê só as 'aprovado', despacha exatamente qtd_aprovada (rpc_enviar_remessa_pedido recusa diferente, hint 'devolver_gestao') ou devolve com rpc_devolver_pedido, que volta para 'solicitado' e zera qtd_aprovada.
- Contagem de inventário: só gestora/admin (interno.fn_exigir_contador). Reserva: arquivar/reativar só gestora/admin (fn_gere_reservas).
- Cargo equipe no front = ativo, sem atribuição, sem base de operador, sem supervisionar grupo, mas membro de equipe. Vê só fn_bases_da_minha_equipe() (equipe_locais tipo base, nunca o 211).
- Carro da equipe = retiradas − consumos_equipe. O aplicado entra por rpc_lancar_consumo_equipe (manual, idempotente por p_id) ou rpc_importar_consumo_gdis (upsert por referencia+equipe+material).
- Seriais: materiais.serializado (marcado por descrição 'medidor%'), tabela seriais_movimentados (saida_id xor remessa_id), gravados depois do documento por rpc_registrar_seriais. Planilha TraceOne vem de fn_seriais_traceone, matrícula CEMIG quando existe.
## Tried and ruled out
- Testar o snippet de zerar renomeando o admin só em perfis: o delete olha auth.users e apaga o admin. Renomeie nos dois.
- Rodar vitest junto com a suíte e2e: os dois estouram tempo por carga de CPU; rode separados.
## Watch out
- O globalSetup do e2e zera o banco local. Para voltar os dados: supabase db reset --local e carregar supabase/snippets/2026-10-20_operacao_ficticia.sql.
- O snippet de logins online recusa a senha padrão de propósito; os logins teste.* agem sobre dados reais no online.
