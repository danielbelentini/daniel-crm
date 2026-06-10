-- ============================================================================
-- MIGRACAO: trava anti-loop / deteccao de robo no agente
-- Marca POR QUE um lead esta pausado e conta inbounds automaticos seguidos.
-- Rode UMA vez no SQL Editor do Supabase.
-- ============================================================================

-- motivo da pausa: null = ativo; 'manual' = pausado a mao; 'bot_loop' = parece
-- atendimento automatico/robo (so este motivo volta sozinho quando vem humano);
-- 'lost' = perdido; 'opt_out' = pediu para sair.
alter table public.leads
  add column if not exists pause_reason text;

-- quantidade de mensagens AUTOMATICAS recebidas em sequencia (zera no humano)
alter table public.leads
  add column if not exists auto_streak integer not null default 0;
