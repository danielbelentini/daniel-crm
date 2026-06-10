import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/admin";
import { listProxyCities, type ProxyCity } from "@/lib/uazapi";

// cache em memoria (a lista e estatica)
let CACHE: ProxyCity[] | null = null;

// GET /api/proxy-cities?instanceId=&q=  -> cidades do proxy filtradas pela busca
export async function GET(req: Request) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "nao autenticado" }, { status: 401 });

  const { searchParams } = new URL(req.url);
  const q = (searchParams.get("q") || "").trim().toLowerCase();
  const instanceId = searchParams.get("instanceId");

  if (!CACHE) {
    // precisa de um token de instancia para consultar a uazapi
    const db = createAdminClient();
    let token: string | null = null;
    if (instanceId) {
      const { data } = await db
        .from("instances")
        .select("uazapi_token")
        .eq("id", instanceId)
        .eq("user_id", user.id)
        .maybeSingle();
      token = data?.uazapi_token ?? null;
    }
    if (!token) {
      const { data } = await db
        .from("instances")
        .select("uazapi_token")
        .eq("user_id", user.id)
        .limit(1)
        .maybeSingle();
      token = data?.uazapi_token ?? null;
    }
    if (!token) return NextResponse.json({ cities: [] });

    try {
      CACHE = await listProxyCities(token);
    } catch (err: any) {
      return NextResponse.json({ error: err?.message ?? "erro ao listar cidades" }, { status: 502 });
    }
  }

  let list = CACHE;
  if (q) list = list.filter((c) => c.label.toLowerCase().includes(q));
  return NextResponse.json({ cities: list.slice(0, 30) });
}
