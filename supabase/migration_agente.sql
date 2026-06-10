-- ============================================================================
-- MIGRACAO: Agente de IA (SDR) — memoria de conversa + flags
-- Rode UMA vez no SQL Editor do Supabase.
-- ============================================================================

-- historico de conversa (memoria do agente)
create table if not exists public.conversas (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null references auth.users(id) on delete cascade,
  lead_id     uuid not null references public.leads(id) on delete cascade,
  instance_id uuid references public.instances(id) on delete set null,
  role        text not null check (role in ('lead', 'agente', 'sistema')),
  content     text not null,
  created_at  timestamptz not null default now()
);

create index if not exists conversas_lead_idx on public.conversas(lead_id, created_at);
create index if not exists conversas_user_idx on public.conversas(user_id, created_at);

-- agente ativo por instancia (cada numero pode ligar/desligar o SDR)
alter table public.instances
  add column if not exists agente_ativo boolean not null default false;

-- pausar o agente para um lead especifico
alter table public.leads
  add column if not exists ai_paused boolean not null default false;

-- RLS
alter table public.conversas enable row level security;
drop policy if exists "own conversas" on public.conversas;
create policy "own conversas" on public.conversas
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);
