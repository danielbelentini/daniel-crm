import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/admin";
import { generateOpener } from "@/lib/agent";
import { resolveOpenAIKey } from "@/lib/apiKeys";

export const maxDuration = 30;

// POST /api/leads/:id/generate-ai -> gera a 1a mensagem personalizada (sem enviar)
export async function POST(_req: Request, { params }: { params: { id: string } }) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "nao autenticado" }, { status: 401 });

  const db = createAdminClient();
  const { data: lead } = await db
    .from("leads")
    .select("id, name, category, website_kind, perfil_id")
    .eq("id", params.id)
    .eq("user_id", user.id)
    .single();
  if (!lead) return NextResponse.json({ error: "lead nao encontrado" }, { status: 404 });

  const { data: perfil } = lead.perfil_id
    ? await db
        .from("perfis")
        .select("name, price_headline, product, hosting, persona, knowledge, compliance")
        .eq("id", lead.perfil_id)
        .maybeSingle()
    : { data: null };

  try {
    const openaiKey = await resolveOpenAIKey(db, user.id);
    const message = await generateOpener(perfil ?? {}, lead, openaiKey);
    if (!message) return NextResponse.json({ error: "IA nao gerou mensagem" }, { status: 502 });
    return NextResponse.json({ message });
  } catch (err: any) {
    return NextResponse.json({ error: err?.message ?? "erro ao gerar" }, { status: 502 });
  }
}
