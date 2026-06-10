import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/admin";

const FIELDS =
  "id, name, emoji, color, price_headline, product, hosting, delivery, persona, knowledge, portfolio, search_terms, compliance, briefing_link, sales_example, created_at";

// GET /api/perfis
export async function GET() {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "nao autenticado" }, { status: 401 });

  const db = createAdminClient();
  const { data, error } = await db
    .from("perfis")
    .select(FIELDS)
    .eq("user_id", user.id)
    .order("created_at", { ascending: true });

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ perfis: data });
}

// POST /api/perfis
export async function POST(req: Request) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "nao autenticado" }, { status: 401 });

  const b = await req.json().catch(() => ({}));
  const name = (b.name || "").trim();
  if (!name) return NextResponse.json({ error: "informe um nome" }, { status: 400 });

  const db = createAdminClient();
  const { data, error } = await db
    .from("perfis")
    .insert({
      user_id: user.id,
      name,
      emoji: b.emoji || "🎯",
      color: b.color || "slate",
      price_headline: b.price_headline ?? null,
      product: b.product ?? null,
      hosting: b.hosting ?? null,
      delivery: b.delivery ?? null,
      persona: b.persona ?? null,
      knowledge: b.knowledge ?? null,
      portfolio: b.portfolio ?? null,
      search_terms: b.search_terms ?? null,
      compliance: b.compliance ?? null,
      briefing_link: b.briefing_link ?? null,
      sales_example: b.sales_example ?? null,
    })
    .select(FIELDS)
    .single();

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ perfil: data });
}
