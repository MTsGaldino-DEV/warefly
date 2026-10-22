-- =====================================================================
-- Warefly · Estorno de retirada lançada errada (22/10/2026)
--
-- Retirada é lançamento imutável (o saldo é sempre soma das movimentações,
-- nunca editado). Para corrigir uma retirada errada, o supervisor da base,
-- a gestão do almoxarifado (responsável do 211) ou o administrador estornam:
-- a retirada fica marcada como cancelada (sem sumir do histórico) e o saldo
-- volta, por uma movimentação de estorno. Quem estornou registra a certa à
-- parte, pela tela normal de retirada.
-- =====================================================================

alter type public.tipo_movimentacao add value if not exists 'cancelamento';

alter table public.saidas
  add column cancelado_em        timestamptz,
  add column cancelado_por       uuid references public.perfis (id),
  add column motivo_cancelamento text;

alter table public.saidas
  add constraint saidas_cancelada_ck check (
    (cancelado_em is null) = (cancelado_por is null)
    and (cancelado_em is null or nullif(btrim(motivo_cancelamento), '') is not null)
  );

comment on column public.saidas.cancelado_em is
  'Retirada lançada errada, estornada pelo supervisor/gestão/admin: o saldo volta, mas a linha não some do histórico.';

-- Supervisor da base, responsável do 211 (cobre todas as bases) ou admin.
create or replace function interno.fn_supervisiona_retirada(p_almox_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select public.fn_eh_admin()
    or exists (
      select 1
        from public.atribuicoes a
        join public.perfis p on p.id = a.usuario_id
       where a.usuario_id = (select auth.uid())
         and p.ativo
         and (
           (a.almox_id = p_almox_id and a.funcao in ('supervisor', 'responsavel'))
           or (a.funcao = 'responsavel' and a.almox_id = (select pai_id from public.almoxarifados where id = p_almox_id))
         )
    )
$$;

create or replace function public.rpc_cancelar_retirada(p_id uuid, p_motivo text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_usuario uuid := interno.fn_usuario();
  v_motivo  text := interno.fn_texto(p_motivo);
  v         public.saidas;
  v_item    record;
begin
  if v_motivo is null then
    raise exception 'Informe o motivo do estorno.';
  end if;

  select * into v from public.saidas where id = p_id for update;
  if not found then
    raise exception 'Retirada não encontrada.';
  end if;
  if v.equipe_id is null then
    raise exception 'Só retirada de equipe é estornada por aqui.';
  end if;
  if v.cancelado_em is not null then
    raise exception 'Esta retirada já foi estornada.';
  end if;
  if not interno.fn_supervisiona_retirada(v.almox_id) then
    raise exception 'Só o supervisor da base, a gestão do almoxarifado ou o administrador estornam retirada.' using errcode = '42501';
  end if;

  update public.saidas
     set cancelado_em = now(), cancelado_por = v_usuario, motivo_cancelamento = v_motivo
   where id = p_id;

  for v_item in select material_id, quantidade from public.saida_itens where saida_id = p_id loop
    perform interno.fn_lancar(v.almox_id, v_item.material_id, v_item.quantidade, 'cancelamento', public.fn_hoje(), p_saida_id => p_id);
  end loop;
end;
$$;

revoke execute on all functions in schema public from public, anon;
grant execute on all functions in schema public to authenticated;
revoke execute on all functions in schema interno from public;
grant execute on function public.rpc_email_para_login(text) to service_role;
