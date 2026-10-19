-- =====================================================================
-- Warefly · Ajustes da apresentação de 19/10/2026
--
-- 1. Motivos padrão: os de redução voltam se tiverem sido apagados e
--    entram os de cancelamento da solicitação (coluna "uso").
-- 2. Reserva CEMIG arquivada: quando a reserva sai do GDIS, quem cuida
--    das reservas arquiva (com motivo) e ela some da carteira ativa.
-- 3. Foto do material despachado: bucket privado "despachos" e o
--    registro de cada foto (remessa_fotos), por RPC.
-- =====================================================================

-- ---------------------------------------------------------------------
-- 1. Motivos padrão
-- ---------------------------------------------------------------------
alter table public.motivos_reducao
  add column uso text not null default 'reducao';
alter table public.motivos_reducao
  add constraint motivos_reducao_uso_ck check (uso in ('reducao', 'cancelamento'));

-- "Outro" existe nos dois usos: o nome é único dentro do uso.
drop index public.motivos_reducao_descricao_uk;
create unique index motivos_reducao_descricao_uk on public.motivos_reducao (uso, lower(descricao));

comment on column public.motivos_reducao.uso is
  'reducao: corte na aprovação da solicitação; cancelamento: cancelamento da solicitação.';

insert into public.motivos_reducao (uso, descricao, exige_texto, ordem)
select v.uso, v.descricao, v.exige_texto, v.ordem
  from (values
    ('reducao',      'Sem saldo no 211',                         false, 10),
    ('reducao',      'Excede consumo histórico',                 false, 20),
    ('reducao',      'Base tem saldo suficiente',                false, 25),
    ('reducao',      'Material de obras',                        false, 30),
    ('reducao',      'Prioridade para outra base',               false, 40),
    ('reducao',      'Aguardando entrada do 3256',               false, 45),
    ('reducao',      'Outro',                                    true,  90),
    ('cancelamento', 'Solicitação duplicada',                    false, 10),
    ('cancelamento', 'Pedido feito para a base errada',          false, 20),
    ('cancelamento', 'Material não é mais necessário',           false, 30),
    ('cancelamento', 'Atendido por outro despacho ou retirada',  false, 40),
    ('cancelamento', 'Outro',                                    true,  90)
  ) as v (uso, descricao, exige_texto, ordem)
 where not exists (
   select 1 from public.motivos_reducao m
    where m.uso = v.uso and lower(m.descricao) = lower(v.descricao)
 );

grant insert (uso) on public.motivos_reducao to authenticated;

-- ---------------------------------------------------------------------
-- 2. Reserva arquivada
-- ---------------------------------------------------------------------
alter table public.reservas
  add column arquivada_em         timestamptz,
  add column arquivada_por        uuid references public.perfis (id),
  add column motivo_arquivamento  text;
alter table public.reservas
  add constraint reservas_arquivada_ck check (
    (arquivada_em is null) = (arquivada_por is null)
    and (arquivada_em is null or nullif(btrim(motivo_arquivamento), '') is not null)
  );

comment on column public.reservas.arquivada_em is
  'Reserva que saiu do GDIS: fica no histórico, fora da carteira ativa. A importação não desarquiva.';

-- Arquiva pelo número da reserva. Quem vê as reservas arquiva
-- (admin, gestora, operador do 211).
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
  if not public.fn_ve_reservas() then
    raise exception 'Só quem cuida das reservas CEMIG arquiva reserva.' using errcode = '42501';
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
  if not public.fn_ve_reservas() then
    raise exception 'Só quem cuida das reservas CEMIG reativa reserva.' using errcode = '42501';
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
-- 3. Foto do material despachado
-- Caminho: {id da remessa}/{uuid}.{jpg|jpeg|png|webp}
-- ---------------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('despachos', 'despachos', false, 10485760, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do update
  set public = excluded.public,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

-- Remessa dona do caminho, ou nulo se o caminho foge do formato.
create or replace function public.fn_caminho_foto_despacho(p_nome text)
returns uuid
language sql
immutable
set search_path = ''
as $$
  select case
           when p_nome ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.(jpg|jpeg|png|webp)$'
           then split_part(p_nome, '/', 1)::uuid
         end
$$;

-- Quem anexa a guia do despacho também fotografa o material; vê quem vê o despacho.
-- Sem update e sem delete: foto ruim, tira outra.
create policy despachos_insert on storage.objects
  for insert to authenticated
  with check (
    bucket_id = 'despachos'
    and public.fn_caminho_foto_despacho(name) is not null
    and public.fn_pode_anexar_guia('remessa', public.fn_caminho_foto_despacho(name))
  );

create policy despachos_select on storage.objects
  for select to authenticated
  using (
    bucket_id = 'despachos'
    and public.fn_caminho_foto_despacho(name) is not null
    and public.fn_pode_ver_remessa(public.fn_caminho_foto_despacho(name))
  );

create table public.remessa_fotos (
  id          uuid primary key default gen_random_uuid(),
  remessa_id  uuid not null references public.remessas (id),
  caminho     text not null unique,
  enviada_por uuid not null references public.perfis (id),
  enviada_em  timestamptz not null default now()
);

create index remessa_fotos_remessa_idx on public.remessa_fotos (remessa_id);

comment on table public.remessa_fotos is
  'Fotos do material que saiu no despacho, tiradas por quem despacha. Só inserção, por RPC.';

alter table public.remessa_fotos enable row level security;
create policy remessa_fotos_select on public.remessa_fotos
  for select to authenticated
  using (public.fn_pode_ver_remessa(remessa_id));
revoke all on public.remessa_fotos from anon, authenticated;
grant select on public.remessa_fotos to authenticated;

-- Grava a foto que já foi enviada ao Storage. Retorna o id do registro.
create or replace function public.rpc_registrar_foto_despacho(p_remessa_id uuid, p_caminho text)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_usuario uuid := interno.fn_usuario();
  v_id      uuid;
begin
  if not exists (select 1 from public.remessas where id = p_remessa_id) then
    raise exception 'Despacho não encontrado.';
  end if;
  if not public.fn_pode_anexar_guia('remessa', p_remessa_id) then
    raise exception 'Você não opera o local deste despacho e não pode anexar foto.' using errcode = '42501';
  end if;
  if public.fn_caminho_foto_despacho(p_caminho) is distinct from p_remessa_id then
    raise exception 'A foto precisa estar na pasta do despacho. Envie a foto novamente.';
  end if;
  if not exists (select 1 from storage.objects where bucket_id = 'despachos' and name = p_caminho) then
    raise exception 'Foto não encontrada no armazenamento. Envie a foto novamente.';
  end if;
  if exists (select 1 from public.remessa_fotos where caminho = p_caminho) then
    raise exception 'Esta foto já está registrada.';
  end if;

  insert into public.remessa_fotos (remessa_id, caminho, enviada_por)
  values (p_remessa_id, p_caminho, v_usuario)
  returning id into v_id;
  return v_id;
end;
$$;

-- ---------------------------------------------------------------------
-- Privilégios
-- ---------------------------------------------------------------------
revoke execute on all functions in schema public from public, anon;
grant execute on all functions in schema public to authenticated;
revoke execute on all functions in schema interno from public;
grant execute on function public.rpc_email_para_login(text) to service_role;
