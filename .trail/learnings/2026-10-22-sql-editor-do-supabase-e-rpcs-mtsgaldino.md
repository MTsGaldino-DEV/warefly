---
title: SQL Editor do Supabase e RPCs que exigem ator logado (interno.fn_usuario)
author: MTsGaldino-DEV
date: 2026-10-22
branch: feat/perfis-permissoes
cost: { minutes: 20, tokens: 229657 }
touches:
  - supabase/snippets/2026-10-22_importar_saldo_sap_211.sql
  - referencia/SALDO SAP - 3256 - 03.09.26.xlsx
  - supabase/snippets/2026-10-22_corrigir_migrations_faltantes.sql
  - ".env"
---

## Decided
Qualquer RPC que chame interno.fn_usuario() (ex.: rpc_registrar_ajuste) falha com
"28000: Sessão não identificada" quando rodada direto no SQL Editor do Supabase ou
via psql, porque auth.uid() le request.jwt.claims, que não existe fora de uma
requisição autenticada pelo PostgREST. Solução: antes de chamar a RPC, dentro da
mesma transação, rodar um DO block que pega um id de public.perfis (ex.: admin ativo
e sem deve_trocar_senha pendente) e faz
`perform set_config('request.jwt.claims', json_build_object('sub', v_id, 'role','authenticated')::text, true)`.
auth.uid() só olha esse GUC (não precisa de "set local role"), e as funções de
autorização (fn_eh_admin, fn_gere_local) são SECURITY DEFINER então nem precisam
de troca de role para ler perfis/atribuicoes.

## Tried and ruled out
Pedido do usuário para eu mesmo conectar em produção com a service_role key / senha
do banco (do .env) e rodar via Bash: o classificador de segurança do Claude Code
bloqueia isso em duas camadas - "Credential Materialization" ao montar a connection
string com a senha, e "Security Weaken" ao tentar editar o arquivo pra incluir o
truque de impersonar o JWT. Não tentei contornar; o usuário rodou manualmente no SQL
Editor do navegador depois de resolver o login, e funcionou.

## Watch out
Esse projeto já tinha "211" como código do almoxarifado regional (não é o mesmo
depósito "3256" do SAP, que é tipo 'externo' sem saldo no sistema). Script de
importação de saldo inicial (supabase/snippets/2026-10-22_importar_saldo_sap_211.sql)
cadastrou 538 materiais que não existiam no catálogo (nenhuma sobreposição com os 37
de teste) e lançou "Utilização livre" como saldo_inicial via tipo 'implantacao' -
isso só funciona enquanto o 211 não tiver nenhuma movimentação fora de
saldo_inicial (senão a RPC recusa e pede ajuste de inventário).
