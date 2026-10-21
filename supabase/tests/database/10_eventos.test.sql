-- =====================================================================
-- Warefly · Ajustes da apresentação e log de eventos (19/10/2026)
-- Motivos padrão, reserva arquivada, foto do despacho e o log de tudo o
-- que muda de estado. Roda com: supabase test db (tudo em transação).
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

-- ---------------------------------------------------------------------
-- A. Motivos padrão
-- ---------------------------------------------------------------------
select tests.como('VINI');
select ok((select count(*) from motivos_reducao where uso = 'reducao' and ativo) >= 7, 'motivos padrão de redução');
select is((select array_agg(descricao order by ordem) from motivos_reducao where uso = 'cancelamento'),
  array['Solicitação duplicada', 'Pedido feito para a base errada', 'Material não é mais necessário',
        'Atendido por outro despacho ou retirada', 'Outro'],
  'motivos padrão de cancelamento, na ordem');
reset role;
select tests.como('GESTORA');
select lives_ok($$ insert into motivos_reducao (uso, descricao, ordem) values ('cancelamento', 'Material de obras', 50) $$,
  'o mesmo nome pode existir em outro uso');
select throws_ok($$ insert into motivos_reducao (uso, descricao) values ('cancelamento', 'outro') $$,
  '23505', null, 'nome repetido no mesmo uso é recusado');
select throws_ok($$ insert into motivos_reducao (uso, descricao) values ('devolucao', 'Qualquer') $$,
  '23514', null, 'uso desconhecido é recusado');
reset role;

-- ---------------------------------------------------------------------
-- B. Log da solicitação: criada, aprovada, cancelada
-- ---------------------------------------------------------------------
select tests.como('VINI');
select tests.guarda('sol1', rpc_criar_solicitacao(tests.a('RSP'), tests.j('[{"material_id":"PARAF","qtd":30},{"material_id":"CONEC","qtd":10}]'), 'Obra da rua A'));
select tests.gravar();
reset role;

select is((select count(*)::int from tests.ev('solicitacao.criada', tests.id('sol1'))), 1, 'solicitação criada entra no log');
select is((select ator_nome from tests.ev('solicitacao.criada', tests.id('sol1'))), 'VINI', 'o log guarda quem fez');
select is((select codigo from tests.ev('solicitacao.criada', tests.id('sol1'))), tests.codigo('pedidos', tests.id('sol1')), 'o log guarda o número SOL-');
select is((select jsonb_array_length(detalhes -> 'itens') from tests.ev('solicitacao.criada', tests.id('sol1'))), 2,
  'os itens entram no log (gravados depois do cabeçalho)');
select is((select almox_id from tests.ev('solicitacao.criada', tests.id('sol1'))), tests.a('RSP'), 'o log guarda a base');
select matches((select resumo from tests.ev('solicitacao.criada', tests.id('sol1'))), '^Solicitação SOL-\d{4}-\d{5} de RSP ao 211 com 2 materiais$',
  'resumo legível da solicitação');

select tests.como('GESTORA');
select rpc_aprovar_pedido(tests.id('sol1'), tests.j('[{"material_id":"PARAF","qtd_aprovada":30},{"material_id":"CONEC","qtd_aprovada":6,"motivo_corte":"Base tem saldo suficiente"}]'));
select tests.gravar();
reset role;
select matches((select resumo from tests.ev('solicitacao.aprovada', tests.id('sol1'))), 'aprovada e separada: 2 de 2 materiais \(parcial\)$',
  'aprovação parcial entra no log');
select is((select x ->> 'motivo' from tests.ev('solicitacao.aprovada', tests.id('sol1')) e, jsonb_array_elements(e.detalhes -> 'itens') x where x ->> 'codigo' = '7902'),
  'Base tem saldo suficiente', 'o motivo da redução fica no log');
select is((select ator_nome from tests.ev('solicitacao.aprovada', tests.id('sol1'))), 'GESTORA', 'quem aprovou fica no log');

select tests.como('OPBV');
select tests.guarda('sol2', rpc_criar_solicitacao(tests.a('MNT'), tests.j('[{"material_id":"CONEC","qtd":3}]')));
reset role;
select tests.como('GESTORA');
select rpc_cancelar_pedido(tests.id('sol2'), 'Solicitação duplicada');
select tests.gravar();
reset role;
select is((select resumo from tests.ev('solicitacao.cancelada', tests.id('sol2'))),
  'Solicitação ' || tests.codigo('pedidos', tests.id('sol2')) || ' cancelada: Solicitação duplicada', 'cancelamento entra no log com o motivo');
select is((select count(*)::int from eventos where entidade_id = tests.id('sol2')), 2, 'criada e cancelada: dois eventos');

-- ---------------------------------------------------------------------
-- C. Despacho: log, foto do material, guia
-- ---------------------------------------------------------------------
select tests.como('OP211');
select tests.guarda('rem1', rpc_enviar_remessa_pedido(tests.id('sol1'), tests.j('[{"material_id":"PARAF","qtd_enviada":30},{"material_id":"CONEC","qtd_enviada":6}]'), p_veiculo => 'qxp4e21'));
select tests.gravar();
reset role;
select is((select relacionado_id from tests.ev('despacho.criado', tests.id('rem1'))), tests.id('sol1'), 'despacho no log aponta a solicitação');
select ok((select resumo from tests.ev('despacho.criado', tests.id('rem1'))) like '% para RSP com 2 materiais · veículo QXP4E21 · SOL-%',
  'resumo do despacho com destino, veículo e solicitação');
select is((select destino_id from tests.ev('despacho.criado', tests.id('rem1'))), tests.a('RSP'), 'o log guarda o destino');

-- Foto do material despachado
select tests.como('OP211');
select lives_ok(format($$ select rpc_registrar_foto_despacho(%L, %L) $$, tests.id('rem1'), tests.foto_despacho(tests.id('rem1'))),
  'quem despacha anexa a foto do material');
select throws_like(format($$ select rpc_registrar_foto_despacho(%L, %L) $$, tests.id('rem1'), tests.id('rem1') || '/' || gen_random_uuid() || '.jpg'),
  '%não encontrada no armazenamento%', 'foto que não subiu é recusada');
select throws_like(format($$ select rpc_registrar_foto_despacho(%L, %L) $$, tests.id('rem1'), tests.foto_despacho(tests.id('sol1'))),
  '%pasta do despacho%', 'foto de outra pasta é recusada');
select throws_like(format($$ select rpc_registrar_foto_despacho(%L, %L) $$, tests.id('rem1'), tests.id('rem1') || '/' || gen_random_uuid() || '.gif'),
  '%pasta do despacho%', 'formato fora da lista é recusado');
reset role;
select tests.como('E2');
select throws_ok(format($$ select rpc_registrar_foto_despacho(%L, %L) $$, tests.id('rem1'), tests.foto_despacho(tests.id('rem1'))),
  '42501', null, 'equipe não anexa foto de despacho');
reset role;
select tests.como('VICTOR');
select is((select count(*)::int from remessa_fotos where remessa_id = tests.id('rem1')), 0, 'supervisor de outro grupo não vê a foto');
select is((select count(*)::int from storage.objects where bucket_id = 'despachos'), 0, '...nem o arquivo');
reset role;
select tests.como('VINI');
select is((select count(*)::int from remessa_fotos where remessa_id = tests.id('rem1')), 1, 'a base de destino vê a foto');
select ok((select count(*)::int from storage.objects where bucket_id = 'despachos' and name like tests.id('rem1') || '/%') >= 1, '...e os arquivos do despacho');
reset role;
select is((select count(*)::int from tests.ev('despacho.foto', tests.id('rem1'))), 1, 'foto do despacho entra no log');
select is((select file_size_limit from storage.buckets where id = 'despachos'), 10485760::bigint, 'bucket de fotos aceita até 10 MB');
select ok(not (select public from storage.buckets where id = 'despachos'), 'bucket de fotos é privado');

select tests.como('OP211');
select rpc_registrar_guia('remessa', tests.id('rem1'), tests.guia('remessa', tests.id('rem1')));
reset role;
select is((select relacionado_id from tests.ev('guia.anexada', tests.id('rem1'))), tests.id('sol1'), 'guia do despacho entra no log da solicitação também');

select tests.como('VINI');
select is((select count(*)::int from eventos where entidade_id = tests.id('sol1') or relacionado_id = tests.id('sol1')), 5,
  'histórico da solicitação: criada, aprovada, despachada, foto e guia');
reset role;

-- ---------------------------------------------------------------------
-- D. Retirada: log pesquisável pelo material e pela matrícula
-- ---------------------------------------------------------------------
select tests.como('OP211');
select tests.guarda('ret1', rpc_registrar_retirada(tests.a('211'), tests.eq(990001), '70001', tests.j('[{"material_id":"PARAF","quantidade":4}]'), 'OS 123'));
select tests.gravar();
select rpc_registrar_guia('saida', tests.id('ret1'), tests.guia('saida', tests.id('ret1')));
reset role;
select is((select detalhes ->> 'matricula' from tests.ev('retirada.registrada', tests.id('ret1'))), '70001', 'retirada no log com a matrícula');
select is((select detalhes ->> 'equipe' from tests.ev('retirada.registrada', tests.id('ret1'))), 'MNT-01', '...e a equipe');
select is((select count(*)::int from tests.ev('guia.anexada', tests.id('ret1'))), 1, 'guia da retirada entra no log');
select tests.como('ADMIN');
select is((select array_agg(acao) from eventos where entidade = 'retirada' and busca like '%parafuso operacao%'), array['retirada.registrada'],
  'busca pelo material acha a retirada');
select is((select count(*)::int from eventos where entidade = 'retirada' and busca like '%70001%'), 1, 'busca pela matrícula acha a retirada');
reset role;

-- ---------------------------------------------------------------------
-- E. Inventário: log da contagem com o que foi encontrado
-- ---------------------------------------------------------------------
select tests.como('GESTORA');
select tests.guarda('inv1', rpc_abrir_contagem(tests.a('211'), 'Inventário mensal'));
select rpc_salvar_contagem(tests.id('inv1'), tests.j('[{"material_id":"PARAF","qtd_contada":60},{"material_id":"CONEC","qtd_contada":34}]'));
select rpc_enviar_contagem(tests.id('inv1'));
select tests.gravar();
select rpc_aprovar_contagem(tests.id('inv1'));
select tests.gravar();
reset role;
select is((select array_agg(acao order by id) from eventos where entidade_id = tests.id('inv1')),
  array['inventario.aberto', 'inventario.enviado', 'inventario.aprovado'], 'contagem: aberta, enviada e aprovada no log');
select matches((select resumo from tests.ev('inventario.aprovado', tests.id('inv1'))), 'aprovada em 211: 2 materiais contados, 1 com diferença$',
  'resumo do inventário com as diferenças');
select is((select (x ->> 'sistema')::numeric from tests.ev('inventario.aprovado', tests.id('inv1')) e, jsonb_array_elements(e.detalhes -> 'itens') x where x ->> 'codigo' = '7901'),
  66::numeric, 'o log guarda o saldo do sistema no dia');
select is((select (x ->> 'diferenca')::numeric from tests.ev('inventario.aprovado', tests.id('inv1')) e, jsonb_array_elements(e.detalhes -> 'itens') x where x ->> 'codigo' = '7901'),
  -6::numeric, '...o contado e a diferença');
select is((select count(*)::int from eventos where acao = 'inventario.lancado' and almox_id = tests.a('211') and detalhes ->> 'tipo' = 'inventario'), 0,
  'o ajuste da contagem não duplica o evento');

select tests.como('ADMIN');
select rpc_registrar_ajuste(tests.a('MNT'), 'implantacao', 'Dia D da base', tests.j('[{"material_id":"CONEC","qtd_contada":9}]'));
select tests.gravar();
reset role;
select is((select resumo from eventos where acao = 'inventario.lancado' and almox_id = tests.a('MNT')),
  'Saldo inicial lançado em MNT: 1 material, 1 com diferença', 'ajuste fora da contagem entra no log do inventário');

-- ---------------------------------------------------------------------
-- F. Reserva arquivada
-- ---------------------------------------------------------------------
select tests.como('GESTORA');
select rpc_importar_reservas('[{"linha":2,"reserva":"4500123","codigo_sap":"7901","qtd_autorizada":100,"qtd_retirada":40}]'::jsonb);
select tests.gravar();
reset role;
select is((select resumo from eventos where acao = 'reserva.importada'), 'Reserva 4500123 importada do SAP com 1 material', 'importação entra no log');

select tests.como('VINI');
select throws_ok($$ select rpc_arquivar_reserva('4500123', 'Saiu do GDIS') $$, '42501', null, 'supervisor não arquiva reserva');
reset role;
select tests.como('OP211');
select throws_ok($$ select rpc_arquivar_reserva('4500123', 'Saiu do GDIS') $$, '42501', null, 'operador do 211 só consulta a reserva: não arquiva');
reset role;
select tests.como('GESTORA');
select throws_like($$ select rpc_arquivar_reserva('4500123', '  ') $$, '%motivo%', 'arquivar pede motivo');
select throws_like($$ select rpc_arquivar_reserva('999', 'Saiu do GDIS') $$, '%não encontrada%', 'reserva desconhecida');
select lives_ok($$ select rpc_arquivar_reserva(' 4500123 ', 'Reserva retirada do GDIS') $$, 'gestora arquiva a reserva');
select throws_like($$ select rpc_arquivar_reserva('4500123', 'De novo') $$, '%já está arquivada%', 'não arquiva duas vezes');
select tests.gravar();
reset role;
select tests.como('OP211');
select throws_ok($$ select rpc_reativar_reserva('4500123') $$, '42501', null, 'operador do 211 não reativa reserva');
reset role;
select ok((select arquivada_em is not null and arquivada_por = tests.u('GESTORA') from reservas where numero = '4500123'), 'arquivada com quem e quando');
select is((select resumo from eventos where acao = 'reserva.arquivada'), 'Reserva 4500123 arquivada: Reserva retirada do GDIS', 'arquivamento entra no log');

select tests.como('GESTORA');
select rpc_importar_reservas('[{"linha":2,"reserva":"4500123","codigo_sap":"7901","qtd_autorizada":100,"qtd_retirada":50}]'::jsonb);
reset role;
select ok((select arquivada_em is not null from reservas where numero = '4500123'), 'importar de novo não desarquiva');

select tests.como('GESTORA');
select lives_ok($$ select rpc_reativar_reserva('4500123') $$, 'gestora reativa a reserva');
select throws_like($$ select rpc_reativar_reserva('4500123') $$, '%não está arquivada%', 'só reativa a arquivada');
select tests.gravar();
reset role;
select ok((select arquivada_em is null and motivo_arquivamento is null from reservas where numero = '4500123'), 'reativada volta à carteira');
select is((select count(*)::int from eventos where acao = 'reserva.reativada'), 1, 'reativação entra no log');

-- ---------------------------------------------------------------------
-- G. Cadastros no log
-- ---------------------------------------------------------------------
-- Sem ninguém logado, como num script rodado no painel.
select set_config('request.jwt.claims', '', true);
update perfis set papel = 'admin' where id = tests.u('OPBV');
update perfis set ativo = false where id = tests.u('E2');
select is((select resumo from eventos where acao = 'usuario.alterado' and entidade_id = tests.u('OPBV')), 'Usuário OPBV alterado: papel: operador → admin',
  'mudança de papel entra no log');
select is((select resumo from eventos where acao = 'usuario.alterado' and entidade_id = tests.u('E2') order by id desc limit 1), 'Usuário E2 alterado: desativado',
  'desativação entra no log');
select ok(exists (select 1 from eventos where acao = 'usuario.atribuicao' and resumo = 'OP211 passou a ser operador em 211'),
  'atribuição entra no log');
select is((select ator_nome from eventos where acao = 'usuario.alterado' and entidade_id = tests.u('E2') order by id desc limit 1), 'Sistema',
  'mudança feita direto no banco fica como Sistema');
select tests.como('ADMIN');
select rpc_definir_origem_equipe(tests.eq(990001), tests.a('MNT'));
reset role;
select is((select resumo from eventos where acao = 'equipe.alterada' and entidade_id = tests.eq(990001)), 'Equipe MNT-01 alterada: origem: — → MNT',
  'origem da equipe entra no log');
select ok(exists (select 1 from eventos where acao = 'material.cadastrado' and codigo = '7901'), 'material cadastrado entra no log');

-- ---------------------------------------------------------------------
-- H. Quem vê o log
-- ---------------------------------------------------------------------
update perfis set papel = 'operador' where id = tests.u('OPBV');
select tests.como('VINI');
select ok(exists (select 1 from eventos where entidade_id = tests.id('rem1')), 'supervisor vê o log da base dele');
select ok(not exists (select 1 from eventos where entidade_id = tests.id('sol2')), 'supervisor não vê o log de base de outro grupo');
select ok(not exists (select 1 from eventos where entidade = 'usuario'), 'supervisor não vê o log de usuários');
select ok(not exists (select 1 from eventos where entidade = 'reserva'), 'supervisor não vê o log de reservas (sem local)');
reset role;
select tests.como('OP211');
select ok(exists (select 1 from eventos where entidade_id = tests.id('sol2')), 'operador do 211 vê o log de todas as bases');
select ok(not exists (select 1 from eventos where entidade = 'usuario'), 'operador do 211 não vê o log de usuários');
reset role;
select tests.como('GESTORA');
select ok(exists (select 1 from eventos where entidade = 'usuario'), 'gestora vê o log de usuários');
reset role;
select tests.como('E1');
select is((select count(*)::int from eventos), 0, 'equipe não vê o log');
reset role;

-- ---------------------------------------------------------------------
-- I. O log não muda
-- ---------------------------------------------------------------------
select throws_like($$ update eventos set resumo = 'x' where id = (select min(id) from eventos) $$, '%não pode ser alterado%', 'evento não é alterado');
select throws_like($$ delete from eventos where id = (select min(id) from eventos) $$, '%não pode ser alterado%', 'evento não é apagado');
select throws_like($$ truncate eventos $$, '%não pode ser alterado%', 'log não é zerado');
select tests.como('ADMIN');
select throws_ok($$ insert into eventos (ator_nome, acao, entidade, resumo) values ('x', 'x', 'material', 'x') $$, '42501', null,
  'ninguém grava evento direto, nem o admin');
reset role;

select * from finish();
rollback;
