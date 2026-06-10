import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/admin";
import { sendText } from "@/lib/uazapi";
import { generateOpener } from "@/lib/agent";
import { resolveOpenAIKey } from "@/lib/apiKeys";
import { normalizeBrPhone } from "@/lib/website";

export const maxDuration = 60;

// POST /api/agente/testar-lead
// body: { phone, perfilId, instanceId }
// Cria (ou reaproveita) um lead com o seu numero, manda a abertura por IA e
// coloca no CRM/funil como um lead normal. Voce responde do WhatsApp e o
// agente assume o funil pelo webhook.
export async function POST(req: Request) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "nao autenticado" }, { status: 401 });

  const body = await req.json().catch(() => ({}));
  const phoneRaw = (body.phone || "").toString().trim();
  const phone = normalizeBrPhone(phoneRaw);
  if (!phone) return NextResponse.json({ error: "numero invalido (use DDD, ex: 11999999999)" }, { status: 400 });
  if (!body.instanceId) return NextResponse.json({ error: "selecione uma instancia conectada" }, { status: 400 });

  const db = createAdminClient();

  // instancia precisa estar conectada
  const { data: inst } = await db
    .from("instances")
    .select("id, uazapi_token, status")
    .eq("id", body.instanceId)
    .eq("user_id", user.id)
    .single();
  if (!inst) return NextResponse.json({ error: "instancia nao encontrada" }, { status: 404 });
  if (inst.status !== "connected")
    return NextResponse.json({ error: "a instancia precisa estar conectada" }, { status: 400 });

  // perfil (opcional, mas recomendado: e o cerebro do agente)
  let perfil: any = {};
  if (body.perfilId) {
    const { data } = await db
      .from("perfis")
      .select("name, price_headline, product, hosting, delivery, persona, knowledge, portfolio, compliance, briefing_link, sales_example")
      .eq("id", body.perfilId)
      .eq("user_id", user.id)
      .maybeSingle();
    perfil = data ?? {};
  }

  // cria ou reaproveita o lead de teste
  const { data: existing } = await db
    .from("leads")
    .select("id")
    .eq("user_id", user.id)
    .eq("phone", phone)
    .maybeSingle();

  let leadId: string;
  const baseFields = {
    name: "Lead de teste (meu numero)",
    perfil_id: body.perfilId ?? null,
    is_whatsapp: true,
    has_phone: true,
    website_kind: "nenhum" as const,
    has_real_site: false,
    opted_out: false,
    ai_paused: false,
  };

  if (existing) {
    leadId = existing.id;
    await db
      .from("leads")
      .update({ ...baseFields, status: "pronto_sem_site", crm_stage: null, fase_funil: null })
      .eq("id", leadId)
      .eq("user_id", user.id);
  } else {
    const { data: created, error } = await db
      .from("leads")
      .insert({
        user_id: user.id,
        phone,
        phone_raw: phoneRaw || phone,
        status: "pronto_sem_site",
        ...baseFields,
      })
      .select("id")
      .single();
    if (error || !created) return NextResponse.json({ error: error?.message ?? "erro ao criar lead" }, { status: 500 });
    leadId = created.id;
  }

  const leadCtx = { name: baseFields.name, category: null, website_kind: "nenhum" };

  // gera e envia a abertura (mesma do fluxo real)
  let opener: string;
  try {
    const openaiKey = await resolveOpenAIKey(db, user.id);
    opener = await generateOpener(perfil, leadCtx, openaiKey);
  } catch (err: any) {
    return NextResponse.json({ error: err?.message ?? "erro ao gerar abertura" }, { status: 502 });
  }
  if (!opener) return NextResponse.json({ error: "IA nao gerou a abertura" }, { status: 502 });

  try {
    await sendText(inst.uazapi_token, phone, opener);
  } catch (err: any) {
    return NextResponse.json({ error: err?.message ?? "erro ao enviar no WhatsApp" }, { status: 502 });
  }

  // registra no historico + coloca no funil (fase ABERTURA)
  await db.from("conversas").insert({
    user_id: user.id,
    lead_id: leadId,
    instance_id: inst.id,
    role: "agente",
    content: opener,
  });

  await db
    .from("leads")
    .update({
      status: "mensagem_enviada",
      crm_stage: "contato_iniciado",
      fase_funil: "ABERTURA",
      sent_instance_id: inst.id,
      sent_at: new Date().toISOString(),
    })
    .eq("id", leadId)
    .eq("user_id", user.id);

  return NextResponse.json({ ok: true, leadId, opener });
}
