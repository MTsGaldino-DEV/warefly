-- =====================================================================
-- Warefly · Logins de teste por cargo no Supabase online (21/10/2026)
--
-- Cria um login para cada cargo, para testar o app publicado:
--   teste.admin@warefly.test      administrador
--   teste.gestora@warefly.test    gestora do almoxarifado (responsável do 211)
--   teste.op211@warefly.test      operador do 211
--   teste.supervisor@warefly.test supervisor da base escolhida
--   teste.opbase@warefly.test     operador de base do grupo de teste
--   teste.equipe@warefly.test     integrante da equipe de teste
--
-- ATENÇÃO: no banco online esses logins agem sobre os dados reais (a
-- gestora de teste aprova solicitação de verdade, o operador despacha de
-- verdade). Use uma senha forte e desligue os logins no fim (seção 3).
--
-- Não troca supervisor nem operador de base de grupo real: cria o grupo
-- "TESTE · não usar" e a equipe "TESTE 01" (Zeus 999901), ligados à base
-- escolhida. Eles aparecem nas listas de grupos e equipes.
--
-- Rodar no SQL Editor do Supabase (como postgres), DEPOIS da migration
-- 20261021100000_cargos_acesso.sql. Pode rodar de novo: o que existe fica.
-- Antes de rodar, troque a senha e a base nas duas linhas marcadas.
-- =====================================================================

do $$
declare
  v_senha  text := 'TROQUE-ESTA-SENHA';   -- <<< senha dos 6 logins (mínimo 10 caracteres)
  v_base   text := 'RSP';                 -- <<< base do supervisor, do operador de base e da equipe
  v_base_id uuid;
  v_211_id  uuid;
  v_grupo   uuid;
  v_equipe  uuid;
  v_id      uuid;
  r         record;
begin
  if v_senha = 'TROQUE-ESTA-SENHA' or length(v_senha) < 10 then
    raise exception 'Troque a senha na linha marcada (mínimo 10 caracteres) antes de rodar.';
  end if;
  select id into v_base_id from public.almoxarifados where codigo = v_base and tipo = 'base';
  select id into v_211_id from public.almoxarifados where tipo = 'regional' order by codigo limit 1;
  if v_base_id is null or v_211_id is null then
    raise exception 'Base % ou almoxarifado regional não encontrados.', v_base;
  end if;

  -- 1. Usuários (o gatilho cria o perfil a partir do app_metadata)
  for r in
    select * from (values
      ('teste.admin',      'Teste Admin',      'admin',    '90001', null),
      ('teste.gestora',    'Teste Gestora',    'operador', '90002', null),
      ('teste.op211',      'Teste Operador 211', 'operador', '90003', null),
      ('teste.supervisor', 'Teste Supervisor', 'operador', '90004', null),
      ('teste.opbase',     'Teste Operador de Base', 'operador', '90005', null),
      ('teste.equipe',     'Teste Equipe',     'operador', '90006', 'e90006')
    ) as x (usuario, nome, papel, matricula, cemig)
  loop
    if not exists (select 1 from auth.users where email = r.usuario || '@warefly.test') then
      v_id := gen_random_uuid();
      insert into auth.users (instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
                              raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
                              confirmation_token, email_change, email_change_token_new, recovery_token)
      values ('00000000-0000-0000-0000-000000000000', v_id, 'authenticated', 'authenticated', r.usuario || '@warefly.test',
              extensions.crypt(v_senha, extensions.gen_salt('bf')), now(),
              jsonb_build_object('provider', 'email', 'providers', jsonb_build_array('email'), 'nome', r.nome,
                                 'matricula', r.matricula, 'matricula_cemig', r.cemig, 'papel', r.papel),
              jsonb_build_object('nome', r.nome), now(), now(), '', '', '', '');
      insert into auth.identities (id, user_id, identity_data, provider, provider_id, last_sign_in_at, created_at, updated_at)
      values (gen_random_uuid(), v_id, jsonb_build_object('sub', v_id::text, 'email', r.usuario || '@warefly.test'), 'email', v_id::text, now(), now(), now());
    end if;
    update public.perfis set ativo = true where email = r.usuario || '@warefly.test';
  end loop;

  -- 2. Cargos
  insert into public.atribuicoes (almox_id, usuario_id, funcao)
  select v.almox, p.id, v.funcao::public.funcao_atribuicao
    from (values (v_211_id, 'teste.gestora', 'responsavel'),
                 (v_211_id, 'teste.op211', 'operador'),
                 (v_base_id, 'teste.supervisor', 'responsavel'),
                 (v_base_id, 'teste.supervisor', 'supervisor')) as v (almox, usuario, funcao)
    join public.perfis p on p.email = v.usuario || '@warefly.test'
  on conflict do nothing;

  -- Grupo de teste: o supervisor de teste e o operador de base de teste.
  select id into v_grupo from public.grupos where nome = 'TESTE · não usar';
  if v_grupo is null then
    insert into public.grupos (nome, tipo_equipe) values ('TESTE · não usar', 'multifuncional') returning id into v_grupo;
  end if;
  update public.grupos
     set ativo = true,
         supervisor_id = (select id from public.perfis where email = 'teste.supervisor@warefly.test'),
         operador_base_id = (select id from public.perfis where email = 'teste.opbase@warefly.test')
   where id = v_grupo;
  insert into public.grupo_locais (grupo_id, almox_id) values (v_grupo, v_211_id), (v_grupo, v_base_id) on conflict do nothing;

  -- Equipe de teste: retira no 211 e na base; o colaborador de teste é o integrante.
  select id into v_equipe from public.equipes where codigo_zeus = 999901;
  if v_equipe is null then
    insert into public.equipes (codigo_zeus, nome, integrantes, frota, grupo_id)
    values (999901, 'TESTE 01', 'Teste Equipe', 'TST0A00', v_grupo) returning id into v_equipe;
  end if;
  update public.equipes set ativa = true where id = v_equipe;
  insert into public.equipe_locais (equipe_id, almox_id) values (v_equipe, v_211_id), (v_equipe, v_base_id) on conflict do nothing;
  insert into public.equipe_membros (equipe_id, colaborador_id)
  select v_equipe, p.id from public.perfis p
   where p.email = 'teste.equipe@warefly.test'
     and not exists (select 1 from public.equipe_membros m where m.colaborador_id = p.id and m.fim is null);

  raise notice 'Logins de teste prontos na base %. Entre com teste.<cargo>@warefly.test e a senha escolhida.', v_base;
end $$;

-- Conferência: um login por cargo.
select p.email, p.nome, p.papel, p.ativo,
       string_agg(distinct a.funcao::text || ' ' || x.codigo, ', ') as atribuicoes
  from public.perfis p
  left join public.atribuicoes a on a.usuario_id = p.id
  left join public.almoxarifados x on x.id = a.almox_id
 where p.email like 'teste.%@warefly.test'
 group by p.email, p.nome, p.papel, p.ativo
 order by p.email;

-- =====================================================================
-- 3. Desligar os logins de teste (rode só esta parte quando terminar)
-- =====================================================================
-- update public.perfis set ativo = false where email like 'teste.%@warefly.test';
-- update public.grupos set ativo = false where nome = 'TESTE · não usar';
-- update public.equipes set ativa = false where codigo_zeus = 999901;
