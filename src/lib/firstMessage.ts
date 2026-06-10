// Envio da PRIMEIRA mensagem de abordagem a um lead (IA personalizada ou modelo
// salvo). Centraliza a logica que estava duplicada entre /api/leads/[id]/send,
// /api/leads/bulk-send e o cron de agendados: envia -> grava no historico ->
// marca o lead como contatado (e cancela qualquer agendamento pendente).
import type { SupabaseClient } from "@supabase/supabase-js";
import { sendText, sendButtons, type MsgButton } from "@/lib/uazapi";
import { generateOpener, type Perfil, type LeadCtx } from "@/lib/agent";
import { formatTemplateLog } from "@/lib/messageFormat";
import { resolveOpenAIKey } from "@/lib/apiKeys";

export interface TemplateMsg {
  id: string;
  type?: string;
  body?: string | null;
  footer?: string | null;
  image_url?: string | null;
  buttons?: unknown;
}

export interface SendFirstMessageArgs {
  userId: string;
  lead: LeadCtx & { id: string; phone: string };
  perfil: Perfil;
  token: string;
  instanceId: string;
  kind: "ai" | "message";
  msg?: TemplateMsg | null; // obrigatorio quando kind = 'message'
  text?: string | null; // texto pronto (ex: preview da IA editado) -> tem prioridade
}

export interface SendFirstMessageResult {
  logContent: string;
  logImage: string | null;
  messageId: string | null;
}

// Envia a 1a mensagem e persiste o estado. Lanca em caso de erro de envio/IA
// (o chamador decide como reportar).
export async function sendFirstMessage(
  db: SupabaseClient,
  args: SendFirstMessageArgs
): Promise<SendFirstMessageResult> {
  const { userId, lead, perfil, token, instanceId, kind, msg, text } = args;

  let logContent: string;
  let logImage: string | null = null;
  let messageId: string | null = null;

  if (text && text.trim()) {
    // texto customizado (ex: preview da IA ja editado pelo usuario)
    await sendText(token, lead.phone, text.trim());
    logContent = text.trim();
  } else if (kind === "message") {
    if (!msg) throw new Error("modelo nao informado");
    if (msg.type === "image_buttons") {
      await sendButtons(token, lead.phone, {
        text: msg.body ?? "",
        footer: msg.footer ?? undefined,
        imageUrl: msg.image_url ?? undefined,
        buttons: (msg.buttons as MsgButton[]) ?? [],
      });
      logImage = msg.image_url ?? null;
    } else {
      await sendText(token, lead.phone, msg.body ?? "");
    }
    logContent = formatTemplateLog(msg);
    messageId = msg.id;
  } else {
    // IA: gera a 1a mensagem personalizada
    const openaiKey = await resolveOpenAIKey(db, userId);
    const opener = await generateOpener(perfil, lead, openaiKey);
    if (!opener) throw new Error("IA nao gerou mensagem");
    await sendText(token, lead.phone, opener);
    logContent = opener;
  }

  await db.from("conversas").insert({
    user_id: userId,
    lead_id: lead.id,
    instance_id: instanceId,
    role: "agente",
    content: logContent,
    image_url: logImage,
  });

  await db
    .from("leads")
    .update({
      status: "mensagem_enviada",
      crm_stage: "contato_iniciado",
      fase_funil: "ABERTURA",
      sent_instance_id: instanceId,
      message_id: messageId,
      sent_at: new Date().toISOString(),
      // cancela qualquer agendamento pendente (a 1a mensagem ja saiu)
      scheduled_send_at: null,
      scheduled_kind: null,
      scheduled_message_id: null,
      scheduled_text: null,
      scheduled_instance_id: null,
    })
    .eq("id", lead.id)
    .eq("user_id", userId);

  return { logContent, logImage, messageId };
}
