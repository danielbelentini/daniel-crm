import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/admin";
import { searchPlaces } from "@/lib/serper";
import { resolveSerperKey } from "@/lib/apiKeys";
import { checkNumbers } from "@/lib/uazapi";
import { classifyWebsite, normalizeBrPhone } from "@/lib/website";

export const maxDuration = 60; // segundos (Vercel) — busca + verificacao podem demorar

// POST /api/leads/search
// body: { query, location?, gl?, hl?, pages?, instanceId }
export async function POST(req: Request) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "nao autenticado" }, { status: 401 });

  const body = await req.json().catch(() => ({}));
  const query = (body.query || "").trim();
  const location = (body.location || "").trim() || null;
  const gl = body.gl || "br";
  const hl = body.hl || "pt-br";
  const pages = Math.min(Math.max(Number(body.pages) || 1, 1), 20);
  const instanceId = body.instanceId as string | undefined;
  const perfilId = (body.perfilId as string | undefined) || null;

  if (!query) return NextResponse.json({ error: "informe o termo de busca" }, { status: 400 });
  if (!instanceId) {
    return NextResponse.json(
      { error: "selecione uma instancia conectada para verificar os numeros" },
      { status: 400 }
    );
  }

  const db = createAdminClient();

  // 1) instancia conectada (token para checar WhatsApp)
  const { data: inst } = await db
    .from("instances")
    .select("id, uazapi_token, status")
    .eq("id", instanceId)
    .eq("user_id", user.id)
    .single();

  if (!inst) return NextResponse.json({ error: "instancia nao encontrada" }, { status: 404 });
  if (inst.status !== "connected") {
    return NextResponse.json(
      { error: "a instancia precisa estar conectada para verificar os numeros" },
      { status: 400 }
    );
  }

  // 2) busca no Serper
  // O Serper Places trata `location` como localizacao canonica e ignora texto
  // livre (ex: bairro). Para busca granular (bairro/cidade), embutimos a
  // localizacao na propria query, que e o que o Google Maps entende.
  const q = location ? `${query} ${location}` : query;
  const serperKey = await resolveSerperKey(db, user.id);
  let places;
  try {
    places = await searchPlaces({ q, gl, hl, pages, apiKey: serperKey });
  } catch (err: any) {
    return NextResponse.json({ error: err?.message ?? "erro no Serper" }, { status: 502 });
  }

  // 3) registra a busca
  const { data: search } = await db
    .from("searches")
    .insert({
      user_id: user.id,
      instance_id: inst.id,
      perfil_id: perfilId,
      query,
      location,
      gl,
      hl,
      total_results: places.length,
    })
    .select("id")
    .single();

  // 4) monta os leads (normaliza telefone + classifica site)
  type Draft = {
    name: string | null;
    category: string | null;
    address: string | null;
    rating: number | null;
    rating_count: number | null;
    latitude: number | null;
    longitude: number | null;
    cid: string | null;
    phone_raw: string | null;
    phone: string | null;
    has_phone: boolean;
    website: string | null;
    website_kind: string;
    has_real_site: boolean;
  };

  const drafts: Draft[] = places.map((p) => {
    const phone = normalizeBrPhone(p.phoneNumber);
    const site = classifyWebsite(p.website);
    return {
      name: p.title ?? null,
      category: p.category ?? null,
      address: p.address ?? null,
      rating: p.rating ?? null,
      rating_count: p.ratingCount ?? null,
      latitude: p.latitude ?? null,
      longitude: p.longitude ?? null,
      cid: p.cid ?? null,
      phone_raw: p.phoneNumber ?? null,
      phone,
      has_phone: Boolean(phone),
      website: p.website ?? null,
      website_kind: site.kind,
      has_real_site: site.hasRealSite,
    };
  });

  // 5) remove duplicados (dentro do lote e os ja existentes no banco)
  const phones = Array.from(
    new Set(drafts.filter((d) => d.phone).map((d) => d.phone as string))
  );

  const existing = new Set<string>();
  if (phones.length > 0) {
    const { data: rows } = await db
      .from("leads")
      .select("phone")
      .eq("user_id", user.id)
      .in("phone", phones);
    rows?.forEach((r) => r.phone && existing.add(r.phone));
  }

  const seen = new Set<string>();
  const toInsert = drafts.filter((d) => {
    if (!d.phone) return true; // sem telefone tambem entra (status sem_telefone)
    if (existing.has(d.phone) || seen.has(d.phone)) return false;
    seen.add(d.phone);
    return true;
  });

  // 6) verifica WhatsApp para os numeros novos
  const newPhones = Array.from(
    new Set(toInsert.filter((d) => d.phone).map((d) => d.phone as string))
  );

  let whatsappMap = new Map<string, { exists: boolean; jid: string | null }>();
  let checkError: string | null = null;
  try {
    whatsappMap = await checkNumbers(inst.uazapi_token, newPhones);
  } catch (err: any) {
    checkError = err?.message ?? "erro ao verificar WhatsApp";
  }

  const now = new Date().toISOString();
  const rowsToInsert = toInsert.map((d) => {
    let status: string;
    let isWa = false;
    let jid: string | null = null;

    if (!d.phone) {
      status = "sem_telefone";
    } else {
      const check = whatsappMap.get(d.phone);
      if (check && check.exists) {
        isWa = true;
        jid = check.jid;
        // WhatsApp confirmado: separa por ter site proprio ou nao.
        // "pronto_sem_site" inclui Instagram, link WhatsApp, pagina Google,
        // Linktree, Facebook ou nenhum site (tudo que nao e site_proprio).
        status = d.has_real_site ? "pronto_com_site" : "pronto_sem_site";
      } else if (check && !check.exists) {
        status = "nao_whatsapp";
      } else {
        status = "novo"; // nao foi possivel verificar
      }
    }

    return {
      user_id: user.id,
      search_id: search?.id ?? null,
      perfil_id: perfilId,
      ...d,
      is_whatsapp: isWa,
      whatsapp_jid: jid,
      checked_at: d.phone ? now : null,
      status,
    };
  });

  let inserted = 0;
  if (rowsToInsert.length > 0) {
    const { data, error } = await db.from("leads").insert(rowsToInsert).select("id");
    if (error) return NextResponse.json({ error: error.message }, { status: 500 });
    inserted = data?.length ?? 0;
  }

  // 7) resumo
  const summary = {
    encontrados: places.length,
    novos: inserted,
    duplicados: drafts.length - toInsert.length,
    prontos_com_site: rowsToInsert.filter((r) => r.status === "pronto_com_site").length,
    prontos_sem_site: rowsToInsert.filter((r) => r.status === "pronto_sem_site").length,
    nao_whatsapp: rowsToInsert.filter((r) => r.status === "nao_whatsapp").length,
    sem_telefone: rowsToInsert.filter((r) => r.status === "sem_telefone").length,
    checkError,
    searchId: search?.id ?? null,
  };

  return NextResponse.json({ summary });
}
