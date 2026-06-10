-- ============================================================================
-- MIGRACAO: valor do negocio nos leads (usado no CRM)
-- Rode UMA vez no SQL Editor do Supabase.
-- ============================================================================

alter table public.leads
  add column if not exists deal_value numeric;
