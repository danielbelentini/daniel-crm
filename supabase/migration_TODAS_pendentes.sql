-- ============================================================================
-- RODE TUDO DE UMA VEZ no SQL Editor do Supabase. Seguro reexecutar.
-- Junta: settings, agente_v2, perfil_briefing, perfil_sales_example, fase_funil
-- ============================================================================

-- 1) user_settings (config anti-ban + agente) -------------------------------
create table if not exists public.user_settings (
  user_id              uuid primary key references auth.users(id) on delete cascade,
  daily_send_limit     integer not null default 80,
  send_start_hour      integer not null default 8,
  send_end_hour        integer not null default 20,
  min_delay_ms         integer not null default 2500,
  max_delay_ms         integer not null default 6000,
  followup_delay_hours integer not null default 24,
  followup_max         integer not null default 3,
  notify_phone         text,
  notify_handoff       boolean not null default true,
  debounce_seconds     integer not null default 8,
  humanize             boolean not null default true,
  updated_at           timestamptz not null default now()
);

-- caso a tabela ja existisse sem as colunas do agente:
alter table public.user_settings
  add column if not exists notify_phone     text,
  add column if not exists notify_handoff   boolean not null default true,
  add column if not exists debounce_seconds integer not null default 8,
  add column if not exists humanize         boolean not null default true;

alter table public.user_settings enable row level security;
drop policy if exists "own settings" on public.user_settings;
create policy "own settings" on public.user_settings
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);
drop trigger if exists trg_user_settings_updated on public.user_settings;
create trigger trg_user_settings_updated before update on public.user_settings
  for each row execute function public.set_updated_at();

-- 2) perfis: link de briefing + exemplo de venda ----------------------------
alter table public.perfis
  add column if not exists briefing_link text,
  add column if not exists sales_example text;

-- 3) leads: fase do funil (maquina de estados do agente) ---------------------
alter table public.leads
  add column if not exists fase_funil text;
