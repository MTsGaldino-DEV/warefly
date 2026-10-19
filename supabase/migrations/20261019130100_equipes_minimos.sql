-- =====================================================================
-- Warefly · Cadastro de equipe pela tela nova e mínimos (19/10/2026)
--
-- 1. rpc_salvar_equipe_tela: a janela de equipe do Início grava tudo de
--    uma vez (código Zeus, nome, grupo, placa, base de origem, bases
--    liberadas e integrantes pela matrícula). Usa as RPCs que já existem
--    para equipe e membros; só a gestão do almoxarifado e o admin.
-- 2. Mínimos (gestora e admin, matriz de 14/10):
--    - kit_minimo: kit do carro por tipo de equipe (moto, multifuncional);
--    - equipe_minimos: ajuste de uma equipe sobre o kit do tipo;
--    - minimos_local: estoque mínimo de cada material no 211 e nas bases
--      (cores amarelo e vermelho do mapa).
--    Gravar troca a lista inteira; quantidade zero tira o material.
-- =====================================================================

-- ---------------------------------------------------------------------
-- 1. Equipe pela tela nova
-- ---------------------------------------------------------------------
create or replace function public.rpc_salvar_equipe_tela(
  p_codigo_zeus integer,
  p_nome        text,
  p_grupo_id    uuid,
  p_frota       text,
  p_origem_id   uuid,
  p_locais      uuid[],
  p_matriculas  text[],
  p_id          uuid default null
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_id       uuid;
  v_pessoas  uuid[] := '{}';
  v_nomes    text[] := '{}';
  v_mat      text;
  v_pessoa   public.perfis;
  v_outra    public.equipes;
  v_atual    uuid;
  v_origem   public.almoxarifados;
begin
  perform interno.fn_exigir_gestao_equipes();

  if coalesce(cardinality(p_matriculas), 0) = 0 then
    raise exception 'Adicione ao menos um integrante pela matrícula.';
  end if;
  foreach v_mat in array p_matriculas loop
    select * into v_pessoa from public.perfis
     where (matricula = interno.fn_normalizar_matricula(v_mat) or matricula_cemig = interno.fn_normalizar_matricula(v_mat))
       and ativo
     limit 1;
    if not found then
      raise exception 'Matrícula % não encontrada entre os colaboradores ativos.', v_mat;
    end if;
    select e.* into v_outra
      from public.equipe_membros m join public.equipes e on e.id = m.equipe_id
     where m.colaborador_id = v_pessoa.id and m.fim is null and e.id is distinct from p_id;
    if found then
      raise exception '% (mat. %) já está na equipe %. Tire de lá antes.', v_pessoa.nome, v_mat, v_outra.nome;
    end if;
    if not v_pessoa.id = any (v_pessoas) then
      v_pessoas := v_pessoas || v_pessoa.id;
      v_nomes := v_nomes || v_pessoa.nome;
    end if;
  end loop;

  select * into v_origem from public.almoxarifados where id = p_origem_id;
  if not found or v_origem.tipo not in ('regional', 'base') then
    raise exception 'Escolha a base de origem: onde a equipe inicia a jornada (ou o 211 Geral).';
  end if;
  if v_origem.tipo = 'base' and not p_origem_id = any (coalesce(p_locais, '{}')) then
    raise exception 'A base de origem % precisa estar entre as bases liberadas.', v_origem.codigo;
  end if;

  v_id := public.rpc_salvar_equipe(p_codigo_zeus, p_nome, array_to_string(v_nomes, ', '), upper(interno.fn_texto(p_frota)),
                                   p_grupo_id, p_locais, true, p_id);

  update public.equipes set origem_id = p_origem_id where id = v_id and origem_id is distinct from p_origem_id;

  -- Integrantes: sai quem não está mais na lista, entra quem é novo.
  for v_atual in
    select colaborador_id from public.equipe_membros
     where equipe_id = v_id and fim is null and not colaborador_id = any (v_pessoas)
  loop
    perform public.rpc_desvincular_membro(v_id, v_atual);
  end loop;
  foreach v_atual in array v_pessoas loop
    if not exists (select 1 from public.equipe_membros where equipe_id = v_id and colaborador_id = v_atual and fim is null) then
      perform public.rpc_vincular_membro(v_id, v_atual, true);
    end if;
  end loop;

  return v_id;
end;
$$;

-- ---------------------------------------------------------------------
-- 2. Mínimos
-- ---------------------------------------------------------------------
create table public.kit_minimo (
  tipo         public.tipo_equipe not null,
  material_id  uuid not null references public.materiais (id),
  qtd          numeric(12,3) not null check (qtd > 0),
  atualizado_por uuid references public.perfis (id),
  atualizado_em  timestamptz not null default now(),
  primary key (tipo, material_id)
);
comment on table public.kit_minimo is 'Kit mínimo do carro por tipo de equipe. Toda equipe do tipo herda; ajuste por equipe em equipe_minimos.';

create table public.equipe_minimos (
  equipe_id    uuid not null references public.equipes (id),
  material_id  uuid not null references public.materiais (id),
  qtd          numeric(12,3) not null check (qtd >= 0),
  atualizado_por uuid references public.perfis (id),
  atualizado_em  timestamptz not null default now(),
  primary key (equipe_id, material_id)
);
comment on table public.equipe_minimos is 'Ajuste de uma equipe sobre o kit do tipo. Quantidade zero tira o material do kit dessa equipe.';

create table public.minimos_local (
  almox_id     uuid not null references public.almoxarifados (id),
  material_id  uuid not null references public.materiais (id),
  qtd          numeric(12,3) not null check (qtd > 0),
  atualizado_por uuid references public.perfis (id),
  atualizado_em  timestamptz not null default now(),
  primary key (almox_id, material_id)
);
comment on table public.minimos_local is 'Estoque mínimo de cada material num local (211 ou base). Abaixo dele o mapa fica vermelho; até 20% acima, amarelo.';

alter table public.kit_minimo enable row level security;
alter table public.equipe_minimos enable row level security;
alter table public.minimos_local enable row level security;
-- Kit não é segredo: quem entra vê. Mínimo do local: quem vê o local.
create policy kit_minimo_select on public.kit_minimo for select to authenticated using (true);
create policy equipe_minimos_select on public.equipe_minimos for select to authenticated using (true);
create policy minimos_local_select on public.minimos_local for select to authenticated
  using (public.fn_eh_admin() or public.fn_eh_gestora() or public.fn_eh_operador_regional() or public.fn_pode_ver(almox_id));
revoke all on public.kit_minimo, public.equipe_minimos, public.minimos_local from anon, authenticated;
grant select on public.kit_minimo, public.equipe_minimos, public.minimos_local to authenticated;

-- Itens [{material_id, qtd}] sem material repetido nem quantidade negativa.
create or replace function interno.fn_itens_minimo(p_itens jsonb)
returns table (material_id uuid, qtd numeric)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if p_itens is null or jsonb_typeof(p_itens) <> 'array' then
    raise exception 'Lista de mínimos inválida.';
  end if;
  if exists (select 1 from jsonb_to_recordset(p_itens) as x (material_id uuid, qtd numeric) where x.qtd is null or x.qtd < 0) then
    raise exception 'Informe quantidades de zero para cima.';
  end if;
  if exists (select 1 from jsonb_to_recordset(p_itens) as x (material_id uuid, qtd numeric) group by x.material_id having count(*) > 1) then
    raise exception 'Material repetido na lista de mínimos.';
  end if;
  if exists (select 1 from jsonb_to_recordset(p_itens) as x (material_id uuid, qtd numeric)
              where not exists (select 1 from public.materiais m where m.id = x.material_id)) then
    raise exception 'Material não encontrado no catálogo.';
  end if;
  return query select x.material_id, x.qtd from jsonb_to_recordset(p_itens) as x (material_id uuid, qtd numeric);
end;
$$;

create or replace function interno.fn_exigir_gestao_minimos()
returns uuid
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_usuario uuid := interno.fn_usuario();
begin
  if not (public.fn_eh_gestora() or public.fn_eh_admin()) then
    raise exception 'Só a gestão do almoxarifado e o administrador definem mínimos.' using errcode = '42501';
  end if;
  return v_usuario;
end;
$$;

create or replace function public.rpc_definir_kit_minimo(p_tipo public.tipo_equipe, p_itens jsonb)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_usuario uuid := interno.fn_exigir_gestao_minimos();
  v_n       integer;
begin
  delete from public.kit_minimo k
   where k.tipo = p_tipo
     and not exists (select 1 from interno.fn_itens_minimo(p_itens) n where n.material_id = k.material_id and n.qtd > 0);
  insert into public.kit_minimo (tipo, material_id, qtd, atualizado_por)
  select p_tipo, n.material_id, n.qtd, v_usuario from interno.fn_itens_minimo(p_itens) n where n.qtd > 0
  on conflict (tipo, material_id) do update
    set qtd = excluded.qtd, atualizado_por = excluded.atualizado_por, atualizado_em = now()
    where public.kit_minimo.qtd is distinct from excluded.qtd;
  select count(*) into v_n from public.kit_minimo where tipo = p_tipo;

  perform interno.fn_evento('minimo.kit', 'equipe', null, 'Kit ' || p_tipo, null, null,
    'Kit mínimo do carro (' || p_tipo || ') definido com ' || interno.fn_plural(v_n, 'material', 'materiais'),
    jsonb_build_object('tipo', p_tipo, 'itens', interno.fn_itens_minimos('kit', null, p_tipo)));
  return v_n;
end;
$$;

create or replace function public.rpc_definir_minimos_equipe(p_equipe_id uuid, p_itens jsonb)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_usuario uuid := interno.fn_exigir_gestao_minimos();
  v_equipe  public.equipes;
  v_n       integer;
begin
  select * into v_equipe from public.equipes where id = p_equipe_id;
  if not found then
    raise exception 'Equipe não encontrada.';
  end if;
  delete from public.equipe_minimos e
   where e.equipe_id = p_equipe_id
     and not exists (select 1 from interno.fn_itens_minimo(p_itens) n where n.material_id = e.material_id);
  insert into public.equipe_minimos (equipe_id, material_id, qtd, atualizado_por)
  select p_equipe_id, n.material_id, n.qtd, v_usuario from interno.fn_itens_minimo(p_itens) n
  on conflict (equipe_id, material_id) do update
    set qtd = excluded.qtd, atualizado_por = excluded.atualizado_por, atualizado_em = now()
    where public.equipe_minimos.qtd is distinct from excluded.qtd;
  select count(*) into v_n from public.equipe_minimos where equipe_id = p_equipe_id;

  perform interno.fn_evento('minimo.equipe', 'equipe', p_equipe_id, v_equipe.nome, v_equipe.origem_id, null,
    'Ajuste do kit mínimo da equipe ' || v_equipe.nome || ': ' || interno.fn_plural(v_n, 'material', 'materiais'),
    jsonb_build_object('itens', interno.fn_itens_minimos('equipe', p_equipe_id, null)));
  return v_n;
end;
$$;

create or replace function public.rpc_definir_minimos_local(p_almox_id uuid, p_itens jsonb)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_usuario uuid := interno.fn_exigir_gestao_minimos();
  v_local   public.almoxarifados;
  v_n       integer;
begin
  select * into v_local from public.almoxarifados where id = p_almox_id;
  if not found or v_local.tipo not in ('regional', 'base') then
    raise exception 'Escolha o 211 ou uma base.';
  end if;
  delete from public.minimos_local m
   where m.almox_id = p_almox_id
     and not exists (select 1 from interno.fn_itens_minimo(p_itens) n where n.material_id = m.material_id and n.qtd > 0);
  insert into public.minimos_local (almox_id, material_id, qtd, atualizado_por)
  select p_almox_id, n.material_id, n.qtd, v_usuario from interno.fn_itens_minimo(p_itens) n where n.qtd > 0
  on conflict (almox_id, material_id) do update
    set qtd = excluded.qtd, atualizado_por = excluded.atualizado_por, atualizado_em = now()
    where public.minimos_local.qtd is distinct from excluded.qtd;
  select count(*) into v_n from public.minimos_local where almox_id = p_almox_id;

  perform interno.fn_evento('minimo.local', 'inventario', null, 'Mínimos ' || v_local.codigo, p_almox_id, null,
    'Estoque mínimo de ' || v_local.codigo || ' definido com ' || interno.fn_plural(v_n, 'material', 'materiais'),
    jsonb_build_object('itens', interno.fn_itens_minimos('local', p_almox_id, null)));
  return v_n;
end;
$$;

-- Itens do mínimo para o log: [{codigo, descricao, unidade, qtd}].
create or replace function interno.fn_itens_minimos(p_qual text, p_id uuid, p_tipo public.tipo_equipe)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(jsonb_agg(jsonb_build_object('codigo', m.codigo_sap, 'descricao', m.descricao, 'unidade', m.unidade, 'qtd', x.qtd)
                            order by m.descricao), '[]'::jsonb)
    from (select material_id, qtd from public.kit_minimo where p_qual = 'kit' and tipo = p_tipo
          union all select material_id, qtd from public.equipe_minimos where p_qual = 'equipe' and equipe_id = p_id
          union all select material_id, qtd from public.minimos_local where p_qual = 'local' and almox_id = p_id) x
    join public.materiais m on m.id = x.material_id
$$;

-- ---------------------------------------------------------------------
-- Privilégios
-- ---------------------------------------------------------------------
revoke execute on all functions in schema public from public, anon;
grant execute on all functions in schema public to authenticated;
revoke execute on all functions in schema interno from public;
grant execute on function public.rpc_email_para_login(text) to service_role;
