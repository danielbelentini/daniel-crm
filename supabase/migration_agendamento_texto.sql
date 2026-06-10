-- ============================================================================
-- MIGRACAO: agendar mensagem digitada manualmente (texto livre)
-- Permite agendar a 1a mensagem com um texto escrito na hora (com ou sem ajuda
-- da IA), alem dos modos 'ai' e 'message' que ja existiam.
-- Rode UMA vez no SQL Editor do Supabase.
-- ============================================================================

alter table public.leads
  add column if not exists scheduled_text text;

-- libera o novo tipo 'text' no agendamento (alem de 'ai' e 'message')
do $$ begin
  alter table public.leads drop constraint if exists leads_scheduled_kind_chk;
exception when undefined_object then null; end $$;

do $$ begin
  alter table public.leads
    add constraint leads_scheduled_kind_chk
    check (scheduled_kind is null or scheduled_kind in ('ai','message','text'));
exception when duplicate_object then null; end $$;
