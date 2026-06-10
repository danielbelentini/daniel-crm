// Cliente minimo da OpenAI (sem SDK) para o cerebro do agente.

const OPENAI_URL = "https://api.openai.com/v1/chat/completions";

export interface ChatMsg {
  role: "system" | "user" | "assistant";
  content: string;
}

// Chama o chat completions pedindo JSON e retorna o objeto ja parseado.
// `apiKey` (opcional) sobrepoe a chave do env — usado para a chave configurada
// pelo usuario em Configuracoes.
export async function chatJSON<T = any>(
  messages: ChatMsg[],
  temperature = 0.6,
  apiKey?: string
): Promise<T> {
  const key = apiKey || process.env.OPENAI_API_KEY;
  if (!key) throw new Error("OPENAI_API_KEY nao configurada");
  const model = process.env.OPENAI_MODEL || "gpt-4o-mini";

  const res = await fetch(OPENAI_URL, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${key}`,
    },
    body: JSON.stringify({
      model,
      temperature,
      response_format: { type: "json_object" },
      messages,
    }),
  });

  if (!res.ok) {
    const t = await res.text();
    throw new Error(`OpenAI ${res.status}: ${t.slice(0, 300)}`);
  }

  const data = await res.json();
  const content = data?.choices?.[0]?.message?.content ?? "{}";
  try {
    return JSON.parse(content) as T;
  } catch {
    throw new Error("Resposta do modelo nao veio em JSON valido");
  }
}

// Transcreve um audio (URL) com Whisper. Retorna o texto ou null se nao der.
export async function transcribeAudioFromUrl(url: string, apiKey?: string): Promise<string | null> {
  const key = apiKey || process.env.OPENAI_API_KEY;
  if (!key || !url) return null;
  try {
    const audioRes = await fetch(url, { cache: "no-store" });
    if (!audioRes.ok) return null;
    const buf = await audioRes.arrayBuffer();
    if (buf.byteLength === 0 || buf.byteLength > 25 * 1024 * 1024) return null; // limite do Whisper

    const form = new FormData();
    form.append("file", new Blob([buf]), "audio.ogg");
    form.append("model", process.env.OPENAI_TRANSCRIBE_MODEL || "whisper-1");
    form.append("language", "pt");

    const res = await fetch("https://api.openai.com/v1/audio/transcriptions", {
      method: "POST",
      headers: { Authorization: `Bearer ${key}` },
      body: form,
    });
    if (!res.ok) return null;
    const data = await res.json();
    const text = (data?.text || "").toString().trim();
    return text || null;
  } catch {
    return null;
  }
}
