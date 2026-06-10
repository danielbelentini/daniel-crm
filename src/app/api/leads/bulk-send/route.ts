import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/admin";
import { sendText, sendButtons, type MsgButton } from "@/lib/uazapi";
import { generateOpener } from "@/lib/agent";
import { resolveOpenAIKey } from "@/lib/apiKeys";
import { formatTemplateLog } from "@/lib/messageFormat";
import { dentroDoHorario, randomDelay, brtDate, getAntibanConfig } from "@/lib/sending";

export const maxDuration = 60;
const MAX_POR_EXECUCAO = 12; // limite por clique (timeout serverless)

// POST /api/leads/bulk-send
//   modo modelo:  { leadIds, messageId }
//   modo IA:      { leadIds, ai: true, instanceId }  -> 1a mensagem personalizada por lead
//   modo manual:  { leadIds, text, instanceId }      -> mesmo texto digitado p/ todos
export async function POST(req: Request) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "nao autenticado" }, { status: 401 });

  const { leadIds, messageId, ai, instanceId, text } = await req.json().catch(() => ({}));
  const manualText = typeof text === "string" && text.trim() ? text.trim() : null;
  if (!Array.isArray(leadIds) || leadIds.length === 0) {
    return NextResponse.json({ error: "selecione ao menos um lead" }, { status: 400 });
  }

  const db = createAdminClient();
  const cfg = await getAntibanConfig(db, user.id);

  // so envia em massa dentro do horario comercial (anti-ban)
  if (!dentroDoHorario(cfg)) {
    return NextResponse.json(
      { error: `Fora do horario de envio (${cfg.send_start_hour}h-${cfg.send_end_hour}h, horario de Brasilia).` },
      { status: 400 }
    );
  }

  // resolve a instancia e (no modo modelo) o modelo
  let token: string;
  let usedInstanceId: string;
  let instRow: any;
  let msg: any = null;

  async function loadInstance(id: string) {
    const { data } = await db
      .from("instances")
      .select("id, uazapi_token, status, sent_today, sent_date")
      .eq("id", id)
      .eq("user_id", user!.id)
      .single();
    return data;
  }

  if (ai || manualText) {
    if (!instanceId) return NextResponse.json({ error: "selecione uma instancia conectada" }, { status: 400 });
    instRow = await loadInstance(instanceId);
    if (!instRow) return NextResponse.json({ error: "instancia nao encontrada" }, { status: 404 });
    if (instRow.status !== "connected")
      return NextResponse.json({ error: "a instancia precisa estar conectada" }, { status: 400 });
    token = instRow.uazapi_token;
    usedInstanceId = instanceId;
  } else {
    if (!messageId) return NextResponse.json({ error: "selecione um modelo" }, { status: 400 });
    const { data: m } = await db
      .from("messages")
      .select("id, type, body, footer, image_url, buttons, instance_id")
      .eq("id", messageId)
      .eq("user_id", user.id)
      .single();
    if (!m) return NextResponse.json({ error: "modelo nao encontrado" }, { status: 404 });
    // a instancia escolhida na tela manda; so cai no modelo se nada for selecionado
    const targetInstanceId = instanceId || m.instance_id;
    if (!targetInstanceId)
      return NextResponse.json({ error: "selecione uma instancia ou vincule uma ao modelo." }, { status: 400 });
    instRow = await loadInstance(targetInstanceId);
    if (!instRow) return NextResponse.json({ error: "instancia nao encontrada" }, { status: 404 });
    if (instRow.status !== "connected")
      return NextResponse.json({ error: "a instancia selecionada nao esta conectada" }, { status: 400 });
    token = instRow.uazapi_token;
    usedInstanceId = targetInstanceId;
    msg = m;
  }

  // limite diario por instancia (reseta a cada dia)
  const today = brtDate();
  let sentToday = instRow.sent_date === today ? instRow.sent_today : 0;
  const restanteHoje = Math.max(0, cfg.daily_send_limit - sentToday);
  if (restanteHoje <= 0) {
    return NextResponse.json(
      { error: `Limite diario de ${cfg.daily_send_limit} envios atingido nesta instancia. Tente amanha.` },
      { status: 400 }
    );
  }

  // carrega os leads (exclui opt-out), respeitando o restante do dia e o teto por execucao
  const { data: leadsAll } = await db
    .from("leads")
    .select("id, phone, name, category, website_kind, perfil_id")
    .eq("user_id", user.id)
    .eq("opted_out", false)
    .in("id", leadIds.slice(0, 200));

  const cap = Math.min(restanteHoje, MAX_POR_EXECUCAO);
  const leads = (leadsAll ?? []).slice(0, cap);
  const naoProcessados = (leadsAll?.length ?? 0) - leads.length;

  // cache de perfis (modo IA)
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
  let failed = 0;
  const errors: string[] = [];
  const now = new Date().toISOString();
  // chave OpenAI do usuario (so usada no modo IA); cai no env quando vazia
  const openaiKey = ai ? await resolveOpenAIKey(db, user.id) : undefined;

  for (const lead of leads ?? []) {
    if (!lead.phone) {
      failed++;
      continue;
    }
    try {
      let logContent: string;
      let logImage: string | null = null;
      if (manualText) {
        await sendText(token, lead.phone, manualText);
        logContent = manualText;
      } else if (ai) {
        const perfil = await getPerfil(lead.perfil_id);
        const opener = await generateOpener(perfil, lead, openaiKey);
        if (!opener) throw new Error("IA nao gerou mensagem");
        await sendText(token, lead.phone, opener);
        logContent = opener;
      } else if (msg.type === "image_buttons") {
        await sendButtons(token, lead.phone, {
          text: msg.body ?? "",
          footer: msg.footer ?? undefined,
          imageUrl: msg.image_url ?? undefined,
          buttons: (msg.buttons as MsgButton[]) ?? [],
        });
        logContent = formatTemplateLog(msg);
        logImage = msg.image_url ?? null;
      } else {
        await sendText(token, lead.phone, msg.body ?? "");
        logContent = formatTemplateLog(msg);
      }

      await db
        .from("leads")
        .update({
          status: "mensagem_enviada",
          crm_stage: "contato_iniciado",
          fase_funil: "ABERTURA",
          sent_instance_id: usedInstanceId,
          message_id: ai || manualText ? null : msg.id,
          sent_at: now,
        })
        .eq("id", lead.id)
        .eq("user_id", user.id);

      await db.from("conversas").insert({
        user_id: user.id,
        lead_id: lead.id,
        instance_id: usedInstanceId,
        role: "agente",
        content: logContent,
        image_url: logImage,
      });

      sent++;
      sentToday++;
      // persiste o contador diario a cada envio
      await db
        .from("instances")
        .update({ sent_today: sentToday, sent_date: today })
        .eq("id", usedInstanceId)
        .eq("user_id", user.id);

      await new Promise((r) => setTimeout(r, randomDelay(cfg)));
    } catch (err: any) {
      failed++;
      if (errors.length < 5) errors.push(err?.message ?? "erro");
    }
  }

  return NextResponse.json({
    sent,
    failed,
    errors,
    naoProcessados,
    restanteHoje: Math.max(0, cfg.daily_send_limit - sentToday),
  });
}
