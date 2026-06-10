-- ============================================================================
-- MIGRACAO (debug): captura o payload cru de TODO webhook recebido do uazapi
-- Rode no SQL Editor. Serve para diagnosticar por que as respostas do lead
-- nao chegam. Pode apagar a tabela depois que resolvermos.
-- ============================================================================

create table if not exists public.webhook_events (
  id         uuid primary key default gen_random_uuid(),
  inst       text,
  payload    jsonb,
  created_at timestamptz not null default now()
);

create index if not exists webhook_events_created_idx on public.webhook_events(created_at desc);
