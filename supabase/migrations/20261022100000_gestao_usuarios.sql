-- =====================================================================
-- Warefly · Gestão de usuários na Administração (22/10/2026)
--
-- O administrador cria o usuário e redefine a senha pela tela, sem passar
-- pelo painel do Supabase. Os cargos continuam sendo o papel (admin) e as
-- atribuições/grupos que já existem; a tela só junta tudo num lugar.
--
-- A senha é a definitiva (não marca senha inicial): o app web ainda não tem
-- a tela de troca obrigatória, e com deve_trocar_senha nenhuma RPC roda.
-- =====================================================================

create or replace function interno.fn_exigir_admin_usuarios()
returns uuid
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_usuario uuid := interno.fn_usuario();
begin
  if not public.fn_eh_admin() then
    raise exception 'Só o administrador cadastra usuários e troca senhas.' using errcode = '42501';
  end if;
  return v_usuario;
end;
$$;

create or replace function interno.fn_checar_senha(p_senha text)
returns void
language plpgsql
immutable
set search_path = ''
as $$
begin
  if p_senha is null or length(p_senha) < 8 then
    raise exception 'A senha precisa ter pelo menos 8 caracteres.';
  end if;
  if p_senha ~ '^\s|\s$' then
    raise exception 'A senha não pode começar nem terminar com espaço.';
  end if;
end;
$$;

-- Cria o usuário no Auth; o gatilho interno.tg_novo_usuario cria o perfil
-- com o que vai em app_metadata.
create or replace function public.rpc_admin_criar_usuario(
  p_email            text,
  p_nome             text,
  p_matricula        text,
  p_matricula_cemig  text,
  p_senha            text,
  p_admin            boolean default false
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_email text := lower(btrim(coalesce(p_email, '')));
  v_papel public.papel_usuario := case when coalesce(p_admin, false) then 'admin' else 'operador' end;
  v_dados jsonb;
  v_id    uuid := gen_random_uuid();
begin
  perform interno.fn_exigir_admin_usuarios();
  if v_email !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' then
    raise exception 'Informe um e-mail válido (ex.: nome.sobrenome@engelmig.com.br).';
  end if;
  if exists (select 1 from auth.users where lower(email) = v_email) then
    raise exception 'Já existe um usuário com o e-mail %.', v_email using errcode = '23505';
  end if;
  perform interno.fn_checar_senha(p_senha);
  v_dados := interno.fn_checar_colaborador(null, p_nome, p_matricula, p_matricula_cemig, v_papel);

  insert into auth.users (instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
                          raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
                          confirmation_token, email_change, email_change_token_new, recovery_token)
  values ('00000000-0000-0000-0000-000000000000', v_id, 'authenticated', 'authenticated', v_email,
          extensions.crypt(p_senha, extensions.gen_salt('bf')), now(),
          jsonb_build_object('provider', 'email', 'providers', jsonb_build_array('email'))
            || jsonb_strip_nulls(v_dados),
          jsonb_build_object('nome', v_dados ->> 'nome'), now(), now(), '', '', '', '');
  insert into auth.identities (id, user_id, identity_data, provider, provider_id, last_sign_in_at, created_at, updated_at)
  values (gen_random_uuid(), v_id, jsonb_build_object('sub', v_id::text, 'email', v_email, 'email_verified', true),
          'email', v_id::text, null, now(), now());

  if not exists (select 1 from public.perfis where id = v_id) then
    raise exception 'O usuário foi criado sem perfil. Nada foi gravado; avise o suporte.';
  end if;
  return v_id;
end;
$$;

create or replace function public.rpc_admin_redefinir_senha(p_id uuid, p_senha text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_perfil public.perfis;
begin
  perform interno.fn_exigir_admin_usuarios();
  perform interno.fn_checar_senha(p_senha);
  select * into v_perfil from public.perfis where id = p_id;
  if not found then
    raise exception 'Usuário não encontrado.';
  end if;
  if not v_perfil.ativo then
    raise exception '% está inativo. Reative o usuário antes de trocar a senha.', v_perfil.nome;
  end if;
  update auth.users
     set encrypted_password = extensions.crypt(p_senha, extensions.gen_salt('bf')), updated_at = now()
   where id = p_id;
  update public.perfis set deve_trocar_senha = false, senha_inicial_ate = null where id = p_id;
end;
$$;

-- Situação e papel sem passar pela checagem de matrícula (admin antigo pode
-- não ter). Inativar tira a pessoa da equipe, como no rpc_salvar_colaborador.
create or replace function public.rpc_admin_situacao_usuario(p_id uuid, p_ativo boolean, p_admin boolean)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_usuario uuid := interno.fn_exigir_admin_usuarios();
  v_perfil  public.perfis;
begin
  select * into v_perfil from public.perfis where id = p_id for update;
  if not found then
    raise exception 'Usuário não encontrado.';
  end if;
  if p_id = v_usuario and (not coalesce(p_ativo, true) or not coalesce(p_admin, true)) then
    raise exception 'Você não pode inativar nem tirar o seu próprio acesso de administrador.';
  end if;
  update public.perfis
     set ativo = coalesce(p_ativo, ativo),
         papel = case when p_admin is null then papel
                      when p_admin then 'admin'::public.papel_usuario
                      else 'operador'::public.papel_usuario end
   where id = p_id;
  if p_ativo is false then
    update public.equipe_membros
       set fim = now(), desvinculado_por = v_usuario
     where colaborador_id = p_id and fim is null;
  end if;
end;
$$;

-- ---------------------------------------------------------------------
-- Privilégios
-- ---------------------------------------------------------------------
revoke execute on all functions in schema public from public, anon;
grant execute on all functions in schema public to authenticated;
revoke execute on all functions in schema interno from public;
grant execute on function public.rpc_email_para_login(text) to service_role;
