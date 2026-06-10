import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/admin";
import { runAgent, FASES, FASE_INICIAL, type Fase } from "@/lib/agent";
import { resolveOpenAIKey } from "@/lib/apiKeys";

export const maxDuration = 60;

// POST /api/agente/simular
// body: { perfilId, lead?: {name, category, website_kind}, history: [{role,content}], message }
// Roda o agente em modo teste: NAO envia WhatsApp e NAO grava nada.
export async function POST(req: Request) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "nao autenticado" }, { status: 401 });

  const body = await req.json().catch(() => ({}));
  const message = (body.message || "").toString().trim();
  if (!message) return NextResponse.json({ error: "envie uma mensagem" }, { status: 400 });

  const db = createAdminClient();

  let perfil: any = {};
  if (body.perfilId) {
    const { data } = await db
      .from("perfis")
      .select("name, price_headline, product, hosting, delivery, persona, knowledge, portfolio, compliance, briefing_link, sales_example")
      .eq("id", body.perfilId)
      .eq("user_id", user.id)
      .maybeSingle();
    perfil = data ?? {};
  }

  const leadCtx = {
    name: body.lead?.name ?? "Lead de teste",
    category: body.lead?.category ?? null,
    website_kind: body.lead?.website_kind ?? "nenhum",
  };

  const faseAtual: Fase = (FASES as readonly string[]).includes(body.fase ?? "")
    ? (body.fase as Fase)
    : FASE_INICIAL;

  // historia anterior + a nova mensagem do "lead"
  const prior = Array.isArray(body.history) ? body.history : [];
  const history = [
    ...prior
      .filter((h: any) => h && (h.role === "lead" || h.role === "agente") && h.content)
      .map((h: any) => ({ role: h.role as "lead" | "agente", content: h.content.toString() })),
    { role: "lead" as const, content: message },
  ];

  try {
    const openaiKey = await resolveOpenAIKey(db, user.id);
    const decision = await runAgent(perfil, leadCtx, history, faseAtual, openaiKey);
    return NextResponse.json({ decision });
  } catch (err: any) {
    return NextResponse.json({ error: err?.message ?? "erro no agente" }, { status: 502 });
  }
}
