import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/admin";
import {
  getAntibanConfig,
  getAgentSettings,
  sanitizeAntiban,
  sanitizeAgent,
} from "@/lib/sending";
import { getApiKeysStatus, sanitizeApiKeys } from "@/lib/apiKeys";

// GET /api/settings  -> config anti-ban + agente + status das chaves de API
export async function GET() {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "nao autenticado" }, { status: 401 });

  const db = createAdminClient();
  const [antiban, agent, apiKeys] = await Promise.all([
    getAntibanConfig(db, user.id),
    getAgentSettings(db, user.id),
    getApiKeysStatus(db, user.id),
  ]);
  // nunca devolvemos a chave crua ao cliente — apenas o status mascarado
  return NextResponse.json({ settings: { ...antiban, ...agent }, apiKeys });
}

// PUT /api/settings  -> salva (upsert) as configuracoes do usuario
export async function PUT(req: Request) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "nao autenticado" }, { status: 401 });

  const body = await req.json().catch(() => ({}));
  // chaves de API so entram no upsert quando o usuario enviou um valor (campo
  // em branco mantem a atual) — ficam de fora do retorno por seguranca.
  const apiKeys = sanitizeApiKeys(body);
  const cfg = { ...sanitizeAntiban(body), ...sanitizeAgent(body) };

  const db = createAdminClient();
  const { error } = await db
    .from("user_settings")
    .upsert({ user_id: user.id, ...cfg, ...apiKeys }, { onConflict: "user_id" });

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });

  // devolve o status mascarado atualizado (sem a chave crua)
  const status = await getApiKeysStatus(db, user.id);
  return NextResponse.json({ settings: cfg, apiKeys: status });
}
