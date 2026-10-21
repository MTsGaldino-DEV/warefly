-- =====================================================================
-- Warefly · Zerar depois da apresentação (19/10/2026)
--
-- Tira os dados fictícios de 2026-10-19_dados_demonstracao.sql e deixa o
-- banco pronto para o teste em campo. Rodar como postgres (SQL Editor ou
-- psql). Tudo numa transação: se algo falhar, nada é apagado.
--
-- Fica:  locais, unidades, configurações, motivos padrão, grupos dos
--        supervisores (sem supervisor definido) e os admins reais.
-- Sai:   toda a operação (solicitações, despachos, retiradas, ajustes,
--        movimentações, divergências, guias, fotos, contagens, reservas,
--        mínimos e kit do carro),
--        o log de eventos, materiais, equipes, os usuários de
--        demonstração (@warefly.test, inclusive o admin de exemplo) e os
--        demais usuários que não são admin. A numeração SOL-/DSP-/INV-
--        recomeça do 00001.
--
-- Os arquivos de exemplo no Storage (buckets "guias", "despachos" e
-- "recebimentos") saem pelo painel: o Supabase não deixa apagar arquivo
-- do Storage por SQL.
-- =====================================================================

begin;

-- Trava: precisa sobrar um admin real ativo.
do $$
begin
  if not exists (select 1 from public.perfis where papel = 'admin' and ativo and email not like '%@warefly.test') then
    raise exception 'Nenhum admin real ativo. Nada foi apagado. Defina um admin e rode de novo.';
  end if;
end;
$$;

-- O livro-razão e o log bloqueiam truncate de propósito. Libera só nesta transação.
alter table public.movimentacoes disable trigger movimentacoes_imutavel_truncate;
alter table public.eventos disable trigger eventos_imutavel_truncate;

-- Sem "cascade": se alguma tabela dependente ficar de fora, o truncate falha
-- em vez de apagar algo sem aviso.
truncate table
  public.movimentacoes,
  public.seriais_movimentados,
  public.consumos_equipe,
  public.guias_assinadas,
  public.remessa_fotos,
  public.divergencia_justificativas,
  public.divergencia_tratamentos,
  public.remessa_itens,
  public.remessas,
  public.pedido_itens,
  public.pedidos,
  public.saida_itens,
  public.saidas,
  public.contagem_itens,
  public.contagens,
  public.ajuste_itens,
  public.ajustes,
  public.reserva_itens,
  public.reservas,
  public.kit_minimo,
  public.equipe_minimos,
  public.minimos_local,
  public.equipe_membros,
  public.equipe_locais,
  public.equipes,
  public.materiais
  restart identity;

alter table public.movimentacoes enable trigger movimentacoes_imutavel_truncate;

truncate table interno.numeracao;

-- Grupos ficam (o mapa precisa deles); supervisor e operador de base são
-- definidos de novo com os usuários reais.
update public.grupos set supervisor_id = null, operador_base_id = null;

update public.configuracoes
   set atualizado_por = null
 where atualizado_por is not null
   and atualizado_por not in (select id from public.perfis where papel = 'admin' and email not like '%@warefly.test');

-- Usuários de demonstração e os que não são admin. Perfis e atribuições
-- saem junto (on delete cascade a partir de auth.users).
delete from auth.users u
 where u.email like '%@warefly.test'
    or not exists (select 1 from public.perfis p where p.id = u.id and p.papel = 'admin');

-- O log recomeça vazio, depois de apagar os usuários (que também gravam evento).
truncate table public.eventos restart identity;
alter table public.eventos enable trigger eventos_imutavel_truncate;

commit;

-- Conferência: operação zerada; ficam locais, unidades, configurações, grupos e admins.
select 'almoxarifados' as tabela, count(*) from public.almoxarifados
union all select 'unidades', count(*) from public.unidades
union all select 'grupos', count(*) from public.grupos
union all select 'usuarios', count(*) from public.perfis
union all select 'materiais', count(*) from public.materiais
union all select 'equipes', count(*) from public.equipes
union all select 'pedidos', count(*) from public.pedidos
union all select 'remessas', count(*) from public.remessas
union all select 'saidas', count(*) from public.saidas
union all select 'contagens', count(*) from public.contagens
union all select 'reservas', count(*) from public.reservas
union all select 'motivos', count(*) from public.motivos_reducao
union all select 'eventos', count(*) from public.eventos
union all select 'movimentacoes', count(*) from public.movimentacoes;
