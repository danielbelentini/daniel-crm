-- ============================================================================
-- MIGRACAO: chaves de API por usuario (antes ficavam no .env)
-- Permite configurar Serper.dev e OpenAI na tela de Configuracoes.
-- O .env continua valendo como fallback quando a coluna estiver vazia.
-- Rode UMA vez no SQL Editor do Supabase.
-- ============================================================================

alter table public.user_settings
  add column if not exists serper_api_key text,
  add column if not exists openai_api_key text;
