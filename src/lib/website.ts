// ============================================================================
// Utilitarios "inteligentes" para classificar o campo SITE e normalizar TELEFONE
// ============================================================================

export type WebsiteKind =
  | "nenhum"
  | "site_proprio"
  | "instagram"
  | "facebook"
  | "linktree"
  | "whatsapp_link"
  | "pagina_google";

// Dominios de paginas que NAO sao um site proprio de verdade.
// Muitos negocios preenchem o campo "site" do Google com Instagram, Facebook,
// ou usam a "pagina" gratuita criada pelo proprio Google.
const GOOGLE_PAGE_HOSTS = [
  "business.site",
  "negocio.site",
  "sites.google.com",
  "g.page",
  "goo.gl",
  "page.link",
  "business.google.com",
  "maps.google.com",
  "google.com/maps",
];

const INSTAGRAM_HOSTS = ["instagram.com", "instagr.am"];
const FACEBOOK_HOSTS = ["facebook.com", "fb.com", "fb.me", "m.facebook.com"];
const LINKTREE_HOSTS = ["linktr.ee", "linktree", "linkbio", "beacons.ai", "bio.link"];
const WHATSAPP_HOSTS = ["wa.me", "api.whatsapp.com", "chat.whatsapp.com", "whatsapp.com"];

function normalizeUrl(raw: string): string {
  let u = raw.trim().toLowerCase();
  if (!u) return "";
  // remove protocolo e "www." para comparar host
  u = u.replace(/^https?:\/\//, "").replace(/^www\./, "");
  return u;
}

/**
 * Classifica o campo site em uma categoria util para qualificar o lead.
 * Retorna { kind, hasRealSite }.
 *  - hasRealSite = true somente quando e um dominio proprio de verdade.
 */
export function classifyWebsite(website?: string | null): {
  kind: WebsiteKind;
  hasRealSite: boolean;
} {
  if (!website || !website.trim()) {
    return { kind: "nenhum", hasRealSite: false };
  }

  const u = normalizeUrl(website);
  const has = (list: string[]) => list.some((h) => u.includes(h));

  if (has(WHATSAPP_HOSTS)) return { kind: "whatsapp_link", hasRealSite: false };
  if (has(INSTAGRAM_HOSTS)) return { kind: "instagram", hasRealSite: false };
  if (has(FACEBOOK_HOSTS)) return { kind: "facebook", hasRealSite: false };
  if (has(LINKTREE_HOSTS)) return { kind: "linktree", hasRealSite: false };
  if (has(GOOGLE_PAGE_HOSTS)) return { kind: "pagina_google", hasRealSite: false };

  // Qualquer outro dominio com formato plausivel = site proprio
  if (/^[a-z0-9.-]+\.[a-z]{2,}/.test(u)) {
    return { kind: "site_proprio", hasRealSite: true };
  }

  return { kind: "nenhum", hasRealSite: false };
}

/**
 * Normaliza um telefone brasileiro para o formato usado pelo WhatsApp:
 *   55 + DDD + numero  (ex: 5511999998888)
 * Retorna null se nao parecer um telefone valido.
 */
export function normalizeBrPhone(raw?: string | null): string | null {
  if (!raw) return null;
  let digits = raw.replace(/\D/g, "");
  if (!digits) return null;

  // remove zeros a esquerda / prefixo de operadora simples
  digits = digits.replace(/^0+/, "");

  // ja tem codigo do pais (55) + 10 ou 11 digitos
  if (digits.startsWith("55") && (digits.length === 12 || digits.length === 13)) {
    return digits;
  }

  // 10 (fixo: DDD+8) ou 11 (celular: DDD+9) digitos -> adiciona 55
  if (digits.length === 10 || digits.length === 11) {
    return "55" + digits;
  }

  // numeros muito curtos/longos: ignora
  if (digits.length < 10 || digits.length > 13) return null;

  return digits;
}
