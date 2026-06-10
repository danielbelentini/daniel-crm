import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/admin";
import { getCrmStages } from "@/lib/crmStages";

const ALLOWED = [
  "novo",
  "sem_telefone",
  "nao_whatsapp",
  "pronto_com_site",
  "pronto_sem_site",
  "mensagem_enviada",
];

// PATCH /api/leads/:id  { status?, crm_stage? }  -> atualiza o lead
export async function PATCH(
  req: Request,
  { params }: { params: { id: string } }
) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "nao autenticado" }, { status: 401 });

  const db = createAdminClient();
  const b = await req.json().catch(() => ({}));
  const patch: Record<string, unknown> = {};

  if (b.status !== undefined) {
    if (!ALLOWED.includes(b.status)) {
      return NextResponse.json({ error: "status invalido" }, { status: 400 });
    }
    patch.status = b.status;
  }
  if (b.crm_stage !== undefined) {
    if (b.crm_stage !== null) {
      // valida contra as etapas configuradas do usuario (sistema + proprias)
      const stages = await getCrmStages(db, user.id);
      if (!stages.some((s) => s.key === b.crm_stage)) {
        return NextResponse.json({ error: "etapa invalida" }, { status: 400 });
      }
    }
    patch.crm_stage = b.crm_stage;
  }
  if (b.deal_value !== undefined) {
    const v = b.deal_value === null || b.deal_value === "" ? null : Number(b.deal_value);
    if (v !== null && (Number.isNaN(v) || v < 0)) {
      return NextResponse.json({ error: "valor invalido" }, { status: 400 });
    }
    patch.deal_value = v;
  }
  if (b.ai_paused !== undefined) {
    const paused = Boolean(b.ai_paused);
    patch.ai_paused = paused;
    // pausa manual = 'manual'; retomada manual limpa o motivo. Isso evita que
    // uma pausa feita a mao seja "auto-retomada" pelo webhook (que so volta
    // sozinho quando pause_reason === 'bot_loop').
    patch.pause_reason = paused ? "manual" : null;
  }

  if (Object.keys(patch).length === 0) {
    return NextResponse.json({ error: "nada para atualizar" }, { status: 400 });
  }

  const { data, error } = await db
    .from("leads")
    .update(patch)
    .eq("id", params.id)
    .eq("user_id", user.id)
    .select("id, status, crm_stage, deal_value")
    .single();

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ lead: data });
}

// DELETE /api/leads/:id
export async function DELETE(
  _req: Request,
  { params }: { params: { id: string } }
) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "nao autenticado" }, { status: 401 });

  const db = createAdminClient();
  const { error } = await db
    .from("leads")
    .delete()
    .eq("id", params.id)
    .eq("user_id", user.id);

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ ok: true });
}
