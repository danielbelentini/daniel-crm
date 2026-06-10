-- ============================================================================
-- MIGRACAO: fase do funil de vendas por lead (maquina de estados do agente)
-- Rode UMA vez no SQL Editor do Supabase.
-- ============================================================================

alter table public.leads
  add column if not exists fase_funil text; -- ABERTURA/VALIDACAO_1..3/VALOR/MODELOS/FECHAMENTO/BRIEFING/PERDIDO
