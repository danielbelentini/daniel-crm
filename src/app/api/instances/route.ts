import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/admin";
import { createInstance } from "@/lib/uazapi";

// GET /api/instances  -> lista as instancias do usuario
export async function GET() {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "nao autenticado" }, { status: 401 });

  const db = createAdminClient();
  const { data, error } = await db
    .from("instances")
    .select("id, name, status, phone, profile_name, agente_ativo, proxy_city, proxy_state, proxy_city_label, created_at")
    .eq("user_id", user.id)
    .order("created_at", { ascending: false });

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ instances: data });
}

// POST /api/instances  { name }  -> cria instancia na uazapi e salva
export async function POST(req: Request) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "nao autenticado" }, { status: 401 });

  const { name } = await req.json().catch(() => ({}));
  if (!name || typeof name !== "string") {
    return NextResponse.json({ error: "informe um nome" }, { status: 400 });
  }

  try {
    const created = await createInstance(name.trim());
    const db = createAdminClient();
    const { data, error } = await db
      .from("instances")
      .insert({
        user_id: user.id,
        name: name.trim(),
        uazapi_token: created.token,
        status: created.status,
      })
      .select("id, name, status, phone, profile_name, created_at")
      .single();

    if (error) return NextResponse.json({ error: error.message }, { status: 500 });
    return NextResponse.json({ instance: data });
  } catch (err: any) {
    return NextResponse.json({ error: err?.message ?? "erro na uazapi" }, { status: 502 });
  }
}
