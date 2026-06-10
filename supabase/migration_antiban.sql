-- ============================================================================
-- MIGRACAO: protecao anti-ban (opt-out + limite diario por instancia)
-- Rode UMA vez no SQL Editor do Supabase.
-- ============================================================================

-- lead pediu para nao receber mais (opt-out) -> nunca mais enviar
alter table public.leads
  add column if not exists opted_out boolean not null default false;

-- contador diario de envios por instancia (anti-ban)
alter table public.instances
  add column if not exists sent_today integer not null default 0,
  add column if not exists sent_date date;
