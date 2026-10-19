-- =====================================================================
-- Warefly · Retirada no balcão, equipe pela tela nova e mínimos (19/10/2026)
-- Spec 4.1 (supervisor retira no 211 para a base), cadastro de equipe do
-- Início, kit mínimo do carro e estoque mínimo do local.
-- Roda com: supabase test db (tudo em transação).
--
-- Os eventos de documento com itens são gravados no commit (gatilho
-- adiado). Aqui não há commit: tests.gravar() antecipa esse momento,
-- ainda com a pessoa logada, como acontece no fim de cada chamada.
-- =====================================================================
begin;
create extension if not exists pgtap with schema extensions;
set local search_path = public, extensions;

select * from no_plan();

-- ---------------------------------------------------------------------
-- Apoio
-- ---------------------------------------------------------------------
create schema tests;
grant usage on schema tests to authenticated, anon;

create table tests.ctx (chave text primary key, valor uuid not null);
grant all on tests.ctx to authenticated;

create function tests.u(p text) returns uuid language sql immutable as $$
  select case p
    when 'ADMIN'   then '00000000-0000-4000-a000-0000000009c1'
    when 'GESTORA' then '00000000-0000-4000-a000-0000000009c2'
    when 'OP211'   then '00000000-0000-4000-a000-0000000009c3'
    when 'VICTOR'  then '00000000-0000-4000-a000-0000000009c4'
    when 'OPBV'    then '00000000-0000-4000-a000-0000000009c5'
    when 'VINI'    then '00000000-0000-4000-a000-0000000009c6'
    when 'E1'      then '00000000-0000-4000-a000-0000000009c7'
    when 'E2'      then '00000000-0000-4000-a000-0000000009c8'
  end::uuid
$$;

create function tests.m(p text) returns uuid language sql immutable as $$
  select case p
    when 'PARAF' then '10000000-0000-4000-a000-0000000009d1'
    when 'CONEC' then '10000000-0000-4000-a000-0000000009d2'
  end::uuid
$$;

create function tests.j(p text) returns jsonb language sql immutable as $$
  select replace(replace(p, '"PARAF"', '"' || tests.m('PARAF') || '"'),
                            '"CONEC"', '"' || tests.m('CONEC') || '"')::jsonb
$$;

create function tests.a(c text) returns uuid language sql stable security definer as $$
  select id from public.almoxarifados where codigo = c
$$;
create function tests.g(n text) returns uuid language sql stable security definer as $$
  select id from public.grupos where nome = n
$$;
create function tests.eq(z integer) returns uuid language sql stable security definer as $$
  select id from public.equipes where codigo_zeus = z
$$;
create function tests.id(k text) returns uuid language sql stable security definer as $$
  select valor from tests.ctx where chave = k
$$;
create function tests.guarda(k text, v uuid) returns uuid language sql security definer as $$
  insert into tests.ctx values (k, v) on conflict (chave) do update set valor = excluded.valor returning valor
$$;
create function tests.saldo(c text, m text) returns numeric language sql stable security definer as $$
  select coalesce(sum(quantidade), 0) from public.movimentacoes where almox_id = tests.a(c) and material_id = tests.m(m)
$$;
create function tests.disp(m text) returns numeric language sql stable security definer as $$
  select interno.fn_disponivel(tests.a('211'), tests.m(m))
$$;
create function tests.codigo(t text, i uuid) returns text language plpgsql stable security definer as $$
declare v text;
begin
  execute format('select codigo from public.%I where id = $1', t) into v using i;
  return v;
end $$;
create function tests.foto(r uuid) returns text language plpgsql security definer as $$
declare n text := r || '/' || gen_random_uuid() || '.jpg';
begin
  insert into storage.objects (bucket_id, name) values ('recebimentos', n);
  return n;
end $$;
create function tests.guia(t text, d uuid) returns text language plpgsql security definer as $$
declare n text := t || '/' || d || '/' || gen_random_uuid() || '.pdf';
begin
  insert into storage.objects (bucket_id, name) values ('guias', n);
  return n;
end $$;
create function tests.foto_despacho(r uuid) returns text language plpgsql security definer as $$
declare n text := r || '/' || gen_random_uuid() || '.jpg';
begin
  insert into storage.objects (bucket_id, name) values ('despachos', n);
  return n;
end $$;
create function tests.gravar() returns void language plpgsql as $$
begin
  set constraints all immediate;
  set constraints all deferred;
end $$;
-- Eventos sem passar pelo RLS de quem consulta.
create function tests.ev(p_acao text, p_id uuid) returns setof public.eventos language sql stable security definer as $$
  select * from public.eventos where acao = p_acao and (entidade_id = p_id or p_id is null) order by id
$$;
create function tests.como(p text) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims', json_build_object('sub', tests.u(p), 'role', 'authenticated')::text, true);
  perform set_config('role', 'authenticated', true);
end $$;
grant execute on all functions in schema tests to authenticated, anon;

-- ---------------------------------------------------------------------
-- Dados
--   Victor supervisiona MNT, ITB e CRC (OPBV é o operador de base do
--   grupo). Vinícius supervisiona RSP, AIM e CPN. E1 é da equipe MNT-01
--   (Victor), E2 da RSP-01 (Vinícius). 211: PARAF 100, CONEC 40.
-- ---------------------------------------------------------------------
insert into auth.users (id, email, raw_user_meta_data, aud, role)
select tests.u(n), lower(n) || '@op.warefly.test', json_build_object('nome', n)::jsonb, 'authenticated', 'authenticated'
  from unnest(array['ADMIN', 'GESTORA', 'OP211', 'VICTOR', 'OPBV', 'VINI', 'E1', 'E2']) as n;
update perfis set papel = 'admin' where id = tests.u('ADMIN');
update perfis set matricula = '70001' where id = tests.u('E1');
update perfis set matricula = '70002' where id = tests.u('E2');

insert into atribuicoes (almox_id, usuario_id, funcao)
select tests.a(v.c), tests.u(v.u), v.f::funcao_atribuicao
  from (values ('211', 'GESTORA', 'responsavel'),
               ('211', 'OP211', 'operador'),
               ('MNT', 'VICTOR', 'responsavel'), ('MNT', 'VICTOR', 'supervisor'),
               ('ITB', 'VICTOR', 'responsavel'), ('ITB', 'VICTOR', 'supervisor'),
               ('CRC', 'VICTOR', 'responsavel'), ('CRC', 'VICTOR', 'supervisor'),
               ('RSP', 'VINI', 'responsavel'), ('RSP', 'VINI', 'supervisor'),
               ('AIM', 'VINI', 'responsavel'), ('AIM', 'VINI', 'supervisor'),
               ('CPN', 'VINI', 'responsavel'), ('CPN', 'VINI', 'supervisor')) as v (c, u, f);

update grupos set supervisor_id = tests.u('VICTOR'), operador_base_id = tests.u('OPBV') where nome = 'Victor';
update grupos set supervisor_id = tests.u('VINI') where nome = 'Vinícius';

insert into materiais (id, codigo_sap, descricao, unidade) values
  (tests.m('PARAF'), '7901', 'PARAFUSO OPERACAO', 'PC'),
  (tests.m('CONEC'), '7902', 'CONECTOR OPERACAO', 'PC');

insert into equipes (codigo_zeus, nome, integrantes, frota, grupo_id) values
  (990001, 'MNT-01', 'E1', 'RTA2B09', tests.g('Victor')),
  (990002, 'RSP-01', 'E2', 'PUV7C33', tests.g('Vinícius'));
insert into equipe_locais (equipe_id, almox_id) values
  (tests.eq(990001), tests.a('MNT')), (tests.eq(990001), tests.a('211')),
  (tests.eq(990002), tests.a('RSP')), (tests.eq(990002), tests.a('211'));
insert into equipe_membros (equipe_id, colaborador_id) values
  (tests.eq(990001), tests.u('E1')), (tests.eq(990002), tests.u('E2'));

select tests.como('ADMIN');
select rpc_registrar_ajuste(tests.a('211'), 'implantacao', 'Dia D', tests.j('[{"material_id":"PARAF","qtd_contada":100},{"material_id":"CONEC","qtd_contada":40}]'));


reset role;

-- Mais dois colaboradores com matrícula CEMIG, sem equipe.
insert into auth.users (id, email, raw_user_meta_data, aud, role) values
  ('00000000-0000-4000-a000-0000000009e3', 'e3@op.warefly.test', '{"nome":"E3"}', 'authenticated', 'authenticated'),
  ('00000000-0000-4000-a000-0000000009e4', 'e4@op.warefly.test', '{"nome":"E4"}', 'authenticated', 'authenticated');
update perfis set matricula = '70003', matricula_cemig = 'e70003' where id = '00000000-0000-4000-a000-0000000009e3';
update perfis set matricula = '70004', matricula_cemig = 'e70004' where id = '00000000-0000-4000-a000-0000000009e4';

-- ---------------------------------------------------------------------
-- A. Retirada no balcão do 211 pelo supervisor (spec 4.1)
-- ---------------------------------------------------------------------
select tests.como('OP211');
select is((select array_agg(nome order by nome) from fn_portadores(tests.a('RSP'))), array['VINI'], 'quem pode levar para RSP: o supervisor do grupo');
select is((select array_agg(nome order by nome) from fn_portadores(tests.a('MNT'))), array['OPBV', 'VICTOR'], 'para MNT: o supervisor e o operador de base');
select lives_ok($$ select tests.guarda('bal1', rpc_retirada_balcao(tests.a('RSP'), tests.u('VINI'), tests.j('[{"material_id":"PARAF","qtd":10},{"material_id":"CONEC","qtd":4}]'), 'Obra urgente')) $$,
  'operador do 211 lança a retirada do supervisor no balcão');
select throws_like($$ select rpc_retirada_balcao(tests.a('RSP'), tests.u('VICTOR'), tests.j('[{"material_id":"PARAF","qtd":1}]')) $$,
  '%não é supervisor nem operador de base%', 'supervisor de outro grupo não leva para RSP');
select throws_like($$ select rpc_retirada_balcao(tests.a('RSP'), tests.u('E2'), tests.j('[{"material_id":"PARAF","qtd":1}]')) $$,
  '%não é supervisor nem operador de base%', 'integrante de equipe não é portador');
select lives_ok($$ select rpc_retirada_balcao(tests.a('MNT'), tests.u('OPBV'), tests.j('[{"material_id":"PARAF","qtd":5}]')) $$,
  'operador de base leva para uma base do grupo');
select throws_like($$ select rpc_retirada_balcao(tests.a('RSP'), tests.u('VINI'), tests.j('[{"material_id":"PARAF","qtd":86}]')) $$,
  '%Disponível de 7901%', 'balcão não passa do disponível');
select throws_like($$ select rpc_retirada_balcao(tests.a('211'), tests.u('VINI'), tests.j('[{"material_id":"PARAF","qtd":1}]')) $$,
  '%base de destino%', 'destino é sempre uma base');
select tests.gravar();
reset role;
select tests.como('VINI');
select throws_ok($$ select rpc_retirada_balcao(tests.a('RSP'), tests.u('VINI'), tests.j('[{"material_id":"PARAF","qtd":1}]')) $$,
  '42501', null, 'supervisor não lança a própria retirada');
select throws_ok($$ select * from fn_portadores(tests.a('RSP')) $$, '42501', null, 'supervisor não lista portadores');
reset role;

select matches(tests.codigo('remessas', tests.id('bal1')), '^DSP-\d{4}-\d{5}$', 'retirada no balcão é um despacho DSP-');
select is((select status::text from remessas where id = tests.id('bal1')), 'encerrada', 'fecha na hora, sem trânsito');
select is((select portador_id from remessas where id = tests.id('bal1')), tests.u('VINI'), 'guarda quem levou');
select is((select conferido_por_nome from remessas where id = tests.id('bal1')), 'VINI', 'quem levou assina como quem recebeu');
select is(tests.saldo('211', 'PARAF'), 85::numeric, 'sai do 211');
select is(tests.saldo('RSP', 'PARAF'), 10::numeric, 'entra na base na mesma hora');
select is(tests.saldo('RSP', 'CONEC'), 4::numeric, 'todos os itens entram');
select is((select bool_and(qtd_recebida = qtd_enviada) from remessa_itens where remessa_id = tests.id('bal1')), true, 'recebido = enviado (sem conferência)');
select matches((select resumo from tests.ev('despacho.balcao', tests.id('bal1'))), '^Retirada no balcão DSP-\d{4}-\d{5}: VINI levou 2 materiais do 211 para RSP',
  'log da retirada no balcão');
select is((select count(*)::int from eventos where entidade_id = tests.id('bal1') and acao = 'despacho.criado'), 0, 'sem evento de despacho comum');
select tests.como('OP211');
select lives_ok(format($$ select rpc_registrar_guia('remessa', %L, %L) $$, tests.id('bal1'), tests.guia('remessa', tests.id('bal1'))),
  'operador anexa a guia assinada pelo portador');
reset role;
select throws_ok($$ insert into remessas (tipo, origem_id, destino_id, enviado_por, data_envio, portador_id, pedido_id)
                    values ('atendimento', tests.a('211'), tests.a('RSP'), tests.u('OP211'), fn_hoje(), tests.u('VINI'), tests.id('bal1')) $$,
  '23514', null, 'portador só em despacho');

-- ---------------------------------------------------------------------
-- B. Cadastro de equipe pela tela nova
-- ---------------------------------------------------------------------
select tests.como('VINI');
select throws_ok($$ select rpc_salvar_equipe_tela(990010, 'RSP-02', tests.g('Vinícius'), 'abc1d23', tests.a('RSP'), array[tests.a('RSP')], array['70003']) $$,
  '42501', null, 'supervisor não cadastra equipe');
reset role;
select tests.como('GESTORA');
select lives_ok($$ select tests.guarda('eq', rpc_salvar_equipe_tela(990010, 'RSP-02', tests.g('Vinícius'), 'abc1d23', tests.a('RSP'), array[tests.a('RSP'), tests.a('AIM')], array[' 70003 '])) $$,
  'gestora cadastra a equipe com origem, placa, bases e integrante');
select throws_like($$ select rpc_salvar_equipe_tela(990011, 'RSP-03', tests.g('Vinícius'), 'abc1d24', tests.a('CPN'), array[tests.a('RSP')], array['70004']) $$,
  '%precisa estar entre as bases liberadas%', 'origem fora das bases liberadas é recusada');
select throws_like($$ select rpc_salvar_equipe_tela(990011, 'RSP-03', tests.g('Vinícius'), 'abc1d24', tests.a('RSP'), array[tests.a('RSP')], array['70001']) $$,
  '%já está na equipe MNT-01%', 'integrante de outra equipe é recusado');
select throws_like($$ select rpc_salvar_equipe_tela(990011, 'RSP-03', tests.g('Vinícius'), 'abc1d24', tests.a('RSP'), array[tests.a('RSP')], array['99999']) $$,
  '%não encontrada%', 'matrícula desconhecida é recusada');
select throws_like($$ select rpc_salvar_equipe_tela(990011, 'RSP-03', tests.g('Vinícius'), 'abc1d24', tests.a('RSP'), array[tests.a('RSP')], array[]::text[]) $$,
  '%ao menos um integrante%', 'equipe sem integrante é recusada');
reset role;
select is((select origem_id from equipes where id = tests.id('eq')), tests.a('RSP'), 'origem gravada');
select is((select frota from equipes where id = tests.id('eq')), 'ABC1D23', 'placa em maiúsculas');
select is((select integrantes from equipes where id = tests.id('eq')), 'E3', 'integrantes pelo nome');
select is((select array_agg(a.codigo order by a.codigo) from equipe_locais l join almoxarifados a on a.id = l.almox_id where l.equipe_id = tests.id('eq')),
  array['AIM', 'RSP'], 'bases liberadas');
select is((select colaborador_id from equipe_membros where equipe_id = tests.id('eq') and fim is null), '00000000-0000-4000-a000-0000000009e3'::uuid,
  'integrante vinculado pela matrícula');

select tests.como('GESTORA');
select lives_ok($$ select rpc_salvar_equipe_tela(990010, 'RSP-02', tests.g('Vinícius'), 'abc1d23', tests.a('211'), array[tests.a('RSP')], array['70004'], tests.id('eq')) $$,
  'gestora edita: origem no 211 e troca o integrante');
reset role;
select is((select origem_id from equipes where id = tests.id('eq')), tests.a('211'), 'origem pode ser o 211 Geral');
select is((select array_agg(colaborador_id) from equipe_membros where equipe_id = tests.id('eq') and fim is null),
  array['00000000-0000-4000-a000-0000000009e4'::uuid], 'quem saiu da lista foi desvinculado, quem entrou vinculado');
select ok(exists (select 1 from equipe_membros where equipe_id = tests.id('eq') and colaborador_id = '00000000-0000-4000-a000-0000000009e3' and fim is not null),
  'o histórico do integrante que saiu fica');

-- ---------------------------------------------------------------------
-- C. Mínimos: kit do carro, ajuste da equipe e estoque mínimo do local
-- ---------------------------------------------------------------------
select tests.como('VINI');
select throws_ok($$ select rpc_definir_kit_minimo('moto', tests.j('[{"material_id":"PARAF","qtd":5}]')) $$, '42501', null, 'supervisor não define kit');
select throws_ok($$ select rpc_definir_minimos_local(tests.a('RSP'), tests.j('[{"material_id":"PARAF","qtd":5}]')) $$, '42501', null, 'supervisor não define mínimo da base');
reset role;
select tests.como('GESTORA');
select is(rpc_definir_kit_minimo('moto', tests.j('[{"material_id":"PARAF","qtd":5},{"material_id":"CONEC","qtd":2}]')), 2, 'gestora define o kit da moto');
select is(rpc_definir_kit_minimo('moto', tests.j('[{"material_id":"PARAF","qtd":6},{"material_id":"CONEC","qtd":0}]')), 1, 'gravar troca a lista; zero tira o material');
select throws_like($$ select rpc_definir_kit_minimo('moto', tests.j('[{"material_id":"PARAF","qtd":-1}]')) $$, '%de zero para cima%', 'quantidade negativa é recusada');
select throws_like($$ select rpc_definir_kit_minimo('moto', tests.j('[{"material_id":"PARAF","qtd":1},{"material_id":"PARAF","qtd":2}]')) $$, '%repetido%', 'material repetido é recusado');
select is(rpc_definir_minimos_equipe(tests.eq(990001), tests.j('[{"material_id":"CONEC","qtd":0},{"material_id":"PARAF","qtd":3}]')), 2, 'ajuste por equipe guarda até o zero (tira do kit)');
select is(rpc_definir_minimos_local(tests.a('RSP'), tests.j('[{"material_id":"PARAF","qtd":20}]')), 1, 'gestora define o mínimo da base');
select tests.gravar();
reset role;
select is((select qtd from kit_minimo where tipo = 'moto' and material_id = tests.m('PARAF')), 6::numeric, 'kit gravado');
select is((select count(*)::int from kit_minimo where tipo = 'moto'), 1, 'material zerado saiu do kit');
select is((select qtd from equipe_minimos where equipe_id = tests.eq(990001) and material_id = tests.m('CONEC')), 0::numeric, 'zero da equipe fica gravado');
select is((select resumo from eventos where acao = 'minimo.kit' order by id desc limit 1), 'Kit mínimo do carro (moto) definido com 1 material', 'kit entra no log');
select is((select resumo from eventos where acao = 'minimo.local'), 'Estoque mínimo de RSP definido com 1 material', 'mínimo da base entra no log');

select tests.como('VINI');
select is((select qtd from minimos_local where almox_id = tests.a('RSP') and material_id = tests.m('PARAF')), 20::numeric, 'supervisor vê o mínimo da base dele');
select ok(exists (select 1 from kit_minimo), 'todos veem o kit');
reset role;
select tests.como('VICTOR');
select is((select count(*)::int from minimos_local where almox_id = tests.a('RSP')), 0, 'supervisor de outro grupo não vê o mínimo de RSP');
reset role;

select * from finish();
rollback;
