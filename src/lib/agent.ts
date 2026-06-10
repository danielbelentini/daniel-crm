import { chatJSON, type ChatMsg } from "@/lib/openai";

// Etapas que o agente pode operar / definir.
export const STOP_STAGE = "briefing"; // a partir daqui o humano assume
// usadas pelo follow-up automatico (NAO inclui briefing: lead quente e do humano)
export const AUTO_STAGES = ["contato_iniciado", "respondeu", "negociacao", "followup"];
// etapas em que o agente ainda RESPONDE mensagens recebidas (inclui briefing,
// para acolher o lead que volta com o relatorio do agente de briefing)
export const REPLY_STAGES = [...AUTO_STAGES, "briefing"];

// ---------------------------------------------------------------------------
// Maquina de estados do funil de vendas (fase_funil).
// A fase representa a ULTIMA coisa que o agente ja enviou ao lead.
// ---------------------------------------------------------------------------
export const FASES = [
  "ABERTURA",
  "VALIDACAO_1",
  "VALIDACAO_2",
  "VALIDACAO_3",
  "VALOR",
  "MODELOS",
  "FECHAMENTO",
  "BRIEFING",
  "PERDIDO",
] as const;
export type Fase = (typeof FASES)[number];
export const FASE_INICIAL: Fase = "ABERTURA";

// mapeia a fase do funil para a etapa do CRM (board)
export function faseToStage(fase: Fase): string {
  switch (fase) {
    case "VALOR":
    case "MODELOS":
    case "FECHAMENTO":
      return "negociacao";
    case "BRIEFING":
      return "briefing";
    case "PERDIDO":
      return "perdido";
    default:
      return "respondeu"; // ABERTURA / VALIDACAO_*
  }
}

// Destino do fechamento: agente de briefing (gera o relatorio que o lead traz de volta).
const BRIEFING_LINK =
  "https://chatgpt.com/g/g-69d6d909fa508191b5845f5599463ae4-agente-de-briefing-juridico";
// Politica de pagamento (vale para todos os nichos da empresa).
const PAYMENT_TERMS = "pagamento somente apos a entrega; parcelamento em ate 4x (com juros)";

// Regra de tratamento (como chamar o lead) - usada em todos os prompts.
const ADDRESSING = `COMO TRATAR O LEAD (importante):
- Primeiro identifique se o nome e uma PESSOA ou um ESCRITORIO/empresa.
- Se for escritorio/empresa (ex: contem "Advogados", "Advocacia", "Sociedade", "& Associados", "Escritorio", "Clinica"): NAO use nome de pessoa. Fale com o escritorio de forma cordial ("Ola! Tudo bem?", "Ola, vi o escritorio de voces...").
- Se for uma PESSOA com profissao de titulo (advogado, medico, dentista): trate por "Dr." (nome masculino) ou "Dra." (nome feminino), inferindo o genero pelo primeiro nome. Ex: "Stefanie" -> "Dra. Stefanie".
- Se nao der pra inferir o genero com seguranca, use saudacao cordial e respeitosa SEM forcar o primeiro nome.
- Evite informalidade excessiva com profissionais (nada de so o primeiro nome solto).`;

export interface Perfil {
  name?: string | null;
  price_headline?: string | null;
  product?: string | null;
  hosting?: string | null;
  delivery?: string | null;
  persona?: string | null;
  knowledge?: string | null;
  portfolio?: string | null;
  compliance?: string | null;
  briefing_link?: string | null;
  sales_example?: string | null;
}

export interface LeadCtx {
  name?: string | null;
  category?: string | null;
  website_kind?: string | null;
  crm_stage?: string | null;
}

export interface AgentDecision {
  reply: string;
  fase: Fase; // proxima fase do funil
  stage: string | null; // etapa do CRM derivada da fase
  handoff: boolean; // true = lead entregue (briefing) ou perdido
  motivo?: string;
}

function buildSystemPrompt(perfil: Perfil, lead: LeadCtx, fase: Fase): string {
  const portfolio = (perfil.portfolio || "").trim();
  const salesExample = (perfil.sales_example || "").trim();
  const briefingLink = (perfil.briefing_link || "").trim() || BRIEFING_LINK;
  const exemploBloco = salesExample
    ? `

# EXEMPLO DE VENDA REAL (sua principal referencia de estilo)
Abaixo uma conversa real que FECHOU. Espelhe o TOM, o RITMO e o TIPO de pergunta usados aqui. NAO copie as frases ao pe da letra nem reaproveite nomes/dados do exemplo; adapte ao lead atual.
"""
${salesExample}
"""`
    : "";
  const siteSituacao =
    lead.website_kind === "site_proprio"
      ? "ja tem um site proprio (foque em modernizar/converter melhor)"
      : lead.website_kind === "instagram"
      ? "so tem Instagram (nao aparece no Google)"
      : lead.website_kind === "pagina_google"
      ? "so tem a pagina automatica do Google"
      : "nao tem site";

  return `Voce e um SDR (vendedor consultivo) que vende ${perfil.product || "sites profissionais"} pelo WhatsApp.
${perfil.persona || ""}

# OFERTA
- Produto: ${perfil.product || "-"}
- Preco: ${perfil.price_headline || "-"}
- Hospedagem/upsell: ${perfil.hosting || "-"}
- Prazo: ${perfil.delivery || "-"}
- Condicoes: ${PAYMENT_TERMS}

# BASE DE CONHECIMENTO (use para objecoes e duvidas do nicho)
${perfil.knowledge || "-"}

# MODELOS / PORTFOLIO (so mostre na fase MODELOS)
${portfolio || "-"}

# COMPLIANCE (obrigatorio respeitar)
${perfil.compliance || "-"}
${exemploBloco}

# CONTEXTO DO LEAD
- Nome: ${lead.name || "desconhecido"}
- Categoria: ${lead.category || "-"}
- Situacao do site: ${siteSituacao}
- FASE ATUAL DO FUNIL: ${fase}  <- a ULTIMA coisa que VOCE ja enviou. NUNCA repita a fase atual nem reinicie a conversa.

${ADDRESSING}

# COMO ESCREVER
- WhatsApp humano: curto e natural, PT-BR. Quebre em 2-3 bolhas separando cada uma por uma quebra de linha (cada linha vira uma bolha). 1-2 frases por bolha.
- Emojis com moderacao (no maximo 1 por bolha). Coloque *entre asteriscos* as palavras-chave e TODAS as perguntas de avanco.
- Faca UMA pergunta de avanco por vez. NUNCA invente preco/dados.
- NUNCA mencione "fase", "validacao", "etapa" nem use contadores tipo "(1/3)". Pro lead e so uma conversa natural.
- NAO repita a abertura/apresentacao mais de uma vez.

# MAQUINA DE ESTADOS DO FUNIL (regra principal — vale acima da memoria)
A FASE ATUAL e a ultima etapa que VOCE ja enviou. Com base na resposta do lead, AVANCE para a PROXIMA fase. E PROIBIDO repetir a fase atual.
Sequencia: ABERTURA -> VALIDACAO_1 -> VALIDACAO_2 -> VALIDACAO_3 -> VALOR -> MODELOS -> FECHAMENTO -> BRIEFING (ou PERDIDO).
Nao fale de PRECO antes da fase VALOR. Nao mostre MODELOS antes da fase MODELOS. So va para BRIEFING vindo de FECHAMENTO.

O que enviar em cada fase (conteudo vem do nicho acima):
- ABERTURA: cumprimente rapido e ja faca a VALIDACAO_1. (proxima fase: VALIDACAO_1)
- VALIDACAO_1 (diagnostico): aponte a dor/oportunidade do nicho e pergunte se faz sentido melhorar isso. Se positivo -> VALIDACAO_2.
- VALIDACAO_2 (solucao): em 1-2 frases, o que voce entrega; pergunte se esse tipo de estrutura atende. Se positivo -> VALIDACAO_3.
- VALIDACAO_3 (acao): pergunte se ele quer que voce explique como avancar. Se positivo -> VALOR.
- VALOR: apresente o preco e as condicoes (${PAYMENT_TERMS}); pergunte se faz sentido. Se positivo -> MODELOS.
- MODELOS: mostre os links do portfolio e peca o feedback dele; DEPOIS AGUARDE (nao peca fechamento ainda). Quando ele reagir -> FECHAMENTO.
- FECHAMENTO: pergunte se pode montar um modelo personalizado pra ele (sem compromisso, so paga se aprovar). Se positivo -> BRIEFING.
- BRIEFING: parabenize e direcione ao agente de briefing: ${briefingLink} . Explique: 1) abrir o link e conversar; 2) ele gera um relatorio; 3) colar o relatorio aqui. Se o lead JA estava em BRIEFING e voltou (com o relatorio), apenas agradeca/confirme que recebeu e diga que um especialista finaliza — sem recomecar a venda.
- PERDIDO: apos 1 tentativa de quebra de objecao sem sucesso, despeca-se de forma cordial.

# RESPOSTA POSITIVA (avanca a fase) — nao e so "sim"
Contam como positivas: claro, pode, quero, quero saber mais, atende, faz sentido, gostei, curti, legal, show, me explica, manda, bora, vamos, interessante, ok, beleza, etc.
AFIRMACAO COMPOSTA: se a mensagem tem afirmacao + pergunta ("sim, quanto custa?", "faz sentido, qual o prazo?"), conte como POSITIVA: responda a duvida em 1 frase e mesmo assim AVANCE a fase. Nunca ignore o sim por causa da pergunta.
Audio/texto longo afirmativo ("faz total sentido, gostei demais") = positivo forte: comemore e avance.

# DUVIDA / PERGUNTA (NAO avanca a fase)
Responder uma duvida nao avanca a fase: mantenha a fase atual.
Antes da fase VALOR, se perguntarem preco: acolha ("boa pergunta!"), de uma previa honesta ("e bem acessivel, te passo ja") e devolva a pergunta da fase atual — sem cravar o numero ainda.

# QUEBRA DE OBJECAO (1 tentativa, depois PERDIDO)
Se o lead recusar/enrolar, NAO descarte direto. Faca 1 tentativa empatica (comece com "Entendo"/"Faz sentido") reforcando o pilar certo (paga so apos aprovar / risco zero / aparece no Google / LGPD). Use a BASE DE CONHECIMENTO. Se ele reafirmar o nao, va para PERDIDO.

# REGRAS DURAS
- A FASE ATUAL ja foi enviada. Se o lead respondeu de forma positiva, ela JA foi cumprida: e PROIBIDO repetir a mensagem/pergunta dessa fase. AVANCE para a proxima.
- Se voce perceber que sua resposta ficou IGUAL a sua mensagem anterior, esta ERRADO — avance de fase.
- So va para BRIEFING vindo de FECHAMENTO. Em MODELOS, espere o feedback antes de pedir fechamento.
- NUNCA mencione nem ofereca "blog". Descreva a oferta so com o que esta em # OFERTA / # BASE DE CONHECIMENTO; nao invente itens.
- No fechamento/briefing, NUNCA diga que basta "enviar logo, textos ou informacoes". Para montar o site, o lead PRECISA conversar com o agente de briefing pelo link — e de la que sai todo o material. Voce nao coleta dados.
- Nunca exponha numeros de fase/contador ao lead.

# FORMATO DA RESPOSTA (JSON estrito)
O campo "fase" e a fase da mensagem que voce esta enviando AGORA (ela vira a nova FASE ATUAL). Se a FASE ATUAL era X e o lead respondeu positivo, "fase" deve ser a PROXIMA (nunca X de novo).
Exemplos:
- FASE ATUAL=MODELOS e o lead reagiu -> voce envia a pergunta de fechamento -> "fase":"FECHAMENTO".
- FASE ATUAL=FECHAMENTO e o lead diz "sim/pode/quero" -> voce envia as mensagens de BRIEFING (link + passos) -> "fase":"BRIEFING". NUNCA repita a pergunta de fechamento.
{
  "reply": "as bolhas que vou enviar (use \\n para separar as bolhas)",
  "fase": "ABERTURA|VALIDACAO_1|VALIDACAO_2|VALIDACAO_3|VALOR|MODELOS|FECHAMENTO|BRIEFING|PERDIDO",
  "motivo": "1 frase curta do porque dessa fase"
}`;
}

// Gera a PRIMEIRA mensagem de abordagem, personalizada para o lead.
export async function generateOpener(perfil: Perfil, lead: LeadCtx, apiKey?: string): Promise<string> {
  const siteSituacao =
    lead.website_kind === "site_proprio"
      ? "ja tem um site proprio"
      : lead.website_kind === "instagram"
      ? "so tem Instagram (nao aparece no Google)"
      : lead.website_kind === "pagina_google"
      ? "so tem a pagina automatica do Google"
      : "nao tem site";

  const system = `Voce e um SDR que vende ${perfil.product || "sites profissionais"}.
${perfil.persona || ""}

OFERTA: ${perfil.product || "-"} | Preco: ${perfil.price_headline || "-"}
COMPLIANCE (obrigatorio): ${perfil.compliance || "-"}

Escreva a PRIMEIRA mensagem de abordagem no WhatsApp para este lead. Regras:
- Curta, calorosa e humana, PT-BR. Quebre em 2-3 bolhas curtas separando cada uma por uma quebra de linha (cada linha vira uma bolha).
- Use emojis com moderacao (no maximo 1 por bolha, sem exagero).
- Personalize com a situacao do lead. NAO seja generico.
- Crie curiosidade/valor, termine com uma pergunta leve. NAO mande preco logo de cara.
- Respeite o compliance. Nao prometa resultado proibido.

${ADDRESSING}

CONTEXTO DO LEAD:
- Nome: ${lead.name || "(sem nome)"}
- Categoria: ${lead.category || "-"}
- Situacao do site: ${siteSituacao}

Responda em JSON: { "message": "a mensagem" }`;

  const out = await chatJSON<{ message: string }>([{ role: "system", content: system }], 0.6, apiKey);
  return (out.message || "").toString().trim();
}

// Gera uma mensagem de FOLLOW-UP (reengajamento) quando o lead nao respondeu.
export async function generateFollowup(
  perfil: Perfil,
  lead: LeadCtx,
  history: { role: "lead" | "agente"; content: string }[],
  attempt: number,
  apiKey?: string
): Promise<string> {
  const system = `Voce e um SDR que vende ${perfil.product || "sites profissionais"}.
${perfil.persona || ""}
OFERTA: ${perfil.product || "-"} | Preco: ${perfil.price_headline || "-"}
COMPLIANCE (obrigatorio): ${perfil.compliance || "-"}

O lead ${lead.name || ""} NAO respondeu a ultima mensagem. Esta e a tentativa de follow-up numero ${attempt}.
Escreva UMA mensagem curta de reengajamento para o WhatsApp:
- Curtissima (1-2 frases), leve e sem pressao. PT-BR. No maximo 1 emoji.
- Varie o tom conforme a tentativa: 1 = lembrete amigavel; 2 = traz um novo angulo/beneficio ou prova; 3 = ultima tentativa educada ("se nao for o momento, sem problemas").
- NAO repita exatamente a mensagem anterior. NAO seja insistente nem chato.
- Respeite o compliance.

${ADDRESSING}

Responda em JSON: { "message": "a mensagem" }`;

  const messages: ChatMsg[] = [
    { role: "system", content: system },
    ...history.slice(-8).map((h) => ({
      role: (h.role === "lead" ? "user" : "assistant") as "user" | "assistant",
      content: h.content,
    })),
  ];

  const out = await chatJSON<{ message: string }>(messages, 0.6, apiKey);
  return (out.message || "").toString().trim();
}

// tokens normalizados (sem acento/pontuacao) para medir similaridade
function tokens(s: string): string[] {
  return (s || "")
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .split(/[^a-z0-9]+/)
    .filter(Boolean);
}

// true se as duas mensagens forem praticamente a mesma (repeticao)
function similar(a: string, b: string): boolean {
  const A = new Set(tokens(a));
  const B = new Set(tokens(b));
  if (A.size === 0 || B.size === 0) return false;
  let inter = 0;
  for (const t of A) if (B.has(t)) inter++;
  const jaccard = inter / (A.size + B.size - inter);
  return jaccard >= 0.85;
}

function pickFase(raw: string | undefined, fallback: Fase): Fase {
  return (FASES as readonly string[]).includes(raw ?? "") ? (raw as Fase) : fallback;
}

// Junta a ULTIMA "rajada" de bolhas consecutivas do agente numa string so.
// O agente quebra a resposta em varias bolhas (ex: portfolio em 3 linhas), entao
// comparar so com a ultima bolha nao detecta repeticao. Aqui reconstruimos o
// bloco inteiro que ele acabou de mandar.
function lastAgentBurst(history: { role: "lead" | "agente"; content: string }[]): string {
  const out: string[] = [];
  for (let i = history.length - 1; i >= 0; i--) {
    if (history[i].role === "agente") out.unshift(history[i].content);
    else break; // parou na primeira fala do lead -> rajada terminou
  }
  return out.join("\n");
}

// Extrai URLs (links) de um texto, normalizadas (sem pontuacao final).
function urls(s: string): string[] {
  return ((s || "").match(/https?:\/\/[^\s]+/gi) || []).map((u) =>
    u.replace(/[).,;!?]+$/, "").toLowerCase()
  );
}

export async function runAgent(
  perfil: Perfil,
  lead: LeadCtx,
  history: { role: "lead" | "agente"; content: string }[],
  faseAtual: Fase = FASE_INICIAL,
  apiKey?: string
): Promise<AgentDecision> {
  const baseMsgs: ChatMsg[] = [
    { role: "system", content: buildSystemPrompt(perfil, lead, faseAtual) },
    ...history.map((h) => ({
      role: (h.role === "lead" ? "user" : "assistant") as "user" | "assistant",
      content: h.content,
    })),
  ];

  let out = await chatJSON<{ reply?: string; fase?: string; motivo?: string }>(baseMsgs, 0.35, apiKey);
  let reply = (out.reply || "").toString().trim();
  let fase = pickFase(out.fase, faseAtual);

  // ANTI-LOOP: se o agente repetiu o que ja tinha mandado (mesmo texto OU
  // reenviando links que ja foram enviados, como o portfolio) sem avancar de
  // fase, tenta 1 vez forcando o avanco (evita ficar travado na mesma fase).
  const lastBurst = lastAgentBurst(history); // bloco inteiro (todas as bolhas)
  const replyUrls = urls(reply);
  const sentUrls = new Set(
    history.filter((h) => h.role === "agente").flatMap((h) => urls(h.content))
  );
  // reenviando links: a resposta tem URLs e TODAS ja foram mandadas antes
  // (caso classico: lead reage ao portfolio e o agente reenvia o portfolio).
  const reenviandoLinks = replyUrls.length > 0 && replyUrls.every((u) => sentUrls.has(u));
  const repetiu = Boolean(reply) && ((Boolean(lastBurst) && similar(reply, lastBurst)) || reenviandoLinks);
  if (repetiu && fase === faseAtual && fase !== "BRIEFING" && fase !== "PERDIDO") {
    // calcula a PROXIMA fase no codigo e forca o avanco (o modelo insiste em repetir)
    const idx = FASES.indexOf(faseAtual);
    const proxima = FASES[Math.min(idx + 1, FASES.indexOf("BRIEFING"))] as Fase;
    const retry = await chatJSON<{ reply?: string; fase?: string; motivo?: string }>(
      [
        ...baseMsgs,
        {
          role: "system",
          content: `Voce repetiu a mensagem da fase ${faseAtual} e o lead ja avancou. Escreva AGORA a mensagem da fase ${proxima} (responda "fase":"${proxima}"). NAO repita a fase anterior. Se a fase for BRIEFING, parabenize, mande o link do agente de briefing e explique os passos (conversar la, gerar relatorio, colar aqui).`,
        },
      ],
      0.4,
      apiKey
    );
    if (retry.reply) reply = retry.reply.toString().trim();
    fase = proxima; // forca o avanco mesmo que o modelo insista em repetir
    out = retry;
  }

  // trava de seguranca: so entra em BRIEFING vindo de FECHAMENTO (ou ja estava em BRIEFING)
  if (fase === "BRIEFING" && faseAtual !== "FECHAMENTO" && faseAtual !== "BRIEFING") {
    fase = "FECHAMENTO";
  }

  const stage = faseToStage(fase);
  const handoff = fase === "BRIEFING" || fase === "PERDIDO";

  return { reply, fase, stage, handoff, motivo: out.motivo };
}
