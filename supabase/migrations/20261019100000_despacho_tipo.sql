-- =====================================================================
-- Warefly · Despacho do 211 para base sem solicitação (19/10/2026)
-- Valor novo de enum fica sozinho: só pode ser usado depois do commit.
-- =====================================================================

alter type public.tipo_remessa add value if not exists 'despacho';

comment on type public.tipo_remessa is
  'atendimento: sai de um pedido; despacho: do regional para uma base sem pedido; externa: entrada do 3256; transferencia e devolucao: saem de base; reenvio: tratamento de divergência.';
