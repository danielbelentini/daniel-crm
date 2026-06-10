-- ============================================================================
-- MIGRACAO: substitui o status 'pronto_envio' por
--   'pronto_com_site'  (WhatsApp confirmado E tem site proprio)
--   'pronto_sem_site'  (WhatsApp confirmado SEM site proprio)
--
-- Rode UMA vez no SQL Editor do Supabase se voce ja tinha criado o schema antigo.
-- (Se voce vai criar o banco do zero com schema.sql atualizado, NAO precisa disso.)
-- ============================================================================

-- 1) recria o tipo com os novos valores, convertendo os dados existentes
alter type lead_status rename to lead_status_old;

create type lead_status as enum (
  'novo',
  'sem_telefone',
  'nao_whatsapp',
  'pronto_com_site',
  'pronto_sem_site',
  'mensagem_enviada'
);

-- remove o default antes de trocar o tipo da coluna
alter table public.leads alter column status drop default;

-- converte os valores: 'pronto_envio' vira com/sem site conforme has_real_site
alter table public.leads
  alter column status type lead_status using (
    case
      when status::text = 'pronto_envio' and has_real_site then 'pronto_com_site'
      when status::text = 'pronto_envio' then 'pronto_sem_site'
      else status::text
    end::lead_status
  );

-- restaura o default
alter table public.leads alter column status set default 'novo';

-- remove o tipo antigo
drop type lead_status_old;
