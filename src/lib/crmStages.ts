// Etapas do CRM (kanban). As 7 chaves "do sistema" sao usadas pelo agente
// (faseToStage / AUTO_STAGES / REPLY_STAGES) e NUNCA mudam de chave — o usuario
// so altera label/cor/ordem delas. Etapas "proprias" (system:false) sao manuais.
import type { SupabaseClient } from "@supabase/supabase-js";

export interface Stage {
  key: string;
  label: string;
  color: string; // nome da cor na paleta abaixo
  system: boolean;
}

// chaves canonicas usadas pelo agente — nao removiveis
export const SYSTEM_STAGE_KEYS = [
  "contato_iniciado",
  "respondeu",
  "negociacao",
  "briefing",
  "entregue",
  "perdido",
  "followup",
] as const;

export const SYSTEM_STAGES: Stage[] = [
  { key: "contato_iniciado", label: "Contato Iniciado", color: "slate", system: true },
  { key: "respondeu", label: "Respondeu", color: "sky", system: true },
  { key: "negociacao", label: "Negociacao", color: "violet", system: true },
  { key: "briefing", label: "Briefing", color: "amber", system: true },
  { key: "entregue", label: "Entregue", color: "emerald", system: true },
  { key: "followup", label: "FollowUp", color: "cyan", system: true },
  { key: "perdido", label: "Perdido", color: "rose", system: true },
];

// classes ESTATICAS (o Tailwind nao detecta classes montadas dinamicamente)
export const STAGE_COLORS: Record<string, { border: string; dot: string }> = {
  slate: { border: "border-t-slate-400", dot: "bg-slate-400" },
  sky: { border: "border-t-sky-400", dot: "bg-sky-400" },
  violet: { border: "border-t-violet-400", dot: "bg-violet-400" },
  amber: { border: "border-t-amber-400", dot: "bg-amber-400" },
  emerald: { border: "border-t-emerald-400", dot: "bg-emerald-400" },
  cyan: { border: "border-t-cyan-400", dot: "bg-cyan-400" },
  rose: { border: "border-t-rose-400", dot: "bg-rose-400" },
  blue: { border: "border-t-blue-400", dot: "bg-blue-400" },
  pink: { border: "border-t-pink-400", dot: "bg-pink-400" },
  teal: { border: "border-t-teal-400", dot: "bg-teal-400" },
  orange: { border: "border-t-orange-400", dot: "bg-orange-400" },
  indigo: { border: "border-t-indigo-400", dot: "bg-indigo-400" },
};
export const STAGE_PALETTE = Object.keys(STAGE_COLORS);

export function stageColor(name: string) {
  return STAGE_COLORS[name] ?? STAGE_COLORS.slate;
}

const isSystemKey = (k: string) => (SYSTEM_STAGE_KEYS as readonly string[]).includes(k);

// mescla a config salva com as etapas do sistema, garantindo que as 7 sempre
// existam (preservando label/cor/ordem do usuario) e na ordem salva.
export function mergeStages(stored: unknown): Stage[] {
  if (!Array.isArray(stored) || stored.length === 0) return SYSTEM_STAGES.map((s) => ({ ...s }));
  const out: Stage[] = [];
  const seen = new Set<string>();
  for (const s of stored as any[]) {
    if (!s || typeof s.key !== "string" || seen.has(s.key)) continue;
    const sys = isSystemKey(s.key);
    const color = typeof s.color === "string" && STAGE_COLORS[s.color] ? s.color : "slate";
    const label =
      typeof s.label === "string" && s.label.trim() ? s.label.trim().slice(0, 40) : s.key;
    out.push({ key: s.key, label, color, system: sys });
    seen.add(s.key);
  }
  // acrescenta as do sistema que faltarem (na ordem padrao)
  for (const sys of SYSTEM_STAGES) {
    if (!seen.has(sys.key)) {
      out.push({ ...sys });
      seen.add(sys.key);
    }
  }
  return out;
}

export async function getCrmStages(db: SupabaseClient, userId: string): Promise<Stage[]> {
  const { data } = await db
    .from("user_settings")
    .select("crm_stages")
    .eq("user_id", userId)
    .maybeSingle();
  return mergeStages(data?.crm_stages);
}

// valida o payload do editor antes de salvar
export function sanitizeCrmStages(input: unknown): Stage[] {
  const arr = Array.isArray(input) ? (input as any[]) : [];
  const out: Stage[] = [];
  const seen = new Set<string>();
  for (const s of arr) {
    if (!s || typeof s.key !== "string" || !s.key.trim()) continue;
    let key = s.key.trim();
    const sys = isSystemKey(key);
    if (!sys && !key.startsWith("custom_")) {
      key = "custom_" + key.replace(/[^a-z0-9]+/gi, "_").toLowerCase().replace(/^_+|_+$/g, "");
    }
    if (!key || seen.has(key)) continue;
    const color = typeof s.color === "string" && STAGE_COLORS[s.color] ? s.color : "slate";
    const label = (typeof s.label === "string" && s.label.trim() ? s.label.trim() : key).slice(0, 40);
    out.push({ key, label, color, system: sys });
    seen.add(key);
  }
  // garante todas as do sistema (nao removiveis)
  for (const sys of SYSTEM_STAGES) {
    if (!seen.has(sys.key)) {
      out.push({ ...sys });
      seen.add(sys.key);
    }
  }
  return out;
}
