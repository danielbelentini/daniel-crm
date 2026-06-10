import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/admin";

// GET /api/conversas            -> leads com conversa (lista)
// GET /api/conversas?leadId=..  -> mensagens de um lead
export async function GET(req: Request) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "nao autenticado" }, { status: 401 });

  const { searchParams } = new URL(req.url);
  const leadId = searchParams.get("leadId");
  const db = createAdminClient();

  if (leadId) {
    // tenta com image_url; se a coluna ainda nao existe (migracao pendente), faz fallback
    let res = await db
      .from("conversas")
      .select("id, role, content, image_url, created_at")
      .eq("user_id", user.id)
      .eq("lead_id", leadId)
      .order("created_at", { ascending: true })
      .limit(200);

    if (res.error) {
      const fb = await db
        .from("conversas")
        .select("id, role, content, created_at")
        .eq("user_id", user.id)
        .eq("lead_id", leadId)
        .order("created_at", { ascending: true })
        .limit(200);
      if (fb.error) return NextResponse.json({ error: fb.error.message }, { status: 500 });
      return NextResponse.json({
        mensagens: (fb.data ?? []).map((m) => ({ ...m, image_url: null })),
      });
    }
    return NextResponse.json({ mensagens: res.data });
  }

  // lista de leads que tem conversa (com a ultima mensagem).
  // IMPORTANTE: o limit precisa ser alto o suficiente para conter a ultima
  // mensagem de TODOS os leads. Um limit baixo (ex: 300) faz um unico lead
  // "tagarela" (ex: bot de menu em loop, centenas de msgs) ocupar todas as
  // linhas recentes e esconder os demais leads. Por isso 5000.
  const { data, error } = await db
    .from("conversas")
    .select("lead_id, content, role, created_at, leads:lead_id (name, phone_raw, crm_stage, ai_paused)")
    .eq("user_id", user.id)
    .order("created_at", { ascending: false })
    .limit(5000);

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });

  const seen = new Set<string>();
  const conversas: any[] = [];
  for (const row of data ?? []) {
    if (seen.has(row.lead_id)) continue;
    seen.add(row.lead_id);
    conversas.push({
      lead_id: row.lead_id,
      name: (row as any).leads?.name ?? "Sem nome",
      phone_raw: (row as any).leads?.phone_raw ?? null,
      crm_stage: (row as any).leads?.crm_stage ?? null,
      ai_paused: (row as any).leads?.ai_paused ?? false,
      last: row.content,
      last_role: row.role,
      last_at: row.created_at,
    });
  }

  return NextResponse.json({ conversas });
}
