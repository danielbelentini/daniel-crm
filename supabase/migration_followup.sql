-- ============================================================================
-- MIGRACAO: follow-up automatico
-- Conta quantos follow-ups ja foram enviados para cada lead.
-- Rode UMA vez no SQL Editor do Supabase.
-- ============================================================================

alter table public.leads
  add column if not exists followup_count integer not null default 0;
