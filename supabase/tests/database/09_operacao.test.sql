-- =====================================================================
-- Warefly · Operação do Início (19/10/2026)
-- Numeração, separado e disponível do 211, solicitação, aprovação,
-- despacho, retirada, contagem de inventário, reservas CEMIG e origem
-- da equipe. Roda com: supabase test db (tudo em transação, desfeito no fim)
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

-- ---------------------------------------------------------------------
-- A. Solicitação ao 211
-- ---------------------------------------------------------------------
select tests.como('VINI');
select lives_ok($$ select tests.guarda('sol1', rpc_criar_solicitacao(tests.a('RSP'), tests.j('[{"material_id":"PARAF","qtd":30},{"material_id":"CONEC","qtd":10}]'), 'Obra da rua A')) $$,
  'supervisor faz a solicitação da base dele');
select throws_ok($$ select rpc_criar_solicitacao(tests.a('MNT'), tests.j('[{"material_id":"PARAF","qtd":1}]')) $$,
  '42501', null, 'supervisor não pede por base de outro grupo');
select throws_like($$ select rpc_criar_solicitacao(tests.a('RSP'), tests.j('[{"material_id":"PARAF","qtd":0}]')) $$,
  '%maior que zero%', 'quantidade zero é recusada');
select throws_like($$ select rpc_criar_solicitacao(tests.a('211'), tests.j('[{"material_id":"PARAF","qtd":1}]')) $$,
  '%base que está pedindo%', 'o 211 não pede para si mesmo');
reset role;
select tests.como('OPBV');
select lives_ok($$ select tests.guarda('sol2', rpc_criar_solicitacao(tests.a('MNT'), tests.j('[{"material_id":"PARAF","qtd":80}]'))) $$,
  'operador de base faz a solicitação da base do grupo');
reset role;
select tests.como('OP211');
select throws_ok($$ select rpc_criar_solicitacao(tests.a('RSP'), tests.j('[{"material_id":"PARAF","qtd":1}]')) $$,
  '42501', null, 'operador do 211 não faz solicitação de base');
reset role;
select tests.como('E1');
select throws_ok($$ select rpc_criar_solicitacao(tests.a('MNT'), tests.j('[{"material_id":"PARAF","qtd":1}]')) $$,
  '42501', null, 'equipe não faz solicitação ao 211');
reset role;

select is((select status::text from pedidos where id = tests.id('sol1')), 'solicitado', 'solicitação já entra aguardando aprovação');
select is((select atendente_id from pedidos where id = tests.id('sol1')), tests.a('211'), 'quem atende é o 211');
select matches(tests.codigo('pedidos', tests.id('sol1')), '^SOL-\d{4}-\d{5}$', 'solicitação tem número SOL-AAAA-NNNNN');
select isnt(tests.codigo('pedidos', tests.id('sol1')), tests.codigo('pedidos', tests.id('sol2')), 'cada solicitação tem o seu número');

-- ---------------------------------------------------------------------
-- B. Aprovação limitada ao disponível; separado para a base
-- ---------------------------------------------------------------------
select tests.como('VINI');
select throws_ok($$ select rpc_aprovar_pedido(tests.id('sol1'), tests.j('[{"material_id":"PARAF","qtd_aprovada":30},{"material_id":"CONEC","qtd_aprovada":10}]')) $$,
  '42501', null, 'supervisor não aprova a solicitação ao 211');
reset role;
select tests.como('GESTORA');
select lives_ok($$ select rpc_aprovar_pedido(tests.id('sol1'), tests.j('[{"material_id":"PARAF","qtd_aprovada":30},{"material_id":"CONEC","qtd_aprovada":6,"motivo_corte":"Saldo curto"}]')) $$,
  'gestora aprova total e parcial');
reset role;

select is(tests.saldo('211', 'PARAF'), 100::numeric, 'aprovar não mexe no físico');
select is(tests.disp('PARAF'), 70::numeric, 'aprovado fica separado: disponível = físico − separado');

select tests.como('OP211');
select is((select disponivel from fn_disponivel_211() where material_id = tests.m('PARAF')), 70::numeric, 'fn_disponivel_211 mostra o disponível');
select is((select separado from fn_disponivel_211() where material_id = tests.m('PARAF')), 30::numeric, 'fn_disponivel_211 mostra o separado');
select is((select base_codigo from fn_separado_211() where material_id = tests.m('PARAF')), 'RSP', 'separado para Resplendor');
select throws_ok($$ select rpc_aprovar_pedido(tests.id('sol2'), tests.j('[{"material_id":"PARAF","qtd_aprovada":70,"motivo_corte":"Disponível do 211"}]')) $$,
  '42501', null, 'operador do 211 não aprova: só separa e despacha');
reset role;
select tests.como('GESTORA');
select throws_like($$ select rpc_aprovar_pedido(tests.id('sol2'), tests.j('[{"material_id":"PARAF","qtd_aprovada":80}]')) $$,
  '%Disponível de 7901%', 'aprovar acima do disponível é recusado');
select lives_ok($$ select rpc_aprovar_pedido(tests.id('sol2'), tests.j('[{"material_id":"PARAF","qtd_aprovada":70,"motivo_corte":"Disponível do 211"}]')) $$,
  'gestora aprova até o disponível');
select is(tests.disp('PARAF'), 0::numeric, 'todo o paraf está separado');
reset role;

select tests.como('VINI');
select is((select disponivel from fn_disponivel_211() where material_id = tests.m('PARAF')), 0::numeric, 'supervisor vê o disponível do 211');
select throws_ok($$ select * from fn_separado_211() $$, '42501', null, 'supervisor não vê o detalhe do separado');
reset role;

-- Quem criou não aprova (Vinícius passa a responder pelo 211 só para este caso).
insert into atribuicoes (almox_id, usuario_id, funcao) values (tests.a('211'), tests.u('VINI'), 'responsavel');
select tests.como('VINI');
select tests.guarda('sol3', rpc_criar_solicitacao(tests.a('AIM'), tests.j('[{"material_id":"CONEC","qtd":2}]')));
select throws_like($$ select rpc_aprovar_pedido(tests.id('sol3'), tests.j('[{"material_id":"CONEC","qtd_aprovada":2}]')) $$,
  '%Quem fez a solicitação%', 'quem criou a solicitação não aprova');
reset role;
delete from atribuicoes where usuario_id = tests.u('VINI') and almox_id = tests.a('211');

-- Cancelar a aprovada libera o separado.
select tests.como('OP211');
select throws_ok($$ select rpc_cancelar_pedido(tests.id('sol2'), 'Base desistiu') $$, '42501', null, 'operador do 211 não cancela a aprovada');
reset role;
select tests.como('GESTORA');
select lives_ok($$ select rpc_cancelar_pedido(tests.id('sol2'), 'Base desistiu') $$, 'gestora cancela a aprovada');
select is(tests.disp('PARAF'), 70::numeric, 'cancelar devolve o separado ao disponível');
reset role;

-- ---------------------------------------------------------------------
-- C. Despacho da solicitação, com veículo
-- ---------------------------------------------------------------------
select tests.como('OP211');
select lives_ok($$ select tests.guarda('rem1', rpc_enviar_remessa_pedido(tests.id('sol1'), tests.j('[{"material_id":"PARAF","qtd_enviada":30},{"material_id":"CONEC","qtd_enviada":6}]'), p_veiculo => 'qxp4e21')) $$,
  'operador do 211 despacha a solicitação');
reset role;
select matches(tests.codigo('remessas', tests.id('rem1')), '^DSP-\d{4}-\d{5}$', 'despacho tem número DSP-AAAA-NNNNN');
select is((select veiculo from remessas where id = tests.id('rem1')), 'QXP4E21', 'veículo gravado em maiúsculas');
select is(tests.saldo('211', 'PARAF'), 70::numeric, 'despacho tira do físico do 211');
select is(tests.disp('PARAF'), 70::numeric, 'despachado deixa de estar separado');
select is((select status::text from pedidos where id = tests.id('sol1')), 'em_transito', 'solicitação despachada fica em trânsito');

-- ---------------------------------------------------------------------
-- D. Despacho sem solicitação
-- ---------------------------------------------------------------------
select tests.como('VICTOR');
select throws_ok($$ select rpc_criar_despacho(tests.a('MNT'), tests.j('[{"material_id":"CONEC","qtd":1}]')) $$,
  '42501', null, 'supervisor não despacha do 211');
reset role;
select tests.como('OP211');
select lives_ok($$ select tests.guarda('rem2', rpc_criar_despacho(tests.a('MNT'), tests.j('[{"material_id":"CONEC","qtd":5}]'), 'abc1d23', 'Reposição')) $$,
  'operador do 211 despacha para base sem solicitação');
select throws_like($$ select rpc_criar_despacho(tests.a('211'), tests.j('[{"material_id":"CONEC","qtd":1}]')) $$,
  '%base de destino%', 'despacho é sempre para uma base');
select throws_like($$ select rpc_criar_despacho(tests.a('MNT'), tests.j('[{"material_id":"PARAF","qtd":71}]')) $$,
  '%Disponível de 7901%', 'despacho não passa do disponível');
reset role;
select is((select tipo::text from remessas where id = tests.id('rem2')), 'despacho', 'despacho avulso tem tipo próprio');
select is((select origem_id from remessas where id = tests.id('rem2')), tests.a('211'), 'despacho sai do 211');
select isnt(tests.codigo('remessas', tests.id('rem2')), tests.codigo('remessas', tests.id('rem1')), 'cada despacho tem o seu número');

select tests.como('VICTOR');
select lives_ok(format($$ select rpc_registrar_recebimento(%L, fn_hoje(), 'Conferente', %L, tests.j('[{"material_id":"CONEC","qtd_recebida":5}]')) $$,
  tests.id('rem2'), tests.foto(tests.id('rem2'))), 'base recebe o despacho avulso');
reset role;
select is(tests.saldo('MNT', 'CONEC'), 5::numeric, 'material entra na base no recebimento');

-- ---------------------------------------------------------------------
-- E. Retirada da equipe
-- ---------------------------------------------------------------------
select tests.como('OP211');
select lives_ok($$ select tests.guarda('ret1', rpc_registrar_retirada(tests.a('211'), tests.eq(990001), ' 70001 ', tests.j('[{"material_id":"PARAF","quantidade":4}]'), 'OS 123')) $$,
  'operador do 211 lança a retirada da equipe pela matrícula');
select throws_like($$ select rpc_registrar_retirada(tests.a('211'), tests.eq(990001), '70002', tests.j('[{"material_id":"PARAF","quantidade":1}]')) $$,
  '%não é integrante da equipe%', 'matrícula de outra equipe é recusada');
select throws_like($$ select rpc_registrar_retirada(tests.a('211'), tests.eq(990001), '99999', tests.j('[{"material_id":"PARAF","quantidade":1}]')) $$,
  '%não encontrada%', 'matrícula desconhecida é recusada');
select throws_like($$ select rpc_registrar_retirada(tests.a('211'), tests.eq(990001), '70001', tests.j('[{"material_id":"PARAF","quantidade":67}]')) $$,
  '%Disponível de 7901%', 'retirada no 211 não passa do disponível');
select throws_ok($$ select rpc_registrar_retirada(tests.a('MNT'), tests.eq(990001), '70001', tests.j('[{"material_id":"CONEC","quantidade":1}]')) $$,
  '42501', null, 'operador do 211 não lança retirada na base');
reset role;
select matches(tests.codigo('saidas', tests.id('ret1')), '^DSP-\d{4}-\d{5}$', 'retirada tem número DSP- na mesma série dos despachos');
select is((select retirado_por_matricula || ' ' || retirado_por_nome from saidas where id = tests.id('ret1')), '70001 E1', 'grava matrícula e nome de quem retirou');
select is(tests.saldo('211', 'PARAF'), 66::numeric, 'retirada tira do físico do 211');

select tests.como('VICTOR');
select lives_ok($$ select rpc_registrar_retirada(tests.a('MNT'), tests.eq(990001), '70001', tests.j('[{"material_id":"CONEC","quantidade":2}]')) $$,
  'supervisor lança a retirada na base dele');
select throws_like($$ select rpc_registrar_retirada(tests.a('MNT'), tests.eq(990002), '70002', tests.j('[{"material_id":"CONEC","quantidade":1}]')) $$,
  '%não está liberada%', 'equipe sem a base liberada não retira nela');
select throws_ok($$ select rpc_registrar_retirada(tests.a('RSP'), tests.eq(990002), '70002', tests.j('[{"material_id":"CONEC","quantidade":1}]')) $$,
  '42501', null, 'supervisor não lança retirada em base de outro grupo');
reset role;
select tests.como('E1');
select throws_ok($$ select rpc_registrar_retirada(tests.a('211'), tests.eq(990001), '70001', tests.j('[{"material_id":"PARAF","quantidade":1}]')) $$,
  '42501', null, 'equipe não lança a própria retirada pela web');
reset role;

-- ---------------------------------------------------------------------
-- F. Contagem de inventário
-- ---------------------------------------------------------------------
select tests.como('VICTOR');
select throws_ok($$ select rpc_abrir_contagem(tests.a('MNT')) $$, '42501', null, 'supervisor não abre contagem');
reset role;
select tests.como('GESTORA');
select lives_ok($$ select tests.guarda('inv1', rpc_abrir_contagem(tests.a('MNT'), 'Contagem mensal')) $$, 'gestora abre a contagem da base');
select throws_like($$ select rpc_abrir_contagem(tests.a('MNT')) $$, '%em andamento%', 'uma contagem em andamento por local');
reset role;
select matches(tests.codigo('contagens', tests.id('inv1')), '^INV-\d{4}-\d{5}$', 'contagem tem número INV-AAAA-NNNNN');

select tests.como('VINI');
select throws_ok($$ select rpc_salvar_contagem(tests.id('inv1'), tests.j('[{"material_id":"CONEC","qtd_contada":1}]')) $$,
  '42501', null, 'supervisor de outro grupo não conta');
reset role;
select tests.como('OPBV');
select throws_ok($$ select rpc_salvar_contagem(tests.id('inv1'), tests.j('[{"material_id":"CONEC","qtd_contada":2}]')) $$,
  '42501', null, 'operador de base só consulta: não conta');
reset role;
select tests.como('VICTOR');
select throws_ok($$ select rpc_salvar_contagem(tests.id('inv1'), tests.j('[{"material_id":"CONEC","qtd_contada":2}]')) $$,
  '42501', null, 'supervisor só consulta: não conta');
reset role;
select tests.como('OP211');
select throws_ok($$ select rpc_salvar_contagem(tests.id('inv1'), tests.j('[{"material_id":"CONEC","qtd_contada":2}]')) $$,
  '42501', null, 'operador do 211 só consulta: não conta');
reset role;
select tests.como('GESTORA');
select lives_ok($$ select rpc_salvar_contagem(tests.id('inv1'), tests.j('[{"material_id":"CONEC","qtd_contada":2},{"material_id":"PARAF","qtd_contada":9}]')) $$,
  'gestora lança a contagem');
select lives_ok($$ select rpc_salvar_contagem(tests.id('inv1'), tests.j('[{"material_id":"PARAF","qtd_contada":null}]')) $$,
  'quantidade vazia tira o material da contagem');
select is((select count(*)::int from contagem_itens where contagem_id = tests.id('inv1')), 1, 'sobrou um material na contagem');
select lives_ok($$ select rpc_enviar_contagem(tests.id('inv1')) $$, 'gestora envia a contagem');
select throws_like($$ select rpc_salvar_contagem(tests.id('inv1'), tests.j('[{"material_id":"CONEC","qtd_contada":3}]')) $$,
  '%não está aberta%', 'contagem enviada não muda');
reset role;
select tests.como('VICTOR');
select throws_ok($$ select rpc_aprovar_contagem(tests.id('inv1')) $$, '42501', null, 'supervisor não aprova a contagem');
reset role;
select tests.como('GESTORA');
select throws_like($$ select rpc_devolver_contagem(tests.id('inv1'), ' ') $$, '%recontado%', 'devolver pede o motivo');
select lives_ok($$ select rpc_devolver_contagem(tests.id('inv1'), 'Recontar o conector') $$, 'gestora devolve para recontagem');
select lives_ok($$ select rpc_salvar_contagem(tests.id('inv1'), tests.j('[{"material_id":"CONEC","qtd_contada":1}]')) $$, 'gestora reconta');
select lives_ok($$ select rpc_enviar_contagem(tests.id('inv1')) $$, 'gestora envia de novo');
reset role;
select tests.como('GESTORA');
select lives_ok($$ select rpc_aprovar_contagem(tests.id('inv1')) $$, 'gestora aprova a contagem');
reset role;
select is((select status::text from contagens where id = tests.id('inv1')), 'aprovada', 'contagem aprovada');
select is((select a.tipo::text from contagens c join ajustes a on a.id = c.ajuste_id where c.id = tests.id('inv1')), 'inventario',
  'base em operação: a aprovação vira ajuste de inventário');
select is(tests.saldo('MNT', 'CONEC'), 1::numeric, 'saldo da base passa a ser o contado');

select tests.como('GESTORA');
select tests.guarda('inv2', rpc_abrir_contagem(tests.a('CRC')));
select throws_like($$ select rpc_aprovar_contagem(tests.id('inv2')) $$, '%nenhum material%', 'contagem vazia não é aprovada');
select throws_like($$ select rpc_cancelar_contagem(tests.id('inv2'), '') $$, '%motivo%', 'cancelar pede o motivo');
select lives_ok($$ select rpc_cancelar_contagem(tests.id('inv2'), 'Aberta por engano') $$, 'gestora cancela a contagem');
select lives_ok($$ select rpc_abrir_contagem(tests.a('CRC')) $$, 'depois de cancelar abre outra');
reset role;

-- ---------------------------------------------------------------------
-- G. Reservas CEMIG
-- ---------------------------------------------------------------------
create function tests.linhas() returns jsonb language sql immutable as $$
  select '[
    {"linha":2,"reserva":"4500123","codigo_sap":"7901","qtd_autorizada":100,"qtd_retirada":40,"data":"2026-09-01","centro":"GV"},
    {"linha":3,"reserva":"4500123","codigo_sap":"7999","descricao":"Luva isolante","unidade":"PC","qtd_autorizada":10},
    {"linha":4,"reserva":"4500124","codigo_sap":"7902","qtd_autorizada":20,"qtd_retirada":0}
  ]'::jsonb
$$;
grant execute on function tests.linhas() to authenticated;

select tests.como('VINI');
select throws_ok($$ select rpc_importar_reservas(tests.linhas()) $$, '42501', null, 'supervisor não importa reservas');
reset role;
select tests.como('OP211');
select throws_ok($$ select rpc_importar_reservas(tests.linhas()) $$, '42501', null, 'operador do 211 não importa reservas');
reset role;
select tests.como('GESTORA');
select is(rpc_importar_reservas(tests.linhas(), true) - 'erros',
  '{"aplicado": false, "itens": 3, "reservas": 2, "reservas_novas": 2, "materiais_novos": 1}'::jsonb, 'simular confere e conta sem gravar');
select is((select count(*)::int from reservas), 0, 'simular não grava');
select is(jsonb_array_length(rpc_importar_reservas('[{"linha":7,"reserva":"1","codigo_sap":"8888","qtd_autorizada":1}]'::jsonb) -> 'erros'), 1,
  'material fora do catálogo sem descrição e unidade volta como erro da linha');
select is((select count(*)::int from reservas), 0, 'com erro nada é gravado');
select is(rpc_importar_reservas(tests.linhas()) ->> 'aplicado', 'true', 'gestora importa a planilha');
select is((select descricao from materiais where codigo_sap = '7999'), 'LUVA ISOLANTE', 'material novo entra no catálogo');
select is((select qtd_autorizada - qtd_retirada from reserva_itens ri join reservas r on r.id = ri.reserva_id
            where r.numero = '4500123' and ri.material_id = tests.m('PARAF')), 60::numeric, 'saldo a retirar = autorizado − retirado');
select lives_ok($$ select rpc_importar_reservas('[{"reserva":"4500123","codigo_sap":"7901","qtd_autorizada":100,"qtd_retirada":90}]'::jsonb) $$,
  'importar de novo atualiza a reserva');
select is((select qtd_retirada from reserva_itens ri join reservas r on r.id = ri.reserva_id
            where r.numero = '4500123' and ri.material_id = tests.m('PARAF')), 90::numeric, 'retirado vem da planilha mais nova');
select is((select count(*)::int from reserva_itens ri join reservas r on r.id = ri.reserva_id where r.numero = '4500123'), 2,
  'item que não veio na planilha nova fica como estava');
reset role;
select tests.como('OP211');
select is((select count(*)::int from reservas), 2, 'operador do 211 vê as reservas');
reset role;
select tests.como('VINI');
select is((select count(*)::int from reservas), 0, 'supervisor não vê as reservas');
reset role;

-- ---------------------------------------------------------------------
-- H. Base de origem da equipe
-- ---------------------------------------------------------------------
select tests.como('VICTOR');
select throws_ok($$ select rpc_definir_origem_equipe(tests.eq(990001), tests.a('MNT')) $$, '42501', null, 'supervisor não define a origem');
reset role;
select tests.como('OP211');
select lives_ok($$ select rpc_definir_origem_equipe(tests.eq(990001), tests.a('MNT')) $$, 'operador do 211 define a base de origem');
select throws_like($$ select rpc_definir_origem_equipe(tests.eq(990001), tests.a('RSP')) $$, '%locais liberados%', 'origem precisa ser base liberada');
select lives_ok($$ select rpc_definir_origem_equipe(tests.eq(990002), tests.a('211')) $$, 'o 211 Geral vale como origem');
reset role;
select is((select origem_id from equipes where codigo_zeus = 990001), tests.a('MNT'), 'origem gravada');

-- ---------------------------------------------------------------------
-- I. Divergência mostra o número do despacho
-- ---------------------------------------------------------------------
select tests.como('VINI');
select lives_ok(format($$ select rpc_registrar_recebimento(%L, fn_hoje(), 'Conferente', %L, tests.j('[{"material_id":"PARAF","qtd_recebida":29,"motivo_divergencia":"falta"},{"material_id":"CONEC","qtd_recebida":6}]')) $$,
  tests.id('rem1'), tests.foto(tests.id('rem1'))), 'base recebe o despacho com falta');
select is((select remessa_codigo from v_divergencias_abertas where remessa_id = tests.id('rem1')), tests.codigo('remessas', tests.id('rem1')),
  'divergência traz o DSP- do despacho');
reset role;

select * from finish();
rollback;
