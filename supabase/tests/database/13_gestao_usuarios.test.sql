-- =====================================================================
-- Warefly · Gestão de usuários na Administração (22/10/2026)
-- O admin cria o usuário com senha e troca a senha; ninguém mais.
-- Roda com: supabase test db (tudo em transação).
-- =====================================================================
begin;
create extension if not exists pgtap with schema extensions;
set local search_path = public, extensions;

select * from no_plan();

create schema tests;
grant usage on schema tests to authenticated, anon;

create function tests.u(p text) returns uuid language sql immutable as $$
  select case p
    when 'ADMIN'   then '00000000-0000-4000-a000-000000000dd1'
    when 'GESTORA' then '00000000-0000-4000-a000-000000000dd2'
  end::uuid
$$;
create function tests.como(p text) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims', json_build_object('sub', tests.u(p), 'role', 'authenticated')::text, true);
  perform set_config('role', 'authenticated', true);
end $$;
create function tests.senha_ok(p_email text, p_senha text) returns boolean language sql stable security definer as $$
  select encrypted_password = extensions.crypt(p_senha, encrypted_password) from auth.users where email = p_email
$$;
grant execute on all functions in schema tests to authenticated, anon;

insert into auth.users (id, email, raw_user_meta_data, aud, role)
select tests.u(n), lower(n) || '@usuarios.warefly.test', json_build_object('nome', n)::jsonb, 'authenticated', 'authenticated'
  from unnest(array['ADMIN', 'GESTORA']) as n;
update perfis set papel = 'admin' where id = tests.u('ADMIN');
insert into atribuicoes (almox_id, usuario_id, funcao)
select id, tests.u('GESTORA'), 'responsavel' from almoxarifados where codigo = '211';

-- ---------------------------------------------------------------------
-- Quem cadastra
-- ---------------------------------------------------------------------
select tests.como('GESTORA');
select throws_ok($$ select rpc_admin_criar_usuario('novo@empresa.com', 'Novo', '71001', null, 'Senha-forte-1') $$,
  '42501', null, 'gestora não cadastra usuário');
select throws_ok($$ select rpc_admin_redefinir_senha(tests.u('ADMIN'), 'Senha-forte-1') $$,
  '42501', null, 'gestora não troca senha');
reset role;

-- ---------------------------------------------------------------------
-- Cadastro pelo admin
-- ---------------------------------------------------------------------
select tests.como('ADMIN');
select throws_like($$ select rpc_admin_criar_usuario('sem-arroba', 'Novo', '71001', null, 'Senha-forte-1') $$,
  '%e-mail válido%', 'recusa e-mail inválido');
select throws_like($$ select rpc_admin_criar_usuario('novo@empresa.com', 'Novo', '71001', null, 'curta') $$,
  '%8 caracteres%', 'recusa senha curta');
select throws_like($$ select rpc_admin_criar_usuario('novo@empresa.com', 'Novo', null, null, 'Senha-forte-1') $$,
  '%matrícula%', 'exige uma matrícula');
select throws_like($$ select rpc_admin_criar_usuario('gestora@usuarios.warefly.test', 'Outra', '71002', null, 'Senha-forte-1') $$,
  '%Já existe um usuário%', 'recusa e-mail repetido');

select lives_ok($$ select rpc_admin_criar_usuario(' Novo.Usuario@Empresa.com ', 'Novo  Usuário', '71001', 'E71001', 'Senha-forte-1') $$,
  'admin cadastra usuário');
reset role;

select is((select nome || '|' || email || '|' || matricula || '|' || matricula_cemig || '|' || papel || '|' || ativo || '|' || deve_trocar_senha
             from perfis where email = 'novo.usuario@empresa.com'),
  'Novo Usuário|novo.usuario@empresa.com|71001|e71001|operador|true|false', 'perfil criado com os dados normalizados');
select ok(tests.senha_ok('novo.usuario@empresa.com', 'Senha-forte-1'), 'senha gravada');
select is((select count(*)::int from auth.identities i join auth.users u on u.id = i.user_id where u.email = 'novo.usuario@empresa.com'),
  1, 'identidade de e-mail criada');

select tests.como('ADMIN');
select throws_like($$ select rpc_admin_criar_usuario('outro@empresa.com', 'Outro', '71001', null, 'Senha-forte-1') $$,
  '%já é de Novo Usuário%', 'recusa matrícula repetida');
select lives_ok($$ select rpc_admin_criar_usuario('chefe@empresa.com', 'Chefe', '71003', null, 'Senha-forte-1', true) $$,
  'admin cadastra outro admin');
reset role;
select is((select papel::text from perfis where email = 'chefe@empresa.com'), 'admin', 'novo admin com papel admin');

-- ---------------------------------------------------------------------
-- Troca de senha
-- ---------------------------------------------------------------------
select tests.como('ADMIN');
select lives_ok($$ select rpc_admin_redefinir_senha((select id from perfis where email = 'novo.usuario@empresa.com'), 'Outra-senha-2') $$,
  'admin troca a senha');
reset role;
select ok(tests.senha_ok('novo.usuario@empresa.com', 'Outra-senha-2'), 'senha nova vale');
select ok(not tests.senha_ok('novo.usuario@empresa.com', 'Senha-forte-1'), 'senha antiga não vale mais');

update perfis set ativo = false where email = 'novo.usuario@empresa.com';
select tests.como('ADMIN');
select throws_like($$ select rpc_admin_redefinir_senha((select id from perfis where email = 'novo.usuario@empresa.com'), 'Outra-senha-3') $$,
  '%inativo%', 'não troca senha de inativo');
reset role;

-- ---------------------------------------------------------------------
-- Situação e papel
-- ---------------------------------------------------------------------
select tests.como('GESTORA');
select throws_ok($$ select rpc_admin_situacao_usuario((select id from perfis where email = 'chefe@empresa.com'), false, null) $$,
  '42501', null, 'gestora não inativa usuário');
reset role;
select tests.como('ADMIN');
select throws_like($$ select rpc_admin_situacao_usuario(tests.u('ADMIN'), false, null) $$, '%próprio%', 'admin não se inativa');
select throws_like($$ select rpc_admin_situacao_usuario(tests.u('ADMIN'), null, false) $$, '%próprio%', 'admin não tira o próprio admin');
select lives_ok($$ select rpc_admin_situacao_usuario((select id from perfis where email = 'chefe@empresa.com'), null, false) $$,
  'admin tira o admin de outro, mesmo sem mexer na matrícula');
reset role;
select is((select papel::text || '|' || ativo from perfis where email = 'chefe@empresa.com'), 'operador|true', 'papel trocado e situação mantida');

insert into equipes (codigo_zeus, nome, integrantes, frota, grupo_id)
select 980777, 'USU-01', 'Chefe', 'RTA2B10', id from grupos limit 1;
insert into equipe_membros (equipe_id, colaborador_id)
select e.id, p.id from equipes e, perfis p where e.codigo_zeus = 980777 and p.email = 'chefe@empresa.com';
select tests.como('ADMIN');
select lives_ok($$ select rpc_admin_situacao_usuario((select id from perfis where email = 'chefe@empresa.com'), false, null) $$, 'admin inativa');
reset role;
select is((select ativo from perfis where email = 'chefe@empresa.com'), false, 'ficou inativo');
select is((select count(*)::int from equipe_membros m join perfis p on p.id = m.colaborador_id where p.email = 'chefe@empresa.com' and m.fim is null),
  0, 'inativar tira da equipe');

select * from finish();
rollback;
