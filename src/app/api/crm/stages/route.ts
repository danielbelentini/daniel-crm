import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/admin";
import { getCrmStages, sanitizeCrmStages } from "@/lib/crmStages";

// GET /api/crm/stages -> etapas configuradas do usuario (ou padrao)
export async function GET() {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "nao autenticado" }, { status: 401 });

  const db = createAdminClient();
  const stages = await getCrmStages(db, user.id);
  return NextResponse.json({ stages });
}

// PUT /api/crm/stages { stages } -> salva a config (upsert em user_settings)
// Ao remover uma etapa que ainda tem leads, esses leads voltam p/ contato_iniciado.
export async function PUT(req: Request) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "nao autenticado" }, { status: 401 });

  const body = await req.json().catch(() => ({}));
  const stages = sanitizeCrmStages(body?.stages);

  const db = createAdminClient();

  // etapas que existiam antes e sumiram -> reatribui os leads delas
  const before = await getCrmStages(db, user.id);
  const newKeys = new Set(stages.map((s) => s.key));
  const removedKeys = before.map((s) => s.key).filter((k) => !newKeys.has(k));
  if (removedKeys.length > 0) {
    await db
      .from("leads")
      .update({ crm_stage: "contato_iniciado" })
      .eq("user_id", user.id)
      .in("crm_stage", removedKeys);
  }

  const { error } = await db
    .from("user_settings")
    .upsert({ user_id: user.id, crm_stages: stages }, { onConflict: "user_id" });

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ stages });
}
