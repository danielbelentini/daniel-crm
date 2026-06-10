import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/admin";

const FIELDS =
  "id, name, emoji, color, price_headline, product, hosting, delivery, persona, knowledge, portfolio, search_terms, compliance, briefing_link, sales_example, created_at";

const EDITABLE = [
  "name",
  "emoji",
  "color",
  "price_headline",
  "product",
  "hosting",
  "delivery",
  "persona",
  "knowledge",
  "portfolio",
  "search_terms",
  "compliance",
  "briefing_link",
  "sales_example",
];

// PATCH /api/perfis/:id
export async function PATCH(req: Request, { params }: { params: { id: string } }) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "nao autenticado" }, { status: 401 });

  const b = await req.json().catch(() => ({}));
  const patch: Record<string, unknown> = {};
  for (const k of EDITABLE) if (k in b) patch[k] = b[k];
  if (Object.keys(patch).length === 0) {
    return NextResponse.json({ error: "nada para atualizar" }, { status: 400 });
  }

  const db = createAdminClient();
  const { data, error } = await db
    .from("perfis")
    .update(patch)
    .eq("id", params.id)
    .eq("user_id", user.id)
    .select(FIELDS)
    .single();

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ perfil: data });
}

// DELETE /api/perfis/:id
export async function DELETE(_req: Request, { params }: { params: { id: string } }) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "nao autenticado" }, { status: 401 });

  const db = createAdminClient();
  const { error } = await db
    .from("perfis")
    .delete()
    .eq("id", params.id)
    .eq("user_id", user.id);

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ ok: true });
}
