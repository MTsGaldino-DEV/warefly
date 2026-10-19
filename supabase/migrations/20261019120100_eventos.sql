-- =====================================================================
-- Warefly · Log de eventos (19/10/2026)
--
-- Tudo o que muda de estado deixa uma linha em public.eventos: quem fez,
-- quando, em qual documento e local, um resumo em português e os
-- detalhes (itens com quantidades). Serve ao histórico de cada
-- solicitação, despacho, retirada, contagem e reserva, à aba Logs da
-- Administração e ao histórico de inventários.
--
-- Os eventos nascem de gatilhos nas tabelas, não das RPCs: qualquer
-- caminho que mude o estado registra. Os documentos com itens usam
-- gatilho de restrição adiado (roda no commit), para ler os itens
-- gravados depois do cabeçalho. O log é só inserção: não muda, não apaga.
-- =====================================================================

create table public.eventos (
  id              bigint generated always as identity primary key,
  ocorrido_em     timestamptz not null default now(),
  ator_id         uuid,
  ator_nome       text not null,
  acao            text not null,
  entidade        text not null,
  entidade_id     uuid,
  relacionado_id  uuid,
  codigo          text,
  almox_id        uuid references public.almoxarifados (id),
  destino_id      uuid references public.almoxarifados (id),
  resumo          text not null,
  detalhes        jsonb not null default '{}'::jsonb,
  busca           text generated always as (
                    lower(acao || ' ' || resumo || ' ' || coalesce(codigo, '') || ' ' || ator_nome || ' ' || detalhes::text)
                  ) stored,
  constraint eventos_entidade_ck check (entidade in (
    'solicitacao', 'despacho', 'retirada', 'saida', 'inventario', 'reserva', 'usuario', 'equipe', 'material'))
);

comment on table public.eventos is
  'Log de tudo o que muda de estado. Gravado por gatilho; só inserção. ator_id sem chave estrangeira de propósito: o log fica mesmo se o usuário sair.';
comment on column public.eventos.relacionado_id is
  'Outro documento a que o evento pertence (ex.: a solicitação do despacho), para o histórico de cada um.';

create index eventos_ocorrido_idx on public.eventos (ocorrido_em desc, id desc);
create index eventos_entidade_idx on public.eventos (entidade_id);
create index eventos_relacionado_idx on public.eventos (relacionado_id) where relacionado_id is not null;
create index eventos_almox_idx on public.eventos (almox_id, ocorrido_em desc);
create index eventos_tipo_idx on public.eventos (entidade, ocorrido_em desc);

create or replace function interno.tg_eventos_imutavel()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  raise exception 'O log de eventos não pode ser alterado nem apagado.';
end;
$$;

create trigger eventos_imutavel before update or delete on public.eventos
  for each row execute function interno.tg_eventos_imutavel();
create trigger eventos_imutavel_truncate before truncate on public.eventos
  for each statement execute function interno.tg_eventos_imutavel();

-- Admin e gestora veem tudo. Os demais: o que é do local que veem (o
-- operador do 211 vê todas as bases); usuários só admin e gestora.
alter table public.eventos enable row level security;
create policy eventos_select on public.eventos
  for select to authenticated
  using (
    public.fn_eh_admin() or public.fn_eh_gestora()
    or (entidade <> 'usuario' and (
          public.fn_eh_operador_regional()
          or (almox_id is not null and public.fn_pode_ver(almox_id))
          or (destino_id is not null and public.fn_pode_ver(destino_id))))
  );
revoke all on public.eventos from anon, authenticated;
grant select on public.eventos to authenticated;

-- ---------------------------------------------------------------------
-- Apoio
-- ---------------------------------------------------------------------
create or replace function interno.fn_evento(
  p_acao        text,
  p_entidade    text,
  p_entidade_id uuid,
  p_codigo      text,
  p_almox       uuid,
  p_destino     uuid,
  p_resumo      text,
  p_detalhes    jsonb default '{}'::jsonb,
  p_relacionado uuid default null
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_ator uuid := auth.uid();
begin
  insert into public.eventos (ator_id, ator_nome, acao, entidade, entidade_id, relacionado_id, codigo, almox_id, destino_id, resumo, detalhes)
  values (v_ator,
          coalesce((select nome from public.perfis where id = v_ator), 'Sistema'),
          p_acao, p_entidade, p_entidade_id, p_relacionado, p_codigo, p_almox, p_destino, p_resumo,
          coalesce(p_detalhes, '{}'::jsonb));
end;
$$;

create or replace function interno.fn_local(p_almox uuid)
returns text
language sql
stable
security definer
set search_path = ''
as $$ select coalesce((select codigo from public.almoxarifados where id = p_almox), '?') $$;

create or replace function interno.fn_qtd(p numeric)
returns text
language sql
immutable
set search_path = ''
as $$ select case when p::text like '%.%' then rtrim(rtrim(p::text, '0'), '.') else p::text end $$;

create or replace function interno.fn_plural(p_n integer, p_um text, p_varios text)
returns text
language sql
immutable
set search_path = ''
as $$ select p_n || ' ' || case when p_n = 1 then p_um else p_varios end $$;

create or replace function interno.fn_itens_pedido(p_pedido uuid)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(jsonb_agg(jsonb_build_object(
           'codigo', m.codigo_sap, 'descricao', m.descricao, 'unidade', m.unidade,
           'solicitado', i.qtd_solicitada, 'aprovado', i.qtd_aprovada, 'motivo', i.motivo_corte)
           order by m.descricao), '[]'::jsonb)
    from public.pedido_itens i join public.materiais m on m.id = i.material_id
   where i.pedido_id = p_pedido
$$;

create or replace function interno.fn_itens_remessa(p_remessa uuid)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(jsonb_agg(jsonb_strip_nulls(jsonb_build_object(
           'codigo', m.codigo_sap, 'descricao', m.descricao, 'unidade', m.unidade,
           'enviado', i.qtd_enviada, 'recebido', i.qtd_recebida, 'divergencia', i.motivo_divergencia))
           order by m.descricao), '[]'::jsonb)
    from public.remessa_itens i join public.materiais m on m.id = i.material_id
   where i.remessa_id = p_remessa
$$;

create or replace function interno.fn_itens_saida(p_saida uuid)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(jsonb_agg(jsonb_build_object(
           'codigo', m.codigo_sap, 'descricao', m.descricao, 'unidade', m.unidade, 'qtd', i.quantidade)
           order by m.descricao), '[]'::jsonb)
    from public.saida_itens i join public.materiais m on m.id = i.material_id
   where i.saida_id = p_saida
$$;

create or replace function interno.fn_itens_ajuste(p_ajuste uuid)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(jsonb_agg(jsonb_build_object(
           'codigo', m.codigo_sap, 'descricao', m.descricao, 'unidade', m.unidade,
           'sistema', i.saldo_sistema, 'contado', i.qtd_contada, 'diferenca', i.diferenca)
           order by m.descricao), '[]'::jsonb)
    from public.ajuste_itens i join public.materiais m on m.id = i.material_id
   where i.ajuste_id = p_ajuste
$$;

-- ---------------------------------------------------------------------
-- Solicitação (pedido)
-- ---------------------------------------------------------------------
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

create constraint trigger pedidos_evento
  after insert or update of status on public.pedidos
  deferrable initially deferred
  for each row execute function interno.tg_evento_pedido();

-- ---------------------------------------------------------------------
-- Despacho e entrada (remessa)
-- ---------------------------------------------------------------------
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

  if tg_op = 'INSERT' then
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

create constraint trigger remessas_evento
  after insert or update of status, recebido_registrado_em on public.remessas
  deferrable initially deferred
  for each row execute function interno.tg_evento_remessa();

-- ---------------------------------------------------------------------
-- Retirada e saída
-- ---------------------------------------------------------------------
create or replace function interno.tg_evento_saida()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_itens  jsonb := interno.fn_itens_saida(new.id);
  v_n      integer;
  v_cod    text := coalesce(new.codigo, 'SAI-' || new.numero);
  v_equipe text;
begin
  v_n := jsonb_array_length(v_itens);
  select nome into v_equipe from public.equipes where id = new.equipe_id;
  if new.equipe_id is not null then
    perform interno.fn_evento('retirada.registrada', 'retirada', new.id, v_cod, new.almox_id, null,
      'Retirada ' || v_cod || ' em ' || interno.fn_local(new.almox_id) || ': '
        || coalesce(new.retirado_por_nome, 'sem nome') || coalesce(' (mat. ' || new.retirado_por_matricula || ')', '')
        || coalesce(', equipe ' || v_equipe, '') || ', ' || interno.fn_plural(v_n, 'material', 'materiais'),
      jsonb_strip_nulls(jsonb_build_object('equipe', v_equipe, 'equipe_id', new.equipe_id,
                                           'retirado_por', new.retirado_por_nome, 'matricula', new.retirado_por_matricula,
                                           'observacao', new.observacao, 'itens', v_itens)));
  else
    perform interno.fn_evento('saida.registrada', 'saida', new.id, v_cod, new.almox_id, null,
      'Saída ' || v_cod || ' em ' || interno.fn_local(new.almox_id) || ' (' || new.motivo || '), '
        || interno.fn_plural(v_n, 'material', 'materiais'),
      jsonb_strip_nulls(jsonb_build_object('motivo', new.motivo, 'justificativa', new.justificativa,
                                           'observacao', new.observacao, 'itens', v_itens)));
  end if;
  return null;
end;
$$;

create constraint trigger saidas_evento
  after insert on public.saidas
  deferrable initially deferred
  for each row execute function interno.tg_evento_saida();

-- ---------------------------------------------------------------------
-- Guia assinada e foto do despacho
-- ---------------------------------------------------------------------
create or replace function interno.tg_evento_guia()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  r public.remessas;
  s public.saidas;
begin
  if new.remessa_id is not null then
    select * into r from public.remessas where id = new.remessa_id;
    perform interno.fn_evento('guia.anexada', 'despacho', r.id, coalesce(r.codigo, 'REM-' || r.numero), r.origem_id, r.destino_id,
      'Guia assinada anexada ao despacho ' || coalesce(r.codigo, 'REM-' || r.numero) || ' (' || new.formato || ')',
      jsonb_build_object('arquivo', new.caminho, 'formato', new.formato), r.pedido_id);
  else
    select * into s from public.saidas where id = new.saida_id;
    perform interno.fn_evento('guia.anexada', case when s.equipe_id is null then 'saida' else 'retirada' end,
      s.id, coalesce(s.codigo, 'SAI-' || s.numero), s.almox_id, null,
      'Guia assinada anexada à retirada ' || coalesce(s.codigo, 'SAI-' || s.numero) || ' (' || new.formato || ')',
      jsonb_build_object('arquivo', new.caminho, 'formato', new.formato));
  end if;
  return null;
end;
$$;

create trigger guias_assinadas_evento
  after insert on public.guias_assinadas
  for each row execute function interno.tg_evento_guia();

create or replace function interno.tg_evento_foto_despacho()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  r public.remessas;
begin
  select * into r from public.remessas where id = new.remessa_id;
  perform interno.fn_evento('despacho.foto', 'despacho', r.id, coalesce(r.codigo, 'REM-' || r.numero), r.origem_id, r.destino_id,
    'Foto do material anexada ao despacho ' || coalesce(r.codigo, 'REM-' || r.numero),
    jsonb_build_object('arquivo', new.caminho), r.pedido_id);
  return null;
end;
$$;

create trigger remessa_fotos_evento
  after insert on public.remessa_fotos
  for each row execute function interno.tg_evento_foto_despacho();

-- ---------------------------------------------------------------------
-- Divergência
-- ---------------------------------------------------------------------
create or replace function interno.tg_evento_divergencia()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  r   public.remessas;
  v_m text;
begin
  select rm.* into r from public.remessa_itens ri join public.remessas rm on rm.id = ri.remessa_id where ri.id = new.remessa_item_id;
  select m.descricao into v_m from public.remessa_itens ri join public.materiais m on m.id = ri.material_id where ri.id = new.remessa_item_id;
  if tg_table_name = 'divergencia_justificativas' then
    perform interno.fn_evento('divergencia.justificada', 'despacho', r.id, coalesce(r.codigo, 'REM-' || r.numero), r.origem_id, r.destino_id,
      'Divergência justificada em ' || v_m || ': ' || new.justificativa,
      jsonb_build_object('material', v_m, 'justificativa', new.justificativa), r.pedido_id);
  else
    perform interno.fn_evento('divergencia.tratada', 'despacho', r.id, coalesce(r.codigo, 'REM-' || r.numero), r.origem_id, r.destino_id,
      'Divergência tratada em ' || v_m || ': ' || replace(new.tipo::text, '_', ' ') || ' de ' || interno.fn_qtd(new.quantidade)
        || ' · ' || new.justificativa,
      jsonb_build_object('material', v_m, 'tipo', new.tipo, 'quantidade', new.quantidade, 'justificativa', new.justificativa),
      r.pedido_id);
  end if;
  return null;
end;
$$;

create trigger divergencia_justificativas_evento
  after insert on public.divergencia_justificativas
  for each row execute function interno.tg_evento_divergencia();
create trigger divergencia_tratamentos_evento
  after insert on public.divergencia_tratamentos
  for each row execute function interno.tg_evento_divergencia();

-- ---------------------------------------------------------------------
-- Contagem de inventário e ajuste
-- ---------------------------------------------------------------------
create or replace function interno.tg_evento_contagem()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_local text := interno.fn_local(new.almox_id);
  v_itens jsonb;
  v_n     integer;
  v_dif   integer;
begin
  if tg_op = 'INSERT' then
    perform interno.fn_evento('inventario.aberto', 'inventario', new.id, new.codigo, new.almox_id, null,
      'Contagem ' || new.codigo || ' aberta em ' || v_local,
      jsonb_strip_nulls(jsonb_build_object('observacao', new.observacao)));
    return null;
  end if;
  if old.status is not distinct from new.status then
    return null;
  end if;

  if new.status = 'enviada' then
    select count(*) into v_n from public.contagem_itens where contagem_id = new.id;
    perform interno.fn_evento('inventario.enviado', 'inventario', new.id, new.codigo, new.almox_id, null,
      'Contagem ' || new.codigo || ' enviada para aprovação com ' || interno.fn_plural(v_n, 'material contado', 'materiais contados'));
  elsif new.status = 'aberta' and old.status = 'enviada' then
    perform interno.fn_evento('inventario.devolvido', 'inventario', new.id, new.codigo, new.almox_id, null,
      'Contagem ' || new.codigo || ' devolvida para recontagem: ' || coalesce(new.motivo_devolucao, 'sem motivo'),
      jsonb_strip_nulls(jsonb_build_object('motivo', new.motivo_devolucao)));
  elsif new.status = 'aprovada' then
    v_itens := interno.fn_itens_ajuste(new.ajuste_id);
    v_n := jsonb_array_length(v_itens);
    select count(*) into v_dif from jsonb_array_elements(v_itens) x where (x ->> 'diferenca')::numeric <> 0;
    perform interno.fn_evento('inventario.aprovado', 'inventario', new.id, new.codigo, new.almox_id, null,
      'Contagem ' || new.codigo || ' aprovada em ' || v_local || ': ' || interno.fn_plural(v_n, 'material contado', 'materiais contados')
        || ', ' || v_dif || ' com diferença',
      jsonb_build_object('itens', v_itens, 'aberta_em', new.aberta_em), new.ajuste_id);
  elsif new.status = 'cancelada' then
    perform interno.fn_evento('inventario.cancelado', 'inventario', new.id, new.codigo, new.almox_id, null,
      'Contagem ' || new.codigo || ' cancelada: ' || coalesce(new.motivo_cancelamento, 'sem motivo'),
      jsonb_strip_nulls(jsonb_build_object('motivo', new.motivo_cancelamento)));
  end if;
  return null;
end;
$$;

create constraint trigger contagens_evento
  after insert or update of status on public.contagens
  deferrable initially deferred
  for each row execute function interno.tg_evento_contagem();

-- Ajuste lançado fora da contagem (Administração › Inventário).
create or replace function interno.tg_evento_ajuste()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_itens jsonb;
  v_n     integer;
  v_dif   integer;
begin
  if exists (select 1 from public.contagens where ajuste_id = new.id) then
    return null;
  end if;
  v_itens := interno.fn_itens_ajuste(new.id);
  v_n := jsonb_array_length(v_itens);
  select count(*) into v_dif from jsonb_array_elements(v_itens) x where (x ->> 'diferenca')::numeric <> 0;
  perform interno.fn_evento('inventario.lancado', 'inventario', new.id, 'AJ-' || new.numero, new.almox_id, null,
    case when new.tipo = 'implantacao' then 'Saldo inicial' else 'Inventário' end || ' lançado em ' || interno.fn_local(new.almox_id)
      || ': ' || interno.fn_plural(v_n, 'material', 'materiais') || ', ' || v_dif || ' com diferença',
    jsonb_build_object('tipo', new.tipo, 'justificativa', new.justificativa, 'data', new.data_ocorrencia, 'itens', v_itens));
  return null;
end;
$$;

create constraint trigger ajustes_evento
  after insert on public.ajustes
  deferrable initially deferred
  for each row execute function interno.tg_evento_ajuste();

-- ---------------------------------------------------------------------
-- Reserva CEMIG
-- ---------------------------------------------------------------------
create or replace function interno.tg_evento_reserva()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_n integer;
begin
  if tg_op = 'INSERT' then
    select count(*) into v_n from public.reserva_itens where reserva_id = new.id;
    perform interno.fn_evento('reserva.importada', 'reserva', new.id, new.numero, null, null,
      'Reserva ' || new.numero || ' importada do SAP com ' || interno.fn_plural(v_n, 'material', 'materiais'));
  elsif old.arquivada_em is null and new.arquivada_em is not null then
    perform interno.fn_evento('reserva.arquivada', 'reserva', new.id, new.numero, null, null,
      'Reserva ' || new.numero || ' arquivada: ' || new.motivo_arquivamento,
      jsonb_build_object('motivo', new.motivo_arquivamento));
  elsif old.arquivada_em is not null and new.arquivada_em is null then
    perform interno.fn_evento('reserva.reativada', 'reserva', new.id, new.numero, null, null,
      'Reserva ' || new.numero || ' reativada');
  end if;
  return null;
end;
$$;

create constraint trigger reservas_evento
  after insert or update of arquivada_em on public.reservas
  deferrable initially deferred
  for each row execute function interno.tg_evento_reserva();

-- ---------------------------------------------------------------------
-- Cadastros: usuário, atribuição, equipe, material
-- ---------------------------------------------------------------------
create or replace function interno.tg_evento_perfil()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_mudou text[] := '{}';
begin
  if tg_op = 'INSERT' then
    perform interno.fn_evento('usuario.criado', 'usuario', new.id, coalesce(new.matricula, new.email), null, null,
      'Usuário ' || new.nome || ' criado (' || new.papel || ')',
      jsonb_strip_nulls(jsonb_build_object('nome', new.nome, 'email', new.email, 'matricula', new.matricula, 'papel', new.papel)));
    return null;
  end if;
  if old.nome is distinct from new.nome then v_mudou := v_mudou || ('nome: ' || old.nome || ' → ' || new.nome); end if;
  if old.matricula is distinct from new.matricula then
    v_mudou := v_mudou || ('matrícula: ' || coalesce(old.matricula, '—') || ' → ' || coalesce(new.matricula, '—'));
  end if;
  if old.papel is distinct from new.papel then v_mudou := v_mudou || ('papel: ' || old.papel || ' → ' || new.papel); end if;
  if old.ativo is distinct from new.ativo then v_mudou := v_mudou || (case when new.ativo then 'reativado' else 'desativado' end); end if;
  if cardinality(v_mudou) = 0 then
    return null;
  end if;
  perform interno.fn_evento('usuario.alterado', 'usuario', new.id, coalesce(new.matricula, new.email), null, null,
    'Usuário ' || new.nome || ' alterado: ' || array_to_string(v_mudou, '; '),
    jsonb_build_object('mudancas', to_jsonb(v_mudou)));
  return null;
end;
$$;

create trigger perfis_evento
  after insert or update of nome, matricula, papel, ativo on public.perfis
  for each row execute function interno.tg_evento_perfil();

create or replace function interno.tg_evento_atribuicao()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  a      record;
  v_nome text;
begin
  if tg_op = 'INSERT' then a := new; else a := old; end if;
  select nome into v_nome from public.perfis where id = a.usuario_id;
  -- Usuário apagado: as atribuições saem em cascata, sem evento à parte.
  if v_nome is null then
    return null;
  end if;
  perform interno.fn_evento('usuario.atribuicao', 'usuario', a.usuario_id, null, a.almox_id, null,
    v_nome || case when tg_op = 'INSERT' then ' passou a ser ' else ' deixou de ser ' end
      || a.funcao || ' em ' || interno.fn_local(a.almox_id),
    jsonb_build_object('funcao', a.funcao, 'operacao', lower(tg_op)));
  return null;
end;
$$;

create trigger atribuicoes_evento
  after insert or delete on public.atribuicoes
  for each row execute function interno.tg_evento_atribuicao();

create or replace function interno.tg_evento_equipe()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_mudou text[] := '{}';
begin
  if tg_op = 'INSERT' then
    perform interno.fn_evento('equipe.criada', 'equipe', new.id, new.nome, new.origem_id, null,
      'Equipe ' || new.nome || ' cadastrada' || coalesce(' · origem ' || interno.fn_local(new.origem_id), ''));
    return null;
  end if;
  if old.nome is distinct from new.nome then v_mudou := v_mudou || ('nome: ' || old.nome || ' → ' || new.nome); end if;
  if old.origem_id is distinct from new.origem_id then
    v_mudou := v_mudou || ('origem: ' || case when old.origem_id is null then '—' else interno.fn_local(old.origem_id) end || ' → '
                                      || case when new.origem_id is null then '—' else interno.fn_local(new.origem_id) end);
  end if;
  if old.frota is distinct from new.frota then
    v_mudou := v_mudou || ('placa: ' || coalesce(old.frota, '—') || ' → ' || coalesce(new.frota, '—'));
  end if;
  if old.ativa is distinct from new.ativa then v_mudou := v_mudou || (case when new.ativa then 'reativada' else 'desativada' end); end if;
  if cardinality(v_mudou) = 0 then
    return null;
  end if;
  perform interno.fn_evento('equipe.alterada', 'equipe', new.id, new.nome, coalesce(new.origem_id, old.origem_id), null,
    'Equipe ' || new.nome || ' alterada: ' || array_to_string(v_mudou, '; '),
    jsonb_build_object('mudancas', to_jsonb(v_mudou)));
  return null;
end;
$$;

create trigger equipes_evento
  after insert or update of nome, origem_id, frota, ativa on public.equipes
  for each row execute function interno.tg_evento_equipe();

create or replace function interno.tg_evento_material()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform interno.fn_evento('material.cadastrado', 'material', new.id, new.codigo_sap, null, null,
    'Material ' || new.codigo_sap || ' · ' || new.descricao || ' cadastrado (' || new.unidade || ')');
  return null;
end;
$$;

create trigger materiais_evento
  after insert on public.materiais
  for each row execute function interno.tg_evento_material();

-- ---------------------------------------------------------------------
-- Privilégios
-- ---------------------------------------------------------------------
revoke execute on all functions in schema public from public, anon;
grant execute on all functions in schema public to authenticated;
revoke execute on all functions in schema interno from public;
grant execute on function public.rpc_email_para_login(text) to service_role;
