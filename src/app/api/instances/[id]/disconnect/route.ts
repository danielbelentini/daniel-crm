import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/admin";
import { disconnectInstance } from "@/lib/uazapi";

// POST /api/instances/:id/disconnect -> desvincula o WhatsApp (sem deletar)
export async function POST(_req: Request, { params }: { params: { id: string } }) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "nao autenticado" }, { status: 401 });

  const db = createAdminClient();
  const { data: inst, error } = await db
    .from("instances")
    .select("id, uazapi_token")
    .eq("id", params.id)
    .eq("user_id", user.id)
    .single();

  if (error || !inst) {
    return NextResponse.json({ error: "instancia nao encontrada" }, { status: 404 });
  }

  try {
    await disconnectInstance(inst.uazapi_token);
  } catch (err: any) {
    return NextResponse.json({ error: err?.message ?? "erro na uazapi" }, { status: 502 });
  }

  await db
    .from("instances")
    .update({ status: "disconnected", phone: null, profile_name: null })
    .eq("id", inst.id)
    .eq("user_id", user.id);

  return NextResponse.json({ ok: true });
}
