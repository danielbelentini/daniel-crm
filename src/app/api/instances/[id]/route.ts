import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/admin";
import { deleteInstance } from "@/lib/uazapi";

// DELETE /api/instances/:id  -> remove na uazapi e no banco
export async function DELETE(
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

  // Tenta remover na uazapi, mas mesmo que falhe remove do banco.
  try {
    await deleteInstance(inst.uazapi_token);
  } catch {
    // ignora erro da uazapi (instancia ja pode ter sido removida la)
  }

  await db.from("instances").delete().eq("id", inst.id).eq("user_id", user.id);
  return NextResponse.json({ ok: true });
}
