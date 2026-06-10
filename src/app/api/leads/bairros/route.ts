import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/admin";
import { resolveOpenAIKey } from "@/lib/apiKeys";
import { chatJSON } from "@/lib/openai";

export const maxDuration = 30;

// POST /api/leads/bairros
// body: { city }
// Usa a IA para listar os bairros reais de um municipio, do mais relevante
// comercialmente ao menos. Serve para o usuario prospectar bairro a bairro.
export async function POST(req: Request) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "nao autenticado" }, { status: 401 });

  const body = await req.json().catch(() => ({}));
  const city = (body.city || "").toString().trim();
  if (!city) return NextResponse.json({ error: "informe o municipio" }, { status: 400 });

  const db = createAdminClient();
  const openaiKey = await resolveOpenAIKey(db, user.id);
  if (!openaiKey) {
    return NextResponse.json(
      { error: "configure uma chave da OpenAI em Configuracoes" },
      { status: 400 }
    );
  }

  try {
    const data = await chatJSON<{ municipio?: string; bairros?: string[] }>(
      [
        {
          role: "system",
          content:
            "Voce e um especialista em geografia urbana do Brasil. Liste os bairros (ou distritos) REAIS de um municipio. Nao invente nomes. Responda apenas em JSON.",
        },
        {
          role: "user",
          content:
            `Municipio: "${city}".\n` +
            `Liste ate 40 bairros reais desse municipio, ordenados do MAIOR para o menor potencial comercial (onde ha mais empresas e escritorios).\n` +
            `Se o municipio for pequeno e tiver poucos bairros, liste so os que existem de fato.\n` +
            `Formato exato: {"municipio":"Nome do Municipio, UF","bairros":["Bairro 1","Bairro 2"]}`,
        },
      ],
      0.3,
      openaiKey
    );

    const bairros = Array.isArray(data?.bairros)
      ? Array.from(
          new Set(
            data.bairros
              .map((b) => (b || "").toString().trim())
              .filter((b) => b.length > 0)
          )
        )
      : [];

    if (bairros.length === 0) {
      return NextResponse.json(
        { error: "a IA nao encontrou bairros para esse municipio" },
        { status: 422 }
      );
    }

    return NextResponse.json({ municipio: data?.municipio?.trim() || city, bairros });
  } catch (err: any) {
    return NextResponse.json({ error: err?.message ?? "erro na IA" }, { status: 502 });
  }
}
