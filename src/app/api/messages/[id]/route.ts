import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/admin";

// PATCH /api/messages/:id -> atualiza um modelo
export async function PATCH(req: Request, { params }: { params: { id: string } }) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "nao autenticado" }, { status: 401 });

  const b = await req.json().catch(() => ({}));
  const patch: Record<string, unknown> = {};
  if (typeof b.name === "string") patch.name = b.name.trim();
  if (typeof b.body === "string") patch.body = b.body;
  if (typeof b.footer === "string") patch.footer = b.footer || null;
  if (typeof b.image_url === "string") patch.image_url = b.image_url || null;
  if (Array.isArray(b.buttons)) patch.buttons = b.buttons.slice(0, 10);
  if (b.type === "text" || b.type === "image_buttons") patch.type = b.type;
  if ("instance_id" in b) patch.instance_id = b.instance_id || null;

  const db = createAdminClient();
  const { data, error } = await db
    .from("messages")
    .update(patch)
    .eq("id", params.id)
    .eq("user_id", user.id)
    .select("id, name, type, body, footer, image_url, buttons, instance_id, created_at")
    .single();

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ message: data });
}

// DELETE /api/messages/:id
export async function DELETE(_req: Request, { params }: { params: { id: string } }) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "nao autenticado" }, { status: 401 });

  const db = createAdminClient();
  const { error } = await db
    .from("messages")
    .delete()
    .eq("id", params.id)
    .eq("user_id", user.id);

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ ok: true });
}
