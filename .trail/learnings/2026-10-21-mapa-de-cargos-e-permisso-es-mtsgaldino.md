---
title: Mapa de cargos e permissões do Warefly
author: MTsGaldino-DEV
date: 2026-10-21
branch: feat/perfis-permissoes
cost: { minutes: 2, tokens: 24278 }
touches:
  - app/src/lib/admin.ts
  - app/src/lib/perfis.ts
  - app/e2e/apoio.ts
  - app/e2e/preparar.ts
---

## Decided
Os 6 cargos do Warefly e como são definidos (nenhum é RBAC granular, tudo é papel fixo + atribuição por almoxarifado/grupo):
- admin: perfis.papel = 'admin' — acesso total.
- Gestora do almoxarifado: atribuição 'responsavel' no almoxarifado regional (fn_eh_gestora). Acesso: estoque/ajustes do regional + bases dele; abas admin com gestora:true (app/src/lib/admin.ts).
- Supervisor: atribuição 'supervisor' numa base (fn_eh_supervisor_de_grupo). Vê estoque/movimentação e mantém membros das equipes que supervisiona.
- Operador do 211: atribuição 'operador', só válida no almoxarifado regional (trigger interno.tg_atribuicao_almox em 20261015100100_perfis_permissoes.sql bloqueia 'operador' em não-regional).
- Operador de base: grupos.operador_base_id (fn_eh_operador_base) — mesmo acesso do supervisor do grupo; é o "braço direito" dele, definido via rpc_definir_operador_base_grupo (só admin chama).
- Equipe/colaborador: login por matrícula (app Android), membro de equipe_membros — só vê a própria equipe (fn_pode_ver_equipe, fn_membro_da_equipe). Perfil criado pela Edge Function "colaboradores" (20261014100000_colaboradores_acesso.sql).

papel_usuario enum é só ('admin','gestao','operador') — 'gestao' (Gerência) foi extinto em 15/10/2026 (perfis_sem_gerencia_ck check) mas o valor fica no enum porque Postgres não remove valor de enum; fn_eh_gestao() hoje sempre retorna false.

rotuloDoPerfil (app/src/lib/perfis.ts) só distingue admin/gestao/gestora/supervisor — operador do 211 e operador de base aparecem ambos como "Operador" no rótulo, sem diferenciação visual.

## Tried and ruled out
Não cheguei a propor/implementar mudança nenhuma ainda — só mapeei o esquema atual a pedido do usuário, que quer melhorar os cargos e ter login de teste para cada um. Fiquei no brainstorming (parei para perguntar antes de implementar).

## Watch out
Logins de teste hoje (app/e2e/apoio.ts USUARIOS) cobrem só admin/gestao/carlos/victor/vinicius via atribuições manuais em app/e2e/preparar.ts — NÃO cobrem isoladamente supervisor, operador de base, nem um colaborador/equipe com login por matrícula. Qualquer nova leva de logins de teste por cargo precisa somar um colaborador com matrícula (fluxo da Edge Function "colaboradores"), não só perfis+atribuicoes.
