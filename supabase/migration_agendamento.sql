-- ============================================================================
-- MIGRACAO: agendamento da 1a mensagem por lead
-- Permite deixar um lead ja pesquisado "na fila" para receber a abordagem
-- num horario escolhido. O cron /api/cron/agendados dispara quando vencer.
-- Rode UMA vez no SQL Editor do Supabase.
-- ============================================================================

alter table public.leads
  add column if not exists scheduled_send_at     timestamptz,
  add column if not exists scheduled_kind        text,
  add column if not exists scheduled_message_id  uuid,
  add column if not exists scheduled_instance_id uuid references public.instances(id) on delete set null;

-- so aceita 'ai' (1a mensagem personalizada por IA) ou 'message' (modelo salvo)
do $$ begin
  alter table public.leads
    add constraint leads_scheduled_kind_chk
    check (scheduled_kind is null or scheduled_kind in ('ai','message'));
exception when duplicate_object then null; end $$;

-- indice parcial: o cron varre so os leads com agendamento pendente
create index if not exists leads_scheduled_idx
  on public.leads(scheduled_send_at)
  where scheduled_send_at is not null;
