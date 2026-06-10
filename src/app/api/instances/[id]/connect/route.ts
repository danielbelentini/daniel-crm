import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/admin";
import { connectInstance } from "@/lib/uazapi";

// POST /api/instances/:id/connect -> dispara conexao e devolve o QR code
export async function POST(
  req: Request,
  { params }: { params: { id: string } }
) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "nao autenticado" }, { status: 401 });

  const body = await req.json().catch(() => ({}));
  const proxyCity = (body.proxyCity as string | undefined) || null;
  const proxyState = (body.proxyState as string | undefined) || null;
  const proxyCityLabel = (body.proxyCityLabel as string | undefined) || null;

  const db = createAdminClient();
  const { data: inst, error } = await db
    .from("instances")
    .select("id, uazapi_token, proxy_city, proxy_state")
    .eq("id", params.id)
    .eq("user_id", user.id)
    .single();

  if (error || !inst) {
    return NextResponse.json({ error: "instancia nao encontrada" }, { status: 404 });
  }

  // usa a cidade enviada agora, ou a ja salva na instancia
  const city = proxyCity ?? inst.proxy_city ?? null;
  const state = proxyCity ? proxyState : inst.proxy_state ?? null;

  try {
    const conn = await connectInstance(inst.uazapi_token, { proxyCity: city, proxyState: state });
    const upd: Record<string, unknown> = { status: conn.status };
    if (proxyCity) {
      upd.proxy_city = proxyCity;
      upd.proxy_state = proxyState;
      upd.proxy_city_label = proxyCityLabel;
    }
    await db.from("instances").update(upd).eq("id", inst.id).eq("user_id", user.id);

    return NextResponse.json({
      qrcode: conn.qrcode,
      paircode: conn.paircode,
      status: conn.status,
    });
  } catch (err: any) {
    return NextResponse.json({ error: err?.message ?? "erro na uazapi" }, { status: 502 });
  }
}
