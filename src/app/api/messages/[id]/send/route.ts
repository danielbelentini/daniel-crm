import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/admin";
import { sendText, sendButtons, type MsgButton } from "@/lib/uazapi";
import { normalizeBrPhone } from "@/lib/website";

// POST /api/messages/:id/send  { instanceId, number }
// Envia o modelo para um numero (teste / envio avulso) via uazapi.
export async function POST(req: Request, { params }: { params: { id: string } }) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "nao autenticado" }, { status: 401 });

  const b = await req.json().catch(() => ({}));
  const number = normalizeBrPhone(b.number);
  const instanceId = b.instanceId as string | undefined;

  if (!number) return NextResponse.json({ error: "numero invalido" }, { status: 400 });
  if (!instanceId) return NextResponse.json({ error: "selecione uma instancia" }, { status: 400 });

  const db = createAdminClient();

  const [{ data: inst }, { data: msg }] = await Promise.all([
    db
      .from("instances")
      .select("uazapi_token, status")
      .eq("id", instanceId)
      .eq("user_id", user.id)
      .single(),
    db
      .from("messages")
      .select("type, body, footer, image_url, buttons")
      .eq("id", params.id)
      .eq("user_id", user.id)
      .single(),
  ]);

  if (!inst) return NextResponse.json({ error: "instancia nao encontrada" }, { status: 404 });
  if (inst.status !== "connected") {
    return NextResponse.json({ error: "a instancia precisa estar conectada" }, { status: 400 });
  }
  if (!msg) return NextResponse.json({ error: "mensagem nao encontrada" }, { status: 404 });

  try {
    if (msg.type === "image_buttons") {
      await sendButtons(inst.uazapi_token, number, {
        text: msg.body ?? "",
        footer: msg.footer ?? undefined,
        imageUrl: msg.image_url ?? undefined,
        buttons: (msg.buttons as MsgButton[]) ?? [],
      });
    } else {
      await sendText(inst.uazapi_token, number, msg.body ?? "");
    }
    return NextResponse.json({ ok: true });
  } catch (err: any) {
    return NextResponse.json({ error: err?.message ?? "erro ao enviar" }, { status: 502 });
  }
}
