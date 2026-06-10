import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/admin";
import { getStatus } from "@/lib/uazapi";

// GET /api/instances/:id/status -> consulta status na uazapi e atualiza o banco
export async function GET(
  _req: Request,
  { params }: { params: { id: string } }
) {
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
    const st = await getStatus(inst.uazapi_token);
    await db
      .from("instances")
      .update({
        status: st.status,
        phone: st.phone ?? undefined,
        profile_name: st.profileName ?? undefined,
      })
      .eq("id", inst.id)
      .eq("user_id", user.id);

    return NextResponse.json({
      status: st.status,
      qrcode: st.qrcode,
      phone: st.phone,
      profileName: st.profileName,
    });
  } catch (err: any) {
    return NextResponse.json({ error: err?.message ?? "erro na uazapi" }, { status: 502 });
  }
}
