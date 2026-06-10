-- ============================================================================
-- MIGRACAO: proxy regional por cidade na conexao da instancia (anti-ban)
-- Rode UMA vez no SQL Editor do Supabase.
-- ============================================================================

alter table public.instances
  add column if not exists proxy_city text,
  add column if not exists proxy_state text,
  add column if not exists proxy_city_label text;
