-- ============================================================================
-- MIGRACAO: imagem nas conversas (para refletir mensagens com imagem no historico)
-- Rode UMA vez no SQL Editor do Supabase.
-- ============================================================================

alter table public.conversas
  add column if not exists image_url text;
