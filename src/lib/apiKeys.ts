// Chaves de API por usuario (Serper.dev + OpenAI). Ficam em user_settings e
// podem ser configuradas na tela de Configuracoes. O .env continua valendo
// como FALLBACK quando a coluna estiver vazia — assim nada quebra na transicao.
import type { SupabaseClient } from "@supabase/supabase-js";

export interface ApiKeys {
  serper_api_key: string | null;
  openai_api_key: string | null;
}

// le as chaves cruas salvas pelo usuario (sem fallback de env)
async function getRawApiKeys(db: SupabaseClient, userId: string): Promise<ApiKeys> {
  const { data } = await db
    .from("user_settings")
    .select("serper_api_key, openai_api_key")
    .eq("user_id", userId)
    .maybeSingle();
  return {
    serper_api_key: (data?.serper_api_key || "").trim() || null,
    openai_api_key: (data?.openai_api_key || "").trim() || null,
  };
}

// chave do Serper a usar: a do usuario tem prioridade; senao cai no env.
// Retorna undefined quando nem uma nem outra existe (o cliente trata o erro).
export async function resolveSerperKey(
  db: SupabaseClient,
  userId: string
): Promise<string | undefined> {
  const raw = await getRawApiKeys(db, userId);
  return raw.serper_api_key || process.env.SERPER_API_KEY || undefined;
}

// idem para a OpenAI.
export async function resolveOpenAIKey(
  db: SupabaseClient,
  userId: string
): Promise<string | undefined> {
  const raw = await getRawApiKeys(db, userId);
  return raw.openai_api_key || process.env.OPENAI_API_KEY || undefined;
}

// Status para a tela de Configuracoes: nunca devolve a chave crua ao cliente.
// Informa apenas se ha chave salva pelo usuario, se o env supre, e um preview
// mascarado dos ultimos 4 caracteres.
export interface ApiKeyStatus {
  set: boolean; // o usuario salvou uma chave propria
  source: "settings" | "env" | "none";
  masked: string | null; // ex: "••••••••abcd"
}

function mask(key: string | null | undefined): string | null {
  if (!key) return null;
  const tail = key.slice(-4);
  return `••••••••${tail}`;
}

export async function getApiKeysStatus(
  db: SupabaseClient,
  userId: string
): Promise<{ serper: ApiKeyStatus; openai: ApiKeyStatus }> {
  const raw = await getRawApiKeys(db, userId);
  const build = (own: string | null, env: string | undefined): ApiKeyStatus => {
    if (own) return { set: true, source: "settings", masked: mask(own) };
    if (env) return { set: false, source: "env", masked: mask(env) };
    return { set: false, source: "none", masked: null };
  };
  return {
    serper: build(raw.serper_api_key, process.env.SERPER_API_KEY),
    openai: build(raw.openai_api_key, process.env.OPENAI_API_KEY),
  };
}

// Sanitiza o payload de chaves vindo do form. So inclui uma chave quando o
// usuario enviou um valor nao-vazio (campo em branco = manter a atual).
// Para LIMPAR uma chave, envie o valor especial "__CLEAR__".
export function sanitizeApiKeys(input: any): Partial<ApiKeys> {
  const out: Partial<ApiKeys> = {};
  const pick = (v: unknown): string | null | undefined => {
    if (typeof v !== "string") return undefined;
    const t = v.trim();
    if (!t) return undefined; // em branco -> nao mexe
    if (t === "__CLEAR__") return null; // limpar
    return t;
  };
  const serper = pick(input?.serper_api_key);
  const openai = pick(input?.openai_api_key);
  if (serper !== undefined) out.serper_api_key = serper;
  if (openai !== undefined) out.openai_api_key = openai;
  return out;
}
