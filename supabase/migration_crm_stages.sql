-- ============================================================================
-- MIGRACAO: etapas do CRM customizaveis
-- Guarda a config de etapas (nome/cor/ordem + etapas proprias) por usuario e
-- libera o crm_stage para aceitar chaves novas (a validacao passa a ser na app).
-- Rode UMA vez no SQL Editor do Supabase.
-- ============================================================================

-- config de etapas por usuario (null = usa as 7 etapas padrao do sistema)
alter table public.user_settings
  add column if not exists crm_stages jsonb;

-- solta a trava que so aceitava as 7 chaves fixas (agora ha etapas proprias).
-- As 7 chaves do sistema continuam sendo usadas pelo agente; a validacao de
-- chaves validas passou para a camada de aplicacao (getCrmStages).
alter table public.leads
  drop constraint if exists leads_crm_stage_chk;
