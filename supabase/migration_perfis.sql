-- ============================================================================
-- MIGRACAO: Perfis de nicho (multi-nicho) + carimbo nos leads
-- Cada perfil guarda a oferta + a base do agente de IA de um nicho.
-- Rode UMA vez no SQL Editor do Supabase.
-- ============================================================================

create table if not exists public.perfis (
  id              uuid primary key default gen_random_uuid(),
  user_id         uuid not null references auth.users(id) on delete cascade,
  name            text not null,                 -- ex: Advogados
  emoji           text not null default '🎯',     -- carimbo visual
  color           text not null default 'slate',  -- token de cor (mapa no front)

  -- oferta
  price_headline  text,                          -- ex: R$197 (de R$597)
  product         text,                          -- o que e o produto
  hosting         text,                          -- upsell hospedagem/dominio
  delivery        text,                          -- prazo de entrega

  -- cerebro do agente
  persona         text,                          -- tom / identidade do agente
  knowledge       text,                          -- diferenciais, FAQ, objeccoes
  portfolio       text,                          -- 1 URL por linha
  search_terms    text,                          -- sugestoes de busca no Serper
  compliance      text,                          -- regras do nicho (OAB, CFO...)

  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now()
);

create index if not exists perfis_user_idx on public.perfis(user_id);

-- carimbo do perfil nos leads e nas buscas
alter table public.leads
  add column if not exists perfil_id uuid references public.perfis(id) on delete set null;
alter table public.searches
  add column if not exists perfil_id uuid references public.perfis(id) on delete set null;

create index if not exists leads_perfil_idx on public.leads(perfil_id);

-- updated_at automatico
drop trigger if exists trg_perfis_updated on public.perfis;
create trigger trg_perfis_updated before update on public.perfis
  for each row execute function public.set_updated_at();

-- RLS
alter table public.perfis enable row level security;
drop policy if exists "own perfis" on public.perfis;
create policy "own perfis" on public.perfis
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);
