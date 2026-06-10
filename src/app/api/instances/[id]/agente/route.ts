import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/admin";
import { setWebhook } from "@/lib/uazapi";

// POST /api/instances/:id/agente  { ativo: boolean }
// Liga/desliga o SDR de IA na instancia e (des)registra o webhook na uazapi.
export async function POST(req: Request, { params }: { params: { id: string } }) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "nao autenticado" }, { status: 401 });

  const { ativo } = await req.json().catch(() => ({}));

  const db = createAdminClient();
  const { data: inst } = await db
    .from("instances")
    .select("id, uazapi_token")
    .eq("id", params.id)
    .eq("user_id", user.id)
    .single();
  if (!inst) return NextResponse.json({ error: "instancia nao encontrada" }, { status: 404 });

  // base url publica (prioriza env; senao deriva da requisicao)
  const envUrl = (process.env.APP_URL || "").replace(/\/+$/, "");
  const proto = req.headers.get("x-forwarded-proto") || "https";
  const host = req.headers.get("host");
  const base = envUrl || (host ? `${proto}://${host}` : "");

  if (!base) {
    return NextResponse.json({ error: "nao foi possivel determinar a URL publica" }, { status: 500 });
  }
  if (base.includes("localhost") || base.includes("127.0.0.1")) {
    return NextResponse.json(
      { error: "o agente precisa de uma URL publica (rode em producao/Vercel ou use um tunel)" },
      { status: 400 }
    );
  }

  const webhookUrl = `${base}/api/webhook/uazapi?inst=${inst.id}`;

  try {
    await setWebhook(inst.uazapi_token, webhookUrl, Boolean(ativo));
  } catch (err: any) {
    return NextResponse.json({ error: err?.message ?? "erro ao configurar webhook" }, { status: 502 });
  }

  await db
    .from("instances")
    .update({ agente_ativo: Boolean(ativo) })
    .eq("id", inst.id)
    .eq("user_id", user.id);

  return NextResponse.json({ ok: true, ativo: Boolean(ativo), webhookUrl });
}
