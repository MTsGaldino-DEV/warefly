-- =====================================================================
-- Warefly · Dados fictícios para apresentação (19/10/2026)
--
-- Banco LOCAL (Docker). Não rodar no remoto sem decidir antes: cria
-- usuários, materiais e movimentação de mentira.
--
-- Rodar num banco recém-zerado (supabase db reset --local), como postgres:
--   docker exec -i supabase_db_warefly psql -U postgres -v ON_ERROR_STOP=1 -f - < supabase/snippets/2026-10-19_dados_demonstracao.sql
--
-- Tudo passa pelas RPCs, entrando como cada pessoa, para os números
-- (SOL-, DSP-, INV-), os saldos e as permissões saírem como no uso real.
-- Senha de todos: Senha123!
--   admin@warefly.test     Ana Admin      administrador
--   carlos@warefly.test    Carlos 211     gestora do almoxarifado (responsável do 211)
--   gestao@warefly.test    Gil Gestão     operador do 211
--   vinicius@warefly.test  Vinícius       supervisor de RSP, AIM e CPN
--   victor@warefly.test    Victor         supervisor de MNT, ITB e CRC
--   pedro@warefly.test     Pedro          supervisor de ITN e TRM
--   elton@warefly.test     Elton          supervisor de SMS, SJE e SEF
-- Colaboradores das equipes (sem uso da web): matrículas 52210 a 55378.
-- =====================================================================

begin;

create schema demo;
grant usage on schema demo to authenticated;

-- Ids fixos: o script pode ser lido e conferido com calma.
create function demo.u(p text) returns uuid language sql immutable as $$
  select ('de000000-0000-4000-a000-0000000000' || case p
    when 'admin' then '01' when 'carlos' then '02' when 'gestao' then '03' when 'vinicius' then '04'
    when 'victor' then '05' when 'pedro' then '06' when 'elton' then '07'
    when 'joao' then '11' when 'marcos' then '12' when 'rafael' then '13' when 'diego' then '14'
    when 'lucas' then '15' when 'bruno' then '16' when 'thiago' then '17' when 'andre' then '18'
  end)::uuid
$$;

-- Entra como a pessoa (o mesmo que o app faz com o token dela).
create function demo.como(p text) returns void language plpgsql as $$
begin
  -- O log grava os documentos com itens no commit. Antes de trocar de
  -- pessoa, grava o que a anterior fez, para o evento sair no nome dela.
  set constraints all immediate;
  set constraints all deferred;
  perform set_config('request.jwt.claims', json_build_object('sub', demo.u(p), 'role', 'authenticated')::text, true);
  perform set_config('role', 'authenticated', true);
end $$;

create function demo.a(c text) returns uuid language sql stable security definer as $$ select id from public.almoxarifados where codigo = c $$;
create function demo.m(c text) returns uuid language sql stable security definer as $$ select id from public.materiais where codigo_sap = c $$;
create function demo.eq(z integer) returns uuid language sql stable security definer as $$ select id from public.equipes where codigo_zeus = z $$;
create function demo.g(n text) returns uuid language sql stable security definer as $$ select id from public.grupos where nome = n $$;
-- Itens em JSON com o código SAP no lugar do id: '[["99000001", 10], ...]' vira [{material_id, <campo>: 10}, ...].
create function demo.itens(p jsonb, campo text) returns jsonb language sql stable security definer as $$
  select jsonb_agg(jsonb_build_object('material_id', demo.m(x ->> 0), campo, (x ->> 1)::numeric)) from jsonb_array_elements(p) x
$$;
grant execute on all functions in schema demo to authenticated;

-- ---------------------------------------------------------------------
-- Usuários (o gatilho cria o perfil a partir do app_metadata)
-- ---------------------------------------------------------------------
insert into auth.users (instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
                        raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
                        confirmation_token, email_change, email_change_token_new, recovery_token)
select '00000000-0000-0000-0000-000000000000', demo.u(v.k), 'authenticated', 'authenticated', v.email,
       extensions.crypt('Senha123!', extensions.gen_salt('bf')), now(),
       jsonb_build_object('provider', 'email', 'providers', jsonb_build_array('email'), 'nome', v.nome,
                          'matricula', v.mat, 'matricula_cemig', v.cemig, 'papel', v.papel),
       jsonb_build_object('nome', v.nome), now(), now(), '', '', '', ''
  from (values
    ('admin',    'admin@warefly.test',    'Ana Admin',      null,    null,     'admin'),
    ('carlos',   'carlos@warefly.test',   'Carlos 211',     '40001', null,     'operador'),
    ('gestao',   'gestao@warefly.test',   'Gil Gestão',     '40002', null,     'operador'),
    ('vinicius', 'vinicius@warefly.test', 'Vinícius',       '40003', null,     'operador'),
    ('victor',   'victor@warefly.test',   'Victor',         '40004', null,     'operador'),
    ('pedro',    'pedro@warefly.test',    'Pedro',          '40005', null,     'operador'),
    ('elton',    'elton@warefly.test',    'Elton',          '40006', null,     'operador'),
    ('joao',     'joao@warefly.test',     'João Batista',   '52210', 'e52210', 'operador'),
    ('marcos',   'marcos@warefly.test',   'Marcos Pereira', '52211', 'e52211', 'operador'),
    ('rafael',   'rafael@warefly.test',   'Rafael Souza',   '49301', 'e49301', 'operador'),
    ('diego',    'diego@warefly.test',    'Diego Lima',     '49302', 'e49302', 'operador'),
    ('lucas',    'lucas@warefly.test',    'Lucas Alves',    '53004', 'e53004', 'operador'),
    ('bruno',    'bruno@warefly.test',    'Bruno Costa',    '53005', 'e53005', 'operador'),
    ('thiago',   'thiago@warefly.test',   'Thiago Rocha',   '55377', 'e55377', 'operador'),
    ('andre',    'andre@warefly.test',    'André Melo',     '55378', 'e55378', 'operador')
  ) as v (k, email, nome, mat, cemig, papel);

insert into auth.identities (id, user_id, identity_data, provider, provider_id, last_sign_in_at, created_at, updated_at)
select gen_random_uuid(), u.id, jsonb_build_object('sub', u.id::text, 'email', u.email), 'email', u.id::text, now(), now(), now()
  from auth.users u where u.id::text like 'de000000-%';

-- Atribuições: gestora e operador no 211; cada supervisor nas bases do grupo.
insert into public.atribuicoes (almox_id, usuario_id, funcao)
select demo.a(v.c), demo.u(v.k), v.f::public.funcao_atribuicao
  from (values ('211', 'carlos', 'responsavel'), ('211', 'gestao', 'operador'),
               ('RSP', 'vinicius', 'responsavel'), ('AIM', 'vinicius', 'responsavel'), ('CPN', 'vinicius', 'responsavel'),
               ('RSP', 'vinicius', 'supervisor'), ('AIM', 'vinicius', 'supervisor'), ('CPN', 'vinicius', 'supervisor'),
               ('MNT', 'victor', 'responsavel'), ('ITB', 'victor', 'responsavel'), ('CRC', 'victor', 'responsavel'),
               ('MNT', 'victor', 'supervisor'), ('ITB', 'victor', 'supervisor'), ('CRC', 'victor', 'supervisor'),
               ('ITN', 'pedro', 'responsavel'), ('TRM', 'pedro', 'responsavel'),
               ('ITN', 'pedro', 'supervisor'), ('TRM', 'pedro', 'supervisor'),
               ('SMS', 'elton', 'responsavel'), ('SJE', 'elton', 'responsavel'), ('SEF', 'elton', 'responsavel'),
               ('SMS', 'elton', 'supervisor'), ('SJE', 'elton', 'supervisor'), ('SEF', 'elton', 'supervisor')) as v (c, k, f);

-- Grupos dos supervisores e o da moto, se o banco foi zerado (o remoto de 15/10 não tem).
insert into public.grupos (nome, tipo_equipe, chave_planilha)
select v.nome, v.tipo::public.tipo_equipe, v.chave
  from (values ('Pedro', 'multifuncional', 'Pedro'), ('Vinícius', 'multifuncional', 'Vinicius'),
               ('Victor', 'multifuncional', 'Victor'), ('Elton', 'multifuncional', 'Elton'),
               ('Kesia', 'moto', 'Kesia')) as v (nome, tipo, chave)
 where not exists (select 1 from public.grupos g where g.nome = v.nome);
insert into public.grupo_locais (grupo_id, almox_id)
select g.id, a.id
  from (values ('Pedro', '211'), ('Pedro', 'ITN'), ('Pedro', 'TRM'),
               ('Vinícius', '211'), ('Vinícius', 'RSP'), ('Vinícius', 'AIM'), ('Vinícius', 'CPN'),
               ('Victor', '211'), ('Victor', 'MNT'), ('Victor', 'ITB'), ('Victor', 'CRC'),
               ('Elton', '211'), ('Elton', 'SMS'), ('Elton', 'SJE'), ('Elton', 'SEF')) as v (grupo, codigo)
  join public.grupos g on g.nome = v.grupo
  join public.almoxarifados a on a.codigo = v.codigo
 where not exists (select 1 from public.grupo_locais x where x.grupo_id = g.id and x.almox_id = a.id);
insert into public.grupo_locais (grupo_id, almox_id)
select g.id, a.id
  from public.grupos g
  join public.almoxarifados a on a.codigo = '211' or a.tipo = 'base'
 where g.nome = 'Kesia'
   and not exists (select 1 from public.grupo_locais x where x.grupo_id = g.id and x.almox_id = a.id);

update public.grupos set supervisor_id = demo.u('vinicius') where nome = 'Vinícius';
update public.grupos set supervisor_id = demo.u('victor') where nome = 'Victor';
update public.grupos set supervisor_id = demo.u('pedro') where nome = 'Pedro';
update public.grupos set supervisor_id = demo.u('elton') where nome = 'Elton';

-- As equipes da carga inicial ficam inativas: na apresentação só as de exemplo.
update public.equipes set ativa = false where codigo_zeus < 990000;

-- ---------------------------------------------------------------------
-- Materiais (códigos 99xxxxxx: fictícios, não existem no SAP)
-- ---------------------------------------------------------------------
insert into public.materiais (codigo_sap, descricao, unidade, preco) values
  ('99000001', 'FITA ISOLANTE 19MM X 20M',              'RL',  6.90),
  ('99000002', 'LACRE DE SEGURANCA PARA MEDIDOR',        'PC',  0.85),
  ('99000003', 'CONECTOR PERFURACAO 10-95MM',            'PC',  4.20),
  ('99000004', 'CABO MULTIPLEXADO 2X10MM',               'M',   5.40),
  ('99000005', 'HASTE DE ATERRAMENTO 2,4M',              'PC', 38.00),
  ('99000006', 'MEDIDOR MONOFASICO ELETRONICO',          'PC', 92.00),
  ('99000007', 'CAIXA DE MEDICAO POLICARBONATO',         'PC', 61.50),
  ('99000008', 'DISJUNTOR MONOPOLAR 40A',                'PC', 18.70),
  ('99000009', 'ARMACAO SECUNDARIA 1 ESTRIBO',           'PC', 22.30),
  ('99000010', 'ISOLADOR ROLDANA PORCELANA',             'PC',  7.10),
  ('99000011', 'PARAFUSO CABECA QUADRADA 16X250MM',      'PC',  5.80),
  ('99000012', 'CABO DE COBRE NU 16MM',                  'M',  14.20);

-- ---------------------------------------------------------------------
-- Saldo inicial (dia D): 211 cheio; algumas bases com estoque, outras sem inventário
-- ---------------------------------------------------------------------
select demo.como('admin');
select rpc_registrar_ajuste(demo.a('211'), 'implantacao', 'Inventário do dia D', demo.itens('[
  ["99000001",180],["99000002",2500],["99000003",900],["99000004",3200],["99000005",60],["99000006",240],
  ["99000007",150],["99000008",300],["99000009",120],["99000010",400],["99000011",350],["99000012",800]]', 'qtd_contada'));
select rpc_registrar_ajuste(demo.a('RSP'), 'implantacao', 'Inventário do dia D', demo.itens('[["99000001",12],["99000002",150],["99000003",60],["99000004",180]]', 'qtd_contada'));
select rpc_registrar_ajuste(demo.a('AIM'), 'implantacao', 'Inventário do dia D', demo.itens('[["99000001",6],["99000003",25],["99000005",3]]', 'qtd_contada'));
select rpc_registrar_ajuste(demo.a('MNT'), 'implantacao', 'Inventário do dia D', demo.itens('[["99000004",120],["99000006",8],["99000008",15]]', 'qtd_contada'));
select rpc_registrar_ajuste(demo.a('ITN'), 'implantacao', 'Inventário do dia D', demo.itens('[["99000009",4],["99000010",30],["99000011",20]]', 'qtd_contada'));
select rpc_registrar_ajuste(demo.a('SMS'), 'implantacao', 'Inventário do dia D', demo.itens('[["99000001",4],["99000002",80]]', 'qtd_contada'));

-- ---------------------------------------------------------------------
-- Equipes, integrantes e base de origem
-- ---------------------------------------------------------------------
select rpc_salvar_equipe(990101, 'MOTO 01', 'João Batista/Marcos Pereira', 'RTA2B09', demo.g('Kesia'));
select rpc_salvar_equipe(990102, 'MULT RSP 01', 'Rafael Souza/Diego Lima', 'PUV7C33', demo.g('Vinícius'));
select rpc_salvar_equipe(990103, 'MULT AIM 01', 'Thiago Rocha', 'QWE1A23', demo.g('Vinícius'));
select rpc_salvar_equipe(990104, 'MULT MNT 01', 'Lucas Alves/Bruno Costa', 'SCD3A17', demo.g('Victor'));
select rpc_salvar_equipe(990105, 'MULT ITN 01', 'André Melo', 'HJK4B56', demo.g('Pedro'));
select rpc_vincular_membro(demo.eq(v.z), demo.u(v.k))
  from (values (990101, 'joao'), (990101, 'marcos'), (990102, 'rafael'), (990102, 'diego'),
               (990103, 'thiago'), (990104, 'lucas'), (990104, 'bruno'), (990105, 'andre')) as v (z, k);
select rpc_definir_origem_equipe(demo.eq(v.z), demo.a(v.c))
  from (values (990101, '211'), (990102, 'RSP'), (990103, 'AIM'), (990104, 'MNT'), (990105, 'ITN')) as v (z, c);
reset role;

-- ---------------------------------------------------------------------
-- Solicitações das bases ao 211, em situações diferentes
-- ---------------------------------------------------------------------
-- RSP: na fila, esperando análise.
select demo.como('vinicius');
select rpc_criar_solicitacao(demo.a('RSP'), demo.itens('[["99000001",20],["99000003",50],["99000002",100]]', 'qtd'), 'Reposição semanal');
-- AIM: vai ser aprovada e ficar separada.
select rpc_criar_solicitacao(demo.a('AIM'), demo.itens('[["99000004",200],["99000005",5]]', 'qtd'), 'Obra da rede da rua Sete');
reset role;
select demo.como('victor');
select rpc_criar_solicitacao(demo.a('MNT'), demo.itens('[["99000006",30],["99000007",30],["99000008",20]]', 'qtd'), 'Troca de medidores do bairro Centro');
reset role;
select demo.como('pedro');
select rpc_criar_solicitacao(demo.a('ITN'), demo.itens('[["99000009",10],["99000010",40]]', 'qtd'));
reset role;
select demo.como('elton');
-- Pede mais medidor do que o 211 tem livre: aparece como atendimento parcial.
select rpc_criar_solicitacao(demo.a('SMS'), demo.itens('[["99000006",250],["99000002",300]]', 'qtd'), 'Campanha de regularização');
reset role;

-- Gestora aprova a de AIM só separando (despacha depois).
select demo.como('carlos');
select rpc_aprovar_pedido(p.id, demo.itens('[["99000004",200],["99000005",5]]', 'qtd_aprovada'))
  from pedidos p where p.solicitante_id = demo.a('AIM');
reset role;

-- Operador do 211 aprova e despacha a de MNT (caminhão a caminho).
select demo.como('gestao');
select rpc_aprovar_pedido(p.id, demo.itens('[["99000006",30],["99000007",30],["99000008",20]]', 'qtd_aprovada'))
  from pedidos p where p.solicitante_id = demo.a('MNT');
select rpc_enviar_remessa_pedido(p.id, demo.itens('[["99000006",30],["99000007",30],["99000008",20]]', 'qtd_enviada'), p_veiculo => 'QXP4E21')
  from pedidos p where p.solicitante_id = demo.a('MNT');
-- Despacho sem solicitação para SMS.
select rpc_criar_despacho(demo.a('SMS'), demo.itens('[["99000001",10],["99000003",30]]', 'qtd'), 'ABC1D23', 'Reposição de rotina');
reset role;

-- Gestora aprova a de ITN com corte e despacha; Pedro recebe com falta de 2 isoladores.
select demo.como('carlos');
select rpc_aprovar_pedido(p.id, jsonb_build_array(
         jsonb_build_object('material_id', demo.m('99000009'), 'qtd_aprovada', 8, 'motivo_corte', 'Acima do consumo de 90 dias'),
         jsonb_build_object('material_id', demo.m('99000010'), 'qtd_aprovada', 40)))
  from pedidos p where p.solicitante_id = demo.a('ITN');
select rpc_enviar_remessa_pedido(p.id, demo.itens('[["99000009",8],["99000010",40]]', 'qtd_enviada'), p_veiculo => 'HJK4B56')
  from pedidos p where p.solicitante_id = demo.a('ITN');
reset role;

-- Foto da guia do recebimento (arquivo de exemplo no bucket recebimentos).
insert into storage.objects (bucket_id, name)
select 'recebimentos', r.id || '/guia-recebida.jpg' from remessas r where r.destino_id = demo.a('ITN');

select demo.como('pedro');
select rpc_registrar_recebimento(r.id, fn_hoje(), 'Pedro', r.id || '/guia-recebida.jpg', jsonb_build_array(
         jsonb_build_object('material_id', demo.m('99000009'), 'qtd_recebida', 8),
         jsonb_build_object('material_id', demo.m('99000010'), 'qtd_recebida', 38, 'motivo_divergencia', 'falta')))
  from remessas r where r.destino_id = demo.a('ITN');
select rpc_justificar_divergencia(ri.id, 'Caixa chegou com 2 isoladores quebrados; fotos com o motorista.')
  from remessa_itens ri join remessas r on r.id = ri.remessa_id
 where r.destino_id = demo.a('ITN') and ri.material_id = demo.m('99000010');
reset role;

-- ---------------------------------------------------------------------
-- Retiradas das equipes
-- ---------------------------------------------------------------------
select demo.como('gestao');
select rpc_registrar_retirada(demo.a('211'), demo.eq(990101), '52210', demo.itens('[["99000001",2],["99000002",20],["99000006",4]]', 'quantidade'), 'Ligações novas no bairro Vila Isa');
select rpc_registrar_retirada(demo.a('211'), demo.eq(990101), '52211', demo.itens('[["99000003",12]]', 'quantidade'));
reset role;
select demo.como('vinicius');
select rpc_registrar_retirada(demo.a('RSP'), demo.eq(990102), '49301', demo.itens('[["99000003",10],["99000002",15],["99000004",60]]', 'quantidade'), 'OS 448812');
reset role;
select demo.como('victor');
select rpc_registrar_retirada(demo.a('MNT'), demo.eq(990104), '53004', demo.itens('[["99000004",30],["99000008",4]]', 'quantidade'));
reset role;

-- Termo assinado anexado em uma das retiradas do 211; as outras ficam pendentes.
insert into storage.objects (bucket_id, name)
select 'guias', 'saida/' || s.id || '/de000000-0000-4000-a000-00000000aa01.pdf'
  from saidas s where s.retirado_por_matricula = '52211';
select demo.como('gestao');
select rpc_registrar_guia('saida', s.id, 'saida/' || s.id || '/de000000-0000-4000-a000-00000000aa01.pdf')
  from saidas s where s.retirado_por_matricula = '52211';
reset role;

-- ---------------------------------------------------------------------
-- Contagem de inventário aberta em AIM, com parte lançada pela base
-- ---------------------------------------------------------------------
select demo.como('carlos');
select rpc_abrir_contagem(demo.a('AIM'), 'Contagem mensal de outubro');
reset role;
select demo.como('vinicius');
select rpc_salvar_contagem(c.id, demo.itens('[["99000001",5],["99000003",25]]', 'qtd_contada'))
  from contagens c where c.almox_id = demo.a('AIM');
reset role;

-- ---------------------------------------------------------------------
-- Mínimos: estoque mínimo dos locais (cores do mapa) e kit do carro
-- 211: haste abaixo do mínimo, armação perto; AIM: fita abaixo; MNT: disjuntor perto.
-- ---------------------------------------------------------------------
select demo.como('carlos');
select rpc_definir_minimos_local(demo.a('211'), demo.itens('[["99000001",50],["99000005",80],["99000009",100]]', 'qtd'));
select rpc_definir_minimos_local(demo.a('RSP'), demo.itens('[["99000001",8],["99000002",100],["99000003",40]]', 'qtd'));
select rpc_definir_minimos_local(demo.a('AIM'), demo.itens('[["99000001",10],["99000003",20],["99000005",2]]', 'qtd'));
select rpc_definir_minimos_local(demo.a('MNT'), demo.itens('[["99000004",100],["99000008",14]]', 'qtd'));
select rpc_definir_kit_minimo('moto', demo.itens('[["99000001",2],["99000002",20],["99000003",10]]', 'qtd'));
select rpc_definir_kit_minimo('multifuncional', demo.itens('[["99000001",3],["99000003",15],["99000004",50],["99000008",4]]', 'qtd'));
reset role;

-- Retirada no balcão do 211: Vinícius leva para Aimorés (guia ainda por anexar).
select demo.como('gestao');
select rpc_retirada_balcao(demo.a('AIM'), demo.u('vinicius'), demo.itens('[["99000001",10]]', 'qtd'), 'Levou na caminhonete do supervisor');
reset role;

-- ---------------------------------------------------------------------
-- Reservas CEMIG (como viriam da planilha do SAP)
-- ---------------------------------------------------------------------
select demo.como('carlos');
select rpc_importar_reservas('[
  {"linha":2,"reserva":"4500123","codigo_sap":"99000006","qtd_autorizada":300,"qtd_retirada":120,"data":"2026-08-20","centro":"GV01"},
  {"linha":3,"reserva":"4500123","codigo_sap":"99000007","qtd_autorizada":300,"qtd_retirada":150,"data":"2026-08-20","centro":"GV01"},
  {"linha":4,"reserva":"4500123","codigo_sap":"99000004","qtd_autorizada":5000,"qtd_retirada":5000,"data":"2026-08-20","centro":"GV01"},
  {"linha":5,"reserva":"4500188","codigo_sap":"99000010","qtd_autorizada":600,"qtd_retirada":0,"data":"2026-10-08","centro":"GV01"},
  {"linha":6,"reserva":"4500188","codigo_sap":"99000005","qtd_autorizada":40,"qtd_retirada":10,"data":"2026-10-08","centro":"GV01"},
  {"linha":7,"reserva":"4500188","codigo_sap":"99000013","descricao":"Conector cunha CDC","unidade":"PC","qtd_autorizada":200,"qtd_retirada":0,"data":"2026-10-08","centro":"GV01"}
]'::jsonb);
reset role;

-- ---------------------------------------------------------------------
-- Datas espalhadas pelos últimos dias, para a fila e o histórico parecerem reais
-- ---------------------------------------------------------------------
update pedidos set solicitado_em = now() - interval '3 days 4 hours', criado_em = now() - interval '3 days 4 hours' where solicitante_id = demo.a('ITN');
update pedidos set solicitado_em = now() - interval '2 days 6 hours', criado_em = now() - interval '2 days 6 hours' where solicitante_id = demo.a('AIM');
update pedidos set solicitado_em = now() - interval '1 day 3 hours', criado_em = now() - interval '1 day 3 hours' where solicitante_id = demo.a('MNT');
update pedidos set solicitado_em = now() - interval '5 hours', criado_em = now() - interval '5 hours' where solicitante_id = demo.a('SMS');
update remessas set data_envio = fn_hoje() - 3, enviado_em = now() - interval '3 days', data_recebimento = fn_hoje() - 2, recebido_registrado_em = now() - interval '2 days'
 where destino_id = demo.a('ITN');
update remessas set enviado_em = now() - interval '20 hours', data_envio = fn_hoje() - 1 where destino_id = demo.a('MNT');
update pedidos set aprovado_em = criado_em + interval '1 hour' where aprovado_em is not null and criado_em + interval '1 hour' < aprovado_em;

-- O log acompanha as datas: grava o que falta e põe cada evento na data do documento.
set constraints all immediate;
set constraints all deferred;
alter table public.eventos disable trigger eventos_imutavel;
update eventos e set ocorrido_em = p.criado_em from pedidos p where e.entidade_id = p.id and e.acao = 'solicitacao.criada';
update eventos e set ocorrido_em = p.aprovado_em from pedidos p where e.entidade_id = p.id and e.acao = 'solicitacao.aprovada';
update eventos e set ocorrido_em = r.enviado_em from remessas r where e.entidade_id = r.id and e.acao = 'despacho.criado';
update eventos e set ocorrido_em = r.recebido_registrado_em from remessas r where e.entidade_id = r.id and e.acao = 'despacho.recebido';
update eventos e set ocorrido_em = r.recebido_registrado_em + interval '10 minutes'
  from remessas r where e.entidade_id = r.id and e.acao in ('divergencia.justificada', 'divergencia.tratada');
alter table public.eventos enable trigger eventos_imutavel;

drop schema demo cascade;

commit;

-- Conferência
select 'solicitações na fila' as o_que, count(*)::text as quanto from pedidos where status in ('solicitado', 'aprovado')
union all select 'despachos em trânsito', count(*)::text from remessas where status = 'em_transito'
union all select 'divergências abertas', count(*)::text from v_divergencias_abertas
union all select 'retiradas', count(*)::text from saidas where equipe_id is not null
union all select 'contagens abertas', count(*)::text from contagens where status = 'aberta'
union all select 'reservas', count(*)::text from reservas;
