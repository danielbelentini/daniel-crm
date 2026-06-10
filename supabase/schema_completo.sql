-- ============================================================================
-- Sistema de Leads + uazapi  —  SCHEMA GERAL CONSOLIDADO
-- Reune schema.sql + TODAS as migrations num unico arquivo.
-- Seguro reexecutar (idempotente). Rode inteiro no SQL Editor do Supabase.
-- A autenticacao usa o auth nativo do Supabase (tabela auth.users).
-- ============================================================================

create extension if not exists "pgcrypto";

-- ----------------------------------------------------------------------------
-- ENUMs
-- ----------------------------------------------------------------------------

-- Status do lead no funil
do $$ begin
  create type lead_status as enum (
    'novo',             -- recem importado, ainda nao verificado
    'sem_telefone',     -- nao tem telefone -> nao da pra contatar por WhatsApp
    'nao_whatsapp',     -- tem telefone mas nao e WhatsApp
    'pronto_com_site',  -- WhatsApp confirmado E tem site proprio
    'pronto_sem_site',  -- WhatsApp confirmado SEM site proprio
    'mensagem_enviada'  -- 1a mensagem ja enviada
  );
exception when duplicate_object then null; end $$;

-- Classificacao "inteligente" do campo site
do $$ begin
  create type website_kind as enum (
    'nenhum',          -- sem site
    'site_proprio',    -- site real/proprio (dominio dedicado)
    'instagram',       -- preencheram com Instagram
    'facebook',        -- preencheram com Facebook
    'linktree',        -- agregador de links (linktr.ee etc)
    'whatsapp_link',   -- link wa.me / api.whatsapp
    'pagina_google'    -- pagina criada pelo Google (business.site, g.page, etc)
  );
exception when duplicate_object then null; end $$;

-- Status de conexao da instancia uazapi
do $$ begin
  create type instance_status as enum (
    'disconnected',
    'connecting',
    'connected'
  );
exception when duplicate_object then null; end $$;

-- ----------------------------------------------------------------------------
-- Tabela: instances  (instancias da uazapi / numeros de WhatsApp)
-- ----------------------------------------------------------------------------
create table if not exists public.instances (
  id            uuid primary key default gen_random_uuid(),
  user_id       uuid not null references auth.users(id) on delete cascade,
  name          text not null,
  uazapi_token  text not null,                  -- token da instancia retornado pela uazapi
  status        instance_status not null default 'disconnected',
  agente_ativo  boolean not null default false, -- SDR de IA ligado neste numero
  phone         text,                           -- numero conectado (quando disponivel)
  profile_name  text,
  proxy_city        text,                       -- proxy regional (value da cidade)
  proxy_state       text,                       -- estado do proxy
  proxy_city_label  text,                       -- nome exibido da cidade
  sent_today        integer not null default 0, -- contador diario de envios (anti-ban)
  sent_date         date,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);

create index if not exists instances_user_idx on public.instances(user_id);

-- ----------------------------------------------------------------------------
-- Tabela: perfis  (perfis de nicho: oferta + base do agente de IA)
-- ----------------------------------------------------------------------------
create table if not exists public.perfis (
  id              uuid primary key default gen_random_uuid(),
  user_id         uuid not null references auth.users(id) on delete cascade,
  name            text not null,
  emoji           text not null default '🎯',
  color           text not null default 'slate',
  price_headline  text,
  product         text,
  hosting         text,
  delivery        text,
  persona         text,
  knowledge       text,
  portfolio       text,
  search_terms    text,
  compliance      text,
  briefing_link   text,    -- URL do agente de briefing (fechamento)
  sales_example   text,    -- conversa real que fechou (referencia de estilo)
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now()
);

create index if not exists perfis_user_idx on public.perfis(user_id);

-- ----------------------------------------------------------------------------
-- Tabela: searches  (cada busca feita no Serper)
-- ----------------------------------------------------------------------------
create table if not exists public.searches (
  id            uuid primary key default gen_random_uuid(),
  user_id       uuid not null references auth.users(id) on delete cascade,
  instance_id   uuid references public.instances(id) on delete set null,
  perfil_id     uuid references public.perfis(id) on delete set null,
  query         text not null,                 -- ex: "dentistas em sao paulo"
  location      text,                          -- ex: "Sao Paulo, State of Sao Paulo, Brazil"
  gl            text not null default 'br',
  hl            text not null default 'pt-br',
  total_results integer not null default 0,
  created_at    timestamptz not null default now()
);

create index if not exists searches_user_idx on public.searches(user_id);

-- ----------------------------------------------------------------------------
-- Tabela: leads  (resultado da busca, ja enriquecido)
-- ----------------------------------------------------------------------------
create table if not exists public.leads (
  id              uuid primary key default gen_random_uuid(),
  user_id         uuid not null references auth.users(id) on delete cascade,
  search_id       uuid references public.searches(id) on delete set null,
  perfil_id       uuid references public.perfis(id) on delete set null,

  name            text,
  category        text,
  address         text,
  rating          numeric,
  rating_count    integer,
  latitude        numeric,
  longitude       numeric,
  cid             text,                         -- id do Google Maps

  -- telefone
  phone_raw       text,                         -- como veio do Serper
  phone           text,                         -- normalizado (ex: 5511999999999)
  has_phone       boolean not null default false,

  -- site
  website         text,
  website_kind    website_kind not null default 'nenhum',
  has_real_site   boolean not null default false, -- true quando website_kind = 'site_proprio'

  -- whatsapp
  is_whatsapp     boolean not null default false,
  whatsapp_jid    text,
  checked_at      timestamptz,

  -- CRM / envio
  crm_stage         text,   -- validacao de chaves agora e na app (getCrmStages)
  sent_instance_id  uuid references public.instances(id) on delete set null,
  message_id        uuid,
  sent_at           timestamptz,
  deal_value        numeric,
  ai_paused         boolean not null default false,
  opted_out         boolean not null default false,
  followup_count    integer not null default 0,
  fase_funil        text,    -- maquina de estados do agente de vendas

  -- anti-loop / deteccao de robo (migration_bot_guard)
  pause_reason    text,                          -- null=ativo | 'manual' | 'bot_loop' | 'lost' | 'opt_out'
  auto_streak     integer not null default 0,    -- inbounds automaticos seguidos (zera no humano)

  -- agendamento da 1a mensagem (migration_agendamento + agendamento_texto)
  scheduled_send_at     timestamptz,
  scheduled_kind        text,                    -- 'ai' | 'message' | 'text'
  scheduled_message_id  uuid,
  scheduled_instance_id uuid references public.instances(id) on delete set null,
  scheduled_text        text,

  status          lead_status not null default 'novo',
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now()
);

create index if not exists leads_user_idx      on public.leads(user_id);
create index if not exists leads_search_idx    on public.leads(search_id);
create index if not exists leads_status_idx    on public.leads(status);
create index if not exists leads_crm_stage_idx on public.leads(crm_stage);
-- evita inserir o mesmo telefone duas vezes para o mesmo usuario
create unique index if not exists leads_user_phone_uniq
  on public.leads(user_id, phone) where phone is not null;
-- o cron varre so os leads com agendamento pendente
create index if not exists leads_scheduled_idx
  on public.leads(scheduled_send_at) where scheduled_send_at is not null;

-- so aceita 'ai' | 'message' | 'text' no agendamento
do $$ begin
  alter table public.leads
    add constraint leads_scheduled_kind_chk
    check (scheduled_kind is null or scheduled_kind in ('ai','message','text'));
exception when duplicate_object then null; end $$;

-- ----------------------------------------------------------------------------
-- Tabela: conversas  (memoria do agente de IA)
-- ----------------------------------------------------------------------------
create table if not exists public.conversas (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null references auth.users(id) on delete cascade,
  lead_id     uuid not null references public.leads(id) on delete cascade,
  instance_id uuid references public.instances(id) on delete set null,
  role        text not null check (role in ('lead', 'agente', 'sistema')),
  content     text not null,
  image_url   text,
  created_at  timestamptz not null default now()
);

create index if not exists conversas_lead_idx on public.conversas(lead_id, created_at);
create index if not exists conversas_user_idx on public.conversas(user_id, created_at);

-- ----------------------------------------------------------------------------
-- Tabela: messages  (modelos de mensagem para envio via uazapi)
-- ----------------------------------------------------------------------------
create table if not exists public.messages (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null references auth.users(id) on delete cascade,
  name        text not null,
  type        text not null default 'text'
              check (type in ('text', 'image_buttons')),
  body        text,
  footer      text,
  image_url   text,
  buttons     jsonb not null default '[]'::jsonb,  -- [{type,text,url,phone}]
  instance_id uuid references public.instances(id) on delete set null,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

create index if not exists messages_user_idx on public.messages(user_id);

-- ----------------------------------------------------------------------------
-- Tabela: user_settings  (anti-ban + agente + chaves de API + etapas CRM)
-- ----------------------------------------------------------------------------
create table if not exists public.user_settings (
  user_id              uuid primary key references auth.users(id) on delete cascade,
  daily_send_limit     integer not null default 80,
  send_start_hour      integer not null default 8,
  send_end_hour        integer not null default 20,
  min_delay_ms         integer not null default 2500,
  max_delay_ms         integer not null default 6000,
  followup_delay_hours integer not null default 24,
  followup_max         integer not null default 3,
  -- agente de IA
  notify_phone         text,                          -- WhatsApp do dono p/ avisos de lead quente
  notify_handoff       boolean not null default true, -- avisar quando lead chega no briefing
  debounce_seconds     integer not null default 8,    -- agrupa bolhas antes de responder
  humanize             boolean not null default true, -- simula "digitando" + atraso humano
  -- chaves de API por usuario (.env vale como fallback)
  serper_api_key       text,
  openai_api_key       text,
  -- etapas do CRM customizaveis (null = 7 etapas padrao do sistema)
  crm_stages           jsonb,
  updated_at           timestamptz not null default now()
);

-- ----------------------------------------------------------------------------
-- Tabela: webhook_events  (DEBUG: payload cru de todo webhook do uazapi)
-- Pode ser removida depois que o agente estiver estavel.
-- ----------------------------------------------------------------------------
create table if not exists public.webhook_events (
  id         uuid primary key default gen_random_uuid(),
  inst       text,
  payload    jsonb,
  created_at timestamptz not null default now()
);

create index if not exists webhook_events_created_idx on public.webhook_events(created_at desc);

-- ----------------------------------------------------------------------------
-- updated_at automatico
-- ----------------------------------------------------------------------------
create or replace function public.set_updated_at()
returns trigger language plpgsql as $$
begin
  new.updated_at = now();
  return new;
end $$;

drop trigger if exists trg_instances_updated on public.instances;
create trigger trg_instances_updated before update on public.instances
  for each row execute function public.set_updated_at();

drop trigger if exists trg_leads_updated on public.leads;
create trigger trg_leads_updated before update on public.leads
  for each row execute function public.set_updated_at();

drop trigger if exists trg_messages_updated on public.messages;
create trigger trg_messages_updated before update on public.messages
  for each row execute function public.set_updated_at();

drop trigger if exists trg_perfis_updated on public.perfis;
create trigger trg_perfis_updated before update on public.perfis
  for each row execute function public.set_updated_at();

drop trigger if exists trg_user_settings_updated on public.user_settings;
create trigger trg_user_settings_updated before update on public.user_settings
  for each row execute function public.set_updated_at();

-- ----------------------------------------------------------------------------
-- Row Level Security: cada usuario so enxerga os proprios dados
-- ----------------------------------------------------------------------------
alter table public.instances     enable row level security;
alter table public.searches      enable row level security;
alter table public.leads         enable row level security;
alter table public.messages      enable row level security;
alter table public.perfis        enable row level security;
alter table public.conversas     enable row level security;
alter table public.user_settings enable row level security;

drop policy if exists "own perfis" on public.perfis;
create policy "own perfis" on public.perfis
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

drop policy if exists "own conversas" on public.conversas;
create policy "own conversas" on public.conversas
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

drop policy if exists "own messages" on public.messages;
create policy "own messages" on public.messages
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

drop policy if exists "own instances" on public.instances;
create policy "own instances" on public.instances
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

drop policy if exists "own searches" on public.searches;
create policy "own searches" on public.searches
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

drop policy if exists "own leads" on public.leads;
create policy "own leads" on public.leads
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

drop policy if exists "own settings" on public.user_settings;
create policy "own settings" on public.user_settings
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

-- ============================================================================
-- Observacao: as rotas /api usam a SERVICE ROLE KEY (ignora RLS) e sempre
-- filtram por user_id manualmente. O RLS acima protege acessos diretos
-- feitos com a anon key (ex: do navegador).
-- A tabela webhook_events nao tem RLS (so a service role escreve/le).
-- ============================================================================
