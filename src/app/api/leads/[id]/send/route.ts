import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/admin";
import { sendFirstMessage, type TemplateMsg } from "@/lib/firstMessage";

export const maxDuration = 60;

// POST /api/leads/:id/send
//   modo modelo: { messageId }
//   modo IA:     { ai: true, instanceId }  -> gera a 1a mensagem personalizada
//   modo texto:  { text, instanceId }       -> envia texto pronto (ex: preview da IA)
export async function POST(req: Request, { params }: { params: { id: string } }) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "nao autenticado" }, { status: 401 });

  const { messageId, ai, instanceId, text } = await req.json().catch(() => ({}));
  const db = createAdminClient();

  const { data: lead } = await db
    .from("leads")
    .select("id, phone, is_whatsapp, name, category, website_kind, perfil_id, opted_out")
    .eq("id", params.id)
    .eq("user_id", user.id)
    .single();

  if (!lead) return NextResponse.json({ error: "lead nao encontrado" }, { status: 404 });
  if (!lead.phone) return NextResponse.json({ error: "lead sem telefone" }, { status: 400 });
  if (lead.opted_out)
    return NextResponse.json({ error: "este lead pediu para nao receber mensagens (opt-out)" }, { status: 400 });

  const customText = typeof text === "string" && text.trim() ? text.trim() : null;
  const kind: "ai" | "message" = customText || ai ? "ai" : "message";

  // resolve a instancia (e o modelo, no modo modelo) + valida conexao
  let token: string;
  let usedInstanceId: string;
  let perfil: any = {};
  let msg: TemplateMsg | null = null;

  if (kind === "message") {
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
    const { data: inst } = await db
      .from("instances")
      .select("uazapi_token, status")
      .eq("id", targetInstanceId)
      .eq("user_id", user.id)
      .single();
    if (!inst) return NextResponse.json({ error: "instancia nao encontrada" }, { status: 404 });
    if (inst.status !== "connected")
      return NextResponse.json({ error: "a instancia selecionada nao esta conectada" }, { status: 400 });
    token = inst.uazapi_token;
    usedInstanceId = targetInstanceId;
    msg = m;
  } else {
    if (!instanceId) return NextResponse.json({ error: "selecione uma instancia conectada" }, { status: 400 });
    const { data: inst } = await db
      .from("instances")
      .select("uazapi_token, status")
      .eq("id", instanceId)
      .eq("user_id", user.id)
      .single();
    if (!inst) return NextResponse.json({ error: "instancia nao encontrada" }, { status: 404 });
    if (inst.status !== "connected")
      return NextResponse.json({ error: "a instancia precisa estar conectada" }, { status: 400 });
    token = inst.uazapi_token;
    usedInstanceId = instanceId;
    // a IA so precisa do perfil quando vai gerar o opener (sem texto pronto)
    if (!customText) {
      const { data: p } = lead.perfil_id
        ? await db
            .from("perfis")
            .select("name, price_headline, product, hosting, persona, knowledge, compliance")
            .eq("id", lead.perfil_id)
            .maybeSingle()
        : { data: null };
      perfil = p ?? {};
    }
  }

  try {
    await sendFirstMessage(db, {
      userId: user.id,
      lead: { id: lead.id, phone: lead.phone, name: lead.name, category: lead.category, website_kind: lead.website_kind },
      perfil,
      token,
      instanceId: usedInstanceId,
      kind,
      msg,
      text: customText,
    });
  } catch (err: any) {
    return NextResponse.json({ error: err?.message ?? "erro ao enviar" }, { status: 502 });
  }

  return NextResponse.json({
    ok: true,
    lead: { id: lead.id, status: "mensagem_enviada", crm_stage: "contato_iniciado" },
  });
}
