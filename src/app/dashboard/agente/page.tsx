"use client";

import { useEffect, useState, useCallback } from "react";
import { Loader2, Bot, Power, MessageSquare, Pause, Play, X, Send, ShieldCheck, Flame, ArrowRight, FlaskConical } from "lucide-react";

interface Instance {
  id: string;
  name: string;
  status: string;
  agente_ativo: boolean;
}

interface Conversa {
  lead_id: string;
  name: string;
  phone_raw: string | null;
  crm_stage: string | null;
  ai_paused: boolean;
  last: string;
  last_role: string;
  last_at: string;
}

interface Msg {
  id: string;
  role: string;
  content: string;
  image_url: string | null;
  created_at: string;
}

const STAGE_STYLE: Record<string, { label: string; cls: string }> = {
  contato_iniciado: { label: "Contato", cls: "badge-slate" },
  respondeu: { label: "Respondeu", cls: "badge-sky" },
  negociacao: { label: "Negociacao", cls: "badge-amber" },
  briefing: { label: "Briefing", cls: "badge-amber" },
  followup: { label: "Follow-up", cls: "badge-sky" },
  entregue: { label: "Entregue", cls: "badge-green" },
  perdido: { label: "Perdido", cls: "badge-rose" },
};

function initials(name?: string | null): string {
  const parts = (name ?? "").trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "?";
  return ((parts[0][0] ?? "") + (parts[1]?.[0] ?? "")).toUpperCase();
}

function timeAgo(iso?: string): string {
  if (!iso) return "";
  const diff = Date.now() - new Date(iso).getTime();
  const m = Math.floor(diff / 60000);
  if (m < 1) return "agora";
  if (m < 60) return `${m}min`;
  const h = Math.floor(m / 60);
  if (h < 24) return `${h}h`;
  const d = Math.floor(h / 24);
  return `${d}d`;
}

export default function AgentePage() {
  const [instances, setInstances] = useState<Instance[]>([]);
  const [conversas, setConversas] = useState<Conversa[]>([]);
  const [loading, setLoading] = useState(true);
  const [togglingId, setTogglingId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const [openLead, setOpenLead] = useState<Conversa | null>(null);
  const [msgs, setMsgs] = useState<Msg[]>([]);
  const [loadingMsgs, setLoadingMsgs] = useState(false);
  const [runningFollowup, setRunningFollowup] = useState(false);
  const [followupMsg, setFollowupMsg] = useState<string | null>(null);

  const load = useCallback(async () => {
    const [i, c] = await Promise.all([
      fetch("/api/instances").then((r) => r.json()),
      fetch("/api/conversas").then((r) => r.json()),
    ]);
    setInstances(i.instances ?? []);
    setConversas(c.conversas ?? []);
    setLoading(false);
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  // fecha o modal com Esc
  useEffect(() => {
    if (!openLead) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpenLead(null);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [openLead]);

  async function toggleAgente(inst: Instance) {
    setTogglingId(inst.id);
    setError(null);
    const res = await fetch(`/api/instances/${inst.id}/agente`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ativo: !inst.agente_ativo }),
    });
    const data = await res.json();
    setTogglingId(null);
    if (!res.ok) setError(data.error ?? "erro");
    else load();
  }

  async function runFollowup() {
    setRunningFollowup(true);
    setFollowupMsg(null);
    const res = await fetch("/api/cron/followup", { method: "POST" });
    const data = await res.json();
    setRunningFollowup(false);
    setFollowupMsg(
      res.ok
        ? `Follow-up: ${data.sent} enviado(s), ${data.skipped} pulado(s) (${data.candidatos} candidatos).`
        : `Erro: ${data.error}`
    );
    load();
    setTimeout(() => setFollowupMsg(null), 6000);
  }

  async function openConversa(c: Conversa) {
    setOpenLead(c);
    setLoadingMsgs(true);
    const res = await fetch(`/api/conversas?leadId=${c.lead_id}`);
    const data = await res.json();
    setMsgs(data.mensagens ?? []);
    setLoadingMsgs(false);
  }

  async function togglePause(c: Conversa) {
    await fetch(`/api/leads/${c.lead_id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ai_paused: !c.ai_paused }),
    });
    setOpenLead({ ...c, ai_paused: !c.ai_paused });
    load();
  }

  // leads que o agente entregou (briefing) e aguardam o humano
  const precisam = conversas.filter((c) => c.crm_stage === "briefing");

  if (loading) {
    return (
      <div className="flex justify-center py-20 text-slate-400">
        <Loader2 className="h-6 w-6 animate-spin" />
      </div>
    );
  }

  const agentesAtivos = instances.filter((i) => i.agente_ativo).length;
  const pausados = conversas.filter((c) => c.ai_paused).length;

  const stats = [
    { label: "Agentes ligados", value: agentesAtivos, icon: Bot, grad: "from-emerald-500 to-green-600" },
    { label: "Conversas", value: conversas.length, icon: MessageSquare, grad: "from-sky-500 to-blue-600" },
    { label: "Precisam de voce", value: precisam.length, icon: Flame, grad: "from-amber-500 to-orange-600" },
    { label: "Pausados", value: pausados, icon: Pause, grad: "from-slate-500 to-slate-700" },
  ];

  return (
    <div className="mx-auto max-w-6xl">
      {/* header com acoes */}
      <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="page-title flex items-center gap-2">
            <Bot className="h-6 w-6 text-emerald-600" /> Agente IA
          </h1>
          <p className="page-subtitle">
            O SDR responde, qualifica e move o CRM. Ao chegar em <b>Briefing</b>, entrega o lead.
          </p>
        </div>
        <div className="flex gap-2">
          <a href="/dashboard/agente/simulador" className="btn-secondary">
            <FlaskConical className="h-4 w-4" /> Testar agente
          </a>
          <button onClick={runFollowup} disabled={runningFollowup} className="btn-primary">
            {runningFollowup ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
            Follow-ups
          </button>
        </div>
      </div>

      {error && <p className="mb-4 rounded-lg bg-rose-50 px-3 py-2 text-sm text-rose-700">{error}</p>}
      {followupMsg && (
        <p className="mb-4 rounded-lg bg-emerald-50 px-3 py-2 text-sm text-emerald-700">{followupMsg}</p>
      )}

      {/* stats */}
      <div className="mb-6 grid grid-cols-2 gap-4 sm:grid-cols-4">
        {stats.map((s) => {
          const Icon = s.icon;
          return (
            <div key={s.label} className="card p-4">
              <div className={`mb-3 inline-flex rounded-lg bg-gradient-to-br ${s.grad} p-2 text-white shadow`}>
                <Icon className="h-4 w-4" />
              </div>
              <p className="text-2xl font-bold tracking-tight text-slate-800">{s.value}</p>
              <p className="text-xs text-slate-500">{s.label}</p>
            </div>
          );
        })}
      </div>

      {/* precisam de voce (faixa de destaque) */}
      {precisam.length > 0 && (
        <div className="mb-6 overflow-hidden rounded-2xl border border-amber-200 bg-gradient-to-br from-amber-50 to-orange-50 shadow-soft">
          <div className="flex items-center gap-2 border-b border-amber-200/60 px-4 py-3">
            <Flame className="h-4 w-4 text-orange-500" />
            <p className="font-semibold text-amber-800">Precisam de voce</p>
            <span className="badge badge-amber ml-auto">{precisam.length}</span>
          </div>
          <div className="divide-y divide-amber-100">
            {precisam.map((c) => (
              <button
                key={c.lead_id}
                onClick={() => openConversa(c)}
                className="group flex w-full items-center gap-3 px-4 py-3 text-left transition hover:bg-white/60"
              >
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-amber-400 to-orange-500 text-xs font-bold text-white">
                  {initials(c.name)}
                </span>
                <div className="min-w-0 flex-1">
                  <p className="font-medium text-slate-800">{c.name}</p>
                  <p className="truncate text-sm text-slate-500">{c.last}</p>
                </div>
                <ArrowRight className="h-4 w-4 shrink-0 text-amber-500 transition group-hover:translate-x-1" />
              </button>
            ))}
          </div>
        </div>
      )}

      {/* grid principal: conversas em destaque + painel lateral */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        {/* conversas (protagonista) */}
        <div className="lg:col-span-2">
          <div className="card overflow-hidden">
            <div className="flex items-center justify-between border-b border-slate-100 px-4 py-3">
              <h2 className="flex items-center gap-2 text-sm font-semibold text-slate-700">
                <MessageSquare className="h-4 w-4 text-emerald-600" /> Conversas
              </h2>
              <span className="text-xs text-slate-400">{conversas.length} no total</span>
            </div>
            {conversas.length === 0 ? (
              <div className="p-12 text-center text-sm text-slate-400">
                <MessageSquare className="mx-auto mb-3 h-8 w-8 text-slate-300" />
                Nenhuma conversa ainda.
                <br />
                Quando os leads responderem, aparece aqui.
              </div>
            ) : (
              <div className="max-h-[560px] divide-y divide-slate-100 overflow-y-auto">
                {conversas.map((c) => {
                  const st = STAGE_STYLE[c.crm_stage ?? "contato_iniciado"] ?? STAGE_STYLE.contato_iniciado;
                  return (
                    <button
                      key={c.lead_id}
                      onClick={() => openConversa(c)}
                      className="flex w-full items-center gap-3 px-4 py-3 text-left transition hover:bg-slate-50"
                    >
                      <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-slate-500 to-slate-700 text-xs font-bold text-white">
                        {initials(c.name)}
                      </span>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2">
                          <p className="truncate font-medium text-slate-800">{c.name}</p>
                          {c.ai_paused && <span className="badge badge-amber shrink-0">pausado</span>}
                        </div>
                        <p className="truncate text-sm text-slate-500">
                          <span className={c.last_role === "agente" ? "text-emerald-600" : "text-slate-600"}>
                            {c.last_role === "lead" ? "" : c.last_role === "agente" ? "Voce: " : ""}
                          </span>
                          {c.last}
                        </p>
                      </div>
                      <div className="flex shrink-0 flex-col items-end gap-1">
                        <span className={`badge ${st.cls}`}>{st.label}</span>
                        <span className="text-[11px] text-slate-400">{timeAgo(c.last_at)}</span>
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        </div>

        {/* painel lateral de controle */}
        <div className="space-y-4">
          {/* numeros */}
          <div className="card p-4">
            <h3 className="mb-3 flex items-center gap-2 text-sm font-semibold text-slate-700">
              <Power className="h-4 w-4 text-emerald-600" /> Agente nos numeros
            </h3>
            {instances.length === 0 ? (
              <p className="py-2 text-center text-sm text-slate-400">Nenhuma instancia.</p>
            ) : (
              <div className="space-y-2">
                {instances.map((inst) => (
                  <div
                    key={inst.id}
                    className="flex items-center justify-between gap-2 rounded-xl bg-slate-50 p-2.5"
                  >
                    <div className="flex min-w-0 items-center gap-2">
                      <span
                        className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ${
                          inst.agente_ativo ? "bg-emerald-100 text-emerald-600" : "bg-slate-200 text-slate-400"
                        }`}
                      >
                        <Bot className="h-4 w-4" />
                      </span>
                      <div className="min-w-0">
                        <p className="truncate text-sm font-medium text-slate-800">{inst.name}</p>
                        <p className="text-[11px] text-slate-400">
                          {inst.status !== "connected"
                            ? "offline"
                            : inst.agente_ativo
                            ? "respondendo"
                            : "desligado"}
                        </p>
                      </div>
                    </div>
                    <button
                      onClick={() => toggleAgente(inst)}
                      disabled={togglingId === inst.id || inst.status !== "connected"}
                      className={`flex shrink-0 items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-semibold transition disabled:opacity-40 ${
                        inst.agente_ativo
                          ? "bg-rose-50 text-rose-600 hover:bg-rose-100"
                          : "bg-gradient-to-r from-emerald-500 to-green-600 text-white"
                      }`}
                    >
                      {togglingId === inst.id ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <Power className="h-3.5 w-3.5" />
                      )}
                      {inst.agente_ativo ? "Desligar" : "Ligar"}
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* protecao anti-ban (resumo + link) */}
          <a
            href="/dashboard/configuracoes"
            className="card card-hover group block p-4"
          >
            <div className="flex items-center justify-between">
              <h3 className="flex items-center gap-2 text-sm font-semibold text-slate-700">
                <ShieldCheck className="h-4 w-4 text-emerald-600" /> Protecao anti-ban
              </h3>
              <ArrowRight className="h-4 w-4 text-slate-400 transition group-hover:translate-x-1 group-hover:text-emerald-600" />
            </div>
            <p className="mt-2 text-xs leading-relaxed text-slate-500">
              Opt-out automatico, horario de envio, limite diario por instancia e intervalos
              aleatorios. Toque para ajustar.
            </p>
          </a>

          {/* simulador */}
          <a
            href="/dashboard/agente/simulador"
            className="card card-hover group flex items-center justify-between p-4"
          >
            <div className="flex items-center gap-3">
              <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-violet-50 text-violet-600">
                <FlaskConical className="h-4 w-4" />
              </span>
              <div>
                <p className="text-sm font-semibold text-slate-800">Testar o agente</p>
                <p className="text-xs text-slate-500">Simule sem tocar no WhatsApp</p>
              </div>
            </div>
            <ArrowRight className="h-4 w-4 text-slate-400 transition group-hover:translate-x-1 group-hover:text-violet-600" />
          </a>
        </div>
      </div>

      {/* modal de conversa */}
      {openLead && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-sm"
          onClick={() => setOpenLead(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="flex max-h-[85vh] w-full max-w-md flex-col overflow-hidden rounded-2xl bg-white shadow-2xl"
          >
            <div className="flex items-center justify-between border-b border-slate-200 p-4">
              <div>
                <p className="font-semibold">{openLead.name}</p>
                <p className="text-xs text-slate-500">{openLead.phone_raw}</p>
              </div>
              <div className="flex items-center gap-2">
                <button
                  onClick={() => togglePause(openLead)}
                  className={`flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs font-medium ${
                    openLead.ai_paused
                      ? "bg-emerald-50 text-emerald-700"
                      : "bg-amber-50 text-amber-700"
                  }`}
                >
                  {openLead.ai_paused ? <Play className="h-3.5 w-3.5" /> : <Pause className="h-3.5 w-3.5" />}
                  {openLead.ai_paused ? "Retomar IA" : "Pausar IA"}
                </button>
                <button onClick={() => setOpenLead(null)} className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100">
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>

            <div className="flex-1 space-y-2 overflow-y-auto bg-slate-50 p-4">
              {loadingMsgs ? (
                <div className="flex justify-center py-10 text-slate-400">
                  <Loader2 className="h-5 w-5 animate-spin" />
                </div>
              ) : msgs.length === 0 ? (
                <p className="py-10 text-center text-sm text-slate-400">
                  Nenhuma mensagem registrada ainda.
                </p>
              ) : (
                msgs.map((m) => {
                  if (m.role === "sistema")
                    return (
                      <p key={m.id} className="text-center text-xs text-slate-400">
                        {m.content}
                      </p>
                    );
                  const isAgent = m.role === "agente";
                  return (
                    <div key={m.id} className={`flex ${isAgent ? "justify-end" : "justify-start"}`}>
                      <div
                        className={`max-w-[80%] overflow-hidden rounded-2xl text-sm ${
                          isAgent
                            ? "bg-emerald-500 text-white"
                            : "bg-white text-slate-800 ring-1 ring-slate-200"
                        }`}
                      >
                        {m.image_url && (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img src={m.image_url} alt="" className="max-h-48 w-full object-cover" />
                        )}
                        <p className="whitespace-pre-line px-3 py-2">{m.content}</p>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
