-- =====================================================================
-- Warefly · Operação fictícia para teste do dia a dia (20/10/2026)
--
-- Um mês de operação inventada (dia D há 30 dias até hoje), com o 211 e
-- as 11 bases em uso: inventário inicial, mínimos, 18 equipes retirando
-- quase todo dia, solicitações das bases, aprovação com corte, despachos,
-- recebimentos com divergência, justificativa e tratamento, entradas do
-- 3256, retirada no balcão, avarias, contagens de inventário, guias e
-- fotos, reservas CEMIG. Tudo fictício: materiais 991xxxxx, pessoas e
-- placas inventadas.
--
-- Rodar num banco zerado, como postgres, depois de
-- 2026-10-19_zerar_apos_demonstracao.sql (remoto) ou de
-- supabase db reset --local (local):
--   psql ... -v ON_ERROR_STOP=1 -f supabase/snippets/2026-10-20_operacao_ficticia.sql
--
-- Tudo passa pelas RPCs, entrando como cada pessoa, para os números
-- (SOL-, DSP-, ENT-, INV-), os saldos, as permissões e o log saírem como
-- no uso real. Depois de cada ação as datas e horas vão para o dia
-- simulado (o banco grava now() de uma transação só).
--
-- As fotos e guias ficam registradas no Storage sem arquivo; para abrirem
-- na tela, suba um arquivo de exemplo em cada caminho (conferência no fim).
--
-- Senha de todos: Senha123!  (entrar pela matrícula)
--   admin@warefly.test     —      Ana Admin                administrador
--   carlos@warefly.test    40001  Carlos Henrique Duarte   gestora do almoxarifado (responsável do 211): aprova e conta
--   gestao@warefly.test    40002  Gilberto Ramos           operador do 211: separa e despacha o aprovado
--   rosana@warefly.test    40007  Rosana Teixeira          operador do 211: separa e despacha o aprovado
--   vinicius@warefly.test  40003  Vinícius Andrade         supervisor de RSP, AIM e CPN
--   victor@warefly.test    40004  Victor Hugo Martins      supervisor de MNT, ITB e CRC
--   pedro@warefly.test     40005  Pedro Campos             supervisor de ITN e TRM
--   elton@warefly.test     40006  Elton Ferreira           supervisor de SMS, SJE e SEF
--   kesia@warefly.test     40008  Kesia Moura              supervisora do grupo das motos
--   juliano@warefly.test   40009  Juliano Prates           operador de base do grupo Vinícius
--   fabiana@warefly.test   40010  Fabiana Rocha            operador de base do grupo Elton
-- Integrantes das equipes: matrículas 52101 a 52134 (CEMIG e52101 a e52134);
-- entram como joao.batista@warefly.test, samuel.vieira@warefly.test etc.
-- Lista completa de logins por cargo: docs/logins-de-teste.md.
-- =====================================================================

begin;

create schema demo;
grant usage on schema demo to authenticated;

-- ---------------------------------------------------------------------
-- Cadastro fictício
-- ---------------------------------------------------------------------
create table demo.pessoas (k text primary key, n int, nome text, mat text, papel text);
insert into demo.pessoas values
  ('admin',    1, 'Ana Admin',              null,    'admin'),
  ('carlos',   2, 'Carlos Henrique Duarte', '40001', 'operador'),
  ('gestao',   3, 'Gilberto Ramos',         '40002', 'operador'),
  ('vinicius', 4, 'Vinícius Andrade',       '40003', 'operador'),
  ('victor',   5, 'Victor Hugo Martins',    '40004', 'operador'),
  ('pedro',    6, 'Pedro Campos',           '40005', 'operador'),
  ('elton',    7, 'Elton Ferreira',         '40006', 'operador'),
  ('rosana',   8, 'Rosana Teixeira',        '40007', 'operador'),
  ('kesia',    9, 'Kesia Moura',            '40008', 'operador'),
  ('juliano', 10, 'Juliano Prates',         '40009', 'operador'),
  ('fabiana', 11, 'Fabiana Rocha',          '40010', 'operador'),
  ('joao.batista',     101, 'João Batista Silva',      '52101', 'operador'),
  ('marcos.pereira',   102, 'Marcos Pereira',          '52102', 'operador'),
  ('rafael.souza',     103, 'Rafael Souza',            '52103', 'operador'),
  ('diego.lima',       104, 'Diego Lima',              '52104', 'operador'),
  ('thiago.rocha',     105, 'Thiago Rocha',            '52105', 'operador'),
  ('lucas.alves',      106, 'Lucas Alves',             '52106', 'operador'),
  ('bruno.costa',      107, 'Bruno Costa',             '52107', 'operador'),
  ('andre.melo',       108, 'André Melo',              '52108', 'operador'),
  ('wesley.santos',    109, 'Wesley Santos',           '52109', 'operador'),
  ('gustavo.ribeiro',  110, 'Gustavo Ribeiro',         '52110', 'operador'),
  ('leandro.gomes',    111, 'Leandro Gomes',           '52111', 'operador'),
  ('fabio.nunes',      112, 'Fábio Nunes',             '52112', 'operador'),
  ('ricardo.alves',    113, 'Ricardo Alves Moreira',   '52113', 'operador'),
  ('samuel.vieira',    114, 'Samuel Vieira',           '52114', 'operador'),
  ('igor.carvalho',    115, 'Igor Carvalho',           '52115', 'operador'),
  ('matheus.lopes',    116, 'Matheus Lopes',           '52116', 'operador'),
  ('renato.dias',      117, 'Renato Dias',             '52117', 'operador'),
  ('cristiano.reis',   118, 'Cristiano Reis',          '52118', 'operador'),
  ('paulo.henrique',   119, 'Paulo Henrique Castro',   '52119', 'operador'),
  ('jonas.freitas',    120, 'Jonas Freitas',           '52120', 'operador'),
  ('eduardo.pinto',    121, 'Eduardo Pinto',           '52121', 'operador'),
  ('alex.barbosa',     122, 'Alex Barbosa',            '52122', 'operador'),
  ('sergio.monteiro',  123, 'Sérgio Monteiro',         '52123', 'operador'),
  ('daniel.cunha',     124, 'Daniel Cunha',            '52124', 'operador'),
  ('felipe.araujo',    125, 'Felipe Araújo',           '52125', 'operador'),
  ('rodrigo.mendes',   126, 'Rodrigo Mendes',          '52126', 'operador'),
  ('vitor.soares',     127, 'Vitor Soares',            '52127', 'operador'),
  ('cleber.martins',   128, 'Cléber Martins',          '52128', 'operador'),
  ('adriano.lima',     129, 'Adriano Lima',            '52129', 'operador'),
  ('marcelo.duarte',   130, 'Marcelo Duarte',          '52130', 'operador'),
  ('caio.fernandes',   131, 'Caio Fernandes',          '52131', 'operador'),
  ('henrique.silva',   132, 'Henrique Silva',          '52132', 'operador'),
  ('otavio.ramos',     133, 'Otávio Ramos',            '52133', 'operador'),
  ('luan.teixeira',    134, 'Luan Teixeira',           '52134', 'operador');

-- Ids fixos (os 7 primeiros são os mesmos da apresentação).
create function demo.u(p text) returns uuid language sql stable security definer as $$
  select ('de000000-0000-4000-a000-' || lpad(n::text, 12, '0'))::uuid from demo.pessoas where k = p
$$;
create function demo.k(p uuid) returns text language sql stable security definer as $$
  select k from demo.pessoas where demo.u(k) = p
$$;

-- u = quantidade típica de uma retirada; base = a base tem em estoque; moto = vai na moto.
create table demo.mat (codigo text primary key, descricao text, unidade text, preco numeric, u numeric, base boolean, moto boolean);
insert into demo.mat values
  ('99100001', 'FITA ISOLANTE ANTICHAMA 19MM X 20M',        'RL',   6.90,  2,  true,  true),
  ('99100002', 'FITA AUTOFUSAO 19MM X 10M',                 'RL',  18.40,  1,  true,  false),
  ('99100003', 'LACRE DE SEGURANCA POLICARBONATO',          'PC',   0.85, 15,  true,  true),
  ('99100004', 'CONECTOR PERFURACAO 10-95MM',               'PC',   4.20,  6,  true,  true),
  ('99100005', 'CONECTOR CUNHA CDC-1',                      'PC',   9.60,  3,  true,  false),
  ('99100006', 'CABO MULTIPLEXADO 2X10MM',                  'M',    5.40, 40,  true,  true),
  ('99100007', 'CABO MULTIPLEXADO 3X35+54,6MM',             'M',   21.80, 30,  true,  false),
  ('99100008', 'CABO DE COBRE NU 16MM',                     'M',   14.20, 10,  true,  false),
  ('99100009', 'CABO CONCENTRICO 2X6MM',                    'M',    7.30, 25,  true,  true),
  ('99100010', 'HASTE DE ATERRAMENTO 2,4M',                 'PC',  38.00,  1,  true,  false),
  ('99100011', 'CONECTOR HASTE-CABO',                       'PC',   6.50,  1,  true,  false),
  ('99100012', 'MEDIDOR MONOFASICO ELETRONICO',             'PC',  92.00,  2,  true,  true),
  ('99100013', 'MEDIDOR TRIFASICO ELETRONICO',              'PC', 310.00,  1,  true,  false),
  ('99100014', 'CAIXA DE MEDICAO POLICARBONATO MONOFASICA', 'PC',  61.50,  1,  true,  false),
  ('99100015', 'DISJUNTOR MONOPOLAR 40A',                   'PC',  18.70,  2,  true,  true),
  ('99100016', 'DISJUNTOR TRIPOLAR 70A',                    'PC',  96.00,  1,  false, false),
  ('99100017', 'ARMACAO SECUNDARIA 1 ESTRIBO',              'PC',  22.30,  2,  true,  false),
  ('99100018', 'ISOLADOR ROLDANA PORCELANA',                'PC',   7.10,  3,  true,  false),
  ('99100019', 'ISOLADOR PILAR POLIMERICO 15KV',            'PC',  64.00,  1,  false, false),
  ('99100020', 'PARAFUSO CABECA QUADRADA 16X250MM',         'PC',   5.80,  4,  true,  false),
  ('99100021', 'PARAFUSO CABECA ABAULADA 16X45MM',          'PC',   2.40,  4,  true,  false),
  ('99100022', 'PORCA QUADRADA 16MM',                       'PC',   0.90,  6,  true,  false),
  ('99100023', 'ARRUELA QUADRADA 18MM',                     'PC',   0.70,  6,  true,  false),
  ('99100024', 'CINTA PARA POSTE CIRCULAR 200MM',           'PC',  15.90,  2,  true,  false),
  ('99100025', 'ALCA PREFORMADA DE SERVICO 10MM',           'PC',   3.10,  4,  true,  true),
  ('99100026', 'ALCA PREFORMADA DISTRIBUICAO CAA 4AWG',     'PC',   8.80,  2,  false, false),
  ('99100027', 'GRAMPO DE ANCORAGEM',                       'PC',  12.40,  2,  true,  false),
  ('99100028', 'ELO FUSIVEL 10K',                           'PC',   3.90,  3,  true,  true),
  ('99100029', 'ELO FUSIVEL 25K',                           'PC',   4.30,  2,  true,  false),
  ('99100030', 'CHAVE FUSIVEL 15KV 100A',                   'PC', 245.00,  1,  false, false),
  ('99100031', 'PARA-RAIOS POLIMERICO 12KV',                'PC', 132.00,  1,  false, false),
  ('99100032', 'CRUZETA POLIMERICA 2000MM',                 'PC', 188.00,  1,  false, false),
  ('99100033', 'MAO FRANCESA PLANA 726MM',                  'PC',  19.50,  2,  true,  false),
  ('99100034', 'SELA PARA CRUZETA',                         'PC',  11.20,  1,  false, false),
  ('99100035', 'ABRACADEIRA NYLON 200MM',                   'CT',  14.00,  1,  true,  true),
  ('99100036', 'FIO DE AMARRACAO ALUMINIO 4MM',             'KG',  32.00,  1,  true,  false);

-- Bases: supervisor, operador de base do grupo, dias até o despacho chegar, dia da semana do pedido.
create table demo.loc (codigo text primary key, sup text, opb text, desloc int, ofs int);
insert into demo.loc values
  ('RSP', 'vinicius', 'juliano', 1, 0), ('AIM', 'vinicius', 'juliano', 2, 2), ('CPN', 'vinicius', 'juliano', 1, 3),
  ('MNT', 'victor',   null,      2, 1), ('ITB', 'victor',   null,      1, 2), ('CRC', 'victor',   null,      1, 0),
  ('ITN', 'pedro',    null,      1, 1), ('TRM', 'pedro',    null,      1, 3),
  ('SMS', 'elton',    'fabiana', 2, 0), ('SJE', 'elton',    'fabiana', 2, 1), ('SEF', 'elton',    'fabiana', 1, 2);

create table demo.eqp (z int primary key, nome text, grupo text, frota text, origem text, locais text[], membros text[], moto boolean);
insert into demo.eqp values
  (990201, 'MULT RSP 01', 'Vinícius', 'PUV7C33', 'RSP', '{211,RSP}',     '{rafael.souza,diego.lima}', false),
  (990202, 'MULT RSP 02', 'Vinícius', 'QOP2D41', 'RSP', '{211,RSP,AIM}', '{wesley.santos,gustavo.ribeiro}', false),
  (990203, 'MULT AIM 01', 'Vinícius', 'QWE1A23', 'AIM', '{211,AIM}',     '{thiago.rocha,leandro.gomes}', false),
  (990204, 'MULT CPN 01', 'Vinícius', 'RKL5E62', 'CPN', '{211,CPN,RSP}', '{fabio.nunes,ricardo.alves}', false),
  (990211, 'MULT MNT 01', 'Victor',   'SCD3A17', 'MNT', '{211,MNT}',     '{lucas.alves,bruno.costa}', false),
  (990212, 'MULT MNT 02', 'Victor',   'PXA8F19', 'MNT', '{211,MNT,ITB}', '{samuel.vieira,igor.carvalho}', false),
  (990213, 'MULT ITB 01', 'Victor',   'QTR6G04', 'ITB', '{211,ITB}',     '{matheus.lopes,renato.dias}', false),
  (990214, 'MULT CRC 01', 'Victor',   'RBV1H37', 'CRC', '{211,CRC}',     '{cristiano.reis,paulo.henrique}', false),
  (990221, 'MULT ITN 01', 'Pedro',    'HJK4B56', 'ITN', '{211,ITN}',     '{andre.melo,jonas.freitas}', false),
  (990222, 'MULT ITN 02', 'Pedro',    'PLM9J28', 'ITN', '{211,ITN,TRM}', '{eduardo.pinto,alex.barbosa}', false),
  (990223, 'MULT TRM 01', 'Pedro',    'QNC4K75', 'TRM', '{211,TRM}',     '{sergio.monteiro,daniel.cunha}', false),
  (990231, 'MULT SMS 01', 'Elton',    'RDS7L50', 'SMS', '{211,SMS}',     '{felipe.araujo,rodrigo.mendes}', false),
  (990232, 'MULT SJE 01', 'Elton',    'PGH3M86', 'SJE', '{211,SJE}',     '{vitor.soares,cleber.martins}', false),
  (990233, 'MULT SEF 01', 'Elton',    'QZX2N13', 'SEF', '{211,SEF,SMS}', '{adriano.lima,marcelo.duarte}', false),
  (990241, 'MOTO GV 01',  'Kesia',    'RTA2B09', '211', '{211}',         '{joao.batista}', true),
  (990242, 'MOTO GV 02',  'Kesia',    'RTA5C21', '211', '{211}',         '{marcos.pereira}', true),
  (990243, 'MOTO GV 03',  'Kesia',    'RTB1D66', '211', '{211,ITN}',     '{caio.fernandes}', true),
  (990244, 'MOTO GV 04',  'Kesia',    'RTB8E02', '211', '{211,MNT}',     '{henrique.silva}', true);
-- otavio.ramos e luan.teixeira: recém-contratados, ainda sem equipe.

-- ---------------------------------------------------------------------
-- Ajudantes
-- ---------------------------------------------------------------------
create function demo.a(c text) returns uuid language sql stable security definer as $$ select id from public.almoxarifados where codigo = c $$;
create function demo.m(c text) returns uuid language sql stable security definer as $$ select id from public.materiais where codigo_sap = c $$;
create function demo.eq(z integer) returns uuid language sql stable security definer as $$ select id from public.equipes where codigo_zeus = z $$;
create function demo.g(n text) returns uuid language sql stable security definer as $$ select id from public.grupos where nome = n $$;
create function demo.itens(p jsonb, campo text) returns jsonb language sql stable security definer as $$
  select jsonb_agg(jsonb_build_object('material_id', demo.m(x ->> 0), campo, (x ->> 1)::numeric)) from jsonb_array_elements(p) x
$$;
create function demo.saldo(c text, m text) returns numeric language sql volatile security definer as $$
  select interno.fn_saldo(demo.a(c), demo.m(m))
$$;
create function demo.saldo_id(a uuid, m uuid) returns numeric language sql volatile security definer as $$
  select interno.fn_saldo(a, m)
$$;
create function demo.disp(m text) returns numeric language sql volatile security definer as $$
  select interno.fn_disponivel(demo.a('211'), demo.m(m))
$$;
create function demo.um(p text[]) returns text language sql volatile as $$
  select p[1 + floor(random()::numeric * cardinality(p))::int]
$$;
-- Matrícula de um integrante sorteado da equipe.
create function demo.mat_de(p text[]) returns text language sql volatile as $$
  select mat from demo.pessoas where k = (select demo.um(p))
$$;
-- Quem opera a base hoje: o supervisor ou, às vezes, o operador de base do grupo.
create function demo.quem(c text) returns text language sql volatile as $$
  select case when opb is not null and random()::numeric < 0.4 then opb else sup end from demo.loc where codigo = c
$$;
-- Quantidade de uma retirada em torno da típica, arredondada como no balcão.
create function demo.qtd(u numeric, un text) returns numeric language sql volatile as $$
  select case when un = 'M' then greatest(5, round(u * (0.5 + random()::numeric) / 5) * 5)
              when un = 'KG' then greatest(0.5, round(u * (0.5 + random()::numeric) * 2) / 2)
              else greatest(1, round(u * (0.5 + random()::numeric))) end
$$;
-- Arredonda para cima um pedido de reposição.
create function demo.redondo(q numeric, un text) returns numeric language sql immutable as $$
  select case when un = 'M' then ceil(q / 10) * 10
              when q > 20 then ceil(q / 5) * 5
              else ceil(q) end
$$;
-- Arquivo registrado no Storage (sem conteúdo), na pasta que a RPC exige.
create function demo.arquivo(b text, pasta text, ext text) returns text language plpgsql volatile security definer as $$
declare
  v text := pasta || '/' || gen_random_uuid() || '.' || ext;
begin
  insert into storage.objects (bucket_id, name) values (b, v);
  return v;
end $$;

-- Entra como a pessoa (o mesmo que o app faz com o token dela).
create function demo.como(p text) returns void language plpgsql as $$
begin
  -- O log grava os documentos no commit. Antes de trocar de pessoa, grava o
  -- que a anterior fez, para o evento sair no nome dela.
  set constraints all immediate;
  set constraints all deferred;
  perform set_config('request.jwt.claims', json_build_object('sub', demo.u(p), 'role', 'authenticated')::text, true);
  perform set_config('role', 'authenticated', true);
end $$;
create function demo.sai() returns void language plpgsql as $$
begin
  set constraints all immediate;
  set constraints all deferred;
  perform set_config('role', 'none', true);
end $$;
grant execute on all functions in schema demo to authenticated;
-- Os argumentos das RPCs são calculados já como a pessoa.
grant select on all tables in schema demo to authenticated;

-- Leva o que acabou de ser gravado (hora = now() da transação) para o dia
-- simulado, d dias atrás, no minuto do dia indicado. Hoje nunca passa da
-- hora atual.
create function demo.datar(d int, minuto int) returns void language plpgsql security definer set search_path = '' as $$
declare
  v_ts timestamptz := least(((public.fn_hoje() - d) + make_interval(mins => minuto)) at time zone 'America/Sao_Paulo',
                            now() - interval '2 minutes');
  v_d  date := public.fn_hoje() - d;
  h    date := public.fn_hoje();
begin
  update public.pedidos
     set criado_em     = case when criado_em = now() then v_ts else criado_em end,
         solicitado_em = case when solicitado_em = now() then v_ts else solicitado_em end,
         aprovado_em   = case when aprovado_em = now() then v_ts else aprovado_em end,
         encerrado_em  = case when encerrado_em = now() then v_ts else encerrado_em end,
         cancelado_em  = case when cancelado_em = now() then v_ts else cancelado_em end
   where now() in (criado_em, solicitado_em, aprovado_em, encerrado_em, cancelado_em);
  update public.remessas
     set data_envio             = case when enviado_em = now() and data_envio = h then v_d else data_envio end,
         data_recebimento       = case when recebido_registrado_em = now() and data_recebimento = h then v_d else data_recebimento end,
         enviado_em             = case when enviado_em = now() then v_ts else enviado_em end,
         recebido_registrado_em = case when recebido_registrado_em = now() then v_ts else recebido_registrado_em end,
         encerrada_em           = case when encerrada_em = now() then v_ts else encerrada_em end
   where now() in (enviado_em, recebido_registrado_em, encerrada_em);
  update public.saidas
     set data_ocorrencia = case when data_ocorrencia = h then v_d else data_ocorrencia end, registrado_em = v_ts
   where registrado_em = now();
  update public.ajustes
     set data_ocorrencia = case when data_ocorrencia = h then v_d else data_ocorrencia end, registrado_em = v_ts
   where registrado_em = now();
  update public.movimentacoes
     set data_ocorrencia = case when data_ocorrencia = h then v_d else data_ocorrencia end, criado_em = v_ts
   where criado_em = now();
  update public.divergencia_tratamentos
     set data_ocorrencia = case when data_ocorrencia = h then v_d else data_ocorrencia end, tratado_em = v_ts
   where tratado_em = now();
  update public.divergencia_justificativas set justificado_em = v_ts where justificado_em = now();
  update public.guias_assinadas set anexado_em = v_ts where anexado_em = now();
  update public.remessa_fotos set enviada_em = v_ts where enviada_em = now();
  update public.contagens
     set aberta_em  = case when aberta_em = now() then v_ts else aberta_em end,
         enviada_em = case when enviada_em = now() then v_ts else enviada_em end,
         fechada_em = case when fechada_em = now() then v_ts else fechada_em end
   where now() in (aberta_em, enviada_em, fechada_em);
  update public.contagem_itens set contado_em = v_ts where contado_em = now();
  update public.equipes set criado_em = v_ts where criado_em = now();
  update public.equipe_locais set liberado_em = v_ts where liberado_em = now();
  update public.equipe_membros
     set inicio = case when inicio = now() then v_ts else inicio end,
         fim    = case when fim = now() then v_ts else fim end
   where now() in (inicio, fim);
  update public.equipe_minimos set atualizado_em = v_ts where atualizado_em = now();
  update public.kit_minimo set atualizado_em = v_ts where atualizado_em = now();
  update public.minimos_local set atualizado_em = v_ts where atualizado_em = now();
  update public.reservas
     set importada_em  = case when importada_em = now() then v_ts else importada_em end,
         atualizada_em = case when atualizada_em = now() then v_ts else atualizada_em end
   where now() in (importada_em, atualizada_em);
  update public.eventos set ocorrido_em = v_ts where ocorrido_em = now();
end $$;

-- O livro-razão e o log não aceitam update. Libera só nesta transação, para as datas.
alter table public.movimentacoes disable trigger movimentacoes_imutavel;
alter table public.eventos disable trigger eventos_imutavel;

-- ---------------------------------------------------------------------
-- Usuários (o gatilho cria o perfil a partir do app_metadata)
-- ---------------------------------------------------------------------
insert into auth.users (instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
                        raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
                        confirmation_token, email_change, email_change_token_new, recovery_token)
select '00000000-0000-0000-0000-000000000000', demo.u(p.k), 'authenticated', 'authenticated', p.k || '@warefly.test',
       extensions.crypt('Senha123!', extensions.gen_salt('bf')), now(),
       jsonb_build_object('provider', 'email', 'providers', jsonb_build_array('email'), 'nome', p.nome,
                          'matricula', p.mat, 'matricula_cemig', case when p.n > 100 then 'e' || p.mat end, 'papel', p.papel),
       jsonb_build_object('nome', p.nome), now(), now(), '', '', '', ''
  from demo.pessoas p;

insert into auth.identities (id, user_id, identity_data, provider, provider_id, last_sign_in_at, created_at, updated_at)
select gen_random_uuid(), u.id, jsonb_build_object('sub', u.id::text, 'email', u.email), 'email', u.id::text, now(), now(), now()
  from auth.users u where u.id::text like 'de000000-%';

-- Daqui em diante os cadastros ficam no log em nome da administradora.
select set_config('request.jwt.claims', json_build_object('sub', demo.u('admin'), 'role', 'authenticated')::text, true);

-- Atribuições: gestora e operadores no 211; cada supervisor nas bases dele.
insert into public.atribuicoes (almox_id, usuario_id, funcao)
select demo.a(v.c), demo.u(v.k), v.f::public.funcao_atribuicao
  from (values ('211', 'carlos', 'responsavel'), ('211', 'gestao', 'operador'), ('211', 'rosana', 'operador')) as v (c, k, f)
union all
select demo.a(l.codigo), demo.u(l.sup), f::public.funcao_atribuicao
  from demo.loc l cross join (values ('responsavel'), ('supervisor')) as x (f);

-- Grupos dos supervisores e o das motos, se o banco foi zerado sem eles.
insert into public.grupos (nome, tipo_equipe, chave_planilha)
select v.nome, v.tipo::public.tipo_equipe, v.chave
  from (values ('Pedro', 'multifuncional', 'Pedro'), ('Vinícius', 'multifuncional', 'Vinicius'),
               ('Victor', 'multifuncional', 'Victor'), ('Elton', 'multifuncional', 'Elton'),
               ('Kesia', 'moto', 'Kesia')) as v (nome, tipo, chave)
 where not exists (select 1 from public.grupos g where g.nome = v.nome);
insert into public.grupo_locais (grupo_id, almox_id)
select g.id, a.id
  from (select 'Vinícius' as grupo, 'vinicius' as sup union all select 'Victor', 'victor'
        union all select 'Pedro', 'pedro' union all select 'Elton', 'elton') s
  join public.grupos g on g.nome = s.grupo
  join public.almoxarifados a on a.codigo = '211' or a.codigo in (select codigo from demo.loc where sup = s.sup)
 where not exists (select 1 from public.grupo_locais x where x.grupo_id = g.id and x.almox_id = a.id);
insert into public.grupo_locais (grupo_id, almox_id)
select g.id, a.id
  from public.grupos g
  join public.almoxarifados a on a.codigo = '211' or a.tipo = 'base'
 where g.nome = 'Kesia'
   and not exists (select 1 from public.grupo_locais x where x.grupo_id = g.id and x.almox_id = a.id);

-- Materiais
insert into public.materiais (codigo_sap, descricao, unidade, preco)
select codigo, descricao, unidade, preco from demo.mat;
update public.materiais set serializado = true where codigo_sap in ('99100012', '99100013');

-- ---------------------------------------------------------------------
-- Dia D (30 dias atrás): grupos, inventário inicial, mínimos e equipes
-- ---------------------------------------------------------------------
do $$
declare
  r record;
begin
  perform demo.como('admin');
  perform rpc_definir_supervisor_grupo(demo.g('Vinícius'), demo.u('vinicius'));
  perform rpc_definir_supervisor_grupo(demo.g('Victor'), demo.u('victor'));
  perform rpc_definir_supervisor_grupo(demo.g('Pedro'), demo.u('pedro'));
  perform rpc_definir_supervisor_grupo(demo.g('Elton'), demo.u('elton'));
  perform rpc_definir_supervisor_grupo(demo.g('Kesia'), demo.u('kesia'));
  perform rpc_definir_operador_base_grupo(demo.g('Vinícius'), demo.u('juliano'));
  perform rpc_definir_operador_base_grupo(demo.g('Elton'), demo.u('fabiana'));
  perform demo.sai();
  perform demo.datar(30, 7 * 60);

  -- Inventário do dia D: 211 com uns 30 dias de consumo; bases com o de giro.
  perform demo.como('carlos');
  perform rpc_registrar_ajuste(demo.a('211'), 'implantacao', 'Inventário do dia D',
    (select jsonb_agg(jsonb_build_object('material_id', demo.m(codigo), 'qtd_contada', demo.redondo(u * 30, unidade))) from demo.mat));
  perform demo.sai();
  perform demo.datar(30, 9 * 60);
  for r in select * from demo.loc order by codigo loop
    perform demo.como('carlos');
    perform rpc_registrar_ajuste(demo.a(r.codigo), 'implantacao', 'Inventário do dia D',
      (select jsonb_agg(jsonb_build_object('material_id', demo.m(codigo),
                                           'qtd_contada', demo.redondo(u * (3.5 + random()::numeric * 2.5), unidade)))
         from demo.mat where base));
    perform demo.sai();
    perform demo.datar(30, 10 * 60 + (random()::numeric * 300)::int);
  end loop;

  -- Mínimos: 211 com 14 retiradas típicas; bases com 3; kit do carro.
  perform demo.como('carlos');
  perform rpc_definir_minimos_local(demo.a('211'),
    (select jsonb_agg(jsonb_build_object('material_id', demo.m(codigo), 'qtd', demo.redondo(u * 14, unidade))) from demo.mat));
  for r in select * from demo.loc loop
    perform rpc_definir_minimos_local(demo.a(r.codigo),
      (select jsonb_agg(jsonb_build_object('material_id', demo.m(codigo), 'qtd', demo.redondo(u * 3, unidade))) from demo.mat where base));
  end loop;
  perform rpc_definir_kit_minimo('moto',
    (select jsonb_agg(jsonb_build_object('material_id', demo.m(codigo), 'qtd', demo.redondo(u, unidade))) from demo.mat where moto));
  perform rpc_definir_kit_minimo('multifuncional',
    (select jsonb_agg(jsonb_build_object('material_id', demo.m(codigo), 'qtd', demo.redondo(u * 2, unidade)))
       from demo.mat where codigo in ('99100001', '99100004', '99100006', '99100012', '99100015', '99100020', '99100025', '99100028')));
  perform demo.sai();
  perform demo.datar(30, 16 * 60);

  -- Equipes, integrantes, locais liberados e origem.
  for r in select * from demo.eqp order by z loop
    perform demo.como('admin');
    perform rpc_salvar_equipe_tela(r.z, r.nome, demo.g(r.grupo), r.frota, demo.a(r.origem),
      (select array_agg(demo.a(c)) from unnest(r.locais) c),
      (select array_agg(p.mat) from unnest(r.membros) m join demo.pessoas p on p.k = m));
    perform demo.sai();
    perform demo.datar(30, 17 * 60);
  end loop;

  -- Mínimos de duas equipes que fazem muita ligação nova.
  perform demo.como('carlos');
  perform rpc_definir_minimos_equipe(demo.eq(990201), demo.itens('[["99100006",80],["99100012",4],["99100003",30]]', 'qtd'));
  perform rpc_definir_minimos_equipe(demo.eq(990221), demo.itens('[["99100006",60],["99100012",3]]', 'qtd'));
  perform demo.sai();
  perform demo.datar(30, 17 * 60 + 30);
end $$;

-- ---------------------------------------------------------------------
-- Os 30 dias de operação
-- ---------------------------------------------------------------------
do $$
declare
  d      int;
  dia    date;
  dow    int;
  nd     int := 0;
  minuto int;
  r      record;
  it     record;
  v_id   uuid;
  v_k    text;
  v_b    jsonb;
  v_g    jsonb;
  v_q    numeric;
  v_x    numeric;
  v_ok   int := 0;
  v_err  int := 0;
  v_ent  int := 0;
  v_tipo text;
  v_foto text;
begin
  perform setseed(0.2026);

  for d in reverse 29..0 loop
    dia := public.fn_hoje() - d;
    dow := extract(isodow from dia);
    continue when dow = 7;
    nd := nd + 1;

    -- 07:00 · Retiradas das equipes na origem (base ou 211). O que falta na base
    -- a equipe às vezes passa no 211 para pegar.
    minuto := 7 * 60;
    for r in select * from demo.eqp order by random()::numeric loop
      continue when random()::numeric > case when dow = 6 then 0.25 else 0.62 end;
      v_b := '[]'; v_g := '[]';
      for it in select * from demo.mat m where (r.moto and m.moto) or not r.moto
                 order by random()::numeric limit 2 + floor(random()::numeric * 3)::int loop
        v_q := demo.qtd(it.u, it.unidade);
        if r.origem <> '211' and it.base and demo.saldo(r.origem, it.codigo) >= v_q then
          v_b := v_b || jsonb_build_object('material_id', demo.m(it.codigo), 'quantidade', v_q);
        elsif (r.origem = '211' or random()::numeric < 0.35) and demo.disp(it.codigo) >= v_q then
          v_g := v_g || jsonb_build_object('material_id', demo.m(it.codigo), 'quantidade', v_q);
        end if;
      end loop;
      if jsonb_array_length(v_b) > 0 then
        begin
          perform demo.como(demo.quem(r.origem));
          perform rpc_registrar_retirada(demo.a(r.origem), demo.eq(r.z),
            demo.mat_de(r.membros), v_b,
            demo.um(array['OS ' || (448000 + floor(random()::numeric * 9000))::int, 'Ligação nova', 'Manutenção corretiva', 'Troca de medidor', null, null]));
          perform demo.sai();
          perform demo.datar(d, minuto);
          v_ok := v_ok + 1;
        exception when others then
          v_err := v_err + 1; raise notice '% retirada % em %: %', dia, r.nome, r.origem, sqlerrm;
        end;
        minuto := minuto + 2 + floor(random()::numeric * 5)::int;
      end if;
      if jsonb_array_length(v_g) > 0 then
        begin
          perform demo.como(demo.um(array['gestao', 'gestao', 'rosana']));
          perform rpc_registrar_retirada(demo.a('211'), demo.eq(r.z),
            demo.mat_de(r.membros), v_g,
            demo.um(array['OS ' || (448000 + floor(random()::numeric * 9000))::int, 'Ligação nova', 'Manutenção corretiva', null]));
          perform demo.sai();
          perform demo.datar(d, minuto);
          v_ok := v_ok + 1;
        exception when others then
          v_err := v_err + 1; raise notice '% retirada % no 211: %', dia, r.nome, sqlerrm;
        end;
        minuto := minuto + 2 + floor(random()::numeric * 5)::int;
      end if;
    end loop;

    -- 08:30 · Recebimento dos despachos que chegaram. Às vezes falta, avaria ou sobra.
    minuto := 8 * 60 + 30;
    for r in select rm.*, a.codigo as base from public.remessas rm join public.almoxarifados a on a.id = rm.destino_id
              where rm.status = 'em_transito' and rm.tipo <> 'externa'
                and rm.data_envio <= dia - (select desloc from demo.loc where codigo = a.codigo)
              order by rm.enviado_em loop
      continue when random()::numeric > 0.9;
      v_b := '[]';
      -- Nos últimos dias mais divergência, para sobrar caso aberto para tratar.
      v_x := random()::numeric * case when d <= 3 then 0.45 else 1 end;
      for it in select ri.*, m.unidade, row_number() over (order by random()::numeric) as ordem
                  from public.remessa_itens ri join public.materiais m on m.id = ri.material_id
                 where ri.remessa_id = r.id loop
        if v_x < 0.2 and it.ordem = 1 and it.qtd_enviada > 1 then
          v_q := greatest(1, least(it.qtd_enviada - 1, case when it.unidade = 'M' then 5 * ceil(random()::numeric * 3) else ceil(random()::numeric * 3) end));
          v_b := v_b || jsonb_build_object('material_id', it.material_id, 'qtd_recebida', it.qtd_enviada - v_q,
                                           'motivo_divergencia', case when random()::numeric < 0.65 then 'falta' else 'avaria' end);
        elsif v_x >= 0.2 and v_x < 0.26 and it.ordem = 1 then
          v_b := v_b || jsonb_build_object('material_id', it.material_id, 'qtd_recebida', it.qtd_enviada + case when it.unidade = 'M' then 10 else 2 end,
                                           'motivo_divergencia', 'sobra');
        else
          v_b := v_b || jsonb_build_object('material_id', it.material_id, 'qtd_recebida', it.qtd_enviada);
        end if;
      end loop;
      begin
        v_k := demo.quem(r.base);
        v_foto := demo.arquivo('recebimentos', r.id::text, 'jpg');
        perform demo.como(v_k);
        perform rpc_registrar_recebimento(r.id, public.fn_hoje(), (select nome from demo.pessoas where k = v_k), v_foto, v_b);
        perform demo.sai();
        perform demo.datar(d, minuto);
        v_ok := v_ok + 1;
      exception when others then
        v_err := v_err + 1; raise notice '% recebimento % em %: %', dia, r.codigo, r.base, sqlerrm;
      end;
      minuto := minuto + 7 + floor(random()::numeric * 20)::int;
    end loop;

    -- 09:00 · Solicitações das bases ao 211: o que está perto do mínimo.
    minuto := 9 * 60;
    -- CRC e TRM não pedem na última semana: ficam abaixo do mínimo no mapa.
    for r in select * from demo.loc where (nd + ofs) % 3 = 0 and dow < 6
                                      and not (d <= 8 and codigo in ('CRC', 'TRM')) order by random()::numeric loop
      v_b := '[]';
      for it in select * from demo.mat where base loop
        v_x := demo.saldo(r.codigo, it.codigo);
        if v_x < it.u * 3.5 then
          v_b := v_b || jsonb_build_object('material_id', demo.m(it.codigo), 'qtd', demo.redondo(it.u * 5 - v_x, it.unidade));
        end if;
      end loop;
      if random()::numeric < 0.3 then
        v_b := v_b || (select jsonb_build_object('material_id', demo.m(codigo), 'qtd', 1 + floor(random()::numeric * 3))
                         from demo.mat where not base order by random()::numeric limit 1);
      end if;
      continue when jsonb_array_length(v_b) = 0;
      begin
        perform demo.como(demo.quem(r.codigo));
        perform rpc_criar_solicitacao(demo.a(r.codigo), v_b,
          demo.um(array['Reposição semanal', 'Reposição de estoque', 'Obra programada da rede', 'Reposição para as equipes', null]));
        perform demo.sai();
        perform demo.datar(d, minuto);
        v_ok := v_ok + 1;
      exception when others then
        v_err := v_err + 1; raise notice '% solicitação de %: %', dia, r.codigo, sqlerrm;
      end;
      minuto := minuto + 10 + floor(random()::numeric * 25)::int;
    end loop;

    -- Solicitação repetida por engano, cancelada pela própria base.
    if d = 19 then
      begin
        perform demo.como('vinicius');
        v_id := rpc_criar_solicitacao(demo.a('CPN'), demo.itens('[["99100004",30],["99100006",200]]', 'qtd'), 'Reposição semanal');
        perform demo.sai();
        perform demo.datar(d, 9 * 60 + 50);
        perform demo.como('vinicius');
        perform rpc_cancelar_pedido(v_id, 'Solicitação duplicada');
        perform demo.sai();
        perform demo.datar(d, 10 * 60 + 5);
      exception when others then
        v_err := v_err + 1; raise notice '% cancelamento: %', dia, sqlerrm;
      end;
    end if;

    -- 10:00 · Entrada do 3256 no 211 (terças e sextas), repondo o que baixou.
    -- Nos últimos dias a carreta não veio: o 211 fica com itens abaixo do mínimo.
    if dow in (2, 5) and d >= 8 then
      v_b := '[]';
      for it in select * from demo.mat loop
        v_x := demo.saldo('211', it.codigo);
        if v_x < demo.redondo(it.u * 30, it.unidade) * 0.55 then
          v_q := demo.redondo(it.u * 30 - v_x, it.unidade);
          v_b := v_b || jsonb_build_object('material_id', demo.m(it.codigo), 'qtd_enviada', v_q, 'qtd_recebida', v_q);
        end if;
      end loop;
      if jsonb_array_length(v_b) > 0 then
        begin
          v_ent := v_ent + 1;
          v_id := gen_random_uuid();
          v_foto := demo.arquivo('recebimentos', v_id::text, 'jpg');
          perform demo.como('carlos');
          perform rpc_registrar_recebimento_externo(v_id, demo.a('211'), (4900183200 + v_ent * 37)::text, public.fn_hoje(),
            demo.um(array['Gilberto Ramos', 'Rosana Teixeira']), v_foto, v_b, p_observacao => 'Carreta do 3256');
          perform demo.sai();
          perform demo.datar(d, 10 * 60);
          v_ok := v_ok + 1;
        exception when others then
          v_err := v_err + 1; raise notice '% entrada do 3256: %', dia, sqlerrm;
        end;
      end if;
    end if;

    -- 10:30 · Aprovação das solicitações de dias anteriores, limitada ao disponível.
    minuto := 10 * 60 + 30;
    for r in select p.* from public.pedidos p
              where p.status = 'solicitado' and p.solicitado_em < (dia::timestamp at time zone 'America/Sao_Paulo')
              order by p.solicitado_em loop
      continue when random()::numeric > case when d <= 1 then 0.35 else 0.85 end or dow = 6;
      v_b := '[]';
      for it in select pi.*, m.unidade from public.pedido_itens pi join public.materiais m on m.id = pi.material_id
                 where pi.pedido_id = r.id loop
        v_x := floor(interno.fn_disponivel(demo.a('211'), it.material_id));
        if v_x < it.qtd_solicitada then
          v_b := v_b || jsonb_build_object('material_id', it.material_id, 'qtd_aprovada', greatest(v_x, 0), 'motivo_corte', 'Sem saldo no 211');
        elsif random()::numeric < 0.08 and it.qtd_solicitada >= 4 then
          v_b := v_b || jsonb_build_object('material_id', it.material_id, 'qtd_aprovada', demo.redondo(it.qtd_solicitada * 0.6, it.unidade),
                                           'motivo_corte', 'Excede consumo histórico');
        else
          v_b := v_b || jsonb_build_object('material_id', it.material_id, 'qtd_aprovada', it.qtd_solicitada);
        end if;
      end loop;
      continue when not exists (select 1 from jsonb_array_elements(v_b) x where (x ->> 'qtd_aprovada')::numeric > 0);
      begin
        perform demo.como('carlos');
        perform rpc_aprovar_pedido(r.id, v_b);
        perform demo.sai();
        perform demo.datar(d, minuto);
        v_ok := v_ok + 1;
      exception when others then
        v_err := v_err + 1; raise notice '% aprovação %: %', dia, r.codigo, sqlerrm;
      end;
      minuto := minuto + 5 + floor(random()::numeric * 12)::int;
    end loop;

    -- 11:30 · A base justifica as divergências do recebimento.
    minuto := 11 * 60 + 30;
    for r in select ri.*, rm.codigo, a.codigo as base from public.remessa_itens ri
               join public.remessas rm on rm.id = ri.remessa_id
               join public.almoxarifados a on a.id = rm.destino_id
              where rm.status = 'com_divergencia' and ri.motivo_divergencia is not null
                and not exists (select 1 from public.divergencia_justificativas j where j.remessa_item_id = ri.id)
                and not exists (select 1 from public.divergencia_tratamentos t where t.remessa_item_id = ri.id) loop
      continue when random()::numeric > case when d = 0 then 0.5 else 0.75 end;
      begin
        perform demo.como(demo.quem(r.base));
        perform rpc_justificar_divergencia(r.id, case r.motivo_divergencia
          when 'falta' then demo.um(array['Faltou na conferência; o motorista disse que saiu completo do 211.',
                                          'Caixa veio aberta e contamos a menos.', 'Volume não estava no caminhão.'])
          when 'avaria' then demo.um(array['Peça chegou quebrada; foto tirada com o motorista.', 'Material amassado no transporte.'])
          else 'Veio a mais na carga; separado na prateleira até a gestão decidir.' end);
        perform demo.sai();
        perform demo.datar(d, minuto);
        v_ok := v_ok + 1;
      exception when others then
        v_err := v_err + 1; raise notice '% justificativa %: %', dia, r.codigo, sqlerrm;
      end;
      minuto := minuto + 3;
    end loop;

    -- 13:30 · Despacho das aprovadas, com o veículo e às vezes a foto da carga.
    minuto := 13 * 60 + 30;
    for r in select p.* from public.pedidos p
              where p.status = 'aprovado' and p.aprovado_em < (dia::timestamp at time zone 'America/Sao_Paulo') + interval '12 hours'
              order by p.aprovado_em loop
      continue when random()::numeric > case when d = 0 then 0.4 else 0.75 end or dow = 6;
      begin
        v_k := demo.um(array['gestao', 'gestao', 'rosana', 'carlos']);
        perform demo.como(v_k);
        v_id := rpc_enviar_remessa_pedido(r.id,
          (select jsonb_agg(jsonb_build_object('material_id', material_id, 'qtd_enviada', qtd_aprovada))
             from public.pedido_itens where pedido_id = r.id),
          p_veiculo => demo.um(array['QXP4E21', 'RNB8C14', 'PZK3H70']));
        perform demo.sai();
        if random()::numeric < 0.5 then
          v_foto := demo.arquivo('despachos', v_id::text, 'jpg');
          perform demo.como(v_k);
          perform rpc_registrar_foto_despacho(v_id, v_foto);
          perform demo.sai();
        end if;
        perform demo.datar(d, minuto);
        v_ok := v_ok + 1;
      exception when others then
        v_err := v_err + 1; raise notice '% despacho %: %', dia, r.codigo, sqlerrm;
      end;
      minuto := minuto + 8 + floor(random()::numeric * 15)::int;
    end loop;

    -- 15:00 · Despacho sem solicitação (segundas e quintas) para a base mais baixa.
    if dow in (1, 4) then
      select l.codigo into v_k from demo.loc l
       order by (select count(*) from demo.mat m where m.base and demo.saldo(l.codigo, m.codigo) < m.u * 2) desc, random()::numeric
       limit 1;
      v_b := (select jsonb_agg(jsonb_build_object('material_id', demo.m(m.codigo), 'qtd', demo.redondo(m.u * 3, m.unidade)))
                from (select * from demo.mat m where m.base and demo.saldo(v_k, m.codigo) < m.u * 2
                         and demo.disp(m.codigo) >= m.u * 6 order by random()::numeric limit 3) m);
      if v_b is not null then
        begin
          perform demo.como('gestao');
          perform rpc_criar_despacho(demo.a(v_k), v_b, demo.um(array['QXP4E21', 'RNB8C14']), 'Reposição de rotina');
          perform demo.sai();
          minuto := greatest(15 * 60, minuto + 5);
          perform demo.datar(d, minuto);
          v_ok := v_ok + 1;
        exception when others then
          v_err := v_err + 1; raise notice '% despacho sem solicitação para %: %', dia, v_k, sqlerrm;
        end;
      end if;
    end if;

    -- 15:40 · Retirada no balcão (quartas): o supervisor leva na caminhonete.
    if dow = 3 then
      select * into r from demo.loc order by random()::numeric limit 1;
      v_b := (select jsonb_agg(jsonb_build_object('material_id', demo.m(m.codigo), 'qtd', demo.redondo(m.u * 2, m.unidade)))
                from (select * from demo.mat m where m.base and demo.disp(m.codigo) >= m.u * 6 order by random()::numeric limit 2) m);
      begin
        perform demo.como(demo.um(array['gestao', 'rosana']));
        perform rpc_retirada_balcao(demo.a(r.codigo), demo.u(r.sup), v_b, 'Levou na caminhonete do supervisor');
        perform demo.sai();
        minuto := greatest(15 * 60 + 40, minuto + 10);
        perform demo.datar(d, minuto);
        v_ok := v_ok + 1;
      exception when others then
        v_err := v_err + 1; raise notice '% balcão para %: %', dia, r.codigo, sqlerrm;
      end;
    end if;

    -- 16:00 · A gestão trata as divergências justificadas há mais de um dia.
    minuto := greatest(16 * 60, minuto + 10);
    for r in select ri.*, rm.codigo, j.justificado_em,
                    abs(ri.qtd_enviada - ri.qtd_recebida)
                      - coalesce((select sum(quantidade) from public.divergencia_tratamentos t where t.remessa_item_id = ri.id), 0) as aberto
               from public.remessa_itens ri
               join public.remessas rm on rm.id = ri.remessa_id
               join public.divergencia_justificativas j on j.remessa_item_id = ri.id
              where rm.status = 'com_divergencia'
                and j.justificado_em < (dia::timestamp at time zone 'America/Sao_Paulo') - interval '1 day'
                and not exists (select 1 from public.divergencia_tratamentos t where t.remessa_item_id = ri.id) loop
      continue when random()::numeric > case when d <= 4 then 0.1 else 0.7 end or dow = 6;
      v_tipo := case r.motivo_divergencia
        when 'sobra' then demo.um(array['ajuste_origem', 'erro_contagem'])
        when 'avaria' then demo.um(array['baixa_transito', 'reenvio'])
        else demo.um(array['reenvio', 'baixa_transito', 'chegou_depois', 'estorno_origem']) end;
      begin
        perform demo.como('carlos');
        perform rpc_tratar_divergencia(r.id, v_tipo::public.tipo_tratamento, r.aberto, case v_tipo
          when 'reenvio' then 'Reenviado no próximo despacho.'
          when 'baixa_transito' then 'Perda no transporte confirmada com o motorista.'
          when 'chegou_depois' then 'Volume achado no caminhão e entregue no dia seguinte.'
          when 'estorno_origem' then 'Conferência no 211 achou o material: não tinha saído.'
          when 'ajuste_origem' then 'Saiu a mais do 211; baixa no 211.'
          else 'Recontado na base: erro na contagem do recebimento.' end);
        perform demo.sai();
        perform demo.datar(d, minuto);
        v_ok := v_ok + 1;
      exception when others then
        v_err := v_err + 1; raise notice '% tratamento %: %', dia, r.codigo, sqlerrm;
      end;
      minuto := minuto + 6;
    end loop;

    -- 17:00 · Guias assinadas das retiradas e despachos do dia anterior.
    minuto := 17 * 60;
    for r in select 'saida' as tipo, s.id, s.registrado_por as quem from public.saidas s
              where s.equipe_id is not null
                and s.data_ocorrencia = dia - case when dow = 1 then 2 else 1 end
                and not exists (select 1 from public.guias_assinadas g where g.saida_id = s.id)
             union all
             select 'remessa', rm.id, rm.enviado_por from public.remessas rm
              where rm.tipo in ('atendimento', 'despacho') and rm.portador_id is null
                and rm.data_envio = dia - case when dow = 1 then 2 else 1 end
                and not exists (select 1 from public.guias_assinadas g where g.remessa_id = rm.id) loop
      continue when random()::numeric > case when r.tipo = 'saida' then 0.8 else 0.6 end;
      begin
        v_foto := demo.arquivo('guias', r.tipo || '/' || r.id, demo.um(array['pdf', 'jpg']));
        perform demo.como(demo.k(r.quem));
        perform rpc_registrar_guia(r.tipo, r.id, v_foto);
        perform demo.sai();
        perform demo.datar(d, minuto);
        v_ok := v_ok + 1;
      exception when others then
        v_err := v_err + 1; raise notice '% guia %: %', dia, r.id, sqlerrm;
      end;
      minuto := minuto + 1;
    end loop;

    -- Avarias no estoque das bases.
    if d in (22, 11, 4) then
      v_k := case d when 22 then 'MNT' when 11 then 'SJE' else 'RSP' end;
      select * into it from demo.mat where base and unidade = 'PC' and demo.saldo(v_k, codigo) >= 2 order by random()::numeric limit 1;
      begin
        perform demo.como((select sup from demo.loc where codigo = v_k));
        perform rpc_registrar_saida(demo.a(v_k), jsonb_build_array(jsonb_build_object('material_id', demo.m(it.codigo), 'quantidade', 1)),
          'avaria', p_justificativa => 'Caiu da prateleira e quebrou durante a arrumação.');
        perform demo.sai();
        perform demo.datar(d, 14 * 60 + 15);
        v_ok := v_ok + 1;
      exception when others then
        v_err := v_err + 1; raise notice '% avaria em %: %', dia, v_k, sqlerrm;
      end;
    end if;

    -- Contagens de inventário: rodada de RSP, MNT e ITN; depois SMS (enviada) e AIM (aberta).
    begin
      if d = 18 then
        perform demo.como('carlos');
        perform rpc_abrir_contagem(demo.a('RSP'), 'Contagem mensal de setembro');
        perform rpc_abrir_contagem(demo.a('MNT'), 'Contagem mensal de setembro');
        perform rpc_abrir_contagem(demo.a('ITN'), 'Contagem mensal de setembro');
        perform demo.sai();
        perform demo.datar(d, 8 * 60);
      elsif d = 4 then
        perform demo.como('carlos');
        perform rpc_abrir_contagem(demo.a('SMS'), 'Contagem mensal de outubro');
        perform rpc_abrir_contagem(demo.a('AIM'), 'Contagem mensal de outubro');
        perform demo.sai();
        perform demo.datar(d, 8 * 60);
      end if;
      -- A gestão conta: o saldo do sistema, com uma ou outra diferença.
      for r in select c.*, a.codigo as base from public.contagens c join public.almoxarifados a on a.id = c.almox_id
                where c.status = 'aberta'
                  and ((d = 17 and a.codigo in ('RSP', 'MNT', 'ITN')) or (d = 14 and a.codigo = 'MNT')
                       or (d = 3 and a.codigo = 'SMS') or (d = 1 and a.codigo = 'AIM')) loop
        perform demo.como('carlos');
        perform rpc_salvar_contagem(r.id,
          (select jsonb_agg(jsonb_build_object('material_id', m.id,
                    'qtd_contada', greatest(0, demo.saldo_id(r.almox_id, m.id)
                                    + case when random()::numeric < 0.12 then (case when m.unidade = 'M' then 5 else 1 end) * (case when random()::numeric < 0.6 then -1 else 1 end) else 0 end)))
             from public.materiais m join demo.mat x on x.codigo = m.codigo_sap
            where x.base and (r.base <> 'AIM' or x.codigo < '99100015')));
        if r.base <> 'AIM' then
          perform rpc_enviar_contagem(r.id);
        end if;
        perform demo.sai();
        perform demo.datar(d, 15 * 60 + 30);
      end loop;
      if d = 15 then
        perform demo.como('carlos');
        perform rpc_aprovar_contagem(c.id, 'Contagem mensal conferida')
           from public.contagens c join public.almoxarifados a on a.id = c.almox_id
          where c.status = 'enviada' and a.codigo in ('RSP', 'ITN');
        perform rpc_devolver_contagem(c.id, 'Recontar o cabo multiplexado e os conectores: diferença grande.')
           from public.contagens c join public.almoxarifados a on a.id = c.almox_id
          where c.status = 'enviada' and a.codigo = 'MNT';
        perform demo.sai();
        perform demo.datar(d, 9 * 60 + 15);
      elsif d = 13 then
        perform demo.como('carlos');
        perform rpc_aprovar_contagem(c.id, 'Recontagem conferida')
           from public.contagens c join public.almoxarifados a on a.id = c.almox_id
          where c.status = 'enviada' and a.codigo = 'MNT';
        perform demo.sai();
        perform demo.datar(d, 9 * 60 + 15);
      end if;
    exception when others then
      v_err := v_err + 1; raise notice '% contagem: %', dia, sqlerrm;
    end;

    -- Reservas CEMIG importadas da planilha do SAP.
    if d in (24, 8) then
      begin
        perform demo.como('carlos');
        if d = 24 then
          perform rpc_importar_reservas(('[
            {"linha":2,"reserva":"4500211","codigo_sap":"99100012","qtd_autorizada":300,"qtd_retirada":120,"data":"' || (dia - 20) || '","centro":"GV01"},
            {"linha":3,"reserva":"4500211","codigo_sap":"99100014","qtd_autorizada":300,"qtd_retirada":150,"data":"' || (dia - 20) || '","centro":"GV01"},
            {"linha":4,"reserva":"4500211","codigo_sap":"99100006","qtd_autorizada":5000,"qtd_retirada":5000,"data":"' || (dia - 20) || '","centro":"GV01"},
            {"linha":5,"reserva":"4500245","codigo_sap":"99100018","qtd_autorizada":600,"qtd_retirada":0,"data":"' || (dia - 3) || '","centro":"GV01"},
            {"linha":6,"reserva":"4500245","codigo_sap":"99100010","qtd_autorizada":40,"qtd_retirada":10,"data":"' || (dia - 3) || '","centro":"GV01"}
          ]')::jsonb);
        else
          perform rpc_importar_reservas(('[
            {"linha":2,"reserva":"4500245","codigo_sap":"99100018","qtd_autorizada":600,"qtd_retirada":250,"data":"' || (dia - 19) || '","centro":"GV01"},
            {"linha":3,"reserva":"4500245","codigo_sap":"99100010","qtd_autorizada":40,"qtd_retirada":40,"data":"' || (dia - 19) || '","centro":"GV01"},
            {"linha":4,"reserva":"4500298","codigo_sap":"99100030","qtd_autorizada":60,"qtd_retirada":0,"data":"' || (dia - 1) || '","centro":"GV01"},
            {"linha":5,"reserva":"4500298","codigo_sap":"99100031","qtd_autorizada":60,"qtd_retirada":0,"data":"' || (dia - 1) || '","centro":"GV01"},
            {"linha":6,"reserva":"4500298","codigo_sap":"99100037","descricao":"Conector cunha CDC-2","unidade":"PC","qtd_autorizada":200,"qtd_retirada":0,"data":"' || (dia - 1) || '","centro":"GV01"}
          ]')::jsonb);
        end if;
        perform demo.sai();
        perform demo.datar(d, 11 * 60);
      exception when others then
        v_err := v_err + 1; raise notice '% reservas: %', dia, sqlerrm;
      end;
    end if;
  end loop;

  raise notice 'Ações gravadas: %, recusadas: %', v_ok, v_err;
end $$;

-- ---------------------------------------------------------------------
-- Seriais dos medidores e aplicado das equipes
-- ---------------------------------------------------------------------
-- Cada medidor que saiu (retirada ou despacho) ganha um serial inventado,
-- como se o operador tivesse bipado.
insert into public.seriais_movimentados (serial, material_id, saida_id, registrado_por, registrado_em)
select case m.codigo_sap when '99100012' then 'APK' else 'ARS' end || lpad((266000000 + row_number() over (order by s.registrado_em, s.id, n))::text, 9, '0'),
       si.material_id, s.id, s.registrado_por, s.registrado_em
  from public.saida_itens si
  join public.saidas s on s.id = si.saida_id and s.equipe_id is not null
  join public.materiais m on m.id = si.material_id and m.serializado
  cross join lateral generate_series(1, si.quantidade::int) n;
insert into public.seriais_movimentados (serial, material_id, remessa_id, registrado_por, registrado_em)
select case m.codigo_sap when '99100012' then 'AMP' else 'ATR' end || lpad((263000000 + row_number() over (order by r.enviado_em, r.id, n))::text, 9, '0'),
       ri.material_id, r.id, r.enviado_por, r.enviado_em
  from public.remessa_itens ri
  join public.remessas r on r.id = ri.remessa_id
  join public.materiais m on m.id = ri.material_id and m.serializado
  cross join lateral generate_series(1, ri.qtd_enviada::int) n;

-- O GDIS devolve o que cada equipe gastou nos serviços: em média 70% do
-- que ela retirou, um ou dois dias depois. Os últimos dois dias ainda não vieram.
insert into public.consumos_equipe (lote_id, equipe_id, material_id, quantidade, data_servico, origem, referencia, registrado_em)
select gen_random_uuid(), s.equipe_id, si.material_id,
       case when m.unidade in ('M', 'KG') then round(si.quantidade * 0.7, 1) else floor(si.quantidade * 0.7) end,
       (s.registrado_em at time zone 'America/Sao_Paulo')::date + 1,
       'gdis', 'GDIS-' || s.codigo, s.registrado_em + interval '1 day'
  from public.saida_itens si
  join public.saidas s on s.id = si.saida_id and s.equipe_id is not null
  join public.materiais m on m.id = si.material_id
 where (s.registrado_em at time zone 'America/Sao_Paulo')::date < public.fn_hoje() - 2
   and case when m.unidade in ('M', 'KG') then round(si.quantidade * 0.7, 1) else floor(si.quantidade * 0.7) end > 0;

-- ---------------------------------------------------------------------
-- Cadastros com a data do dia D
-- ---------------------------------------------------------------------
update public.atribuicoes set desde = public.fn_hoje() - 30 where usuario_id::text like 'de000000-%';
update auth.users
   set created_at = ((public.fn_hoje() - 30) + time '07:00') at time zone 'America/Sao_Paulo',
       updated_at = ((public.fn_hoje() - 30) + time '07:00') at time zone 'America/Sao_Paulo'
 where id::text like 'de000000-%';
-- Eventos dos cadastros (usuários) gravados antes do dia D começar.
update public.eventos set ocorrido_em = ((public.fn_hoje() - 30) + time '06:50') at time zone 'America/Sao_Paulo'
 where ocorrido_em = now();

alter table public.movimentacoes enable trigger movimentacoes_imutavel;
alter table public.eventos enable trigger eventos_imutavel;

drop schema demo cascade;

commit;

-- Conferência
select 'solicitações aguardando aprovação' as o_que, count(*)::text as quanto from pedidos where status = 'solicitado'
union all select 'solicitações aprovadas (separado)', count(*)::text from pedidos where status = 'aprovado'
union all select 'solicitações encerradas', count(*)::text from pedidos where status = 'encerrado'
union all select 'despachos em trânsito', count(*)::text from remessas where status = 'em_transito'
union all select 'despachos com divergência', count(*)::text from remessas where status = 'com_divergencia'
union all select 'entradas do 3256', count(*)::text from remessas where tipo = 'externa'
union all select 'retiradas de equipe', count(*)::text from saidas where equipe_id is not null
union all select 'retiradas sem guia', count(*)::text from saidas s where equipe_id is not null and not exists (select 1 from guias_assinadas g where g.saida_id = s.id)
union all select 'contagens abertas ou enviadas', count(*)::text from contagens where status in ('aberta', 'enviada')
union all select 'reservas', count(*)::text from reservas
union all select 'eventos no log', count(*)::text from eventos
union all select 'arquivos sem conteúdo no Storage', count(*)::text from storage.objects o
  where o.bucket_id in ('recebimentos', 'despachos', 'guias') and o.metadata is null;
