import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/admin";

// POST  /api/leads/:id/schedule  -> agenda a 1a mensagem
//   { scheduled_send_at, kind: 'ai'|'message', messageId?, instanceId }
// DELETE /api/leads/:id/schedule -> cancela o agendamento
export async function POST(req: Request, { params }: { params: { id: string } }) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "nao autenticado" }, { status: 401 });

  const { scheduled_send_at, kind, messageId, instanceId } = await req.json().catch(() => ({}));

  if (kind !== "ai" && kind !== "message") {
    return NextResponse.json({ error: "tipo de envio invalido" }, { status: 400 });
  }
  if (!instanceId) {
    return NextResponse.json({ error: "selecione uma instancia" }, { status: 400 });
  }

  // valida a data: precisa ser futura
  const when = new Date(scheduled_send_at);
  if (isNaN(when.getTime())) {
    return NextResponse.json({ error: "data/hora invalida" }, { status: 400 });
  }
  if (when.getTime() <= Date.now()) {
    return NextResponse.json({ error: "escolha uma data/hora no futuro" }, { status: 400 });
  }

  const db = createAdminClient();

  const { data: lead } = await db
    .from("leads")
    .select("id, phone, status, opted_out")
    .eq("id", params.id)
    .eq("user_id", user.id)
    .single();

  if (!lead) return NextResponse.json({ error: "lead nao encontrado" }, { status: 404 });
  if (!lead.phone) return NextResponse.json({ error: "lead sem telefone" }, { status: 400 });
  if (lead.opted_out)
    return NextResponse.json({ error: "este lead pediu para nao receber mensagens (opt-out)" }, { status: 400 });
  if (lead.status === "mensagem_enviada")
    return NextResponse.json({ error: "este lead ja recebeu a 1a mensagem" }, { status: 400 });

  // instancia precisa ser do usuario (a conexao e validada na hora do envio pelo cron)
  const { data: inst } = await db
    .from("instances")
    .select("id")
    .eq("id", instanceId)
    .eq("user_id", user.id)
    .single();
  if (!inst) return NextResponse.json({ error: "instancia nao encontrada" }, { status: 404 });

  // modo modelo: valida que o modelo pertence ao usuario
  if (kind === "message") {
    if (!messageId) return NextResponse.json({ error: "selecione um modelo" }, { status: 400 });
    const { data: msg } = await db
      .from("messages")
      .select("id")
      .eq("id", messageId)
      .eq("user_id", user.id)
      .single();
    if (!msg) return NextResponse.json({ error: "modelo nao encontrado" }, { status: 404 });
  }

  const { data: updated, error } = await db
    .from("leads")
    .update({
      scheduled_send_at: when.toISOString(),
      scheduled_kind: kind,
      scheduled_message_id: kind === "message" ? messageId : null,
      scheduled_instance_id: instanceId,
    })
    .eq("id", lead.id)
    .eq("user_id", user.id)
    .select("id, scheduled_send_at, scheduled_kind, scheduled_message_id, scheduled_instance_id")
    .single();

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ ok: true, lead: updated });
}

export async function DELETE(_req: Request, { params }: { params: { id: string } }) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "nao autenticado" }, { status: 401 });

  const db = createAdminClient();
  const { error } = await db
    .from("leads")
    .update({
      scheduled_send_at: null,
      scheduled_kind: null,
      scheduled_message_id: null,
      scheduled_text: null,
      scheduled_instance_id: null,
    })
    .eq("id", params.id)
    .eq("user_id", user.id);

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ ok: true });
}
