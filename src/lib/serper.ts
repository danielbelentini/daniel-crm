// ============================================================================
// Cliente Serper.dev — busca no Google Places (Maps)
// Docs: https://serper.dev  | endpoint Places: https://google.serper.dev/places
// ============================================================================

const SERPER_PLACES_URL = "https://google.serper.dev/places";

export interface SerperPlace {
  position?: number;
  title?: string;
  address?: string;
  latitude?: number;
  longitude?: number;
  rating?: number;
  ratingCount?: number;
  category?: string;
  phoneNumber?: string;
  website?: string;
  cid?: string;
}

export interface SerperPlacesParams {
  q: string;
  gl?: string; // pais (default br)
  hl?: string; // idioma (default pt-br)
  location?: string; // ex: "Sao Paulo, State of Sao Paulo, Brazil"
  page?: number;
  apiKey?: string; // sobrepoe SERPER_API_KEY do env (chave configurada pelo usuario)
}

/**
 * Faz a busca no Serper Places. Suporta paginacao simples (param `pages`).
 * Retorna a lista agregada de lugares.
 */
export async function searchPlaces(
  params: SerperPlacesParams & { pages?: number }
): Promise<SerperPlace[]> {
  const apiKey = params.apiKey || process.env.SERPER_API_KEY;
  if (!apiKey) throw new Error("SERPER_API_KEY nao configurada");

  const pages = Math.min(Math.max(params.pages ?? 1, 1), 20);
  const all: SerperPlace[] = [];
  const seen = new Set<string>();

  for (let p = 1; p <= pages; p++) {
    const body: Record<string, unknown> = {
      q: params.q,
      gl: params.gl ?? "br",
      hl: params.hl ?? "pt-br",
      page: p,
    };
    if (params.location) body.location = params.location;

    const res = await fetch(SERPER_PLACES_URL, {
      method: "POST",
      headers: {
        "X-API-KEY": apiKey,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(body),
    });

    if (!res.ok) {
      const text = await res.text();
      throw new Error(`Serper retornou ${res.status}: ${text}`);
    }

    const data = (await res.json()) as { places?: SerperPlace[] };
    const places = data.places ?? [];
    if (places.length === 0) break; // sem mais resultados

    // O Serper Places repete os mesmos lugares nas paginas seguintes. Deduplica
    // por cid (ou titulo+telefone) e so acumula os novos.
    let novos = 0;
    for (const place of places) {
      const key = (place.cid || `${place.title ?? ""}|${place.phoneNumber ?? ""}`).trim();
      if (!key || seen.has(key)) continue;
      seen.add(key);
      all.push(place);
      novos++;
    }

    // pagina inteira repetida -> o Serper esgotou os resultados unicos, para aqui
    if (novos === 0) break;
  }

  return all;
}
