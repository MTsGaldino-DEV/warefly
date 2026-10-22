-- =====================================================================
-- Warefly · Administrador adianta o recebimento do despacho (22/10/2026)
--
-- Em casos raros, o administrador confirma um despacho como recebido e
-- conferido 100% (sem divergência) sem esperar a base confirmar
-- fisicamente. Fica registrado quem forçou e quando — bem diferente de
-- uma conferência normal, que exige foto da guia.
--
-- A aprovação de solicitação pelo admin já funciona hoje (fn_eh_admin()
-- em fn_exigir_aprovador); não precisa de nada novo para isso.
-- =====================================================================

alter table public.remessas
  add column forcado_por uuid references public.perfis (id),
  add column forcado_em  timestamptz;

alter table public.remessas drop constraint remessas_recebimento_ck;
alter table public.remessas
  add constraint remessas_recebimento_ck check (
    status = 'em_transito'::status_remessa
    or (
      data_recebimento is not null
      and nullif(btrim(conferido_por_nome), '') is not null
      and recebido_registrado_por is not null
      and recebido_registrado_em is not null
      and (
        nullif(btrim(foto_path), '') is not null
        or portador_id is not null
        or forcado_por is not null
      )
    )
  );

comment on column public.remessas.forcado_por is
  'Administrador que confirmou o despacho como recebido/conferido sem a base confirmar fisicamente (rpc_forcar_recebimento_despacho).';

create or replace function public.rpc_forcar_recebimento_despacho(p_remessa_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_usuario    uuid := interno.fn_usuario();
  v_remessa    public.remessas;
  v_itens      jsonb;
  v_divergente boolean;
begin
  if not public.fn_eh_admin() then
    raise exception 'Só o administrador adianta o recebimento de um despacho.' using errcode = '42501';
  end if;

  select * into v_remessa from public.remessas where id = p_remessa_id for update;
  if not found then
    raise exception 'Despacho não encontrado.';
  end if;
  if v_remessa.tipo = 'externa' then
    raise exception 'Remessa do almoxarifado externo já é registrada como recebida.';
  end if;
  if v_remessa.status <> 'em_transito' then
    raise exception 'O despacho % já teve o recebimento registrado.', interno.fn_doc('REM', v_remessa.numero);
  end if;

  select jsonb_agg(jsonb_build_object('material_id', ri.material_id, 'qtd_recebida', ri.qtd_enviada))
    into v_itens
    from public.remessa_itens ri
   where ri.remessa_id = p_remessa_id;

  v_divergente := interno.fn_processar_recebimento(p_remessa_id, v_remessa.destino_id, v_itens, public.fn_hoje());

  update public.remessas
     set status = case when v_divergente then 'com_divergencia' else 'encerrada' end,
         data_recebimento = public.fn_hoje(),
         conferido_por_nome = 'Confirmado pelo administrador (sem conferência física)',
         recebido_registrado_por = v_usuario,
         recebido_registrado_em = now(),
         encerrada_em = case when v_divergente then null else now() end,
         forcado_por = v_usuario,
         forcado_em = now()
   where id = p_remessa_id;

  if v_remessa.pedido_id is not null then
    update public.pedidos
       set status = case when v_divergente then 'com_divergencia'::public.status_pedido else 'encerrado' end,
           encerrado_em = case when v_divergente then null else now() end
     where id = v_remessa.pedido_id;
  end if;
end;
$$;

revoke execute on all functions in schema public from public, anon;
grant execute on all functions in schema public to authenticated;
revoke execute on all functions in schema interno from public;
grant execute on function public.rpc_email_para_login(text) to service_role;
