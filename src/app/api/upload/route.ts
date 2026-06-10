import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { uploadFile } from "@/lib/s3";

export const maxDuration = 30;

// POST /api/upload  (multipart/form-data, campo "file")
// Faz upload da imagem para o S3 e retorna { url }.
export async function POST(req: Request) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "nao autenticado" }, { status: 401 });

  let form: FormData;
  try {
    form = await req.formData();
  } catch {
    return NextResponse.json({ error: "envio invalido" }, { status: 400 });
  }

  const file = form.get("file");
  if (!file || typeof file === "string") {
    return NextResponse.json({ error: "arquivo nao enviado" }, { status: 400 });
  }

  const blob = file as File;
  if (!blob.type.startsWith("image/")) {
    return NextResponse.json({ error: "envie um arquivo de imagem" }, { status: 400 });
  }
  if (blob.size > 8 * 1024 * 1024) {
    return NextResponse.json({ error: "imagem muito grande (max 8MB)" }, { status: 400 });
  }

  try {
    const buffer = Buffer.from(await blob.arrayBuffer());
    const url = await uploadFile(buffer, blob.name || "imagem.jpg", blob.type);
    return NextResponse.json({ url });
  } catch (err: any) {
    return NextResponse.json({ error: err?.message ?? "erro no upload" }, { status: 502 });
  }
}
