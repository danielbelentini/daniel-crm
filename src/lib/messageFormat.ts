// Monta uma representacao em texto do modelo enviado, para o historico de conversa
// refletir o que o lead realmente recebeu (corpo + rodape + botoes).

interface TemplateLike {
  type?: string;
  body?: string | null;
  footer?: string | null;
  image_url?: string | null;
  buttons?: unknown;
}

export function formatTemplateLog(msg: TemplateLike): string {
  const parts: string[] = [];
  if (msg.body && msg.body.trim()) parts.push(msg.body.trim());
  if (msg.footer && msg.footer.trim()) parts.push(`_${msg.footer.trim()}_`);

  const buttons = Array.isArray(msg.buttons) ? (msg.buttons as any[]) : [];
  const labels = buttons.map((b) => b?.text).filter(Boolean);
  if (labels.length) parts.push(`🔘 ${labels.join("  •  ")}`);

  return parts.join("\n\n") || "(mensagem)";
}

// Quebra uma resposta em "bolhas" de WhatsApp, deixando a conversa mais humana.
// Respeita quebras de linha do modelo; se vier tudo numa linha longa, separa por frase.
export function splitIntoBubbles(text: string, max = 3): string[] {
  const clean = (text || "").replace(/\r/g, "").trim();
  if (!clean) return [];

  // 1) quebras explicitas (o modelo separa as bolhas com nova linha)
  let parts = clean
    .split(/\n+/)
    .map((s) => s.trim())
    .filter(Boolean);

  // 2) veio tudo junto e e longo -> separa por frase, agrupando de 2 em 2
  if (parts.length === 1 && clean.length > 120) {
    const frases = clean.match(/[^.!?…]+[.!?…]*\s*/g)?.map((s) => s.trim()).filter(Boolean) ?? [clean];
    const grouped: string[] = [];
    for (let i = 0; i < frases.length; i += 2) grouped.push(frases.slice(i, i + 2).join(" "));
    parts = grouped;
  }

  // limita a quantidade de bolhas (junta o excedente na ultima)
  if (parts.length > max) {
    const head = parts.slice(0, max - 1);
    const tail = parts.slice(max - 1).join(" ");
    parts = [...head, tail];
  }

  return parts;
}
