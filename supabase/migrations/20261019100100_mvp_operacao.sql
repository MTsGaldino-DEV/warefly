-- =====================================================================
-- Warefly · Operação do Início (passo 2 do MVP, 19/10/2026)
--
-- 1. Numeração SOL-, DSP-, ENT- e INV- por ano (SOL-2026-00001).
-- 2. Colunas: veículo do despacho, matrícula de quem retirou, origem da equipe.
-- 3. Separado e disponível do 211: aprovado e ainda não despachado fica
--    separado para a base; disponível = físico − separado.
-- 4. Solicitação ao 211 pela base; aprovação limitada ao disponível e
--    feita por quem não criou; despacho da solicitação com veículo.
-- 5. Despacho do 211 para base sem solicitação.
-- 6. Retirada da equipe pela matrícula de um integrante.
-- 7. Contagem de inventário: a gestão abre, a base conta, a gestão aprova.
-- 8. Reservas CEMIG importadas da planilha do SAP.
-- 9. Base de origem da equipe.
-- Toda mudança de estado por RPC security definer com checagem de permissão.
-- =====================================================================

-- ---------------------------------------------------------------------
-- 1. Numeração por ano
-- O contador anda dentro da transação: se a gravação falhar, o número
-- não é consumido.
-- ---------------------------------------------------------------------
create table interno.numeracao (
  prefixo text not null,
  ano     integer not null,
  ultimo  integer not null,
  primary key (prefixo, ano)
);

create or replace function interno.fn_proximo_codigo(p_prefixo text, p_quando timestamptz default now())
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_ano integer := extract(year from (p_quando at time zone 'America/Sao_Paulo'))::integer;
  v_n   integer;
begin
  insert into interno.numeracao (prefixo, ano, ultimo) values (p_prefixo, v_ano, 1)
  on conflict (prefixo, ano) do update set ultimo = interno.numeracao.ultimo + 1
  returning ultimo into v_n;
  return p_prefixo || '-' || v_ano || '-' || lpad(v_n::text, 5, '0');
end;
$$;

alter table public.pedidos add column codigo text;
alter table public.remessas add column codigo text;
alter table public.saidas add column codigo text;

comment on column public.pedidos.codigo is 'Solicitação: SOL-AAAA-NNNNN.';
comment on column public.remessas.codigo is 'Despacho: DSP-AAAA-NNNNN. Entrada do almoxarifado externo: ENT-AAAA-NNNNN.';
comment on column public.saidas.codigo is 'Retirada de equipe: DSP-AAAA-NNNNN, na mesma numeração dos despachos. Outras saídas ficam sem código (SAI-).';

-- Documentos que já existem ganham o número na ordem em que foram criados.
do $$
declare
  r record;
begin
  for r in select id, criado_em from public.pedidos order by criado_em, numero loop
    update public.pedidos set codigo = interno.fn_proximo_codigo('SOL', r.criado_em) where id = r.id;
  end loop;
  for r in select id, enviado_em, tipo from public.remessas order by enviado_em, numero loop
    update public.remessas
       set codigo = interno.fn_proximo_codigo(case when r.tipo = 'externa' then 'ENT' else 'DSP' end, r.enviado_em)
     where id = r.id;
  end loop;
  for r in select id, registrado_em from public.saidas where equipe_id is not null order by registrado_em, numero loop
    update public.saidas set codigo = interno.fn_proximo_codigo('DSP', r.registrado_em) where id = r.id;
  end loop;
end;
$$;

alter table public.pedidos add constraint pedidos_codigo_uk unique (codigo);
alter table public.remessas add constraint remessas_codigo_uk unique (codigo);
alter table public.saidas add constraint saidas_codigo_uk unique (codigo);

create or replace function interno.tg_codigo_documento()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.codigo is not null then
    return new;
  end if;
  -- Cada ramo só lê colunas da própria tabela.
  if tg_table_name = 'pedidos' then
    new.codigo := interno.fn_proximo_codigo('SOL');
  elsif tg_table_name = 'remessas' then
    new.codigo := interno.fn_proximo_codigo(case when new.tipo = 'externa' then 'ENT' else 'DSP' end);
  elsif tg_table_name = 'contagens' then
    new.codigo := interno.fn_proximo_codigo('INV');
  elsif tg_table_name = 'saidas' then
    if new.equipe_id is not null then
      new.codigo := interno.fn_proximo_codigo('DSP');
    end if;
  end if;
  return new;
end;
$$;

create trigger pedidos_codigo before insert on public.pedidos
  for each row execute function interno.tg_codigo_documento();
create trigger remessas_codigo before insert on public.remessas
  for each row execute function interno.tg_codigo_documento();
create trigger saidas_codigo before insert on public.saidas
  for each row execute function interno.tg_codigo_documento();

-- Rótulo do documento nas mensagens: o código novo, ou o número antigo.
create or replace function interno.fn_rotulo_pedido(p public.pedidos)
returns text
language sql
immutable
set search_path = ''
as $$ select coalesce(p.codigo, interno.fn_doc('PED', p.numero)) $$;

-- ---------------------------------------------------------------------
-- 2. Colunas novas
-- ---------------------------------------------------------------------
alter table public.remessas add column veiculo text;
comment on column public.remessas.veiculo is 'Placa do veículo que levou o despacho.';

alter table public.saidas
  add column retirado_por_id uuid references public.perfis (id),
  add column retirado_por_matricula text;
comment on column public.saidas.retirado_por_id is 'Integrante da equipe que retirou (retirada pela RPC de retirada).';
comment on column public.saidas.retirado_por_matricula is 'Matrícula de quem retirou, como estava no dia.';

alter table public.equipes add column origem_id uuid references public.almoxarifados (id);
comment on column public.equipes.origem_id is 'Onde a equipe inicia a jornada: o 211 Geral ou uma base liberada para ela.';

-- ---------------------------------------------------------------------
-- 3. Separado e disponível
-- ---------------------------------------------------------------------
create or replace function interno.fn_separado(p_almox_id uuid, p_material_id uuid, p_exceto_pedido uuid default null)
returns numeric
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(sum(pi.qtd_aprovada), 0)
    from public.pedido_itens pi
    join public.pedidos p on p.id = pi.pedido_id
   where p.atendente_id = p_almox_id
     and p.status = 'aprovado'
     and pi.material_id = p_material_id
     and p.id is distinct from p_exceto_pedido
$$;

create or replace function interno.fn_disponivel(p_almox_id uuid, p_material_id uuid, p_exceto_pedido uuid default null)
returns numeric
language sql
volatile
security definer
set search_path = ''
as $$
  select interno.fn_saldo(p_almox_id, p_material_id) - interno.fn_separado(p_almox_id, p_material_id, p_exceto_pedido)
$$;

-- Quem opera o local ou o admin.
create or replace function interno.fn_exigir_operacao(p_almox_id uuid)
returns void
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not (public.fn_opera_local(p_almox_id) or public.fn_eh_admin()) then
    raise exception 'Você não opera %. Peça a atribuição ao administrador.', interno.fn_almox_nome(p_almox_id)
      using errcode = '42501';
  end if;
end;
$$;

-- Saída do regional respeita o que está separado para as bases.
create or replace function interno.fn_checar_disponivel(p_almox_id uuid, p_material_id uuid, p_qtd numeric, p_exceto_pedido uuid default null)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_disp numeric;
begin
  if not exists (select 1 from public.almoxarifados where id = p_almox_id and tipo = 'regional') then
    return;
  end if;
  perform interno.fn_travar_saldo(p_almox_id, p_material_id);
  v_disp := interno.fn_disponivel(p_almox_id, p_material_id, p_exceto_pedido);
  if p_qtd > v_disp then
    raise exception 'Disponível de % no %: % (físico menos o separado para as bases). Use no máximo isso.',
      interno.fn_material_rotulo(p_material_id), interno.fn_almox_nome(p_almox_id), trim_scale(greatest(v_disp, 0))
      using errcode = 'P0001', hint = 'disponivel_insuficiente';
  end if;
end;
$$;

drop function public.fn_disponivel_211();

create function public.fn_disponivel_211()
returns table (
  almox_id     uuid,
  material_id  uuid,
  codigo_sap   text,
  descricao    text,
  unidade      text,
  fisico       numeric,
  separado     numeric,
  disponivel   numeric
)
language plpgsql
stable
security definer
set search_path = ''
as $$
#variable_conflict use_column
begin
  perform interno.fn_usuario();
  if not (public.fn_eh_admin() or public.fn_eh_gestora() or public.fn_eh_operador_regional()
          or public.fn_eh_supervisor_de_grupo()
          or exists (select 1
                       from public.atribuicoes a
                       join public.perfis p on p.id = a.usuario_id
                      where a.usuario_id = (select auth.uid()) and p.ativo
                        and a.funcao::text = 'supervisor')) then
    raise exception 'O estoque do 211 Geral aparece só para supervisor, operador e gestão do almoxarifado.'
      using errcode = '42501';
  end if;

  return query
  with fis as (
    select mv.almox_id as a_id, mv.material_id as m_id, sum(mv.quantidade) as q
      from public.movimentacoes mv
      join public.almoxarifados a on a.id = mv.almox_id
     where a.tipo = 'regional'
     group by mv.almox_id, mv.material_id
  ), sep as (
    select p.atendente_id as a_id, pi.material_id as m_id, sum(pi.qtd_aprovada) as q
      from public.pedido_itens pi
      join public.pedidos p on p.id = pi.pedido_id
     where p.status = 'aprovado'
     group by p.atendente_id, pi.material_id
  )
  select f.a_id, f.m_id, m.codigo_sap, m.descricao, m.unidade,
         f.q::numeric(12,3), coalesce(s.q, 0)::numeric(12,3), (f.q - coalesce(s.q, 0))::numeric(12,3)
    from fis f
    join public.materiais m on m.id = f.m_id
    left join sep s on s.a_id = f.a_id and s.m_id = f.m_id
   where f.q > 0
   order by m.descricao;
end;
$$;

comment on function public.fn_disponivel_211() is
  'Físico, separado (aprovado e ainda não despachado) e disponível do 211 por material.';

-- Para quem aprova: o que está separado, para qual base e em qual solicitação.
create or replace function public.fn_separado_211()
returns table (
  material_id    uuid,
  codigo_sap     text,
  pedido_id      uuid,
  pedido_codigo  text,
  base_codigo    text,
  base_nome      text,
  qtd            numeric
)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  perform interno.fn_usuario();
  if not (public.fn_eh_admin() or public.fn_eh_gestora() or public.fn_eh_operador_regional()) then
    raise exception 'O separado do 211 aparece para o operador do 211 e a gestão do almoxarifado.' using errcode = '42501';
  end if;
  return query
  select pi.material_id, m.codigo_sap, p.id, p.codigo, b.codigo, b.nome, pi.qtd_aprovada
    from public.pedido_itens pi
    join public.pedidos p on p.id = pi.pedido_id
    join public.almoxarifados b on b.id = p.solicitante_id
    join public.almoxarifados r on r.id = p.atendente_id
    join public.materiais m on m.id = pi.material_id
   where p.status = 'aprovado' and r.tipo = 'regional' and pi.qtd_aprovada > 0
   order by m.codigo_sap, p.codigo;
end;
$$;

-- ---------------------------------------------------------------------
-- 4. Solicitação ao 211
-- ---------------------------------------------------------------------
create or replace function public.rpc_criar_solicitacao(
  p_base_id    uuid,
  p_itens      jsonb,
  p_observacao text default null,
  p_id         uuid default null
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_usuario uuid;
  v_base    public.almoxarifados;
  v_id      uuid;
  v_item    record;
begin
  v_usuario := interno.fn_usuario();

  if p_id is not null and interno.fn_id_repetido(
       exists (select 1 from public.pedidos where id = p_id),
       exists (select 1 from public.pedidos where id = p_id and criado_por = v_usuario and solicitante_id = p_base_id)) then
    return p_id;
  end if;

  select * into v_base from public.almoxarifados where id = p_base_id;
  if not found or v_base.tipo <> 'base' then
    raise exception 'Escolha a base que está pedindo.';
  end if;
  if not v_base.ativo then
    raise exception '% está inativa.', v_base.nome;
  end if;
  if not (public.fn_eh_responsavel(p_base_id) or public.fn_eh_admin()) then
    raise exception 'Só o supervisor ou o operador de base de % fazem a solicitação ao 211.', v_base.nome
      using errcode = '42501';
  end if;

  perform interno.fn_checar_itens(p_itens);

  insert into public.pedidos (id, solicitante_id, status, observacao, criado_por, solicitado_em)
  values (coalesce(p_id, gen_random_uuid()), p_base_id, 'solicitado', interno.fn_texto(p_observacao), v_usuario, now())
  returning id into v_id;

  for v_item in
    select x.material_id, x.qtd
      from jsonb_to_recordset(p_itens) as x (material_id uuid, qtd numeric)
     order by x.material_id
  loop
    if v_item.qtd is null or v_item.qtd <= 0 then
      raise exception 'Informe uma quantidade maior que zero para %.', interno.fn_material_rotulo(v_item.material_id);
    end if;
    if not exists (select 1 from public.materiais where id = v_item.material_id and ativo) then
      raise exception 'O material % está inativo e não pode ser pedido.', interno.fn_material_rotulo(v_item.material_id);
    end if;
    insert into public.pedido_itens (pedido_id, material_id, qtd_solicitada)
    values (v_id, v_item.material_id, v_item.qtd);
  end loop;

  return v_id;
end;
$$;

-- Aprovação: total ou parcial, limitada ao disponível do 211, por quem não
-- criou a solicitação. Aprovado fica separado para a base até o despacho.
create or replace function public.rpc_aprovar_pedido(p_pedido_id uuid, p_itens jsonb)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_usuario uuid;
  v_pedido  public.pedidos;
  v_item    record;
begin
  v_usuario := interno.fn_usuario();

  select * into v_pedido from public.pedidos where id = p_pedido_id for update;
  if not found then
    raise exception 'Solicitação não encontrada.';
  end if;

  if v_pedido.externo then
    raise exception 'Pedido externo não passa por aprovação no sistema.';
  end if;

  perform interno.fn_exigir_operacao(v_pedido.atendente_id);
  if v_pedido.status <> 'solicitado' then
    raise exception 'A solicitação % não está aguardando aprovação (status: %).', interno.fn_rotulo_pedido(v_pedido), v_pedido.status;
  end if;
  if v_pedido.criado_por = v_usuario and not public.fn_eh_admin() then
    raise exception 'Quem fez a solicitação % não aprova. A aprovação é do operador do 211 ou da gestão do almoxarifado.',
      interno.fn_rotulo_pedido(v_pedido)
      using errcode = '42501';
  end if;

  perform interno.fn_checar_itens(p_itens);

  if exists (
    select 1 from jsonb_to_recordset(p_itens) as x (material_id uuid)
     where not exists (select 1 from public.pedido_itens pi
                        where pi.pedido_id = p_pedido_id and pi.material_id = x.material_id)
  ) then
    raise exception 'A aprovação tem item que não está na solicitação %.', interno.fn_rotulo_pedido(v_pedido);
  end if;

  for v_item in
    select pi.id, pi.material_id, pi.qtd_solicitada, x.qtd_aprovada, x.motivo_corte
      from public.pedido_itens pi
      left join jsonb_to_recordset(p_itens) as x (material_id uuid, qtd_aprovada numeric, motivo_corte text)
        on x.material_id = pi.material_id
     where pi.pedido_id = p_pedido_id
     order by pi.material_id
  loop
    if v_item.qtd_aprovada is null then
      raise exception 'Informe a quantidade aprovada de %.', interno.fn_material_rotulo(v_item.material_id);
    end if;
    if v_item.qtd_aprovada < 0 then
      raise exception 'Quantidade aprovada negativa em %.', interno.fn_material_rotulo(v_item.material_id);
    end if;
    if v_item.qtd_aprovada < v_item.qtd_solicitada and interno.fn_texto(v_item.motivo_corte) is null then
      raise exception 'Informe o motivo do corte de %.', interno.fn_material_rotulo(v_item.material_id);
    end if;
    if v_item.qtd_aprovada > 0 then
      perform interno.fn_checar_disponivel(v_pedido.atendente_id, v_item.material_id, v_item.qtd_aprovada, p_pedido_id);
    end if;

    update public.pedido_itens
       set qtd_aprovada = v_item.qtd_aprovada,
           motivo_corte = case when v_item.qtd_aprovada < v_item.qtd_solicitada
                               then interno.fn_texto(v_item.motivo_corte) end
     where id = v_item.id;
  end loop;

  if not exists (select 1 from public.pedido_itens where pedido_id = p_pedido_id and qtd_aprovada > 0) then
    raise exception 'Todos os itens foram cortados. Cancele a solicitação informando o motivo.';
  end if;

  update public.pedidos
     set status = 'aprovado', aprovado_por = v_usuario, aprovado_em = now()
   where id = p_pedido_id;
end;
$$;

-- Despacho da solicitação aprovada: sai o separado, com o veículo.
drop function public.rpc_enviar_remessa_pedido(uuid, jsonb, date, text, text);

create function public.rpc_enviar_remessa_pedido(
  p_pedido_id     uuid,
  p_itens         jsonb,
  p_data_envio    date default null,
  p_documento_ref text default null,
  p_observacao    text default null,
  p_veiculo       text default null
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_usuario    uuid;
  v_pedido     public.pedidos;
  v_data       date := coalesce(p_data_envio, public.fn_hoje());
  v_remessa_id uuid;
  v_item       record;
begin
  v_usuario := interno.fn_usuario();

  select * into v_pedido from public.pedidos where id = p_pedido_id for update;
  if not found then
    raise exception 'Solicitação não encontrada.';
  end if;

  if v_pedido.externo then
    raise exception 'Pedido externo é recebido pela entrada do almoxarifado externo, não enviado.';
  end if;

  perform interno.fn_exigir_operacao(v_pedido.atendente_id);
  if v_pedido.status <> 'aprovado' then
    raise exception 'A solicitação % não está aprovada (status: %).', interno.fn_rotulo_pedido(v_pedido), v_pedido.status;
  end if;

  perform interno.fn_checar_data(v_data, 'data de envio');
  perform interno.fn_checar_itens(p_itens);

  if exists (
    select 1 from jsonb_to_recordset(p_itens) as x (material_id uuid)
     where not exists (select 1 from public.pedido_itens pi
                        where pi.pedido_id = p_pedido_id and pi.material_id = x.material_id)
  ) then
    raise exception 'Só itens da solicitação % podem sair neste despacho.', interno.fn_rotulo_pedido(v_pedido);
  end if;

  insert into public.remessas (tipo, origem_id, destino_id, pedido_id, documento_ref,
                               enviado_por, data_envio, observacao, veiculo)
  values ('atendimento', v_pedido.atendente_id, v_pedido.solicitante_id, p_pedido_id,
          interno.fn_texto(p_documento_ref), v_usuario, v_data, interno.fn_texto(p_observacao),
          upper(interno.fn_texto(p_veiculo)))
  returning id into v_remessa_id;

  for v_item in
    select x.material_id, x.qtd_enviada, pi.qtd_aprovada
      from jsonb_to_recordset(p_itens) as x (material_id uuid, qtd_enviada numeric)
      join public.pedido_itens pi on pi.pedido_id = p_pedido_id and pi.material_id = x.material_id
     order by x.material_id
  loop
    if v_item.qtd_enviada is null or v_item.qtd_enviada < 0 then
      raise exception 'Informe a quantidade enviada de %.', interno.fn_material_rotulo(v_item.material_id);
    end if;
    if v_item.qtd_enviada > coalesce(v_item.qtd_aprovada, 0) then
      raise exception 'Quantidade enviada de % (%) maior que a aprovada (%).',
        interno.fn_material_rotulo(v_item.material_id), trim_scale(v_item.qtd_enviada), trim_scale(coalesce(v_item.qtd_aprovada, 0));
    end if;
    continue when v_item.qtd_enviada = 0;

    perform interno.fn_checar_disponivel(v_pedido.atendente_id, v_item.material_id, v_item.qtd_enviada, p_pedido_id);

    insert into public.remessa_itens (remessa_id, material_id, qtd_enviada)
    values (v_remessa_id, v_item.material_id, v_item.qtd_enviada);

    perform interno.fn_lancar(v_pedido.atendente_id, v_item.material_id, -v_item.qtd_enviada,
                              'envio_remessa', v_data, p_remessa_id => v_remessa_id);
  end loop;

  if not exists (select 1 from public.remessa_itens where remessa_id = v_remessa_id) then
    raise exception 'Nenhuma quantidade informada para o despacho. Informe o que foi separado ou cancele a solicitação.';
  end if;

  update public.pedidos set status = 'em_transito' where id = p_pedido_id;

  return v_remessa_id;
end;
$$;

-- ---------------------------------------------------------------------
-- 5. Despacho do 211 para uma base, sem solicitação
-- ---------------------------------------------------------------------
create or replace function public.rpc_criar_despacho(
  p_destino_id uuid,
  p_itens      jsonb,
  p_veiculo    text default null,
  p_observacao text default null,
  p_id         uuid default null
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_usuario uuid;
  v_destino public.almoxarifados;
  v_id      uuid;
  v_item    record;
  v_data    date := public.fn_hoje();
begin
  v_usuario := interno.fn_usuario();

  if p_id is not null and interno.fn_id_repetido(
       exists (select 1 from public.remessas where id = p_id),
       exists (select 1 from public.remessas where id = p_id and enviado_por = v_usuario and destino_id = p_destino_id and tipo = 'despacho')) then
    return p_id;
  end if;

  select * into v_destino from public.almoxarifados where id = p_destino_id;
  if not found or v_destino.tipo <> 'base' then
    raise exception 'Escolha a base de destino.';
  end if;
  if not v_destino.ativo then
    raise exception '% está inativa.', v_destino.nome;
  end if;

  perform interno.fn_exigir_operacao(v_destino.pai_id);
  perform interno.fn_checar_itens(p_itens);

  insert into public.remessas (id, tipo, origem_id, destino_id, enviado_por, data_envio, observacao, veiculo)
  values (coalesce(p_id, gen_random_uuid()), 'despacho', v_destino.pai_id, p_destino_id, v_usuario, v_data,
          interno.fn_texto(p_observacao), upper(interno.fn_texto(p_veiculo)))
  returning id into v_id;

  for v_item in
    select x.material_id, x.qtd
      from jsonb_to_recordset(p_itens) as x (material_id uuid, qtd numeric)
     order by x.material_id
  loop
    if v_item.qtd is null or v_item.qtd <= 0 then
      raise exception 'Informe uma quantidade maior que zero para %.', interno.fn_material_rotulo(v_item.material_id);
    end if;
    perform interno.fn_checar_disponivel(v_destino.pai_id, v_item.material_id, v_item.qtd);

    insert into public.remessa_itens (remessa_id, material_id, qtd_enviada)
    values (v_id, v_item.material_id, v_item.qtd);

    perform interno.fn_lancar(v_destino.pai_id, v_item.material_id, -v_item.qtd, 'envio_remessa', v_data, p_remessa_id => v_id);
  end loop;

  return v_id;
end;
$$;

-- ---------------------------------------------------------------------
-- 6. Retirada da equipe
-- Quem retira é integrante da equipe e é identificado pela matrícula.
-- No 211 Geral toda equipe retira; numa base, só a liberada.
-- ---------------------------------------------------------------------
create or replace function public.rpc_registrar_retirada(
  p_almox_id   uuid,
  p_equipe_id  uuid,
  p_matricula  text,
  p_itens      jsonb,
  p_observacao text default null,
  p_id         uuid default null
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_usuario uuid;
  v_almox   public.almoxarifados;
  v_equipe  public.equipes;
  v_pessoa  public.perfis;
  v_mat     text := interno.fn_normalizar_matricula(p_matricula);
  v_data    date := public.fn_hoje();
  v_id      uuid;
  v_item    record;
begin
  v_usuario := interno.fn_usuario();

  if p_id is not null and interno.fn_id_repetido(
       exists (select 1 from public.saidas where id = p_id),
       exists (select 1 from public.saidas where id = p_id and registrado_por = v_usuario and almox_id = p_almox_id)) then
    return p_id;
  end if;

  select * into v_almox from public.almoxarifados where id = p_almox_id;
  if not found then
    raise exception 'Local da retirada não encontrado.';
  end if;
  if v_almox.tipo = 'externo' then
    raise exception 'O almoxarifado externo não registra retiradas no sistema.';
  end if;

  perform interno.fn_exigir_operacao(p_almox_id);

  select * into v_equipe from public.equipes where id = p_equipe_id;
  if not found then
    raise exception 'Equipe não encontrada.';
  end if;
  if not v_equipe.ativa then
    raise exception 'A equipe % está inativa. Peça à gestão do almoxarifado para reativar.', interno.fn_equipe_rotulo(v_equipe);
  end if;
  if v_almox.tipo = 'base'
     and not exists (select 1 from public.equipe_locais where equipe_id = v_equipe.id and almox_id = p_almox_id) then
    raise exception 'A equipe % não está liberada para retirar em %. Libere a base na equipe ou retire no 211 Geral.',
      interno.fn_equipe_rotulo(v_equipe), v_almox.nome;
  end if;

  if v_mat is null then
    raise exception 'Informe a matrícula de quem está retirando.';
  end if;
  select * into v_pessoa from public.perfis
   where (matricula = v_mat or matricula_cemig = v_mat) and ativo
   limit 1;
  if not found then
    raise exception 'Matrícula % não encontrada entre os colaboradores ativos.', v_mat;
  end if;
  if not exists (select 1 from public.equipe_membros
                  where equipe_id = v_equipe.id and colaborador_id = v_pessoa.id and fim is null) then
    raise exception '% (matrícula %) não é integrante da equipe %.', v_pessoa.nome, v_mat, interno.fn_equipe_rotulo(v_equipe);
  end if;

  perform interno.fn_checar_itens(p_itens);

  insert into public.saidas (id, almox_id, motivo, data_ocorrencia, observacao, equipe_id,
                             retirado_por_id, retirado_por_matricula, retirado_por_nome, registrado_por)
  values (coalesce(p_id, gen_random_uuid()), p_almox_id, 'aplicacao', v_data, interno.fn_texto(p_observacao), v_equipe.id,
          v_pessoa.id, coalesce(v_pessoa.matricula, v_pessoa.matricula_cemig), v_pessoa.nome, v_usuario)
  returning id into v_id;

  for v_item in
    select x.material_id, x.quantidade
      from jsonb_to_recordset(p_itens) as x (material_id uuid, quantidade numeric)
     order by x.material_id
  loop
    if v_item.quantidade is null or v_item.quantidade <= 0 then
      raise exception 'Informe uma quantidade maior que zero para %.', interno.fn_material_rotulo(v_item.material_id);
    end if;
    perform interno.fn_checar_disponivel(p_almox_id, v_item.material_id, v_item.quantidade);

    insert into public.saida_itens (saida_id, material_id, quantidade)
    values (v_id, v_item.material_id, v_item.quantidade);

    perform interno.fn_lancar(p_almox_id, v_item.material_id, -v_item.quantidade, 'saida', v_data, p_saida_id => v_id);
  end loop;

  return v_id;
end;
$$;

-- ---------------------------------------------------------------------
-- 7. Contagem de inventário
-- A gestão abre a contagem de um local; a base (supervisor ou operador de
-- base) lança o que contou e envia; a gestão aprova, e a aprovação vira um
-- ajuste (implantação no local sem operação, inventário depois).
-- ---------------------------------------------------------------------
create type public.status_contagem as enum ('aberta', 'enviada', 'aprovada', 'cancelada');

create table public.contagens (
  id                   uuid primary key default gen_random_uuid(),
  codigo               text unique,
  almox_id             uuid not null references public.almoxarifados (id),
  status               public.status_contagem not null default 'aberta',
  observacao           text,
  aberta_por           uuid not null references public.perfis (id),
  aberta_em            timestamptz not null default now(),
  enviada_por          uuid references public.perfis (id),
  enviada_em           timestamptz,
  motivo_devolucao     text,
  fechada_por          uuid references public.perfis (id),
  fechada_em           timestamptz,
  motivo_cancelamento  text,
  ajuste_id            uuid references public.ajustes (id),
  constraint contagens_aprovada_ck check ((status = 'aprovada') = (ajuste_id is not null)),
  constraint contagens_cancelada_ck check (status <> 'cancelada' or nullif(btrim(motivo_cancelamento), '') is not null)
);

create unique index contagens_uma_aberta_uk on public.contagens (almox_id) where status in ('aberta', 'enviada');

create trigger contagens_codigo before insert on public.contagens
  for each row execute function interno.tg_codigo_documento();

create table public.contagem_itens (
  contagem_id  uuid not null references public.contagens (id) on delete cascade,
  material_id  uuid not null references public.materiais (id),
  qtd_contada  numeric(12,3) not null check (qtd_contada >= 0),
  contado_por  uuid not null references public.perfis (id),
  contado_em   timestamptz not null default now(),
  primary key (contagem_id, material_id)
);

create trigger contagem_itens_fracao
  before insert or update of material_id, qtd_contada on public.contagem_itens
  for each row execute function interno.tg_validar_fracao('qtd_contada');

comment on table public.contagens is 'Contagem de inventário de um local: aberta e aprovada pela gestão, lançada pela base.';

alter table public.contagens enable row level security;
alter table public.contagem_itens enable row level security;
create policy contagens_select on public.contagens
  for select to authenticated using (public.fn_pode_ver(almox_id) or public.fn_gere_local(almox_id));
create policy contagem_itens_select on public.contagem_itens
  for select to authenticated using (exists (select 1 from public.contagens c where c.id = contagem_id));
revoke all on public.contagens, public.contagem_itens from anon, authenticated;
grant select on public.contagens, public.contagem_itens to authenticated;

create or replace function interno.fn_exigir_gestao_contagem(p_almox_id uuid)
returns void
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not (public.fn_eh_admin() or public.fn_gere_local(p_almox_id)) then
    raise exception 'A contagem de % é aberta e aprovada pela gestão do almoxarifado.', interno.fn_almox_nome(p_almox_id)
      using errcode = '42501';
  end if;
end;
$$;

create or replace function interno.fn_exigir_contador(p_almox_id uuid)
returns void
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not (public.fn_eh_admin() or public.fn_gere_local(p_almox_id) or public.fn_eh_responsavel(p_almox_id)) then
    raise exception 'Quem conta % é o supervisor ou o operador de base, ou a gestão do almoxarifado.', interno.fn_almox_nome(p_almox_id)
      using errcode = '42501';
  end if;
end;
$$;

create or replace function interno.fn_contagem_para_mudar(p_id uuid)
returns public.contagens
language plpgsql
security definer
set search_path = ''
as $$
declare
  v public.contagens;
begin
  select * into v from public.contagens where id = p_id for update;
  if not found then
    raise exception 'Contagem não encontrada.';
  end if;
  return v;
end;
$$;

create or replace function public.rpc_abrir_contagem(p_almox_id uuid, p_observacao text default null)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_usuario uuid;
  v_almox   public.almoxarifados;
  v_aberta  public.contagens;
  v_id      uuid;
begin
  v_usuario := interno.fn_usuario();
  select * into v_almox from public.almoxarifados where id = p_almox_id;
  if not found or v_almox.tipo = 'externo' then
    raise exception 'Escolha o local da contagem (o 211 ou uma base).';
  end if;
  perform interno.fn_exigir_gestao_contagem(p_almox_id);

  select * into v_aberta from public.contagens where almox_id = p_almox_id and status in ('aberta', 'enviada');
  if found then
    raise exception 'Já existe a contagem % em andamento em %. Aprove ou cancele antes de abrir outra.', v_aberta.codigo, v_almox.nome;
  end if;

  insert into public.contagens (almox_id, observacao, aberta_por)
  values (p_almox_id, interno.fn_texto(p_observacao), v_usuario)
  returning id into v_id;
  return v_id;
end;
$$;

-- Lança o que foi contado. Quantidade nula tira o material da contagem.
create or replace function public.rpc_salvar_contagem(p_contagem_id uuid, p_itens jsonb)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_usuario uuid;
  v         public.contagens;
  v_item    record;
begin
  v_usuario := interno.fn_usuario();
  v := interno.fn_contagem_para_mudar(p_contagem_id);
  perform interno.fn_exigir_contador(v.almox_id);
  if v.status <> 'aberta' then
    raise exception 'A contagem % não está aberta (status: %).', v.codigo, v.status;
  end if;
  perform interno.fn_checar_itens(p_itens);

  for v_item in
    select x.material_id, x.qtd_contada
      from jsonb_to_recordset(p_itens) as x (material_id uuid, qtd_contada numeric)
  loop
    if v_item.qtd_contada is null then
      delete from public.contagem_itens where contagem_id = v.id and material_id = v_item.material_id;
      continue;
    end if;
    if v_item.qtd_contada < 0 then
      raise exception 'Quantidade contada negativa em %.', interno.fn_material_rotulo(v_item.material_id);
    end if;
    insert into public.contagem_itens (contagem_id, material_id, qtd_contada, contado_por)
    values (v.id, v_item.material_id, v_item.qtd_contada, v_usuario)
    on conflict (contagem_id, material_id) do update
      set qtd_contada = excluded.qtd_contada, contado_por = excluded.contado_por, contado_em = now();
  end loop;
end;
$$;

create or replace function public.rpc_enviar_contagem(p_contagem_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_usuario uuid;
  v         public.contagens;
begin
  v_usuario := interno.fn_usuario();
  v := interno.fn_contagem_para_mudar(p_contagem_id);
  perform interno.fn_exigir_contador(v.almox_id);
  if v.status <> 'aberta' then
    raise exception 'A contagem % não está aberta (status: %).', v.codigo, v.status;
  end if;
  if not exists (select 1 from public.contagem_itens where contagem_id = v.id) then
    raise exception 'A contagem % não tem nenhum material contado.', v.codigo;
  end if;
  update public.contagens set status = 'enviada', enviada_por = v_usuario, enviada_em = now() where id = v.id;
end;
$$;

create or replace function public.rpc_devolver_contagem(p_contagem_id uuid, p_motivo text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v public.contagens;
begin
  perform interno.fn_usuario();
  v := interno.fn_contagem_para_mudar(p_contagem_id);
  perform interno.fn_exigir_gestao_contagem(v.almox_id);
  if v.status <> 'enviada' then
    raise exception 'Só a contagem enviada volta para recontagem (status: %).', v.status;
  end if;
  if interno.fn_texto(p_motivo) is null then
    raise exception 'Informe o que precisa ser recontado.';
  end if;
  update public.contagens
     set status = 'aberta', motivo_devolucao = interno.fn_texto(p_motivo), enviada_por = null, enviada_em = null
   where id = v.id;
end;
$$;

create or replace function public.rpc_aprovar_contagem(p_contagem_id uuid, p_justificativa text default null)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_usuario uuid;
  v         public.contagens;
  v_tipo    public.tipo_ajuste;
  v_itens   jsonb;
  v_ajuste  uuid;
begin
  v_usuario := interno.fn_usuario();
  v := interno.fn_contagem_para_mudar(p_contagem_id);
  perform interno.fn_exigir_gestao_contagem(v.almox_id);
  if v.status not in ('aberta', 'enviada') then
    raise exception 'A contagem % já foi fechada (status: %).', v.codigo, v.status;
  end if;

  select jsonb_agg(jsonb_build_object('material_id', material_id, 'qtd_contada', qtd_contada) order by material_id)
    into v_itens
    from public.contagem_itens where contagem_id = v.id;
  if v_itens is null then
    raise exception 'A contagem % não tem nenhum material contado.', v.codigo;
  end if;

  v_tipo := case when public.fn_em_implantacao(v.almox_id) then 'implantacao' else 'inventario' end;
  v_ajuste := public.rpc_registrar_ajuste(v.almox_id, v_tipo,
                coalesce(interno.fn_texto(p_justificativa), 'Contagem ' || v.codigo), v_itens);

  update public.contagens
     set status = 'aprovada', fechada_por = v_usuario, fechada_em = now(), ajuste_id = v_ajuste
   where id = v.id;
  return v_ajuste;
end;
$$;

create or replace function public.rpc_cancelar_contagem(p_contagem_id uuid, p_motivo text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_usuario uuid;
  v         public.contagens;
begin
  v_usuario := interno.fn_usuario();
  v := interno.fn_contagem_para_mudar(p_contagem_id);
  perform interno.fn_exigir_gestao_contagem(v.almox_id);
  if v.status not in ('aberta', 'enviada') then
    raise exception 'A contagem % já foi fechada (status: %).', v.codigo, v.status;
  end if;
  if interno.fn_texto(p_motivo) is null then
    raise exception 'Informe o motivo do cancelamento.';
  end if;
  update public.contagens
     set status = 'cancelada', fechada_por = v_usuario, fechada_em = now(), motivo_cancelamento = interno.fn_texto(p_motivo)
   where id = v.id;
end;
$$;

-- ---------------------------------------------------------------------
-- 8. Reservas CEMIG
-- Espelho da planilha do SAP: o que a CEMIG autorizou retirar no 3256 e o
-- que já foi retirado. Cada importação atualiza as reservas e os itens que
-- vierem na planilha; o que não vier fica como estava.
-- ---------------------------------------------------------------------
create table public.reservas (
  id             uuid primary key default gen_random_uuid(),
  numero         text not null unique,
  centro         text,
  data_reserva   date,
  importada_por  uuid references public.perfis (id),
  importada_em   timestamptz not null default now(),
  atualizada_em  timestamptz not null default now(),
  constraint reservas_numero_ck check (numero = btrim(numero) and numero <> '')
);

create table public.reserva_itens (
  id              uuid primary key default gen_random_uuid(),
  reserva_id      uuid not null references public.reservas (id) on delete cascade,
  material_id     uuid not null references public.materiais (id),
  qtd_autorizada  numeric(12,3) not null check (qtd_autorizada >= 0),
  qtd_retirada    numeric(12,3) not null default 0 check (qtd_retirada >= 0),
  unique (reserva_id, material_id)
);

create index reserva_itens_material_idx on public.reserva_itens (material_id);

create trigger reserva_itens_fracao
  before insert or update of material_id, qtd_autorizada, qtd_retirada on public.reserva_itens
  for each row execute function interno.tg_validar_fracao('qtd_autorizada', 'qtd_retirada');

create or replace function public.fn_ve_reservas()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$ select public.fn_eh_admin() or public.fn_eh_gestora() or public.fn_eh_operador_regional() $$;

alter table public.reservas enable row level security;
alter table public.reserva_itens enable row level security;
create policy reservas_select on public.reservas for select to authenticated using (public.fn_ve_reservas());
create policy reserva_itens_select on public.reserva_itens for select to authenticated using (public.fn_ve_reservas());
revoke all on public.reservas, public.reserva_itens from anon, authenticated;
grant select on public.reservas, public.reserva_itens to authenticated;

-- Linhas: [{linha, reserva, codigo_sap, descricao, unidade, qtd_autorizada, qtd_retirada, data, centro}].
-- Material fora do catálogo entra se a linha trouxer descrição e unidade
-- conhecida (código ou sigla do SAP). Com qualquer erro, nada é gravado e
-- a resposta lista as linhas a corrigir. Simular só confere e conta.
create or replace function public.rpc_importar_reservas(p_linhas jsonb, p_simular boolean default false)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_usuario  uuid;
  v_l        record;
  v_erros    jsonb := '[]';
  v_resumo   jsonb;
  v_unidade  text;
begin
  v_usuario := interno.fn_usuario();
  if not (public.fn_eh_admin() or public.fn_eh_gestora()) then
    raise exception 'Só a gestão do almoxarifado e o administrador importam as reservas CEMIG.' using errcode = '42501';
  end if;
  if p_linhas is null or jsonb_typeof(p_linhas) <> 'array' or jsonb_array_length(p_linhas) = 0 then
    raise exception 'A planilha não tem nenhuma linha de reserva. Confira a aba e as colunas e importe de novo.';
  end if;

  perform pg_advisory_xact_lock(hashtext('warefly:importar_reservas'));

  for v_l in
    select coalesce(x.linha, x.ordem::integer) as linha, interno.fn_texto(x.reserva) as reserva,
           interno.fn_texto(x.codigo_sap) as codigo, interno.fn_texto(x.descricao) as descricao,
           interno.fn_texto(x.unidade) as unidade, x.qtd_autorizada, x.qtd_retirada
      from rows from (
             jsonb_to_recordset(p_linhas)
               as (linha integer, reserva text, codigo_sap text, descricao text, unidade text,
                   qtd_autorizada numeric, qtd_retirada numeric, data date, centro text)
           ) with ordinality as x (linha, reserva, codigo_sap, descricao, unidade, qtd_autorizada, qtd_retirada, data, centro, ordem)
  loop
    if v_l.reserva is null then
      v_erros := v_erros || jsonb_build_object('linha', v_l.linha, 'mensagem', 'Sem o número da reserva.');
    end if;
    if v_l.codigo is null then
      v_erros := v_erros || jsonb_build_object('linha', v_l.linha, 'mensagem', 'Sem o código do material.');
    elsif not exists (select 1 from public.materiais where codigo_sap = v_l.codigo) then
      select codigo into v_unidade from public.unidades
       where upper(codigo) = upper(coalesce(v_l.unidade, '')) or upper(sigla_sap) = upper(coalesce(v_l.unidade, ''))
       limit 1;
      if v_l.descricao is null or v_unidade is null then
        v_erros := v_erros || jsonb_build_object('linha', v_l.linha, 'mensagem',
          format('O material %s não está no catálogo e a linha não traz descrição e unidade conhecida (%s).', v_l.codigo, coalesce(v_l.unidade, 'sem unidade')));
      end if;
    end if;
    if v_l.qtd_autorizada is null or v_l.qtd_autorizada < 0 then
      v_erros := v_erros || jsonb_build_object('linha', v_l.linha, 'mensagem', 'Quantidade autorizada vazia ou negativa.');
    end if;
    if v_l.qtd_retirada < 0 then
      v_erros := v_erros || jsonb_build_object('linha', v_l.linha, 'mensagem', 'Quantidade retirada negativa.');
    end if;
  end loop;

  with l as (
    select interno.fn_texto(x.reserva) as reserva, interno.fn_texto(x.codigo_sap) as codigo
      from jsonb_to_recordset(p_linhas) as x (reserva text, codigo_sap text)
  )
  select jsonb_build_object(
           'reservas', count(distinct reserva),
           'reservas_novas', count(distinct reserva) filter (where not exists (select 1 from public.reservas r where r.numero = l.reserva)),
           'itens', count(distinct (reserva, codigo)),
           'materiais_novos', count(distinct codigo) filter (where not exists (select 1 from public.materiais m where m.codigo_sap = l.codigo)))
    into v_resumo
    from l;

  if jsonb_array_length(v_erros) > 0 then
    return v_resumo || jsonb_build_object('aplicado', false, 'erros', v_erros);
  end if;
  if coalesce(p_simular, false) then
    return v_resumo || jsonb_build_object('aplicado', false, 'erros', '[]'::jsonb);
  end if;

  -- Materiais novos: a primeira linha de cada código traz descrição e unidade.
  insert into public.materiais (codigo_sap, descricao, unidade)
  select distinct on (x.codigo) x.codigo, upper(x.descricao), u.codigo
    from (select interno.fn_texto(y.codigo_sap) as codigo, interno.fn_texto(y.descricao) as descricao,
                 interno.fn_texto(y.unidade) as unidade, y.ordem
            from rows from (jsonb_to_recordset(p_linhas) as (codigo_sap text, descricao text, unidade text))
                 with ordinality as y (codigo_sap, descricao, unidade, ordem)) x
    join public.unidades u on upper(u.codigo) = upper(x.unidade) or upper(u.sigla_sap) = upper(x.unidade)
   where not exists (select 1 from public.materiais m where m.codigo_sap = x.codigo)
   order by x.codigo, x.ordem;

  insert into public.reservas (numero, centro, data_reserva, importada_por)
  select interno.fn_texto(x.reserva), max(interno.fn_texto(x.centro)), min(x.data), v_usuario
    from jsonb_to_recordset(p_linhas) as x (reserva text, centro text, data date)
   group by interno.fn_texto(x.reserva)
  on conflict (numero) do update
    set centro = coalesce(excluded.centro, public.reservas.centro),
        data_reserva = coalesce(excluded.data_reserva, public.reservas.data_reserva),
        atualizada_em = now();

  insert into public.reserva_itens (reserva_id, material_id, qtd_autorizada, qtd_retirada)
  select r.id, m.id, sum(x.qtd_autorizada), sum(coalesce(x.qtd_retirada, 0))
    from jsonb_to_recordset(p_linhas) as x (reserva text, codigo_sap text, qtd_autorizada numeric, qtd_retirada numeric)
    join public.reservas r on r.numero = interno.fn_texto(x.reserva)
    join public.materiais m on m.codigo_sap = interno.fn_texto(x.codigo_sap)
   group by r.id, m.id
  on conflict (reserva_id, material_id) do update
    set qtd_autorizada = excluded.qtd_autorizada, qtd_retirada = excluded.qtd_retirada;

  update public.reservas set atualizada_em = now()
   where numero in (select interno.fn_texto(x.reserva) from jsonb_to_recordset(p_linhas) as x (reserva text));

  return v_resumo || jsonb_build_object('aplicado', true, 'erros', '[]'::jsonb);
end;
$$;

-- ---------------------------------------------------------------------
-- 9. Base de origem da equipe
-- ---------------------------------------------------------------------
create or replace function public.rpc_definir_origem_equipe(p_equipe_id uuid, p_origem_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_equipe public.equipes;
  v_origem public.almoxarifados;
begin
  perform interno.fn_usuario();
  if not (public.fn_eh_admin() or public.fn_eh_gestora() or public.fn_eh_operador_regional()) then
    raise exception 'A base de origem da equipe é definida pelo operador do 211 ou pela gestão do almoxarifado.' using errcode = '42501';
  end if;
  select * into v_equipe from public.equipes where id = p_equipe_id for update;
  if not found then
    raise exception 'Equipe não encontrada.';
  end if;
  if p_origem_id is not null then
    select * into v_origem from public.almoxarifados where id = p_origem_id;
    if not found or v_origem.tipo = 'externo' then
      raise exception 'Escolha o 211 Geral ou uma base como origem.';
    end if;
    if v_origem.tipo = 'base'
       and not exists (select 1 from public.equipe_locais where equipe_id = p_equipe_id and almox_id = p_origem_id) then
      raise exception 'A base de origem % precisa estar entre os locais liberados da equipe %.', v_origem.nome, interno.fn_equipe_rotulo(v_equipe);
    end if;
  end if;
  update public.equipes set origem_id = p_origem_id where id = p_equipe_id;
end;
$$;

-- ---------------------------------------------------------------------
-- 10. Divergências com o código do despacho
-- ---------------------------------------------------------------------
create or replace view public.v_divergencias_abertas
with (security_invoker = true)
as
select
  ri.id              as remessa_item_id,
  r.id               as remessa_id,
  r.numero           as remessa_numero,
  r.tipo             as remessa_tipo,
  r.status           as remessa_status,
  r.pedido_id,
  r.origem_id,
  o.codigo           as origem_codigo,
  o.nome             as origem_nome,
  r.destino_id,
  d.codigo           as destino_codigo,
  d.nome             as destino_nome,
  r.data_envio,
  r.data_recebimento,
  (public.fn_hoje() - r.data_recebimento) as dias_em_aberto,
  ri.material_id,
  m.codigo_sap,
  m.descricao,
  m.unidade,
  ri.qtd_enviada,
  ri.qtd_recebida,
  ri.motivo_divergencia,
  (ri.qtd_enviada - ri.qtd_recebida)::numeric(12,3)                              as diferenca,
  coalesce(t.qtd_tratada, 0)::numeric(12,3)                                     as qtd_tratada,
  (abs(ri.qtd_enviada - ri.qtd_recebida) - coalesce(t.qtd_tratada, 0))::numeric(12,3) as qtd_em_aberto,
  j.justificativa    as justificativa_base,
  j.justificado_por,
  j.justificado_em,
  r.codigo           as remessa_codigo
from public.remessa_itens ri
join public.remessas r on r.id = ri.remessa_id
join public.almoxarifados o on o.id = r.origem_id
join public.almoxarifados d on d.id = r.destino_id
join public.materiais m on m.id = ri.material_id
left join (
  select remessa_item_id, sum(quantidade) as qtd_tratada
    from public.divergencia_tratamentos
   group by remessa_item_id
) t on t.remessa_item_id = ri.id
left join lateral (
  select dj.justificativa, dj.justificado_por, dj.justificado_em
    from public.divergencia_justificativas dj
   where dj.remessa_item_id = ri.id
   order by dj.justificado_em desc, dj.id desc
   limit 1
) j on true
where ri.qtd_recebida is not null
  and ri.qtd_recebida <> ri.qtd_enviada
  and abs(ri.qtd_enviada - ri.qtd_recebida) - coalesce(t.qtd_tratada, 0) > 0;

-- ---------------------------------------------------------------------
-- Privilégios
-- ---------------------------------------------------------------------
revoke all on table interno.numeracao from public;
revoke execute on all functions in schema public from public, anon;
grant execute on all functions in schema public to authenticated;
revoke execute on all functions in schema interno from public;
grant execute on function public.rpc_email_para_login(text) to service_role;
