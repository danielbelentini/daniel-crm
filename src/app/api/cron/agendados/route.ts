import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/admin";
import { sendFirstMessage } from "@/lib/firstMessage";
import {
  dentroDoHorario,
  randomDelay,
  brtDate,
  getAntibanConfig,
  type AntibanConfig,
} from "@/lib/sending";

export const maxDuration = 60;

const MAX_POR_EXECUCAO = 12; // teto por rodada (timeout serverless)

// GET/POST /api/cron/agendados
// - via cron: header Authorization: Bearer <CRON_SECRET> -> processa todos os usuarios
// - via botao: usuario logado -> processa so os leads dele
// Dispara a 1a mensagem dos leads cujo agendamento (scheduled_send_at) ja venceu.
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
  const now = new Date().toISOString();

  // config anti-ban por usuario (cache; defaults quando nao configurado)
  const cfgCache = new Map<string, AntibanConfig>();
  async function getCfg(uid: string): Promise<AntibanConfig> {
    if (cfgCache.has(uid)) return cfgCache.get(uid)!;
    const c = await getAntibanConfig(db, uid);
    cfgCache.set(uid, c);
    return c;
  }

  // no modo usuario logado, valida o horario dele logo de cara
  if (userId) {
    const cfg = await getCfg(userId);
    if (!dentroDoHorario(cfg)) {
      return NextResponse.json({ ok: true, sent: 0, skipped: 0, motivo: "fora do horario" });
    }
  }

  // candidatos: agendamento vencido, ainda nao enviado, nao opt-out, com instancia
  let q = db
    .from("leads")
    .select(
      "id, user_id, phone, name, category, website_kind, crm_stage, perfil_id, scheduled_kind, scheduled_message_id, scheduled_text, scheduled_instance_id"
    )
    .lte("scheduled_send_at", now)
    .not("scheduled_send_at", "is", null)
    .neq("status", "mensagem_enviada")
    .eq("opted_out", false)
    .not("scheduled_instance_id", "is", null)
    .order("scheduled_send_at", { ascending: true })
    .limit(MAX_POR_EXECUCAO);
  if (userId) q = q.eq("user_id", userId);

  const { data: leads, error } = await q;
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });

  // caches por execucao
  const instCache = new Map<string, any>();
  async function getInst(id: string) {
    if (instCache.has(id)) return instCache.get(id);
    const { data } = await db
      .from("instances")
      .select("id, uazapi_token, status, sent_today, sent_date")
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
  const msgCache = new Map<string, any>();
  async function getMsg(id: string) {
    if (msgCache.has(id)) return msgCache.get(id);
    const { data } = await db
      .from("messages")
      .select("id, type, body, footer, image_url, buttons")
      .eq("id", id)
      .maybeSingle();
    msgCache.set(id, data);
    return data;
  }

  let sent = 0;
  let skipped = 0;

  for (const lead of leads ?? []) {
    if (!lead.phone || !lead.scheduled_instance_id) {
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

    // instancia precisa estar conectada
    const inst = await getInst(lead.scheduled_instance_id);
    if (!inst || inst.status !== "connected") {
      skipped++;
      continue;
    }

    // limite diario por instancia (anti-ban)
    const usados = inst.sent_date === today ? inst.sent_today : 0;
    if (usados >= cfg.daily_send_limit) {
      skipped++;
      continue;
    }

    // 'text' = texto digitado/agendado manualmente; senao 'message' ou 'ai'
    const manualText = lead.scheduled_kind === "text" ? (lead.scheduled_text ?? "").trim() : "";
    const kind: "ai" | "message" =
      lead.scheduled_kind === "message" ? "message" : "ai"; // sendFirstMessage usa 'text' por cima quando informado
    const msg = kind === "message" && lead.scheduled_message_id ? await getMsg(lead.scheduled_message_id) : null;
    // modelo apagado, ou agendamento de texto sem texto -> cancela o agendamento
    if ((kind === "message" && !manualText && !msg) || (lead.scheduled_kind === "text" && !manualText)) {
      await db
        .from("leads")
        .update({ scheduled_send_at: null, scheduled_kind: null, scheduled_message_id: null, scheduled_text: null, scheduled_instance_id: null })
        .eq("id", lead.id);
      skipped++;
      continue;
    }

    const perfil = await getPerfil(lead.perfil_id);

    try {
      await sendFirstMessage(db, {
        userId: lead.user_id,
        lead: { id: lead.id, phone: lead.phone, name: lead.name, category: lead.category, website_kind: lead.website_kind },
        perfil,
        token: inst.uazapi_token,
        instanceId: lead.scheduled_instance_id,
        kind,
        msg,
        text: manualText || null,
      });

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
