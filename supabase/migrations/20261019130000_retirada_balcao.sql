-- =====================================================================
-- Warefly · Retirada no 211 pelo supervisor ou operador de base (19/10/2026)
-- Spec de perfis e permissões, seção 4.1:
--   - o destino é obrigatório e é uma base do grupo de quem retira;
--   - o operador do 211 lança como despacho (DSP-) com o supervisor ou o
--     operador de base como portador;
--   - o portador assina a guia no balcão e o operador anexa a foto ou o PDF;
--   - fecha na mesma transação: sai do 211 e entra na base, sem etapa de
--     recebimento nem material em trânsito (sem conferência na chegada).
-- =====================================================================

alter table public.remessas
  add column portador_id uuid references public.perfis (id);

comment on column public.remessas.portador_id is
  'Retirada no balcão do 211 (spec 4.1): supervisor ou operador de base que levou o material. Despacho já entra na base, sem recebimento.';

alter table public.remessas
  add constraint remessas_portador_ck check (portador_id is null or tipo = 'despacho');

-- No balcão não há foto do recebimento: o que vale é a guia assinada.
alter table public.remessas drop constraint remessas_recebimento_ck;
alter table public.remessas add constraint remessas_recebimento_ck check (
  status = 'em_transito'
  or (data_recebimento is not null
      and nullif(btrim(conferido_por_nome), '') is not null
      and (nullif(btrim(foto_path), '') is not null or portador_id is not null)
      and recebido_registrado_por is not null
      and recebido_registrado_em is not null)
);

-- A pessoa responde pela base: supervisor (ou responsável) dela, ou
-- operador de base do grupo que tem a base.
create or replace function interno.fn_responde_pela_base(p_pessoa uuid, p_base uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
           select 1 from public.atribuicoes a join public.perfis p on p.id = a.usuario_id
            where a.usuario_id = p_pessoa and a.almox_id = p_base and p.ativo
              and a.funcao::text in ('supervisor', 'responsavel'))
      or exists (
           select 1 from public.grupos g
             join public.grupo_locais gl on gl.grupo_id = g.id
             join public.perfis p on p.id = g.operador_base_id
            where g.operador_base_id = p_pessoa and gl.almox_id = p_base and g.ativo and p.ativo)
$$;

-- Quem pode levar material do balcão do 211 para a base (lista da tela).
-- Só para quem opera o 211.
create or replace function public.fn_portadores(p_base_id uuid)
returns table (id uuid, nome text, matricula text)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  perform interno.fn_usuario();
  if not (public.fn_eh_admin() or public.fn_opera_local((select a.pai_id from public.almoxarifados a where a.id = p_base_id))) then
    raise exception 'Só quem opera o 211 lança a retirada no balcão.' using errcode = '42501';
  end if;
  return query
    select p.id, p.nome, p.matricula
      from public.perfis p
     where p.ativo and interno.fn_responde_pela_base(p.id, p_base_id)
     order by p.nome;
end;
$$;

create or replace function public.rpc_retirada_balcao(
  p_destino_id  uuid,
  p_portador_id uuid,
  p_itens       jsonb,
  p_observacao  text default null,
  p_id          uuid default null
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_usuario  uuid;
  v_destino  public.almoxarifados;
  v_portador public.perfis;
  v_id       uuid;
  v_item     record;
  v_data     date := public.fn_hoje();
begin
  v_usuario := interno.fn_usuario();

  if p_id is not null and interno.fn_id_repetido(
       exists (select 1 from public.remessas where id = p_id),
       exists (select 1 from public.remessas where id = p_id and enviado_por = v_usuario and destino_id = p_destino_id and portador_id = p_portador_id)) then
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

  select * into v_portador from public.perfis where id = p_portador_id;
  if not found then
    raise exception 'Escolha quem está levando o material.';
  end if;
  if not interno.fn_responde_pela_base(p_portador_id, p_destino_id) then
    raise exception '% não é supervisor nem operador de base de %. A retirada no balcão vai só para uma base do grupo de quem leva.',
      v_portador.nome, v_destino.nome;
  end if;

  perform interno.fn_checar_itens(p_itens);

  insert into public.remessas (id, tipo, origem_id, destino_id, enviado_por, data_envio, observacao, portador_id,
                               status, encerrada_em, data_recebimento, conferido_por_nome,
                               recebido_registrado_por, recebido_registrado_em)
  values (coalesce(p_id, gen_random_uuid()), 'despacho', v_destino.pai_id, p_destino_id, v_usuario, v_data,
          interno.fn_texto(p_observacao), p_portador_id,
          'encerrada', now(), v_data, v_portador.nome, v_usuario, now())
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

    insert into public.remessa_itens (remessa_id, material_id, qtd_enviada, qtd_recebida)
    values (v_id, v_item.material_id, v_item.qtd, v_item.qtd);

    perform interno.fn_lancar(v_destino.pai_id, v_item.material_id, -v_item.qtd, 'envio_remessa', v_data, p_remessa_id => v_id);
    perform interno.fn_lancar(p_destino_id, v_item.material_id, v_item.qtd, 'recebimento_remessa', v_data, p_remessa_id => v_id);
  end loop;

  return v_id;
end;
$$;

-- Log: a retirada no balcão sai como um evento só, já entregue.
create or replace function interno.tg_evento_remessa()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_itens  jsonb := interno.fn_itens_remessa(new.id);
  v_n      integer;
  v_cod    text := coalesce(new.codigo, 'REM-' || new.numero);
  v_pedido text;
begin
  v_n := jsonb_array_length(v_itens);
  select coalesce(codigo, 'PED-' || numero) into v_pedido from public.pedidos where id = new.pedido_id;

  if tg_op = 'INSERT' and new.portador_id is not null then
    perform interno.fn_evento('despacho.balcao', 'despacho', new.id, v_cod, new.origem_id, new.destino_id,
      'Retirada no balcão ' || v_cod || ': ' || new.conferido_por_nome || ' levou ' || interno.fn_plural(v_n, 'material', 'materiais')
        || ' do ' || interno.fn_local(new.origem_id) || ' para ' || interno.fn_local(new.destino_id) || ' (entra direto na base)',
      jsonb_strip_nulls(jsonb_build_object('tipo', new.tipo, 'portador', new.conferido_por_nome, 'portador_id', new.portador_id,
                                           'observacao', new.observacao, 'itens', v_itens)));
  elsif tg_op = 'INSERT' then
    perform interno.fn_evento(
      case when new.tipo = 'externa' then 'entrada.registrada' else 'despacho.criado' end,
      'despacho', new.id, v_cod, new.origem_id, new.destino_id,
      case when new.tipo = 'externa'
           then 'Entrada ' || v_cod || ' do ' || interno.fn_local(new.origem_id) || ' no ' || interno.fn_local(new.destino_id)
           else 'Despacho ' || v_cod || ' do ' || interno.fn_local(new.origem_id) || ' para ' || interno.fn_local(new.destino_id)
         end
        || ' com ' || interno.fn_plural(v_n, 'material', 'materiais')
        || coalesce(' · veículo ' || new.veiculo, '')
        || coalesce(' · ' || v_pedido, ''),
      jsonb_strip_nulls(jsonb_build_object('tipo', new.tipo, 'veiculo', new.veiculo, 'solicitacao', v_pedido,
                                           'documento', new.documento_ref, 'observacao', new.observacao, 'itens', v_itens)),
      new.pedido_id);
  elsif old.recebido_registrado_em is null and new.recebido_registrado_em is not null then
    perform interno.fn_evento('despacho.recebido', 'despacho', new.id, v_cod, new.origem_id, new.destino_id,
      'Despacho ' || v_cod || ' recebido em ' || interno.fn_local(new.destino_id)
        || coalesce(' por ' || new.conferido_por_nome, '')
        || case when new.status = 'com_divergencia' then ' · com divergência' else ' · confere' end,
      jsonb_strip_nulls(jsonb_build_object('conferido_por', new.conferido_por_nome, 'data', new.data_recebimento, 'itens', v_itens)),
      new.pedido_id);
  elsif old.status = 'com_divergencia' and new.status = 'encerrada' then
    perform interno.fn_evento('despacho.encerrado', 'despacho', new.id, v_cod, new.origem_id, new.destino_id,
      'Despacho ' || v_cod || ' encerrado: divergências tratadas', jsonb_build_object('itens', v_itens), new.pedido_id);
  end if;
  return null;
end;
$$;

-- ---------------------------------------------------------------------
-- Privilégios
-- ---------------------------------------------------------------------
revoke execute on all functions in schema public from public, anon;
grant execute on all functions in schema public to authenticated;
revoke execute on all functions in schema interno from public;
grant execute on function public.rpc_email_para_login(text) to service_role;
