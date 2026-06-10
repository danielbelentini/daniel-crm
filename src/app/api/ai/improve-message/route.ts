import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/admin";
import { chatJSON } from "@/lib/openai";
import { resolveOpenAIKey } from "@/lib/apiKeys";

export const maxDuration = 30;

// POST /api/ai/improve-message  { text }  -> { message }
// Reescreve/melhora uma mensagem digitada manualmente para abordagem fria de
// leads no WhatsApp. Nao envia nada — so devolve o texto melhorado.
export async function POST(req: Request) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "nao autenticado" }, { status: 401 });

  const { text } = await req.json().catch(() => ({}));
  if (typeof text !== "string" || !text.trim()) {
    return NextResponse.json({ error: "digite uma mensagem para melhorar" }, { status: 400 });
  }

  try {
    const openaiKey = await resolveOpenAIKey(createAdminClient(), user.id);
    const out = await chatJSON<{ message?: string }>(
      [
        {
          role: "system",
          content:
            "Voce e um especialista em copywriting de prospeccao no WhatsApp (PT-BR). " +
            "Reescreva a mensagem do usuario para uma primeira abordagem fria de um lead, " +
            "mantendo a intencao e as informacoes originais. Deixe-a natural, calorosa e humana, " +
            "curta (2 a 4 frases), sem soar robotica nem como spam. Use no maximo 1 emoji se fizer sentido. " +
            "Nao invente nome do lead nem dados que nao estejam na mensagem. Nao use markdown. " +
            'Responda em JSON: {"message": "<texto melhorado>"}.',
        },
        { role: "user", content: text.trim() },
      ],
      0.7,
      openaiKey
    );

    const message = (out?.message ?? "").toString().trim();
    if (!message) return NextResponse.json({ error: "IA nao gerou mensagem" }, { status: 502 });
    return NextResponse.json({ message });
  } catch (err: any) {
    return NextResponse.json({ error: err?.message ?? "erro ao melhorar" }, { status: 502 });
  }
}
