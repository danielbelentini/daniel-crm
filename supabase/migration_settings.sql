-- ============================================================================
-- MIGRACAO: configuracoes anti-ban por usuario (antes ficavam no env)
-- Rode UMA vez no SQL Editor do Supabase.
-- ============================================================================

create table if not exists public.user_settings (
  user_id          uuid primary key references auth.users(id) on delete cascade,
  daily_send_limit integer not null default 80,   -- envios por instancia/dia
  send_start_hour  integer not null default 8,     -- inicio do horario de envio (BRT)
  send_end_hour    integer not null default 20,    -- fim do horario de envio (BRT)
  min_delay_ms     integer not null default 2500,  -- intervalo minimo entre envios
  max_delay_ms     integer not null default 6000,  -- intervalo maximo entre envios
  followup_delay_hours integer not null default 24,-- horas ate o 1o follow-up
  followup_max     integer not null default 3,     -- maximo de follow-ups por lead
  updated_at       timestamptz not null default now()
);

alter table public.user_settings enable row level security;

drop policy if exists "own settings" on public.user_settings;
create policy "own settings" on public.user_settings
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

drop trigger if exists trg_user_settings_updated on public.user_settings;
create trigger trg_user_settings_updated before update on public.user_settings
  for each row execute function public.set_updated_at();
