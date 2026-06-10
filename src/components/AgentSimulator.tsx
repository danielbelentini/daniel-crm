"use client";

import { useEffect, useRef, useState } from "react";
import { Loader2, Send, Sparkles, RotateCcw, FlaskConical } from "lucide-react";
import { splitIntoBubbles } from "@/lib/messageFormat";

interface Perfil {
  id: string;
  name: string;
  emoji: string;
}

interface SimMsg {
  role: "lead" | "agente";
  content: string;
  motivo?: string;
  stage?: string | null;
  handoff?: boolean;
}

const SITE_OPTS = [
  { value: "nenhum", label: "Nao tem site" },
  { value: "instagram", label: "So Instagram" },
  { value: "pagina_google", label: "So pagina do Google" },
  { value: "site_proprio", label: "Ja tem site proprio" },
];

export default function AgentSimulator() {
  const [perfis, setPerfis] = useState<Perfil[]>([]);
  const [perfilId, setPerfilId] = useState("");
  const [leadName, setLeadName] = useState("Joao da Silva");
  const [websiteKind, setWebsiteKind] = useState("nenhum");

  const [msgs, setMsgs] = useState<SimMsg[]>([]);
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [fase, setFase] = useState("ABERTURA"); // fase do funil na simulacao

  const scrollRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    fetch("/api/perfis")
      .then((r) => r.json())
      .then((d) => {
        const list: Perfil[] = d.perfis ?? [];
        setPerfis(list);
        if (list.length) setPerfilId(list[0].id);
      });
  }, []);

  useEffect(() => {
    scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight, behavior: "smooth" });
  }, [msgs, loading]);

  async function send() {
    const text = input.trim();
    if (!text || loading) return;
    setError(null);
    const history = msgs.map((m) => ({ role: m.role, content: m.content }));
    setMsgs((m) => [...m, { role: "lead", content: text }]);
    setInput("");
    setLoading(true);

    try {
      const res = await fetch("/api/agente/simular", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          perfilId,
          lead: { name: leadName, website_kind: websiteKind },
          fase,
          history,
          message: text,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error ?? "erro no agente");
      } else {
        const d = data.decision;
        if (d.fase) setFase(d.fase); // avanca a fase para o proximo turno
        const bubbles = splitIntoBubbles(d.reply);
        setMsgs((m) => [
          ...m,
          ...bubbles.map((b, idx) => ({
            role: "agente" as const,
            content: b,
            // metadados (etapa/handoff/motivo) so na ultima bolha
            ...(idx === bubbles.length - 1
              ? { motivo: d.motivo, stage: d.stage, handoff: d.handoff }
              : {}),
          })),
        ]);
      }
    } catch (e: any) {
      setError(e?.message ?? "erro de rede");
    } finally {
      setLoading(false);
    }
  }

  function reset() {
    setMsgs([]);
    setError(null);
    setInput("");
    setFase("ABERTURA");
  }

  return (
    <div className="card overflow-hidden">
      {/* cabecalho */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 p-4">
        <p className="flex items-center gap-2 font-semibold text-slate-800">
          <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-violet-50 text-violet-600">
            <FlaskConical className="h-4 w-4" />
          </span>
          Simulador do agente
        </p>
        <div className="flex items-center gap-2">
          <span className="badge badge-sky">fase: {fase}</span>
          <button onClick={reset} className="btn-ghost text-xs">
            <RotateCcw className="h-3.5 w-3.5" /> Limpar
          </button>
        </div>
      </div>

      {/* cenario */}
      <div className="grid grid-cols-1 gap-3 border-b border-slate-100 bg-slate-50/60 p-4 sm:grid-cols-3">
        <div>
          <label className="label text-xs">Perfil (nicho)</label>
          {perfis.length === 0 ? (
            <a href="/dashboard/perfis" className="text-sm text-emerald-600 underline">
              Crie um perfil
            </a>
          ) : (
            <select value={perfilId} onChange={(e) => setPerfilId(e.target.value)} className="input py-2 text-sm">
              {perfis.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.emoji} {p.name}
                </option>
              ))}
            </select>
          )}
        </div>
        <div>
          <label className="label text-xs">Nome do lead</label>
          <input value={leadName} onChange={(e) => setLeadName(e.target.value)} className="input py-2 text-sm" />
        </div>
        <div>
          <label className="label text-xs">Situacao do site</label>
          <select value={websiteKind} onChange={(e) => setWebsiteKind(e.target.value)} className="input py-2 text-sm">
            {SITE_OPTS.map((o) => (
              <option key={o.value} value={o.value}>
                {o.label}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* chat */}
      <div ref={scrollRef} className="h-80 space-y-2 overflow-y-auto bg-slate-50 p-4">
        {msgs.length === 0 && !loading && (
          <div className="flex h-full flex-col items-center justify-center text-center text-sm text-slate-400">
            <Sparkles className="mb-2 h-6 w-6 text-violet-300" />
            Mande uma mensagem como se fosse o lead e veja como o agente responde.
            <br />
            Nada aqui e enviado no WhatsApp.
          </div>
        )}
        {msgs.map((m, i) => {
          const isAgent = m.role === "agente";
          return (
            <div key={i} className={`flex ${isAgent ? "justify-end" : "justify-start"}`}>
              <div className="max-w-[80%]">
                <div
                  className={`rounded-2xl px-3 py-2 text-sm ${
                    isAgent ? "bg-emerald-500 text-white" : "bg-white text-slate-800 ring-1 ring-slate-200"
                  }`}
                >
                  <p className="whitespace-pre-line">{m.content}</p>
                </div>
                {isAgent && (m.stage || m.handoff) && (
                  <div className="mt-1 flex flex-wrap items-center gap-1.5">
                    {m.stage && <span className="badge badge-sky">{m.stage}</span>}
                    {m.handoff && <span className="badge badge-amber">entrega ao humano</span>}
                    {m.motivo && <span className="text-[11px] text-slate-400">{m.motivo}</span>}
                  </div>
                )}
              </div>
            </div>
          );
        })}
        {loading && (
          <div className="flex justify-end">
            <div className="rounded-2xl bg-emerald-500/80 px-3 py-2 text-white">
              <Loader2 className="h-4 w-4 animate-spin" />
            </div>
          </div>
        )}
      </div>

      {/* input */}
      <div className="flex items-center gap-2 border-t border-slate-200 p-3">
        <input
          value={input}
          onChange={(e) => setInput(e.target.value)}
          onKeyDown={(e) => e.key === "Enter" && !e.shiftKey && (e.preventDefault(), send())}
          placeholder="Escreva como o lead..."
          className="input flex-1"
        />
        <button onClick={send} disabled={loading || !input.trim()} className="btn-primary shrink-0">
          {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
        </button>
      </div>

      {error && <p className="border-t border-rose-100 bg-rose-50 px-4 py-2 text-sm text-rose-600">{error}</p>}
    </div>
  );
}
