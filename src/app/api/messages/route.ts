import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/admin";

// GET /api/messages -> lista os modelos do usuario
export async function GET() {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "nao autenticado" }, { status: 401 });

  const db = createAdminClient();
  const { data, error } = await db
    .from("messages")
    .select("id, name, type, body, footer, image_url, buttons, instance_id, created_at")
    .eq("user_id", user.id)
    .order("created_at", { ascending: false });

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ messages: data });
}

// POST /api/messages -> cria um modelo
export async function POST(req: Request) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "nao autenticado" }, { status: 401 });

  const b = await req.json().catch(() => ({}));
  const name = (b.name || "").trim();
  const type = b.type === "image_buttons" ? "image_buttons" : "text";

  if (!name) return NextResponse.json({ error: "informe um nome" }, { status: 400 });
  if (!b.body || !String(b.body).trim()) {
    return NextResponse.json({ error: "escreva o texto da mensagem" }, { status: 400 });
  }
  if (type === "image_buttons") {
    if (!b.image_url) return NextResponse.json({ error: "informe a URL da imagem" }, { status: 400 });
  }

  const buttons = Array.isArray(b.buttons) ? b.buttons.slice(0, 10) : [];

  const db = createAdminClient();
  const { data, error } = await db
    .from("messages")
    .insert({
      user_id: user.id,
      name,
      type,
      body: String(b.body),
      footer: b.footer ? String(b.footer) : null,
      image_url: type === "image_buttons" ? b.image_url : null,
      buttons: type === "image_buttons" ? buttons : [],
      instance_id: b.instance_id || null,
    })
    .select("id, name, type, body, footer, image_url, buttons, instance_id, created_at")
    .single();

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ message: data });
}
