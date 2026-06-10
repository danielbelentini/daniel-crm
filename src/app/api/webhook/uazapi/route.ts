import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { sendText, sendPresence } from "@/lib/uazapi";
import { runAgent, REPLY_STAGES, FASE_INICIAL, type Fase } from "@/lib/agent";
import { normalizeBrPhone } from "@/lib/website";
import { isOptOut, getAgentSettings } from "@/lib/sending";
import { classifyInbound, classifyInboundLLM } from "@/lib/leadGate";
import { transcribeAudioFromUrl } from "@/lib/openai";
import { resolveOpenAIKey } from "@/lib/apiKeys";
import { splitIntoBubbles } from "@/lib/messageFormat";

export const maxDuration = 60;

// pega o primeiro valor que seja string nao-vazia
function pickStr(...vals: any[]): string {
  for (const v of vals) if (typeof v === "string" && v.trim()) return v.trim();
  return "";
}

// Extrai texto/midia do payload (formatos variam MUITO entre versoes da uazapi).
function extractIncoming(data: any) {
  const m = data?.message ?? {};
  const rawText = pickStr(
    data?.body,
    typeof data?.text === "string" ? data?.text : data?.text?.message,
    data?.content,
    data?.conversation,
    data?.caption,
    data?.messageText,
    m?.conversation,
    typeof m?.text === "string" ? m?.text : undefined,
    m?.extendedTextMessage?.text,
    m?.imageMessage?.caption,
    m?.videoMessage?.caption,
    typeof data?.message === "string" ? data?.message : undefined
  );

  const type = (data?.messageType ?? data?.type ?? data?.mediatype ?? m?.messageType ?? "")
    .toString()
    .toLowerCase();
  const audioUrl =
    pickStr(data?.audio?.url, data?.audioUrl, data?.mediaUrl, m?.audioMessage?.url, data?.url, data?.file) ||
    null;

  const has = (k: string) => type.includes(k);
  const isAudio =
    !rawText && (has("audio") || has("ptt") || has("voice") || Boolean(data?.audio) || Boolean(m?.audioMessage));
  const isImage =
    !rawText && !isAudio && (has("image") || has("photo") || Boolean(data?.image) || Boolean(m?.imageMessage));
  const isOther =
    !rawText &&
    !isAudio &&
    !isImage &&
    (has("video") || has("document") || has("sticker") || has("file") || Boolean(m?.videoMessage) || Boolean(m?.documentMessage));

  return { rawText, isAudio, isImage, isOther, audioUrl };
}

// Quebra a resposta em bolhas e envia uma a uma, com "digitando..." e atraso
// humano entre elas. Retorna as bolhas efetivamente enviadas (para o historico).
async function sendBubbles(
  token: string,
  phone: string,
  text: string,
  humanize: boolean
): Promise<string[]> {
  const bubbles = splitIntoBubbles(text);
  const sent: string[] = [];
  for (let i = 0; i < bubbles.length; i++) {
    const b = bubbles[i];
    if (humanize) {
      const ms = Math.min(5000, Math.max(1200, b.length * 45));
      await sendPresence(token, phone, "composing", ms);
      await new Promise((r) => setTimeout(r, ms));
    }
    await sendText(token, phone, b);
    sent.push(b);
    // pequena pausa entre bolhas
    if (humanize && i < bubbles.length - 1) await new Promise((r) => setTimeout(r, 600));
  }
  return sent;
}

// Avisa o dono no WhatsApp (best-effort; nunca quebra o fluxo).
async function notifyOwner(token: string, destino: string | null, text: string) {
  if (!destino) return;
  try {
    await sendText(token, destino, text);
  } catch {
    /* notificacao e best-effort */
  }
}

// POST /api/webhook/uazapi?inst=<instanceId>
// Recebe mensagens da uazapi e faz o agente responder (se ativo).
export async function POST(req: Request) {
  // sempre responde 200 rapido pra uazapi nao reenfileirar
  try {
    const { searchParams } = new URL(req.url);
    const instanceId = searchParams.get("inst");
    const payload = await req.json().catch(() => ({}));

    const db = createAdminClient();

    // DEBUG: registra o payload cru de TODO webhook recebido (best-effort).
    // Serve para diagnosticar inbound. Pode remover quando estiver estavel.
    try {
      await db.from("webhook_events").insert({ inst: instanceId, payload });
    } catch {
      /* tabela de debug pode nao existir; ignora */
    }

    const data = payload?.data ?? payload?.message ?? payload ?? {};
    const chat = payload?.chat ?? {};
    const event = (payload?.event ?? payload?.EventType ?? "").toString().toLowerCase();
    const fromMe = data?.fromMe ?? data?.key?.fromMe ?? data?.wasSentByApi ?? false;
    const isGroup =
      data?.isGroup ?? chat?.wa_isGroup ?? (typeof data?.chatid === "string" && data.chatid.includes("@g.us")) ?? false;

    // telefone REAL do lead. IMPORTANTE: NAO usar data.sender (vem como "@lid",
    // um id interno do WhatsApp). O numero esta em sender_pn / chatid / chat.
    const fromJid = pickStr(
      data?.sender_pn,
      data?.chatid,
      chat?.wa_chatid,
      chat?.phone,
      data?.from,
      data?.key?.remoteJid
    );

    const { rawText, isAudio, isImage, isOther, audioUrl } = extractIncoming(data);

    // ignora o que nao interessa
    if (!instanceId || fromMe || isGroup) return NextResponse.json({ ok: true });
    // so descarta se o evento for claramente NAO-mensagem
    if (event && !event.includes("message")) return NextResponse.json({ ok: true });
    if (!rawText && !isAudio && !isImage && !isOther) return NextResponse.json({ ok: true });

    const phone = normalizeBrPhone(fromJid.split("@")[0]);
    if (!phone) return NextResponse.json({ ok: true });

    const { data: inst } = await db
      .from("instances")
      .select("id, user_id, uazapi_token, agente_ativo")
      .eq("id", instanceId)
      .single();
    if (!inst) return NextResponse.json({ ok: true });

    // chave OpenAI do dono da instancia (config do usuario; senao cai no env)
    const openaiKey = await resolveOpenAIKey(db, inst.user_id);

    // ANTI-LOOP: nunca tratamos o numero de uma instancia NOSSA como lead.
    // (fromMe ja cobre o eco direto; isto cobre instancia<->instancia em testes
    // com numeros proprios, que geraria ping-pong entre dois agentes.)
    const { data: ownInst } = await db
      .from("instances")
      .select("id")
      .eq("user_id", inst.user_id)
      .eq("phone", phone)
      .limit(1)
      .maybeSingle();
    if (ownInst) return NextResponse.json({ ok: true });

    // acha o lead por telefone (so conversamos com leads conhecidos)
    const { data: lead } = await db
      .from("leads")
      .select("id, name, category, phone_raw, website_kind, crm_stage, fase_funil, ai_paused, pause_reason, auto_streak, opted_out, perfil_id")
      .eq("user_id", inst.user_id)
      .eq("phone", phone)
      .limit(1)
      .maybeSingle();

    if (!lead) return NextResponse.json({ ok: true });

    // resolve o conteudo: texto direto, audio transcrito, ou marcador de midia
    let content = rawText;
    let mediaAck: string | null = null;
    if (!content) {
      if (isAudio) {
        const t = audioUrl ? await transcribeAudioFromUrl(audioUrl, openaiKey) : null;
        if (t) {
          content = t;
        } else {
          content = "[audio recebido]";
          mediaAck = "Recebi seu audio 🙏 mas por aqui consigo te ajudar melhor por texto. Pode me escrever?";
        }
      } else if (isImage) {
        content = "[imagem recebida]";
        mediaAck = "Recebi sua imagem! 🙏 Me conta por texto como posso te ajudar?";
      } else {
        content = "[arquivo recebido]";
        mediaAck = "Recebi seu arquivo 🙏 Pode me escrever por texto o que precisa?";
      }
    }

    // ---- SINAIS para classificar HUMANO vs AUTOMATICO ----
    // historico recente ANTES de inserir a mensagem atual (para medir cadencia
    // e detectar repeticao tipica de robo).
    const { data: priorHist } = await db
      .from("conversas")
      .select("role, content, created_at")
      .eq("lead_id", lead.id)
      .order("created_at", { ascending: false }) // mais recentes primeiro
      .limit(20);
    // volta para ordem cronologica (mais antiga -> mais nova)
    const prior = ((priorHist ?? []) as {
      role: "lead" | "agente" | "sistema";
      content: string;
      created_at: string;
    }[]).reverse();
    const lastAgentAt = [...prior].reverse().find((h) => h.role === "agente")?.created_at ?? null;
    const secondsSinceLastAgent = lastAgentAt
      ? (Date.now() - new Date(lastAgentAt).getTime()) / 1000
      : null;
    const priorLeadMessages = prior.filter((h) => h.role === "lead").map((h) => h.content);

    // Midia que nao conseguimos ler conta como humano (e um lead mandando algo);
    // o marcador "[audio recebido]" nao deve ser confundido com robo/repeticao.
    let cls = mediaAck
      ? { verdict: "human" as const, reason: "midia recebida", confident: false }
      : classifyInbound({ content, secondsSinceLastAgent, priorLeadMessages });
    // sinais inconclusivos -> a IA decide (1 chamada barata)
    if (cls.verdict === "ambiguous") {
      cls = await classifyInboundLLM(content, prior, openaiKey);
    }
    const isAutomatic = cls.verdict === "automatic";

    // registra a mensagem recebida
    const { data: inserted } = await db
      .from("conversas")
      .insert({
        user_id: inst.user_id,
        lead_id: lead.id,
        instance_id: inst.id,
        role: "lead",
        content,
      })
      .select("id")
      .single();
    const myMsgId = inserted?.id;

    // zera o contador de follow-up SO quando o lead respondeu DE VERDADE (humano).
    // Numa mensagem automatica mantemos o lead elegivel a follow-up (a ultima
    // fala "humana" continua sendo a nossa abordagem).
    if (!isAutomatic) {
      await db
        .from("leads")
        .update({ followup_count: 0 })
        .eq("id", lead.id)
        .eq("user_id", inst.user_id);
    }

    // ja optou por sair -> nunca mais responder
    if (lead.opted_out) return NextResponse.json({ ok: true });

    // OPT-OUT: lead pediu para parar -> encerra de forma cordial e nao envia mais
    if (isOptOut(content)) {
      await db
        .from("leads")
        .update({ opted_out: true, ai_paused: true, pause_reason: "opt_out", crm_stage: "perdido" })
        .eq("id", lead.id)
        .eq("user_id", inst.user_id);
      try {
        const bye = "Sem problemas, nao te envio mais nada. Obrigado e bom trabalho! 🙏";
        await sendText(inst.uazapi_token, phone, bye);
        await db.from("conversas").insert({
          user_id: inst.user_id,
          lead_id: lead.id,
          instance_id: inst.id,
          role: "agente",
          content: bye,
        });
      } catch {
        /* ignora */
      }
      return NextResponse.json({ ok: true });
    }

    // settings do dono (notificacao + realismo) — usado aqui e no envio
    const agentSettings = await getAgentSettings(db, inst.user_id);
    const ownerPhone = agentSettings.notify_handoff
      ? normalizeBrPhone(agentSettings.notify_phone ?? "")
      : null;

    // ---- LOOP DE ROBO: a mensagem veio de um sistema automatico ----
    // Nunca respondemos a um robo (e o que gerava o ping-pong eterno). Se isso
    // persistir, PAUSA com motivo 'bot_loop' e avisa o dono. So volta a operar
    // sozinho quando chegar uma mensagem HUMANA de verdade (tratado abaixo).
    if (isAutomatic) {
      const streak = (lead.auto_streak ?? 0) + 1;
      // pausa de imediato em sinal confiavel (repeticao/keyword/IA) ou se persistiu
      const devePausar = !lead.ai_paused && (cls.confident || streak >= 2);
      const patch: Record<string, unknown> = { auto_streak: streak };
      if (devePausar) {
        patch.ai_paused = true;
        patch.pause_reason = "bot_loop";
      }
      await db.from("leads").update(patch).eq("id", lead.id).eq("user_id", inst.user_id);
      if (devePausar) {
        await notifyOwner(
          inst.uazapi_token,
          ownerPhone,
          `🤖 Parece atendimento automatico\n` +
            `${lead.name ?? "Lead"} (${lead.phone_raw ?? phone}) respondeu de forma automatica (${cls.reason}).\n` +
            `Pausei a IA pra evitar loop. Quando um humano responder de verdade, ela volta sozinha. 👀`
        );
      }
      return NextResponse.json({ ok: true });
    }

    // ---- MENSAGEM HUMANA ----
    // Auto-retomada: se o lead estava pausado por LOOP DE ROBO e agora veio um
    // humano de verdade, religa a IA. (Pausa manual / perdido NAO voltam aqui.)
    const pausedByBot = lead.ai_paused && lead.pause_reason === "bot_loop";
    if (pausedByBot) {
      await db
        .from("leads")
        .update({ ai_paused: false, pause_reason: null, auto_streak: 0 })
        .eq("id", lead.id)
        .eq("user_id", inst.user_id);
      lead.ai_paused = false; // libera os bloqueios abaixo nesta mesma execucao
      await notifyOwner(
        inst.uazapi_token,
        ownerPhone,
        `✅ Humano de volta\n${lead.name ?? "Lead"} (${lead.phone_raw ?? phone}) respondeu de verdade; a IA retomou o atendimento.`
      );
    } else if ((lead.auto_streak ?? 0) > 0) {
      // veio humano sem estar pausado: so zera o contador de automaticos
      await db.from("leads").update({ auto_streak: 0 }).eq("id", lead.id).eq("user_id", inst.user_id);
    }

    // bloqueios: agente desligado, lead pausado (manual/perdido), ou etapa
    const stageOk = REPLY_STAGES.includes(lead.crm_stage ?? "contato_iniciado");
    if (!inst.agente_ativo || lead.ai_paused || !stageOk) {
      return NextResponse.json({ ok: true });
    }

    // fase atual do funil (maquina de estados); default = abertura
    const faseAtual = ((lead.fase_funil as Fase) || FASE_INICIAL) as Fase;
    // ja estava em briefing -> esta voltando do agente de briefing (relatorio)
    const voltandoDoBriefing = faseAtual === "BRIEFING";

    // DEBOUNCE: espera o lead terminar de digitar (agrupar bolhas). Se chegou
    // mensagem mais nova depois, deixa a requisicao mais recente responder.
    if (agentSettings.debounce_seconds > 0) {
      await new Promise((r) => setTimeout(r, agentSettings.debounce_seconds * 1000));
      const { data: latest } = await db
        .from("conversas")
        .select("id")
        .eq("lead_id", lead.id)
        .eq("role", "lead")
        .order("created_at", { ascending: false })
        .limit(1)
        .maybeSingle();
      if (latest && myMsgId && latest.id !== myMsgId) {
        return NextResponse.json({ ok: true }); // chegou bolha mais nova; ela responde
      }
    }

    // MIDIA que nao deu pra ler -> responde pedindo texto (sem rodar o LLM)
    if (mediaAck) {
      try {
        const sent = await sendBubbles(inst.uazapi_token, phone, mediaAck, agentSettings.humanize);
        for (const b of sent) {
          await db.from("conversas").insert({
            user_id: inst.user_id,
            lead_id: lead.id,
            instance_id: inst.id,
            role: "agente",
            content: b,
          });
        }
        if ((lead.crm_stage ?? "contato_iniciado") === "contato_iniciado") {
          await db.from("leads").update({ crm_stage: "respondeu" }).eq("id", lead.id).eq("user_id", inst.user_id);
        }
      } catch {
        /* ignora */
      }
      return NextResponse.json({ ok: true });
    }

    // perfil (cerebro)
    const { data: perfil } = lead.perfil_id
      ? await db
          .from("perfis")
          .select("name, price_headline, product, hosting, delivery, persona, knowledge, portfolio, compliance, briefing_link, sales_example")
          .eq("id", lead.perfil_id)
          .maybeSingle()
      : { data: null };

    // historico (ultimas 20 mensagens)
    const { data: hist } = await db
      .from("conversas")
      .select("role, content")
      .eq("lead_id", lead.id)
      .order("created_at", { ascending: true })
      .limit(20);

    const history = (hist ?? [])
      .filter((h) => h.role === "lead" || h.role === "agente")
      .map((h) => ({ role: h.role as "lead" | "agente", content: h.content }));

    // roda o agente (com a fase atual do funil)
    let decision;
    try {
      decision = await runAgent(perfil ?? {}, lead, history, faseAtual, openaiKey);
    } catch (err: any) {
      await db.from("conversas").insert({
        user_id: inst.user_id,
        lead_id: lead.id,
        instance_id: inst.id,
        role: "sistema",
        content: `Erro do agente: ${err?.message ?? err}`,
      });
      return NextResponse.json({ ok: true });
    }

    if (!decision.reply) return NextResponse.json({ ok: true });

    // envia a resposta em bolhas (com "digitando..." e atraso humano)
    let sentBubbles: string[] = [];
    try {
      sentBubbles = await sendBubbles(inst.uazapi_token, phone, decision.reply, agentSettings.humanize);
    } catch (err: any) {
      await db.from("conversas").insert({
        user_id: inst.user_id,
        lead_id: lead.id,
        instance_id: inst.id,
        role: "sistema",
        content: `Falha ao enviar: ${err?.message ?? err}`,
      });
      return NextResponse.json({ ok: true });
    }

    // registra cada bolha enviada no historico
    for (const b of sentBubbles) {
      await db.from("conversas").insert({
        user_id: inst.user_id,
        lead_id: lead.id,
        instance_id: inst.id,
        role: "agente",
        content: b,
      });
    }

    // persiste a fase do funil + etapa do CRM derivada. No briefing o agente
    // CONTINUA ativo (acolhe o relatorio); so pausamos quando o lead e perdido.
    const update: Record<string, unknown> = {
      fase_funil: decision.fase,
      crm_stage: decision.stage ?? "respondeu",
    };
    if (decision.fase === "PERDIDO") {
      update.ai_paused = true;
      update.pause_reason = "lost";
    }

    await db.from("leads").update(update).eq("id", lead.id).eq("user_id", inst.user_id);

    // NOTIFICACOES ao dono (best-effort)
    const destino = ownerPhone;
    if (destino) {
      const entrouNoBriefing = decision.fase === "BRIEFING" && faseAtual !== "BRIEFING";
      let aviso: string | null = null;

      if (entrouNoBriefing) {
        // acabou de esquentar: agente mandou o lead pro briefing
        aviso =
          `🔥 Lead quente!\n` +
          `${lead.name ?? "Lead"} topou e foi para o briefing.\n` +
          `WhatsApp: ${lead.phone_raw ?? phone}\n\n` +
          `O agente segue acolhendo; fique de olho que o relatorio chega aqui. 👉`;
      } else if (voltandoDoBriefing && content.length > 40) {
        // voltou do agente de briefing (provavelmente com o relatorio)
        aviso =
          `📋 Lead voltou do briefing!\n` +
          `${lead.name ?? "Lead"} enviou material na conversa.\n` +
          `WhatsApp: ${lead.phone_raw ?? phone}\n` +
          `Mensagem: "${content.slice(0, 200)}"\n\n` +
          `Confira e finalize com ele. 👉`;
      }

      if (aviso) {
        try {
          await sendText(inst.uazapi_token, destino, aviso);
        } catch {
          /* notificacao e best-effort */
        }
      }
    }

    return NextResponse.json({ ok: true });
  } catch {
    return NextResponse.json({ ok: true });
  }
}
