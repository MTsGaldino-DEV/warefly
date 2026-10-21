-- =====================================================================
-- Warefly · Cargos e acessos (21/10/2026)
--
-- 1. Solicitação em duas etapas: a gestão do almoxarifado (gestora ou
--    admin) aprova e define as quantidades; o operador do 211 só separa e
--    despacha o aprovado, inteiro. Faltou material: ele devolve a
--    solicitação para a gestão reaprovar.
-- 2. Contagem de inventário: só a gestão do almoxarifado e o admin contam.
-- 3. Reservas CEMIG: o operador do 211 só vê. Arquivar e reativar ficam
--    com a gestão do almoxarifado e o admin.
-- 4. Equipe: o colaborador vê o saldo das bases liberadas para a equipe
--    dele (o 211 Geral fica de fora).
-- 5. Consumo aplicado pela equipe (o que foi gasto nos serviços): entra
--    pela automação do GDIS ou lançado à mão. O carro = retirado − aplicado.
-- 6. Seriais de medidor (e de outro material serializado) nas retiradas e
--    nos despachos, e a lista para importar no TraceOne.
-- =====================================================================

-- ---------------------------------------------------------------------
-- 1. Solicitação: a gestão aprova, o 211 separa e despacha
-- ---------------------------------------------------------------------
alter table public.pedidos
  add column devolvido_em     timestamptz,
  add column devolvido_por    uuid references public.perfis (id),
  add column motivo_devolucao text;

comment on column public.pedidos.motivo_devolucao is
  'Última devolução do operador do 211 para a gestão (faltou material para despachar o aprovado). Vale enquanto a solicitação está em solicitado.';

-- Gestão do almoxarifado que atende o pedido: a gestora do regional ou o admin.
create or replace function interno.fn_exigir_aprovador(p_pedido public.pedidos)
returns void
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not (public.fn_eh_admin() or public.fn_gere_local(p_pedido.atendente_id)) then
    raise exception 'Quem aprova a solicitação % é a gestão do almoxarifado. O operador do 211 separa e despacha o que ela aprovar.',
      interno.fn_rotulo_pedido(p_pedido)
      using errcode = '42501';
  end if;
end;
$$;

-- Cópia de 20261019100100_mvp_operacao.sql; muda a checagem de permissão (só a gestão aprova).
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

  perform interno.fn_exigir_aprovador(v_pedido);
  if v_pedido.status <> 'solicitado' then
    raise exception 'A solicitação % não está aguardando aprovação (status: %).', interno.fn_rotulo_pedido(v_pedido), v_pedido.status;
  end if;
  if v_pedido.criado_por = v_usuario and not public.fn_eh_admin() then
    raise exception 'Quem fez a solicitação % não aprova. A aprovação é da gestão do almoxarifado.',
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

-- Cópia de 20261019100100_mvp_operacao.sql; o despacho leva tudo o que a gestão aprovou.
create or replace function public.rpc_enviar_remessa_pedido(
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
  v_falta      text;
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

  select string_agg(interno.fn_material_rotulo(pi.material_id), ', ' order by pi.material_id) into v_falta
    from public.pedido_itens pi
    left join jsonb_to_recordset(p_itens) as x (material_id uuid, qtd_enviada numeric) on x.material_id = pi.material_id
   where pi.pedido_id = p_pedido_id
     and coalesce(pi.qtd_aprovada, 0) > 0
     and coalesce(x.qtd_enviada, 0) <> pi.qtd_aprovada;
  if v_falta is not null then
    raise exception 'O despacho da solicitação % leva exatamente o que a gestão aprovou. Diferente em: %. Se faltar material, devolva a solicitação para a gestão reaprovar.',
      interno.fn_rotulo_pedido(v_pedido), v_falta
      using errcode = 'P0001', hint = 'devolver_gestao';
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

-- O operador do 211 não conseguiu separar o aprovado: volta para a gestão.
-- O separado é liberado e a gestão aprova de novo com o disponível de hoje.
create or replace function public.rpc_devolver_pedido(p_pedido_id uuid, p_motivo text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_usuario uuid;
  v_pedido  public.pedidos;
begin
  v_usuario := interno.fn_usuario();

  select * into v_pedido from public.pedidos where id = p_pedido_id for update;
  if not found then
    raise exception 'Solicitação não encontrada.';
  end if;
  if v_pedido.externo then
    raise exception 'Pedido externo não passa pelo 211.';
  end if;

  perform interno.fn_exigir_operacao(v_pedido.atendente_id);
  if v_pedido.status <> 'aprovado' then
    raise exception 'Só a solicitação aprovada volta para a gestão. A % está em %.', interno.fn_rotulo_pedido(v_pedido), v_pedido.status;
  end if;
  if interno.fn_texto(p_motivo) is null then
    raise exception 'Informe o motivo da devolução. Ex.: faltou cabo 2x10 no 211.';
  end if;

  update public.pedido_itens set qtd_aprovada = null, motivo_corte = null where pedido_id = p_pedido_id;
  update public.pedidos
     set status = 'solicitado',
         aprovado_por = null,
         aprovado_em = null,
         devolvido_em = now(),
         devolvido_por = v_usuario,
         motivo_devolucao = interno.fn_texto(p_motivo)
   where id = p_pedido_id;
end;
$$;

-- Cópia de 20261015100100_perfis_permissoes.sql; o operador do 211 deixa de cancelar (ele devolve para a gestão).
create or replace function public.rpc_cancelar_pedido(p_pedido_id uuid, p_motivo text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_usuario uuid;
  v_pedido  public.pedidos;
  v_pode    boolean;
begin
  v_usuario := interno.fn_usuario();

  select * into v_pedido from public.pedidos where id = p_pedido_id for update;
  if not found then
    raise exception 'Pedido não encontrado.';
  end if;

  v_pode := case v_pedido.status
    when 'rascunho'   then public.fn_eh_responsavel(v_pedido.solicitante_id)
    when 'solicitado' then public.fn_eh_responsavel(v_pedido.solicitante_id) or public.fn_gere_local(v_pedido.atendente_id) or public.fn_eh_admin()
    when 'aprovado'   then public.fn_eh_responsavel(v_pedido.solicitante_id) or public.fn_gere_local(v_pedido.atendente_id) or public.fn_eh_admin()
  end;

  if v_pode is null then
    raise exception 'O pedido % não pode mais ser cancelado (status: %).', interno.fn_doc('PED', v_pedido.numero), v_pedido.status;
  end if;
  if not v_pode then
    raise exception 'Você não pode cancelar o pedido %. Se faltou material para despachar, devolva para a gestão.', interno.fn_doc('PED', v_pedido.numero) using errcode = '42501';
  end if;
  if interno.fn_texto(p_motivo) is null then
    raise exception 'Informe o motivo do cancelamento.';
  end if;

  update public.pedidos
     set status = 'cancelado',
         cancelado_por = v_usuario,
         cancelado_em = now(),
         motivo_cancelamento = interno.fn_texto(p_motivo)
   where id = p_pedido_id;
end;
$$;

-- Cópia de 20261019120100_eventos.sql; registra a devolução para a gestão.
create or replace function interno.tg_evento_pedido()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_itens jsonb;
  v_n     integer;
  v_aprov integer;
  v_cod   text := coalesce(new.codigo, 'PED-' || new.numero);
begin
  v_itens := interno.fn_itens_pedido(new.id);
  v_n := jsonb_array_length(v_itens);

  if tg_op = 'INSERT' then
    if new.status = 'rascunho' then
      return null;
    end if;
  elsif old.status is not distinct from new.status then
    return null;
  end if;

  if tg_op = 'INSERT' or (old.status = 'rascunho' and new.status = 'solicitado') then
    perform interno.fn_evento('solicitacao.criada', 'solicitacao', new.id, v_cod, new.solicitante_id, new.atendente_id,
      'Solicitação ' || v_cod || ' de ' || interno.fn_local(new.solicitante_id) || ' ao ' || interno.fn_local(new.atendente_id)
        || ' com ' || interno.fn_plural(v_n, 'material', 'materiais'),
      jsonb_strip_nulls(jsonb_build_object('observacao', new.observacao, 'itens', v_itens)));
  elsif old.status = 'aprovado' and new.status = 'solicitado' then
    perform interno.fn_evento('solicitacao.devolvida', 'solicitacao', new.id, v_cod, new.solicitante_id, new.atendente_id,
      'Solicitação ' || v_cod || ' devolvida à gestão pelo 211: ' || coalesce(new.motivo_devolucao, 'sem motivo'),
      jsonb_build_object('motivo', new.motivo_devolucao, 'itens', v_itens));
  elsif new.status = 'aprovado' then
    select count(*) filter (where (x ->> 'aprovado')::numeric > 0) into v_aprov from jsonb_array_elements(v_itens) x;
    perform interno.fn_evento('solicitacao.aprovada', 'solicitacao', new.id, v_cod, new.solicitante_id, new.atendente_id,
      'Solicitação ' || v_cod || ' aprovada e separada: ' || v_aprov || ' de ' || interno.fn_plural(v_n, 'material', 'materiais')
        || case when exists (select 1 from jsonb_array_elements(v_itens) x
                              where (x ->> 'aprovado')::numeric < (x ->> 'solicitado')::numeric)
                then ' (parcial)' else ' (total)' end,
      jsonb_build_object('itens', v_itens));
  elsif new.status = 'cancelado' then
    perform interno.fn_evento('solicitacao.cancelada', 'solicitacao', new.id, v_cod, new.solicitante_id, new.atendente_id,
      'Solicitação ' || v_cod || ' cancelada: ' || coalesce(new.motivo_cancelamento, 'sem motivo'),
      jsonb_build_object('motivo', new.motivo_cancelamento, 'itens', v_itens));
  end if;
  return null;
end;
$$;

-- ---------------------------------------------------------------------
-- 2. Contagem de inventário: só a gestão do almoxarifado e o admin
-- ---------------------------------------------------------------------
create or replace function interno.fn_exigir_contador(p_almox_id uuid)
returns void
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not (public.fn_eh_admin() or public.fn_gere_local(p_almox_id)) then
    raise exception 'A contagem de % é feita pela gestão do almoxarifado. Supervisor e operadores só consultam o estoque.', interno.fn_almox_nome(p_almox_id)
      using errcode = '42501';
  end if;
end;
$$;

-- ---------------------------------------------------------------------
-- 3. Reservas: o operador do 211 só vê
-- ---------------------------------------------------------------------
create or replace function public.fn_gere_reservas()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$ select public.fn_eh_admin() or public.fn_eh_gestora() $$;

-- Cópia de 20261019120000_motivos_reservas_fotos.sql; muda só a permissão.
create or replace function public.rpc_arquivar_reserva(p_numero text, p_motivo text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_usuario uuid := interno.fn_usuario();
  v_motivo  text := interno.fn_texto(p_motivo);
  v         public.reservas;
begin
  if not public.fn_gere_reservas() then
    raise exception 'Só a gestão do almoxarifado arquiva reserva. O operador do 211 só consulta.' using errcode = '42501';
  end if;
  if v_motivo is null then
    raise exception 'Informe o motivo do arquivamento.';
  end if;
  select * into v from public.reservas where numero = btrim(p_numero) for update;
  if not found then
    raise exception 'Reserva % não encontrada.', p_numero;
  end if;
  if v.arquivada_em is not null then
    raise exception 'A reserva % já está arquivada.', v.numero;
  end if;
  update public.reservas
     set arquivada_em = now(), arquivada_por = v_usuario, motivo_arquivamento = v_motivo
   where id = v.id;
end;
$$;

-- Cópia de 20261019120000_motivos_reservas_fotos.sql; muda só a permissão.
create or replace function public.rpc_reativar_reserva(p_numero text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v public.reservas;
begin
  perform interno.fn_usuario();
  if not public.fn_gere_reservas() then
    raise exception 'Só a gestão do almoxarifado reativa reserva. O operador do 211 só consulta.' using errcode = '42501';
  end if;
  select * into v from public.reservas where numero = btrim(p_numero) for update;
  if not found then
    raise exception 'Reserva % não encontrada.', p_numero;
  end if;
  if v.arquivada_em is null then
    raise exception 'A reserva % não está arquivada.', v.numero;
  end if;
  update public.reservas
     set arquivada_em = null, arquivada_por = null, motivo_arquivamento = null
   where id = v.id;
end;
$$;

-- ---------------------------------------------------------------------
-- 4. Equipe vê o saldo das bases liberadas para ela
-- ---------------------------------------------------------------------
create or replace function public.fn_bases_da_minha_equipe()
returns setof uuid
language sql
stable
security definer
set search_path = ''
as $$
  select el.almox_id
    from public.equipe_membros m
    join public.perfis p on p.id = m.colaborador_id and p.ativo
    join public.equipes e on e.id = m.equipe_id and e.ativa
    join public.equipe_locais el on el.equipe_id = e.id
    join public.almoxarifados a on a.id = el.almox_id and a.tipo = 'base'
   where m.colaborador_id = (select auth.uid())
     and m.fim is null
$$;

comment on function public.fn_bases_da_minha_equipe() is
  'Bases liberadas para a equipe atual do usuário. Só o saldo dessas bases fica visível para o colaborador; o 211 Geral não.';

create policy movimentacoes_select_equipe on public.movimentacoes
  for select to authenticated using (almox_id in (select public.fn_bases_da_minha_equipe()));
create policy minimos_local_select_equipe on public.minimos_local
  for select to authenticated using (almox_id in (select public.fn_bases_da_minha_equipe()));

-- ---------------------------------------------------------------------
-- 5. Consumo aplicado pela equipe
-- ---------------------------------------------------------------------
create table public.consumos_equipe (
  id              uuid primary key default gen_random_uuid(),
  lote_id         uuid not null,
  equipe_id       uuid not null references public.equipes (id),
  material_id     uuid not null references public.materiais (id),
  quantidade      numeric(12,3) not null check (quantidade > 0),
  data_servico    date not null,
  origem          text not null check (origem in ('manual', 'gdis')),
  referencia      text,
  observacao      text,
  registrado_por  uuid references public.perfis (id),
  registrado_em   timestamptz not null default now(),
  constraint consumos_equipe_gdis_ck check (origem <> 'gdis' or nullif(btrim(referencia), '') is not null)
);

comment on table public.consumos_equipe is
  'O que a equipe aplicou nos serviços. Desconta do carro (carro = retirado − aplicado). origem gdis = automação dos serviços executados; manual = lançado na tela.';
comment on column public.consumos_equipe.referencia is 'Serviço ou nota do GDIS. Com origem gdis, reimportar a mesma referência atualiza em vez de duplicar.';

create index consumos_equipe_equipe_idx on public.consumos_equipe (equipe_id, data_servico);
create index consumos_equipe_lote_idx on public.consumos_equipe (lote_id);
create unique index consumos_equipe_gdis_uk on public.consumos_equipe (referencia, equipe_id, material_id) where origem = 'gdis';

alter table public.consumos_equipe enable row level security;
create policy consumos_equipe_select on public.consumos_equipe
  for select to authenticated using (public.fn_pode_ver_equipe(equipe_id));
revoke all on public.consumos_equipe from anon, authenticated;
grant select on public.consumos_equipe to authenticated;

-- Quem lança o aplicado à mão: o admin, a gestão e quem supervisiona a equipe (supervisor e operador de base do grupo).
create or replace function interno.fn_exigir_lancador_consumo(p_equipe_id uuid)
returns void
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not (public.fn_eh_admin() or public.fn_eh_gestora() or public.fn_supervisiona_equipe(p_equipe_id)) then
    raise exception 'O aplicado da equipe é lançado pela gestão do almoxarifado ou pela supervisão da equipe.' using errcode = '42501';
  end if;
end;
$$;

-- p_itens: [{material_id, quantidade}]
create or replace function public.rpc_lancar_consumo_equipe(
  p_equipe_id  uuid,
  p_itens      jsonb,
  p_data       date default null,
  p_observacao text default null,
  p_id         uuid default null
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_usuario uuid := interno.fn_usuario();
  v_data    date := coalesce(p_data, public.fn_hoje());
  v_lote    uuid := coalesce(p_id, gen_random_uuid());
  v_item    record;
begin
  if p_id is not null and exists (select 1 from public.consumos_equipe where lote_id = p_id) then
    return p_id;
  end if;
  if not exists (select 1 from public.equipes where id = p_equipe_id and ativa) then
    raise exception 'Equipe não encontrada ou inativa.';
  end if;
  perform interno.fn_exigir_lancador_consumo(p_equipe_id);
  perform interno.fn_checar_data(v_data, 'data do serviço');
  perform interno.fn_checar_itens(p_itens);

  for v_item in
    select x.material_id, x.quantidade from jsonb_to_recordset(p_itens) as x (material_id uuid, quantidade numeric) order by x.material_id
  loop
    if v_item.quantidade is null or v_item.quantidade <= 0 then
      raise exception 'Informe uma quantidade maior que zero para %.', interno.fn_material_rotulo(v_item.material_id);
    end if;
    perform interno.fn_checar_fracao(v_item.material_id, v_item.quantidade);
    insert into public.consumos_equipe (lote_id, equipe_id, material_id, quantidade, data_servico, origem, observacao, registrado_por)
    values (v_lote, p_equipe_id, v_item.material_id, v_item.quantidade, v_data, 'manual', interno.fn_texto(p_observacao), v_usuario);
  end loop;

  return v_lote;
end;
$$;

-- Automação dos serviços executados do GDIS (conector de serviços). Linhas:
-- [{linha, referencia, codigo_zeus, codigo_sap, quantidade, data}]. Com
-- qualquer erro nada é gravado e a resposta lista as linhas a corrigir.
-- A mesma referência + equipe + material atualiza a quantidade.
create or replace function public.rpc_importar_consumo_gdis(p_linhas jsonb, p_simular boolean default false)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_usuario uuid := interno.fn_usuario();
  v_lote    uuid := gen_random_uuid();
  v_erros   jsonb := '[]'::jsonb;
  v_linha   record;
  v_equipe  uuid;
  v_mat     uuid;
  v_n       integer := 0;
begin
  if not (public.fn_eh_admin() or public.fn_eh_gestora()) then
    raise exception 'Só a gestão do almoxarifado importa os serviços executados do GDIS.' using errcode = '42501';
  end if;
  if p_linhas is null or jsonb_typeof(p_linhas) <> 'array' or jsonb_array_length(p_linhas) = 0 then
    raise exception 'Nenhuma linha para importar.';
  end if;

  for v_linha in
    select x.* from jsonb_to_recordset(p_linhas) as x (linha integer, referencia text, codigo_zeus integer, codigo_sap text, quantidade numeric, data date)
  loop
    v_equipe := (select id from public.equipes where codigo_zeus = v_linha.codigo_zeus and ativa);
    v_mat := (select id from public.materiais where codigo_sap = btrim(v_linha.codigo_sap));
    if interno.fn_texto(v_linha.referencia) is null then
      v_erros := v_erros || jsonb_build_object('linha', v_linha.linha, 'mensagem', 'Sem referência do serviço no GDIS.');
    elsif v_equipe is null then
      v_erros := v_erros || jsonb_build_object('linha', v_linha.linha, 'mensagem', format('Equipe Zeus %s não encontrada.', v_linha.codigo_zeus));
    elsif v_mat is null then
      v_erros := v_erros || jsonb_build_object('linha', v_linha.linha, 'mensagem', format('Material %s fora do catálogo.', v_linha.codigo_sap));
    elsif v_linha.quantidade is null or v_linha.quantidade <= 0 then
      v_erros := v_erros || jsonb_build_object('linha', v_linha.linha, 'mensagem', 'Quantidade precisa ser maior que zero.');
    elsif v_linha.data is null then
      v_erros := v_erros || jsonb_build_object('linha', v_linha.linha, 'mensagem', 'Sem data do serviço.');
    else
      v_n := v_n + 1;
      if not p_simular then
        insert into public.consumos_equipe (lote_id, equipe_id, material_id, quantidade, data_servico, origem, referencia, registrado_por)
        values (v_lote, v_equipe, v_mat, v_linha.quantidade, v_linha.data, 'gdis', btrim(v_linha.referencia), v_usuario)
        on conflict (referencia, equipe_id, material_id) where origem = 'gdis'
        do update set quantidade = excluded.quantidade, data_servico = excluded.data_servico,
                      registrado_por = excluded.registrado_por, registrado_em = now();
      end if;
    end if;
  end loop;

  if jsonb_array_length(v_erros) > 0 and not p_simular then
    raise exception 'Importação recusada: % linhas com erro. Simule para ver quais.', jsonb_array_length(v_erros);
  end if;

  return jsonb_build_object('aplicado', not p_simular, 'linhas', v_n, 'erros', v_erros);
end;
$$;

-- ---------------------------------------------------------------------
-- 6. Seriais de medidor
-- ---------------------------------------------------------------------
alter table public.materiais add column serializado boolean not null default false;
comment on column public.materiais.serializado is 'Sai por número de série (medidor): a retirada e o despacho registram cada serial, e eles vão para o TraceOne.';
update public.materiais set serializado = true where descricao ilike 'medidor%';

create table public.seriais_movimentados (
  id             bigint generated always as identity primary key,
  serial         text not null,
  material_id    uuid not null references public.materiais (id),
  saida_id       uuid references public.saidas (id),
  remessa_id     uuid references public.remessas (id),
  registrado_por uuid references public.perfis (id),
  registrado_em  timestamptz not null default now(),
  constraint seriais_movimentados_doc_ck check (num_nonnulls(saida_id, remessa_id) = 1),
  constraint seriais_movimentados_serial_ck check (serial = upper(btrim(serial)) and serial <> '')
);

comment on table public.seriais_movimentados is
  'Número de série de cada medidor que saiu numa retirada de equipe ou num despacho para base. Base da planilha do TraceOne.';

create unique index seriais_movimentados_saida_uk on public.seriais_movimentados (saida_id, serial) where saida_id is not null;
create unique index seriais_movimentados_remessa_uk on public.seriais_movimentados (remessa_id, serial) where remessa_id is not null;
create index seriais_movimentados_serial_idx on public.seriais_movimentados (serial);

alter table public.seriais_movimentados enable row level security;
create policy seriais_movimentados_select on public.seriais_movimentados
  for select to authenticated
  using (exists (select 1 from public.saidas s where s.id = saida_id)
      or exists (select 1 from public.remessas r where r.id = remessa_id));
revoke all on public.seriais_movimentados from anon, authenticated;
grant select on public.seriais_movimentados to authenticated;

-- p_tipo: 'saida' (retirada da equipe) ou 'remessa' (despacho). p_itens: [{material_id, seriais: [text]}].
-- Pode completar depois: soma ao que já foi registrado, sem passar da quantidade do item.
create or replace function public.rpc_registrar_seriais(p_tipo text, p_documento_id uuid, p_itens jsonb)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_usuario uuid := interno.fn_usuario();
  v_local   uuid;
  v_item    record;
  v_qtd     numeric;
  v_ja      integer;
  v_novos   text[];
  v_total   integer := 0;
  v_repete  text;
begin
  if p_tipo = 'saida' then
    select almox_id into v_local from public.saidas where id = p_documento_id and equipe_id is not null;
  elsif p_tipo = 'remessa' then
    select origem_id into v_local from public.remessas where id = p_documento_id;
  else
    raise exception 'Tipo de documento inválido: %. Use saida ou remessa.', p_tipo;
  end if;
  if v_local is null then
    raise exception 'Documento não encontrado.';
  end if;
  if not (public.fn_eh_admin() or public.fn_opera_local(v_local)) then
    raise exception 'Você não opera %. Os seriais são registrados por quem fez a saída.', interno.fn_almox_nome(v_local) using errcode = '42501';
  end if;
  if p_itens is null or jsonb_typeof(p_itens) <> 'array' then
    raise exception 'Informe os seriais por material.';
  end if;

  for v_item in
    select x.material_id, x.seriais from jsonb_to_recordset(p_itens) as x (material_id uuid, seriais jsonb)
  loop
    if not exists (select 1 from public.materiais where id = v_item.material_id and serializado) then
      raise exception '% não é material serializado.', interno.fn_material_rotulo(v_item.material_id);
    end if;
    select array_agg(distinct upper(btrim(s))) filter (where nullif(btrim(s), '') is not null) into v_novos
      from jsonb_array_elements_text(coalesce(v_item.seriais, '[]'::jsonb)) s;
    continue when v_novos is null;

    if p_tipo = 'saida' then
      select sum(quantidade) into v_qtd from public.saida_itens where saida_id = p_documento_id and material_id = v_item.material_id;
      select count(*) into v_ja from public.seriais_movimentados where saida_id = p_documento_id and material_id = v_item.material_id;
      select serial into v_repete from public.seriais_movimentados where saida_id = p_documento_id and serial = any (v_novos) limit 1;
    else
      select sum(qtd_enviada) into v_qtd from public.remessa_itens where remessa_id = p_documento_id and material_id = v_item.material_id;
      select count(*) into v_ja from public.seriais_movimentados where remessa_id = p_documento_id and material_id = v_item.material_id;
      select serial into v_repete from public.seriais_movimentados where remessa_id = p_documento_id and serial = any (v_novos) limit 1;
    end if;
    if v_qtd is null then
      raise exception '% não está neste documento.', interno.fn_material_rotulo(v_item.material_id);
    end if;
    if v_repete is not null then
      raise exception 'O serial % já está registrado neste documento.', v_repete;
    end if;
    if v_ja + cardinality(v_novos) > v_qtd then
      raise exception '% saiu com % e ficaria com % seriais. Confira os números.',
        interno.fn_material_rotulo(v_item.material_id), trim_scale(v_qtd), v_ja + cardinality(v_novos);
    end if;

    insert into public.seriais_movimentados (serial, material_id, saida_id, remessa_id, registrado_por)
    select s, v_item.material_id,
           case when p_tipo = 'saida' then p_documento_id end,
           case when p_tipo = 'remessa' then p_documento_id end,
           v_usuario
      from unnest(v_novos) s;
    v_total := v_total + cardinality(v_novos);
  end loop;

  return v_total;
end;
$$;

-- Planilha do TraceOne: uma linha por serial, com a matrícula de quem recebeu
-- (CEMIG quando houver) e a data em que o medidor ficou com a pessoa.
-- Retirada: quem retirou, no dia da retirada. Despacho: quem levou no balcão
-- ou quem registrou o recebimento na base, no dia do recebimento (ou do envio).
create or replace function public.fn_seriais_traceone(p_de date, p_ate date)
returns table (
  material_sap     text,
  material         text,
  serial           text,
  matricula        text,
  recebedor        text,
  data_atribuicao  date,
  documento        text,
  tipo             text,
  local_codigo     text
)
language sql
stable
security definer
set search_path = ''
as $$
  select m.codigo_sap, m.descricao, s.serial,
         coalesce(p.matricula_cemig, p.matricula, sa.retirado_por_matricula),
         coalesce(p.nome, sa.retirado_por_nome),
         (sa.registrado_em at time zone 'America/Sao_Paulo')::date,
         sa.codigo, 'retirada', a.codigo
    from public.seriais_movimentados s
    join public.materiais m on m.id = s.material_id
    join public.saidas sa on sa.id = s.saida_id
    join public.almoxarifados a on a.id = sa.almox_id
    left join public.perfis p on p.id = sa.retirado_por_id
   where public.fn_pode_ver(sa.almox_id)
     and (sa.registrado_em at time zone 'America/Sao_Paulo')::date between p_de and p_ate
  union all
  select m.codigo_sap, m.descricao, s.serial,
         coalesce(pp.matricula_cemig, pp.matricula, pr.matricula_cemig, pr.matricula),
         coalesce(pp.nome, pr.nome, r.conferido_por_nome),
         coalesce(r.data_recebimento, r.data_envio),
         r.codigo, 'despacho', d.codigo
    from public.seriais_movimentados s
    join public.materiais m on m.id = s.material_id
    join public.remessas r on r.id = s.remessa_id
    join public.almoxarifados d on d.id = r.destino_id
    left join public.perfis pp on pp.id = r.portador_id
    left join public.perfis pr on pr.id = r.recebido_registrado_por
   where (public.fn_pode_ver(r.origem_id) or public.fn_pode_ver(r.destino_id))
     and coalesce(r.data_recebimento, r.data_envio) between p_de and p_ate
  order by 6, 7, 3
$$;

-- ---------------------------------------------------------------------
-- Privilégios
-- ---------------------------------------------------------------------
revoke execute on all functions in schema public from public, anon;
grant execute on all functions in schema public to authenticated;
revoke execute on all functions in schema interno from public;
grant execute on function public.rpc_email_para_login(text) to service_role;
