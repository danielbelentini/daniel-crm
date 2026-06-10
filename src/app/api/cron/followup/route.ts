import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/admin";
import { sendText } from "@/lib/uazapi";
import { generateFollowup, AUTO_STAGES } from "@/lib/agent";
import { resolveOpenAIKey } from "@/lib/apiKeys";
import {
  dentroDoHorario,
  randomDelay,
  brtDate,
  getAntibanConfig,
  type AntibanConfig,
} from "@/lib/sending";

export const maxDuration = 60;

// teto rigido de seguranca (o maximo que o usuario pode configurar)
const FOLLOWUP_HARD_CAP = 10;

// GET/POST /api/cron/followup
// - via cron: header Authorization: Bearer <CRON_SECRET> -> processa todos os usuarios
// - via botao: usuario logado -> processa so os leads dele
async function handle(req: Request) {
  const auth = req.headers.get("authorization") || "";
  const secret = process.env.CRON_SECRET;
  const isCron = Boolean(secret) && auth === `Bearer ${secret}`;

  let userId: string | null = null;
  if (!isCron) {
    const user = await getCurrentUser();
    if (!user) return NextResponse.json({ error: "nao autenticado" }, { status: 401 });
    userId = user.id;
  }

  const db = createAdminClient();
  const today = brtDate();

  // config anti-ban por usuario (cache; defaults quando nao configurado)
  const cfgCache = new Map<string, AntibanConfig>();
  async function getCfg(uid: string): Promise<AntibanConfig> {
    if (cfgCache.has(uid)) return cfgCache.get(uid)!;
    const c = await getAntibanConfig(db, uid);
    cfgCache.set(uid, c);
    return c;
  }

  // chave OpenAI por usuario (cache; cai no env quando nao configurada)
  const keyCache = new Map<string, string | undefined>();
  async function getOpenAIKey(uid: string): Promise<string | undefined> {
    if (keyCache.has(uid)) return keyCache.get(uid);
    const k = await resolveOpenAIKey(db, uid);
    keyCache.set(uid, k);
    return k;
  }

  // no modo usuario logado, valida o horario dele logo de cara
  if (userId) {
    const cfg = await getCfg(userId);
    if (!dentroDoHorario(cfg)) {
      return NextResponse.json({ ok: true, sent: 0, skipped: 0, motivo: "fora do horario" });
    }
  }

  // candidatos: no funil, nao pausado, nao opt-out, etapa automatica, com instancia e abaixo do teto
  let q = db
    .from("leads")
    .select("id, user_id, phone, name, category, website_kind, crm_stage, perfil_id, sent_instance_id, followup_count")
    .eq("status", "mensagem_enviada")
    .eq("ai_paused", false)
    .eq("opted_out", false)
    .lt("followup_count", FOLLOWUP_HARD_CAP)
    .in("crm_stage", AUTO_STAGES)
    .not("sent_instance_id", "is", null)
    .limit(50);
  if (userId) q = q.eq("user_id", userId);

  const { data: leads, error } = await q;
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });

  const instCache = new Map<string, any>();
  async function getInst(id: string) {
    if (instCache.has(id)) return instCache.get(id);
    const { data } = await db
      .from("instances")
      .select("id, uazapi_token, status, agente_ativo, sent_today, sent_date")
      .eq("id", id)
      .maybeSingle();
    instCache.set(id, data);
    return data;
  }
  const perfilCache = new Map<string, any>();
  async function getPerfil(id: string | null) {
    if (!id) return {};
    if (perfilCache.has(id)) return perfilCache.get(id);
    const { data } = await db
      .from("perfis")
      .select("name, price_headline, product, hosting, persona, knowledge, compliance")
      .eq("id", id)
      .maybeSingle();
    perfilCache.set(id, data ?? {});
    return data ?? {};
  }

  let sent = 0;
  let skipped = 0;

  for (const lead of leads ?? []) {
    if (!lead.phone || !lead.sent_instance_id) {
      skipped++;
      continue;
    }

    // config do dono do lead (no cron sao varios usuarios)
    const cfg = await getCfg(lead.user_id);

    // respeita o horario de envio do usuario (no cron, por lead)
    if (!dentroDoHorario(cfg)) {
      skipped++;
      continue;
    }

    // respeita o maximo de follow-ups configurado
    if (lead.followup_count >= cfg.followup_max) {
      skipped++;
      continue;
    }

    // instancia da conversa precisa estar conectada e com agente ativo
    const inst = await getInst(lead.sent_instance_id);
    if (!inst || inst.status !== "connected" || !inst.agente_ativo) {
      skipped++;
      continue;
    }

    // limite diario por instancia (anti-ban)
    const usados = inst.sent_date === today ? inst.sent_today : 0;
    if (usados >= cfg.daily_send_limit) {
      skipped++;
      continue;
    }

    // ultima mensagem precisa ser do AGENTE (lead nao respondeu) e ja velha o bastante
    const cutoff = new Date(Date.now() - cfg.followup_delay_hours * 3600 * 1000).toISOString();
    const { data: last } = await db
      .from("conversas")
      .select("role, created_at")
      .eq("lead_id", lead.id)
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle();

    if (!last || last.role !== "agente" || last.created_at > cutoff) {
      skipped++;
      continue;
    }

    // historico para contexto
    const { data: hist } = await db
      .from("conversas")
      .select("role, content")
      .eq("lead_id", lead.id)
      .order("created_at", { ascending: true })
      .limit(20);
    const history = (hist ?? [])
      .filter((h) => h.role === "lead" || h.role === "agente")
      .map((h) => ({ role: h.role as "lead" | "agente", content: h.content }));

    const perfil = await getPerfil(lead.perfil_id);

    try {
      const openaiKey = await getOpenAIKey(lead.user_id);
      const msg = await generateFollowup(perfil, lead, history, lead.followup_count + 1, openaiKey);
      if (!msg) {
        skipped++;
        continue;
      }
      // ENVIA PELA MESMA INSTANCIA DA CONVERSA
      await sendText(inst.uazapi_token, lead.phone, msg);

      await db.from("conversas").insert({
        user_id: lead.user_id,
        lead_id: lead.id,
        instance_id: lead.sent_instance_id,
        role: "agente",
        content: msg,
      });
      await db
        .from("leads")
        .update({ followup_count: lead.followup_count + 1 })
        .eq("id", lead.id);

      // incrementa o contador diario da instancia (e atualiza o cache)
      const novo = (inst.sent_date === today ? inst.sent_today : 0) + 1;
      inst.sent_today = novo;
      inst.sent_date = today;
      await db.from("instances").update({ sent_today: novo, sent_date: today }).eq("id", inst.id);

      sent++;
      await new Promise((r) => setTimeout(r, randomDelay(cfg)));
    } catch {
      skipped++;
    }
  }

  return NextResponse.json({ ok: true, sent, skipped, candidatos: leads?.length ?? 0 });
}

export const GET = handle;
export const POST = handle;
