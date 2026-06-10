-- ============================================================================
-- MIGRACAO: exemplo de venda real por perfil (referencia de estilo p/ o agente)
-- Rode UMA vez no SQL Editor do Supabase.
-- ============================================================================

alter table public.perfis
  add column if not exists sales_example text; -- conversa real que fechou, usada como referencia de tom/perguntas
