import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/admin";

// POST /api/leads/assign-perfil  { perfilId, onlyEmpty? }
// Carimba leads com um perfil. Por padrao so os que estao SEM perfil (onlyEmpty=true).
export async function POST(req: Request) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "nao autenticado" }, { status: 401 });

  const { perfilId, onlyEmpty = true } = await req.json().catch(() => ({}));
  if (!perfilId) return NextResponse.json({ error: "selecione um perfil" }, { status: 400 });

  const db = createAdminClient();

  // valida que o perfil e do usuario
  const { data: perfil } = await db
    .from("perfis")
    .select("id")
    .eq("id", perfilId)
    .eq("user_id", user.id)
    .single();
  if (!perfil) return NextResponse.json({ error: "perfil nao encontrado" }, { status: 404 });

  let query = db
    .from("leads")
    .update({ perfil_id: perfilId })
    .eq("user_id", user.id);

  if (onlyEmpty) query = query.is("perfil_id", null);

  const { data, error } = await query.select("id");
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });

  return NextResponse.json({ updated: data?.length ?? 0 });
}
