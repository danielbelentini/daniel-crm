// ---------------------------------------------------------------------------
// "Portao" do lead: decide se uma mensagem recebida veio de um HUMANO de verdade
// ou de um sistema AUTOMATICO (auto-resposta do WhatsApp Business, mensagem de
// ausencia, bot de menu, confirmacao automatica). E o que impede o agente de
// entrar em ping-pong eterno com um robo.
//
// Estrategia em camadas:
//  1) sinais rapidos e gratis (repeticao, palavras-chave, cadencia);
//  2) quando fica ambiguo, uma chamada barata a IA decide.
// ---------------------------------------------------------------------------
import { isAutoReply } from "@/lib/sending";
import { chatJSON } from "@/lib/openai";

export type Verdict = "human" | "automatic" | "ambiguous";

export interface Classification {
  verdict: Verdict;
  reason: string;
  // confident=true quando temos certeza forte (repeticao/keyword/IA). Usado para
  // pausar de imediato e para liberar a auto-retomada so com humano confiavel.
  confident: boolean;
}

export interface InboundSignals {
  content: string;
  // segundos entre a NOSSA ultima mensagem e a chegada desta (null se nao houver)
  secondsSinceLastAgent: number | null;
  // mensagens anteriores do proprio lead (para detectar repeticao tipica de robo)
  priorLeadMessages: string[];
}

// humano quase nunca le + digita uma resposta em menos de ~7s; abaixo disso e
// um forte indicio de resposta automatica.
const FAST_REPLY_SECONDS = 7;

function tokens(s: string): string[] {
  return (s || "")
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .split(/[^a-z0-9]+/)
    .filter(Boolean);
}

// true se as duas mensagens forem praticamente a mesma (assinatura de robo)
function similar(a: string, b: string): boolean {
  const A = new Set(tokens(a));
  const B = new Set(tokens(b));
  if (A.size === 0 || B.size === 0) return false;
  let inter = 0;
  for (const t of A) if (B.has(t)) inter++;
  const jaccard = inter / (A.size + B.size - inter);
  return jaccard >= 0.82;
}

// Classificacao por sinais (sem IA). Retorna "ambiguous" quando vale a pena
// gastar uma chamada de IA para decidir.
export function classifyInbound(s: InboundSignals): Classification {
  const text = (s.content || "").trim();

  // 1) repeticao: o lead mandou (quase) a mesma coisa de antes -> robo
  if (s.priorLeadMessages.some((p) => similar(p, text))) {
    return { verdict: "automatic", reason: "mensagem repetida (assinatura de robo)", confident: true };
  }

  // 2) padroes classicos de auto-resposta / menu interativo
  if (isAutoReply(text)) {
    return { verdict: "automatic", reason: "padrao de auto-resposta/menu", confident: true };
  }

  // 3) cadencia: resposta praticamente instantanea apos a nossa fala
  const tooFast = s.secondsSinceLastAgent !== null && s.secondsSinceLastAgent < FAST_REPLY_SECONDS;
  const wordCount = text.split(/\s+/).filter(Boolean).length;
  const substantive = wordCount >= 3 || /\?/.test(text);

  if (tooFast && !substantive) {
    // instantaneo E generico/curto -> quase certo que e robo
    return { verdict: "automatic", reason: "resposta instantanea e generica", confident: false };
  }
  if (tooFast) {
    // instantaneo porem com conteudo -> deixa a IA decidir
    return { verdict: "ambiguous", reason: "resposta muito rapida", confident: false };
  }

  // sem nenhum sinal de robo -> humano
  return { verdict: "human", reason: "sem sinais de automacao", confident: substantive };
}

// Camada de IA: classifica humano vs automatico quando os sinais nao bastam.
// Em caso de falha da IA, assume HUMANO (melhor responder um lead real do que
// silenciar; o loop ja fica contido pela deteccao de repeticao).
export async function classifyInboundLLM(
  content: string,
  recent: { role: "lead" | "agente" | "sistema"; content: string }[],
  apiKey?: string
): Promise<Classification> {
  try {
    const ctx = recent
      .slice(-6)
      .map((h) => `${h.role === "agente" ? "EU" : h.role === "lead" ? "CONTATO" : "SIS"}: ${h.content}`)
      .join("\n");

    const system = `Voce e um detector de mensagens AUTOMATICAS no WhatsApp.
Decida se a ULTIMA mensagem do CONTATO foi escrita por um HUMANO de verdade agora, ou por um sistema AUTOMATICO.
Sao AUTOMATICAS: mensagens de ausencia, "recebemos seu contato/mensagem", horario de atendimento, "retornaremos em breve", menus numerados ("digite 1"), confirmacoes geneais, ou frases institucionais que NAO respondem ao que foi dito.
Sao HUMANAS: respostas que dialogam com o contexto, opinioes, perguntas reais, girias, erros de digitacao, decisoes ("pode sim", "quanto custa?", "nao tenho interesse").
Na duvida entre os dois, prefira HUMANO.
Responda em JSON: {"human": true|false, "reason": "motivo curto"}`;

    const user = `Conversa recente:\n${ctx || "(sem historico)"}\n\nULTIMA mensagem do CONTATO:\n"${content}"`;

    const out = await chatJSON<{ human?: boolean; reason?: string }>(
      [
        { role: "system", content: system },
        { role: "user", content: user },
      ],
      0,
      apiKey
    );

    return out.human
      ? { verdict: "human", reason: out.reason || "IA: humano", confident: true }
      : { verdict: "automatic", reason: out.reason || "IA: automatico", confident: true };
  } catch {
    return { verdict: "human", reason: "IA indisponivel; assumindo humano", confident: false };
  }
}
