import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/admin";

// GET /api/crm -> leads que ja receberam mensagem (entraram no funil),
// com o nome da instancia que enviou.
export async function GET() {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "nao autenticado" }, { status: 401 });

  const db = createAdminClient();
  const { data, error } = await db
    .from("leads")
    .select(
      "id, name, phone, phone_raw, website_kind, crm_stage, deal_value, sent_at, sent_instance_id, instances:sent_instance_id (name), perfis:perfil_id (name, emoji, color)"
    )
    .eq("user_id", user.id)
    .eq("status", "mensagem_enviada")
    .order("sent_at", { ascending: false });

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });

  const leads = (data ?? []).map((l: any) => ({
    id: l.id,
    name: l.name,
    phone: l.phone,
    phone_raw: l.phone_raw,
    website_kind: l.website_kind,
    crm_stage: l.crm_stage ?? "contato_iniciado",
    deal_value: l.deal_value,
    sent_at: l.sent_at,
    instance_name: l.instances?.name ?? null,
    perfil: l.perfis ?? null,
  }));

  return NextResponse.json({ leads });
}
