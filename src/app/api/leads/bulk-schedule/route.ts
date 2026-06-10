import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/admin";

// POST /api/leads/bulk-schedule
//   { leadIds, scheduled_send_at, kind: 'ai'|'message'|'text', messageId?, text?, instanceId }
// Agenda a 1a mensagem para varios leads de uma vez (o cron /api/cron/agendados
// dispara quando vencer). Nao envia nada agora.
export async function POST(req: Request) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "nao autenticado" }, { status: 401 });

  const { leadIds, scheduled_send_at, kind, messageId, text, instanceId } = await req
    .json()
    .catch(() => ({}));

  if (!Array.isArray(leadIds) || leadIds.length === 0) {
    return NextResponse.json({ error: "selecione ao menos um lead" }, { status: 400 });
  }
  if (kind !== "ai" && kind !== "message" && kind !== "text") {
    return NextResponse.json({ error: "tipo de envio invalido" }, { status: 400 });
  }

  const manualText = kind === "text" ? (typeof text === "string" ? text.trim() : "") : "";
  if (kind === "text" && !manualText) {
    return NextResponse.json({ error: "digite a mensagem que sera agendada" }, { status: 400 });
  }

  const when = new Date(scheduled_send_at);
  if (isNaN(when.getTime())) {
    return NextResponse.json({ error: "data/hora invalida" }, { status: 400 });
  }
  if (when.getTime() <= Date.now()) {
    return NextResponse.json({ error: "escolha uma data/hora no futuro" }, { status: 400 });
  }

  const db = createAdminClient();

  // resolve a instancia: explicita ou (modo modelo) a vinculada ao modelo
  let usedInstanceId: string | null = instanceId || null;

  if (kind === "message") {
    if (!messageId) return NextResponse.json({ error: "selecione um modelo" }, { status: 400 });
    const { data: msg } = await db
      .from("messages")
      .select("id, instance_id")
      .eq("id", messageId)
      .eq("user_id", user.id)
      .single();
    if (!msg) return NextResponse.json({ error: "modelo nao encontrado" }, { status: 404 });
    if (!usedInstanceId) usedInstanceId = msg.instance_id ?? null;
  }

  if (!usedInstanceId) {
    return NextResponse.json({ error: "selecione uma instancia" }, { status: 400 });
  }

  // instancia precisa ser do usuario (conexao e validada na hora do envio pelo cron)
  const { data: inst } = await db
    .from("instances")
    .select("id")
    .eq("id", usedInstanceId)
    .eq("user_id", user.id)
    .single();
  if (!inst) return NextResponse.json({ error: "instancia nao encontrada" }, { status: 404 });

  // agenda apenas leads validos: do usuario, com telefone, sem opt-out e ainda nao enviados
  const { data: updated, error } = await db
    .from("leads")
    .update({
      scheduled_send_at: when.toISOString(),
      scheduled_kind: kind,
      scheduled_message_id: kind === "message" ? messageId : null,
      scheduled_text: kind === "text" ? manualText : null,
      scheduled_instance_id: usedInstanceId,
    })
    .in("id", leadIds.slice(0, 500))
    .eq("user_id", user.id)
    .eq("opted_out", false)
    .neq("status", "mensagem_enviada")
    .not("phone", "is", null)
    .select("id");

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });

  const scheduled = updated?.length ?? 0;
  return NextResponse.json({ scheduled, naoAgendados: leadIds.length - scheduled });
}
