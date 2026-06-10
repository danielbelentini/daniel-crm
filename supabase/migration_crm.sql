-- ============================================================================
-- MIGRACAO: CRM Kanban + vinculo de instancia nos modelos de mensagem
-- Rode UMA vez no SQL Editor do Supabase.
-- ============================================================================

-- 1) cada modelo de mensagem pode ser vinculado a uma instancia
alter table public.messages
  add column if not exists instance_id uuid references public.instances(id) on delete set null;

-- 2) colunas de CRM nos leads
alter table public.leads
  add column if not exists crm_stage text,
  add column if not exists sent_instance_id uuid references public.instances(id) on delete set null,
  add column if not exists message_id uuid references public.messages(id) on delete set null,
  add column if not exists sent_at timestamptz;

-- etapas validas do kanban
do $$ begin
  alter table public.leads
    add constraint leads_crm_stage_chk
    check (crm_stage is null or crm_stage in (
      'contato_iniciado','respondeu','negociacao','briefing','entregue','perdido','followup'
    ));
exception when duplicate_object then null; end $$;

create index if not exists leads_crm_stage_idx on public.leads(crm_stage);

-- 3) leads que ja foram marcados como enviados entram no kanban em "Contato Iniciado"
update public.leads
  set crm_stage = 'contato_iniciado'
  where status = 'mensagem_enviada' and crm_stage is null;
