// Utilitarios de envio seguro (anti-ban).
import type { SupabaseClient } from "@supabase/supabase-js";

export interface AntibanConfig {
  daily_send_limit: number;
  send_start_hour: number;
  send_end_hour: number;
  min_delay_ms: number;
  max_delay_ms: number;
  followup_delay_hours: number;
  followup_max: number;
}

// defaults (env serve apenas como semente; o usuario configura na tela)
export const DEFAULT_ANTIBAN: AntibanConfig = {
  daily_send_limit: Number(process.env.DAILY_SEND_LIMIT || 80),
  send_start_hour: Number(process.env.SEND_START_HOUR || 8),
  send_end_hour: Number(process.env.SEND_END_HOUR || 20),
  min_delay_ms: Number(process.env.SEND_MIN_DELAY_MS || 2500),
  max_delay_ms: Number(process.env.SEND_MAX_DELAY_MS || 6000),
  followup_delay_hours: Number(process.env.FOLLOWUP_DELAY_HOURS || 24),
  followup_max: Number(process.env.FOLLOWUP_MAX || 3),
};

// limites de sanidade (evita o usuario salvar valores absurdos)
export function sanitizeAntiban(input: Partial<AntibanConfig>): AntibanConfig {
  const clamp = (v: any, min: number, max: number, fallback: number) => {
    const n = Math.round(Number(v));
    if (!Number.isFinite(n)) return fallback;
    return Math.min(max, Math.max(min, n));
  };
  const cfg: AntibanConfig = {
    daily_send_limit: clamp(input.daily_send_limit, 1, 1000, DEFAULT_ANTIBAN.daily_send_limit),
    send_start_hour: clamp(input.send_start_hour, 0, 23, DEFAULT_ANTIBAN.send_start_hour),
    send_end_hour: clamp(input.send_end_hour, 1, 24, DEFAULT_ANTIBAN.send_end_hour),
    min_delay_ms: clamp(input.min_delay_ms, 500, 120000, DEFAULT_ANTIBAN.min_delay_ms),
    max_delay_ms: clamp(input.max_delay_ms, 500, 120000, DEFAULT_ANTIBAN.max_delay_ms),
    followup_delay_hours: clamp(input.followup_delay_hours, 1, 240, DEFAULT_ANTIBAN.followup_delay_hours),
    followup_max: clamp(input.followup_max, 0, 10, DEFAULT_ANTIBAN.followup_max),
  };
  // garante coerencia: fim depois do inicio e max >= min
  if (cfg.send_end_hour <= cfg.send_start_hour) cfg.send_end_hour = Math.min(24, cfg.send_start_hour + 1);
  if (cfg.max_delay_ms < cfg.min_delay_ms) cfg.max_delay_ms = cfg.min_delay_ms;
  return cfg;
}

// le a config do usuario; cai nos defaults se nao houver linha salva
export async function getAntibanConfig(
  db: SupabaseClient,
  userId: string
): Promise<AntibanConfig> {
  const { data } = await db
    .from("user_settings")
    .select(
      "daily_send_limit, send_start_hour, send_end_hour, min_delay_ms, max_delay_ms, followup_delay_hours, followup_max"
    )
    .eq("user_id", userId)
    .maybeSingle();
  if (!data) return DEFAULT_ANTIBAN;
  return { ...DEFAULT_ANTIBAN, ...data };
}

// ---------------------------------------------------------------------------
// Config do agente de IA (notificacao + realismo). Mesma tabela user_settings.
// ---------------------------------------------------------------------------
export interface AgentSettings {
  notify_phone: string | null;
  notify_handoff: boolean;
  debounce_seconds: number;
  humanize: boolean;
}

export const DEFAULT_AGENT: AgentSettings = {
  notify_phone: null,
  notify_handoff: true,
  debounce_seconds: 8,
  humanize: true,
};

export function sanitizeAgent(input: Partial<AgentSettings>): AgentSettings {
  const digits = (input.notify_phone ?? "").toString().replace(/\D/g, "");
  return {
    notify_phone: digits.length >= 10 ? digits : null,
    notify_handoff: input.notify_handoff === undefined ? true : Boolean(input.notify_handoff),
    debounce_seconds: Math.min(30, Math.max(0, Math.round(Number(input.debounce_seconds) || DEFAULT_AGENT.debounce_seconds))),
    humanize: input.humanize === undefined ? true : Boolean(input.humanize),
  };
}

export async function getAgentSettings(
  db: SupabaseClient,
  userId: string
): Promise<AgentSettings> {
  const { data } = await db
    .from("user_settings")
    .select("notify_phone, notify_handoff, debounce_seconds, humanize")
    .eq("user_id", userId)
    .maybeSingle();
  if (!data) return DEFAULT_AGENT;
  return { ...DEFAULT_AGENT, ...data };
}

// hora atual no fuso de Sao Paulo (0-23)
export function brtHour(): number {
  const s = new Intl.DateTimeFormat("en-US", {
    timeZone: "America/Sao_Paulo",
    hour: "numeric",
    hour12: false,
  }).format(new Date());
  return parseInt(s, 10) % 24;
}

export function dentroDoHorario(cfg: AntibanConfig = DEFAULT_ANTIBAN): boolean {
  const h = brtHour();
  return h >= cfg.send_start_hour && h < cfg.send_end_hour;
}

// data de hoje (YYYY-MM-DD) no fuso de Sao Paulo
export function brtDate(): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo" }).format(new Date());
}

// intervalo aleatorio (ms) entre envios, mais humano
export function randomDelay(cfg: AntibanConfig = DEFAULT_ANTIBAN): number {
  const { min_delay_ms: min, max_delay_ms: max } = cfg;
  return Math.floor(min + Math.random() * Math.max(0, max - min));
}

// Detecta pedido de opt-out (parar de receber). Tolerante a acentos.
export function isOptOut(text: string): boolean {
  const t = text
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "");
  const patterns = [
    "para de me",
    "pare de me",
    "parar de receber",
    "nao quero receber",
    "nao quero mais",
    "nao tenho interesse",
    "sem interesse",
    "me remove",
    "remover",
    "descadastr",
    "sair da lista",
    "me tira",
    "tira meu numero",
    "nao me envie",
    "nao me mande",
    "deixa de mandar",
    "para de mandar",
    "pare de mandar",
    "nao perturbe",
    "stop",
  ];
  return patterns.some((p) => t.includes(p));
}

// Detecta mensagem AUTOMATICA do lead (auto-resposta de WhatsApp Business, bot
// de ausencia, etc). Quando enviamos a abordagem, muitos numeros respondem na
// hora com uma mensagem-robo; o agente NAO deve responder a isso. Tolerante a
// acentos.
export function isAutoReply(text: string): boolean {
  const t = (text || "")
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "");
  const patterns = [
    "mensagem automatica",
    "resposta automatica",
    "atendimento automatico",
    "este e um atendimento",
    "recebemos sua mensagem",
    "recebemos seu contato",
    "recebemos a sua mensagem",
    "agradecemos o contato",
    "agradecemos seu contato",
    "agradecemos o seu contato",
    "obrigado por entrar em contato",
    "obrigada por entrar em contato",
    "retornaremos",
    "retornamos em breve",
    "responderemos em breve",
    "responderemos assim que",
    "entraremos em contato",
    "assim que possivel",
    "horario de atendimento",
    "horario de funcionamento",
    "fora do horario",
    "fora do nosso horario",
    "estamos ausentes",
    "no momento estamos",
    "no momento nao podemos atender",
    // menus/bots interativos do WhatsApp Business (geram loop se respondermos)
    "escolha uma das opcoes",
    "selecione uma das opcoes",
    "uma das opcoes da lista",
    "opcoes abaixo",
    "clique para ver",
    "lista que lhe foi enviada",
    "digite o numero da opcao",
    "responda com o numero",
  ];
  return patterns.some((p) => t.includes(p));
}
