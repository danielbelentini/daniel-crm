// ============================================================================
// Cliente uazapi (uazapiGO v2)
// ----------------------------------------------------------------------------
// Os PATHS estao centralizados em UAZAPI_ROUTES. Se a sua versao/instalacao do
// servidor uazapi usar caminhos diferentes, basta ajustar AQUI.
// Autenticacao:
//   - admintoken  -> criar/listar instancias (token de administrador do servidor)
//   - token       -> operacoes de uma instancia especifica (token retornado na criacao)
// ============================================================================

const BASE = (process.env.UAZAPI_URL || "").replace(/\/+$/, "");
const ADMIN_TOKEN = process.env.UAZAPI_ADMIN_TOKEN || "";

const UAZAPI_ROUTES = {
  init: "/instance/init", // POST  (admintoken) cria instancia
  connect: "/instance/connect", // POST  (token) conecta e retorna QR
  status: "/instance/status", // GET   (token) status da instancia
  disconnect: "/instance/disconnect", // POST  (token) desconecta (logout)
  delete: "/instance", // DELETE (token) remove a instancia
  checkNumber: "/chat/check", // POST  (token) verifica numeros no WhatsApp
  sendText: "/send/text", // POST  (token) envia texto
  sendMenu: "/send/menu", // POST  (token) envia menu interativo (botoes/lista)
  presence: "/send/presence", // POST  (token) presenca (digitando/gravando)
  webhook: "/webhook", // POST  (token) configura webhook da instancia
  cities: "/proxy-managed/cities", // GET (token) cidades do proxy regional
};

export interface ProxyCity {
  value: string;
  label: string;
  state: string;
  state_label: string;
}

// Lista cidades do proxy regional (BR). Usa o token de uma instancia.
export async function listProxyCities(token: string): Promise<ProxyCity[]> {
  const data = await request<{ cities?: ProxyCity[] }>(
    `${UAZAPI_ROUTES.cities}?country=br`,
    { method: "GET", token }
  );
  return data.cities ?? [];
}

interface UazapiInstance {
  token?: string;
  name?: string;
  status?: string; // connected | connecting | disconnected | open | close ...
  qrcode?: string; // base64 / data-uri
  paircode?: string;
  phone?: string;
  profileName?: string;
  [k: string]: unknown;
}

function requireConfig() {
  if (!BASE) throw new Error("UAZAPI_URL nao configurada");
}

async function request<T>(
  path: string,
  opts: { method?: string; token?: string; admin?: boolean; body?: unknown } = {}
): Promise<T> {
  requireConfig();
  const headers: Record<string, string> = { "Content-Type": "application/json" };
  if (opts.admin) {
    if (!ADMIN_TOKEN) throw new Error("UAZAPI_ADMIN_TOKEN nao configurada");
    headers["admintoken"] = ADMIN_TOKEN;
  }
  if (opts.token) headers["token"] = opts.token;

  const res = await fetch(`${BASE}${path}`, {
    method: opts.method ?? "GET",
    headers,
    body: opts.body ? JSON.stringify(opts.body) : undefined,
    cache: "no-store",
  });

  const text = await res.text();
  let json: unknown = null;
  try {
    json = text ? JSON.parse(text) : null;
  } catch {
    json = text;
  }

  if (!res.ok) {
    const msg =
      (json && typeof json === "object" && "message" in json
        ? (json as { message?: string }).message
        : null) || `uazapi ${res.status}`;
    throw new Error(`${msg} (${path})`);
  }
  return json as T;
}

// Normaliza o status retornado pela uazapi para o nosso enum.
export function normalizeStatus(raw?: string): "connected" | "connecting" | "disconnected" {
  const s = (raw || "").toLowerCase();
  if (["connected", "open", "online"].includes(s)) return "connected";
  if (["connecting", "qrcode", "pairing", "syncing"].includes(s)) return "connecting";
  return "disconnected";
}

// Tenta achar o objeto instance dentro de respostas que variam de formato.
function pickInstance(data: unknown): UazapiInstance {
  if (data && typeof data === "object") {
    const obj = data as Record<string, unknown>;
    if (obj.instance && typeof obj.instance === "object") {
      return obj.instance as UazapiInstance;
    }
    return obj as UazapiInstance;
  }
  return {};
}

// ----------------------------------------------------------------------------
// Cria uma nova instancia. Retorna o token da instancia.
// ----------------------------------------------------------------------------
export async function createInstance(name: string): Promise<{
  token: string;
  status: ReturnType<typeof normalizeStatus>;
  raw: UazapiInstance;
}> {
  const data = await request<unknown>(UAZAPI_ROUTES.init, {
    method: "POST",
    admin: true,
    body: { name },
  });
  const inst = pickInstance(data);
  const token =
    inst.token ||
    (data as Record<string, unknown>)?.token as string | undefined;
  if (!token) {
    throw new Error("uazapi nao retornou token da instancia ao criar");
  }
  return {
    token: token as string,
    status: normalizeStatus(inst.status),
    raw: inst,
  };
}

// ----------------------------------------------------------------------------
// Conecta a instancia. Retorna QR code (quando disponivel) e status.
// ----------------------------------------------------------------------------
export async function connectInstance(
  token: string,
  opts?: { proxyCity?: string | null; proxyState?: string | null }
): Promise<{
  qrcode: string | null;
  paircode: string | null;
  status: ReturnType<typeof normalizeStatus>;
}> {
  const body: Record<string, unknown> = {};
  if (opts?.proxyCity) {
    body.proxy_managed_country = "br";
    body.proxy_managed_city = opts.proxyCity;
    if (opts.proxyState) body.proxy_managed_state = opts.proxyState;
  }
  const data = await request<unknown>(UAZAPI_ROUTES.connect, {
    method: "POST",
    token,
    body,
  });
  const inst = pickInstance(data);
  return {
    qrcode: (inst.qrcode as string) || null,
    paircode: (inst.paircode as string) || null,
    status: normalizeStatus(inst.status),
  };
}

// ----------------------------------------------------------------------------
// Status atual da instancia.
// ----------------------------------------------------------------------------
export async function getStatus(token: string): Promise<{
  status: ReturnType<typeof normalizeStatus>;
  qrcode: string | null;
  phone: string | null;
  profileName: string | null;
}> {
  const data = await request<unknown>(UAZAPI_ROUTES.status, { method: "GET", token });
  const inst = pickInstance(data);
  return {
    status: normalizeStatus(inst.status),
    qrcode: (inst.qrcode as string) || null,
    phone: (inst.phone as string) || null,
    profileName: (inst.profileName as string) || null,
  };
}

// ----------------------------------------------------------------------------
// Desconecta (logout) a instancia sem remove-la do servidor uazapi.
// ----------------------------------------------------------------------------
export async function disconnectInstance(token: string): Promise<void> {
  await request<unknown>(UAZAPI_ROUTES.disconnect, { method: "POST", token, body: {} });
}

// ----------------------------------------------------------------------------
// Deleta a instancia no servidor uazapi.
// ----------------------------------------------------------------------------
export async function deleteInstance(token: string): Promise<void> {
  await request<unknown>(UAZAPI_ROUTES.delete, { method: "DELETE", token });
}

// ----------------------------------------------------------------------------
// Verifica numeros no WhatsApp (em lote). Retorna mapa numero -> resultado.
// ----------------------------------------------------------------------------
export interface CheckResult {
  exists: boolean;
  jid: string | null;
}

export async function checkNumbers(
  token: string,
  numbers: string[]
): Promise<Map<string, CheckResult>> {
  const result = new Map<string, CheckResult>();
  if (numbers.length === 0) return result;

  // uazapi aceita lote; limitamos por requisicao para evitar timeouts.
  const chunkSize = 20;
  for (let i = 0; i < numbers.length; i += chunkSize) {
    const chunk = numbers.slice(i, i + chunkSize);
    const data = await request<unknown>(UAZAPI_ROUTES.checkNumber, {
      method: "POST",
      token,
      body: { numbers: chunk },
    });

    // A resposta pode ser um array ou { result: [...] }
    const arr: any[] = Array.isArray(data)
      ? data
      : ((data as any)?.result ?? (data as any)?.response ?? []);

    for (const item of arr) {
      // tenta varios nomes de campo conhecidos entre versoes
      const query: string =
        item.query || item.number || item.input || item.phone || "";
      const exists: boolean =
        item.exists ?? item.isInWhatsapp ?? item.isWhatsapp ?? item.status ?? false;
      const jid: string | null = item.jid || item.wid || item.id || null;
      const key = query.replace(/\D/g, "");
      if (key) result.set(key, { exists: Boolean(exists), jid });
    }
  }
  return result;
}

// ----------------------------------------------------------------------------
// Envio de mensagens
// ----------------------------------------------------------------------------

export interface MsgButton {
  type: "reply" | "url" | "call";
  text: string;
  url?: string;
  phone?: string;
}

// Envia mensagem de texto simples.
export async function sendText(token: string, number: string, text: string) {
  return request<unknown>(UAZAPI_ROUTES.sendText, {
    method: "POST",
    token,
    body: { number, text },
  });
}

// Mostra "digitando..." (presenca). Best-effort: ignora erros silenciosamente,
// pois o path/payload pode variar entre versoes da uazapi.
export async function sendPresence(
  token: string,
  number: string,
  state: "composing" | "recording" | "paused" = "composing",
  durationMs?: number
): Promise<void> {
  try {
    await request<unknown>(UAZAPI_ROUTES.presence, {
      method: "POST",
      token,
      body: { number, presence: state, delay: durationMs },
    });
  } catch {
    /* presenca e cosmetica; nao quebra o envio */
  }
}

// Envia menu interativo (botoes) via POST /send/menu da uazapi (type "button").
// Formato de choices documentado pela uazapi:
//   "Texto"             -> botao de resposta rapida
//   "Texto|https://.."  -> botao de link (URL)
//   "Texto|call:+5511.."-> botao de ligar
// A imagem do topo vai no campo `imageButton` (URL ou base64).
export async function sendButtons(
  token: string,
  number: string,
  opts: { text: string; footer?: string; imageUrl?: string; buttons: MsgButton[] }
) {
  const choices = opts.buttons
    .filter((b) => b.text?.trim())
    .map((b) => {
      if (b.type === "url" && b.url) return `${b.text}|${b.url}`;
      if (b.type === "call" && b.phone) return `${b.text}|call:${b.phone}`;
      return b.text;
    });

  const body: Record<string, unknown> = {
    number,
    type: "button",
    text: opts.text,
    choices,
  };
  if (opts.footer) body.footerText = opts.footer;
  if (opts.imageUrl) body.imageButton = opts.imageUrl;

  return request<unknown>(UAZAPI_ROUTES.sendMenu, {
    method: "POST",
    token,
    body,
  });
}

// Configura o webhook da instancia (para receber mensagens). enabled=false desliga.
export async function setWebhook(token: string, url: string, enabled = true) {
  return request<unknown>(UAZAPI_ROUTES.webhook, {
    method: "POST",
    token,
    body: {
      url,
      events: ["messages"],
      enabled,
    },
  });
}
