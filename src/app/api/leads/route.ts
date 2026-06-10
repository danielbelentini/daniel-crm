import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/admin";

// GET /api/leads?status=&search=  -> lista leads do usuario
export async function GET(req: Request) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "nao autenticado" }, { status: 401 });

  const { searchParams } = new URL(req.url);
  const status = searchParams.get("status");
  const q = searchParams.get("q");
  const perfilId = searchParams.get("perfilId");

  const db = createAdminClient();
  let query = db
    .from("leads")
    .select(
      "id, name, category, address, phone, phone_raw, has_phone, website, website_kind, has_real_site, is_whatsapp, status, rating, rating_count, created_at, scheduled_send_at, scheduled_kind, scheduled_instance_id, perfis:perfil_id (name, emoji, color)"
    )
    .eq("user_id", user.id)
    .order("created_at", { ascending: false })
    .limit(500);

  if (status && status !== "todos") query = query.eq("status", status);
  if (q) query = query.ilike("name", `%${q}%`);
  if (perfilId) query = query.eq("perfil_id", perfilId);

  const { data, error } = await query;
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });

  const leads = (data ?? []).map((l: any) => {
    const { perfis, ...rest } = l;
    return { ...rest, perfil: perfis ?? null };
  });
  return NextResponse.json({ leads });
}
