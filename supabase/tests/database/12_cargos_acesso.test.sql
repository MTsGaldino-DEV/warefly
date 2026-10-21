-- =====================================================================
-- Warefly · Cargos e acessos (21/10/2026)
-- Solicitação em duas etapas (gestão aprova, 211 despacha ou devolve),
-- equipe vê as bases liberadas, aplicado do carro e seriais do TraceOne.
-- Roda com: supabase test db (tudo em transação).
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
    when 'ADMIN'   then '00000000-0000-4000-a000-000000000cc1'
    when 'GESTORA' then '00000000-0000-4000-a000-000000000cc2'
    when 'OP211'   then '00000000-0000-4000-a000-000000000cc3'
    when 'VICTOR'  then '00000000-0000-4000-a000-000000000cc4'
    when 'OPBV'    then '00000000-0000-4000-a000-000000000cc5'
    when 'VINI'    then '00000000-0000-4000-a000-000000000cc6'
    when 'E1'      then '00000000-0000-4000-a000-000000000cc7'
    when 'E2'      then '00000000-0000-4000-a000-000000000cc8'
  end::uuid
$$;

create function tests.m(p text) returns uuid language sql immutable as $$
  select case p
    when 'PARAF' then '10000000-0000-4000-a000-000000000cd1'
    when 'MEDID' then '10000000-0000-4000-a000-000000000cd2'
  end::uuid
$$;

create function tests.j(p text) returns jsonb language sql immutable as $$
  select replace(replace(p, '"PARAF"', '"' || tests.m('PARAF') || '"'),
                            '"MEDID"', '"' || tests.m('MEDID') || '"')::jsonb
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
create function tests.disp(m text) returns numeric language sql stable security definer as $$
  select interno.fn_disponivel(tests.a('211'), tests.m(m))
$$;
create function tests.gravar() returns void language plpgsql as $$
begin
  set constraints all immediate;
  set constraints all deferred;
end $$;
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
-- Dados: Victor supervisiona MNT (OPBV é o operador de base), Vinícius
-- supervisiona RSP. E1 é da MNT-01 (MNT e 211 liberados), E2 da RSP-01.
-- 211: PARAF 100, MEDID 10; MNT: PARAF 20.
-- ---------------------------------------------------------------------
insert into auth.users (id, email, raw_user_meta_data, aud, role)
select tests.u(n), lower(n) || '@cargos.warefly.test', json_build_object('nome', n)::jsonb, 'authenticated', 'authenticated'
  from unnest(array['ADMIN', 'GESTORA', 'OP211', 'VICTOR', 'OPBV', 'VINI', 'E1', 'E2']) as n;
update perfis set papel = 'admin' where id = tests.u('ADMIN');
update perfis set matricula = '80001', matricula_cemig = 'e80001' where id = tests.u('E1');
update perfis set matricula = '80002' where id = tests.u('E2');
update perfis set matricula = '40099' where id = tests.u('VINI');

insert into atribuicoes (almox_id, usuario_id, funcao)
select tests.a(v.c), tests.u(v.u), v.f::funcao_atribuicao
  from (values ('211', 'GESTORA', 'responsavel'),
               ('211', 'OP211', 'operador'),
               ('MNT', 'VICTOR', 'responsavel'), ('MNT', 'VICTOR', 'supervisor'),
               ('RSP', 'VINI', 'responsavel'), ('RSP', 'VINI', 'supervisor')) as v (c, u, f);

update grupos set supervisor_id = tests.u('VICTOR'), operador_base_id = tests.u('OPBV') where nome = 'Victor';
update grupos set supervisor_id = tests.u('VINI') where nome = 'Vinícius';

insert into materiais (id, codigo_sap, descricao, unidade) values
  (tests.m('PARAF'), '7801', 'PARAFUSO CARGOS', 'PC'),
  (tests.m('MEDID'), '7802', 'MEDIDOR MONOFASICO CARGOS', 'PC');

insert into equipes (codigo_zeus, nome, integrantes, frota, grupo_id) values
  (980001, 'MNT-01', 'E1', 'RTA2B09', tests.g('Victor')),
  (980002, 'RSP-01', 'E2', 'PUV7C33', tests.g('Vinícius'));
insert into equipe_locais (equipe_id, almox_id) values
  (tests.eq(980001), tests.a('MNT')), (tests.eq(980001), tests.a('211')),
  (tests.eq(980002), tests.a('RSP')), (tests.eq(980002), tests.a('211'));
insert into equipe_membros (equipe_id, colaborador_id) values
  (tests.eq(980001), tests.u('E1')), (tests.eq(980002), tests.u('E2'));

select tests.como('ADMIN');
select rpc_registrar_ajuste(tests.a('211'), 'implantacao', 'Dia D', tests.j('[{"material_id":"PARAF","qtd_contada":100},{"material_id":"MEDID","qtd_contada":10}]'));
select rpc_registrar_ajuste(tests.a('MNT'), 'implantacao', 'Dia D', tests.j('[{"material_id":"PARAF","qtd_contada":20}]'));
reset role;

select is((select serializado from materiais where id = tests.m('MEDID')), false, 'material novo nasce sem serial');
update materiais set serializado = true where id = tests.m('MEDID');

-- ---------------------------------------------------------------------
-- A. Solicitação: a gestão aprova, o 211 despacha o aprovado ou devolve
-- ---------------------------------------------------------------------
select tests.como('VINI');
select tests.guarda('sol1', rpc_criar_solicitacao(tests.a('RSP'), tests.j('[{"material_id":"PARAF","qtd":30},{"material_id":"MEDID","qtd":4}]')));
reset role;

select tests.como('OP211');
select throws_ok($$ select rpc_aprovar_pedido(tests.id('sol1'), tests.j('[{"material_id":"PARAF","qtd_aprovada":30},{"material_id":"MEDID","qtd_aprovada":4}]')) $$,
  '42501', null, 'operador do 211 não aprova');
select throws_ok($$ select rpc_devolver_pedido(tests.id('sol1'), 'Falta') $$, 'P0001', null, 'aguardando não volta para a gestão');
reset role;

select tests.como('GESTORA');
select lives_ok($$ select rpc_aprovar_pedido(tests.id('sol1'), tests.j('[{"material_id":"PARAF","qtd_aprovada":20,"motivo_corte":"Base tem saldo"},{"material_id":"MEDID","qtd_aprovada":4}]')) $$,
  'gestora aprova com corte');
reset role;
select is(tests.disp('PARAF'), 80::numeric, 'aprovado fica separado');

select tests.como('OP211');
select throws_like($$ select rpc_enviar_remessa_pedido(tests.id('sol1'), tests.j('[{"material_id":"PARAF","qtd_enviada":15},{"material_id":"MEDID","qtd_enviada":4}]')) $$,
  '%exatamente o que a gestão aprovou%7801%', 'não despacha menos que o aprovado');
select throws_like($$ select rpc_enviar_remessa_pedido(tests.id('sol1'), tests.j('[{"material_id":"PARAF","qtd_enviada":20}]')) $$,
  '%exatamente o que a gestão aprovou%7802%', 'não deixa item aprovado de fora');
select throws_like($$ select rpc_devolver_pedido(tests.id('sol1'), '  ') $$, '%motivo da devolução%', 'devolver pede o motivo');
select lives_ok($$ select rpc_devolver_pedido(tests.id('sol1'), 'Só achei 2 medidores') $$, 'operador do 211 devolve para a gestão');
select tests.gravar();
reset role;

select is((select status::text from pedidos where id = tests.id('sol1')), 'solicitado', 'devolvida volta a aguardar a gestão');
select is((select motivo_devolucao from pedidos where id = tests.id('sol1')), 'Só achei 2 medidores', 'guarda o motivo da devolução');
select is((select devolvido_por from pedidos where id = tests.id('sol1')), tests.u('OP211'), 'guarda quem devolveu');
select is((select count(*)::int from pedido_itens where pedido_id = tests.id('sol1') and qtd_aprovada is not null), 0, 'aprovação anterior é limpa');
select is(tests.disp('PARAF'), 100::numeric, 'devolver libera o separado');
select matches((select resumo from tests.ev('solicitacao.devolvida', tests.id('sol1'))), 'devolvida à gestão pelo 211: Só achei 2 medidores$', 'devolução entra no log');
select is((select ator_nome from tests.ev('solicitacao.devolvida', tests.id('sol1'))), 'OP211', 'o log guarda quem devolveu');

select tests.como('GESTORA');
select lives_ok($$ select rpc_aprovar_pedido(tests.id('sol1'), tests.j('[{"material_id":"PARAF","qtd_aprovada":20,"motivo_corte":"Base tem saldo"},{"material_id":"MEDID","qtd_aprovada":2,"motivo_corte":"Só 2 no 211"}]')) $$,
  'gestora reaprova');
reset role;
select tests.como('OP211');
select throws_ok($$ select rpc_cancelar_pedido(tests.id('sol1'), 'Desisti') $$, '42501', null, 'operador do 211 não cancela');
select lives_ok($$ select tests.guarda('rem1', rpc_enviar_remessa_pedido(tests.id('sol1'), tests.j('[{"material_id":"PARAF","qtd_enviada":20},{"material_id":"MEDID","qtd_enviada":2}]'), p_veiculo => 'qxp4e21')) $$,
  'operador do 211 despacha exatamente o aprovado');
reset role;
select is((select status::text from pedidos where id = tests.id('sol1')), 'em_transito', 'solicitação despachada');

-- ---------------------------------------------------------------------
-- B. Equipe vê só o saldo das bases liberadas
-- ---------------------------------------------------------------------
select tests.como('E1');
select set_eq($$ select almox_codigo from v_saldo $$, array['MNT'], 'equipe vê a base liberada, não o 211');
select set_eq($$ select a.codigo from fn_bases_da_minha_equipe() b join almoxarifados a on a.id = b $$, array['MNT'], 'bases da minha equipe: só as bases');
select is((select count(*)::int from pedidos), 0, 'equipe não vê as solicitações');
reset role;
select tests.como('E2');
select is((select count(*)::int from v_saldo), 0, 'base liberada sem saldo: nada a mostrar');
reset role;
update equipe_membros set fim = now() where colaborador_id = tests.u('E1');
select tests.como('E1');
select is((select count(*)::int from v_saldo), 0, 'quem saiu da equipe deixa de ver');
reset role;
update equipe_membros set fim = null where colaborador_id = tests.u('E1');

-- ---------------------------------------------------------------------
-- C. Aplicado da equipe (desconta do carro)
-- ---------------------------------------------------------------------
select tests.como('OP211');
select throws_ok($$ select rpc_lancar_consumo_equipe(tests.eq(980001), tests.j('[{"material_id":"PARAF","quantidade":3}]')) $$,
  '42501', null, 'operador do 211 não lança aplicado');
reset role;
select tests.como('VINI');
select throws_ok($$ select rpc_lancar_consumo_equipe(tests.eq(980001), tests.j('[{"material_id":"PARAF","quantidade":3}]')) $$,
  '42501', null, 'supervisor de outro grupo não lança aplicado');
reset role;
select tests.como('OPBV');
select lives_ok($$ select tests.guarda('lote1', rpc_lancar_consumo_equipe(tests.eq(980001), tests.j('[{"material_id":"PARAF","quantidade":3}]'), null, 'OS 123', '20000000-0000-4000-a000-000000000001')) $$,
  'operador de base lança o aplicado da equipe do grupo');
select is(rpc_lancar_consumo_equipe(tests.eq(980001), tests.j('[{"material_id":"PARAF","quantidade":3}]'), null, 'OS 123', '20000000-0000-4000-a000-000000000001'),
  '20000000-0000-4000-a000-000000000001'::uuid, 'repetir o mesmo lançamento não duplica');
select throws_like($$ select rpc_lancar_consumo_equipe(tests.eq(980001), tests.j('[{"material_id":"PARAF","quantidade":0}]')) $$,
  '%maior que zero%', 'aplicado zero é recusado');
reset role;
select is((select sum(quantidade) from consumos_equipe where equipe_id = tests.eq(980001)), 3::numeric, 'um lançamento só');
select is((select origem from consumos_equipe where lote_id = tests.id('lote1') limit 1), 'manual', 'lançado à mão');

select tests.como('VICTOR');
select throws_ok($$ select rpc_importar_consumo_gdis('[{"linha":1,"referencia":"S1","codigo_zeus":980001,"codigo_sap":"7801","quantidade":2,"data":"2026-10-20"}]'::jsonb) $$,
  '42501', null, 'supervisor não importa do GDIS');
reset role;
select tests.como('GESTORA');
select is((rpc_importar_consumo_gdis('[{"linha":1,"referencia":"S1","codigo_zeus":980001,"codigo_sap":"7801","quantidade":2,"data":"2026-10-20"},{"linha":2,"referencia":"S1","codigo_zeus":1,"codigo_sap":"7801","quantidade":2,"data":"2026-10-20"}]'::jsonb, true)) -> 'erros' -> 0 ->> 'linha',
  '2', 'simular aponta a linha com equipe desconhecida');
select throws_like($$ select rpc_importar_consumo_gdis('[{"linha":2,"referencia":"S1","codigo_zeus":1,"codigo_sap":"7801","quantidade":2,"data":"2026-10-20"}]'::jsonb) $$,
  '%linhas com erro%', 'com erro, nada é gravado');
select lives_ok($$ select rpc_importar_consumo_gdis('[{"linha":1,"referencia":"S1","codigo_zeus":980001,"codigo_sap":"7801","quantidade":2,"data":"2026-10-20"}]'::jsonb) $$,
  'gestora importa o serviço executado do GDIS');
select lives_ok($$ select rpc_importar_consumo_gdis('[{"linha":1,"referencia":"S1","codigo_zeus":980001,"codigo_sap":"7801","quantidade":5,"data":"2026-10-20"}]'::jsonb) $$,
  'reimportar o mesmo serviço atualiza');
reset role;
select is((select quantidade from consumos_equipe where origem = 'gdis' and referencia = 'S1'), 5::numeric, 'mesma referência atualiza, não duplica');

select tests.como('OP211');
select is((select count(*)::int from consumos_equipe), 2, 'operador do 211 vê o aplicado (balcão)');
reset role;
select tests.como('E2');
select is((select count(*)::int from consumos_equipe), 0, 'equipe não vê o aplicado de outra equipe');
reset role;

-- ---------------------------------------------------------------------
-- D. Seriais de medidor e a planilha do TraceOne
-- ---------------------------------------------------------------------
select tests.como('OP211');
select tests.guarda('ret1', rpc_registrar_retirada(tests.a('211'), tests.eq(980001), '80001', tests.j('[{"material_id":"MEDID","quantidade":2},{"material_id":"PARAF","quantidade":4}]')));
select throws_like($$ select rpc_registrar_seriais('saida', tests.id('ret1'), tests.j('[{"material_id":"PARAF","seriais":["X1"]}]')) $$,
  '%não é material serializado%', 'só material serializado tem serial');
select throws_like($$ select rpc_registrar_seriais('saida', tests.id('ret1'), tests.j('[{"material_id":"MEDID","seriais":["A1","A2","A3"]}]')) $$,
  '%saiu com 2 e ficaria com 3%', 'não passa da quantidade que saiu');
select is(rpc_registrar_seriais('saida', tests.id('ret1'), tests.j('[{"material_id":"MEDID","seriais":[" apk266303507 "]}]')), 1, 'registra o serial (maiúsculo, sem espaço)');
select throws_like($$ select rpc_registrar_seriais('saida', tests.id('ret1'), tests.j('[{"material_id":"MEDID","seriais":["APK266303507"]}]')) $$,
  '%já está registrado%', 'serial repetido no documento é recusado');
select is(rpc_registrar_seriais('saida', tests.id('ret1'), tests.j('[{"material_id":"MEDID","seriais":["APK266303495"]}]')), 1, 'completa depois');
select is(rpc_registrar_seriais('remessa', tests.id('rem1'), tests.j('[{"material_id":"MEDID","seriais":["ARS254021125","AMP263137729"]}]')), 2, 'seriais do despacho');
reset role;
select tests.como('VINI');
select throws_ok($$ select rpc_registrar_seriais('saida', tests.id('ret1'), tests.j('[{"material_id":"MEDID","seriais":["Z9"]}]')) $$,
  '42501', null, 'quem não opera o local não registra serial');
reset role;

select tests.como('GESTORA');
select results_eq(
  $$ select material_sap, serial, matricula, tipo from fn_seriais_traceone(fn_hoje() - 1, fn_hoje()) where tipo = 'retirada' order by serial $$,
  $$ values ('7802'::text, 'APK266303495'::text, 'e80001'::text, 'retirada'::text), ('7802', 'APK266303507', 'e80001', 'retirada') $$,
  'retirada: matrícula CEMIG de quem retirou');
select is((select count(*)::int from fn_seriais_traceone(fn_hoje() - 1, fn_hoje()) where tipo = 'despacho' and data_atribuicao = fn_hoje()), 2,
  'despacho entra com a data do envio enquanto não é recebido');
reset role;
select tests.como('E1');
select is((select count(*)::int from fn_seriais_traceone(fn_hoje() - 1, fn_hoje())), 0, 'equipe não lista seriais');
reset role;

select * from finish();
rollback;
