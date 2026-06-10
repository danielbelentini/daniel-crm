-- ============================================================================
-- MIGRACAO: link do agente de briefing por perfil (cada nicho com o seu)
-- Rode UMA vez no SQL Editor do Supabase.
-- ============================================================================

alter table public.perfis
  add column if not exists briefing_link text; -- URL do agente de briefing usado no fechamento
