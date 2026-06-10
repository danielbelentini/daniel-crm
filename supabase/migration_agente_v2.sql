-- ============================================================================
-- MIGRACAO: configuracoes do agente de IA (notificacao + realismo)
-- Rode UMA vez no SQL Editor do Supabase (depois de migration_settings.sql).
-- ============================================================================

alter table public.user_settings
  add column if not exists notify_phone     text,                        -- seu WhatsApp p/ avisos de lead quente
  add column if not exists notify_handoff   boolean not null default true, -- avisar quando lead chega no briefing
  add column if not exists debounce_seconds integer not null default 8,   -- agrupa bolhas antes de responder
  add column if not exists humanize         boolean not null default true; -- simula "digitando" + atraso humano
