"use client";

import { useEffect, useState, useCallback } from "react";
import {
  Search,
  Loader2,
  Phone,
  Globe,
  Instagram,
  Facebook,
  Send,
  Trash2,
  Star,
  MapPin,
  ExternalLink,
  Sparkles,
  CheckSquare,
  Square,
  X,
  RotateCcw,
  Clock,
} from "lucide-react";
import { perfilColor } from "@/lib/perfilColors";
import { useConfirm } from "@/components/ConfirmProvider";

interface Perfil {
  id: string;
  name: string;
  emoji: string;
  color: string;
}

interface Instance {
  id: string;
  name: string;
  status: string;
}

interface MessageTpl {
  id: string;
  name: string;
  type: "text" | "image_buttons";
  instance_id: string | null;
}

interface Lead {
  id: string;
  name: string | null;
  category: string | null;
  address: string | null;
  phone: string | null;
  phone_raw: string | null;
  has_phone: boolean;
  website: string | null;
  website_kind: string;
  has_real_site: boolean;
  is_whatsapp: boolean;
  status: string;
  rating: number | null;
  rating_count: number | null;
  scheduled_send_at: string | null;
  scheduled_kind: string | null;
  scheduled_instance_id: string | null;
  perfil: { name: string; emoji: string; color: string } | null;
}

const STATUS_LABEL: Record<string, { label: string; cls: string }> = {
  novo: { label: "Novo", cls: "bg-slate-100 text-slate-600 ring-slate-200" },
  sem_telefone: { label: "Sem telefone", cls: "bg-slate-100 text-slate-500 ring-slate-200" },
  nao_whatsapp: { label: "Nao e WhatsApp", cls: "bg-rose-50 text-rose-600 ring-rose-200" },
  pronto_com_site: {
    label: "Pronto · com site",
    cls: "bg-emerald-50 text-emerald-700 ring-emerald-200",
  },
  pronto_sem_site: {
    label: "Pronto · sem site",
    cls: "bg-teal-50 text-teal-700 ring-teal-200",
  },
  mensagem_enviada: { label: "Mensagem enviada", cls: "bg-amber-50 text-amber-700 ring-amber-200" },
};

const FILTERS = [
  { key: "todos", label: "Todos" },
  { key: "pronto_com_site", label: "Pronto c/ site" },
  { key: "pronto_sem_site", label: "Pronto s/ site" },
  { key: "mensagem_enviada", label: "Enviados" },
  { key: "nao_whatsapp", label: "Sem WhatsApp" },
  { key: "sem_telefone", label: "Sem telefone" },
];

export default function LeadsPage() {
  const confirm = useConfirm();
  const [instances, setInstances] = useState<Instance[]>([]);
  const [instanceId, setInstanceId] = useState("");
  const [query, setQuery] = useState("");
  const [location, setLocation] = useState("");
  const [pages, setPages] = useState(5);
  const [searching, setSearching] = useState(false);

  // IA lista os bairros de um municipio (prospeccao bairro a bairro)
  const [cityForBairros, setCityForBairros] = useState("");
  const [bairros, setBairros] = useState<string[]>([]);
  const [bairrosCity, setBairrosCity] = useState("");
  const [loadingBairros, setLoadingBairros] = useState(false);
  const [bairrosErr, setBairrosErr] = useState<string | null>(null);

  const [summary, setSummary] = useState<any>(null);
  const [error, setError] = useState<string | null>(null);

  const [leads, setLeads] = useState<Lead[]>([]);
  const [filter, setFilter] = useState("todos");
  const [loadingLeads, setLoadingLeads] = useState(true);

  const [messages, setMessages] = useState<MessageTpl[]>([]);
  const [openSendId, setOpenSendId] = useState<string | null>(null);
  const [sendingId, setSendingId] = useState<string | null>(null);
  const [schedulingId, setSchedulingId] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  // preview da mensagem por IA
  const [aiGenLeadId, setAiGenLeadId] = useState<string | null>(null);
  const [aiPreviewLeadId, setAiPreviewLeadId] = useState<string | null>(null);
  const [aiText, setAiText] = useState("");

  // selecao / envio em massa
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [bulkMessageId, setBulkMessageId] = useState("");
  const [bulkSending, setBulkSending] = useState(false);
  const [bulkMode, setBulkMode] = useState<"now" | "schedule">("now");
  const [bulkWhen, setBulkWhen] = useState(""); // datetime-local p/ agendar em massa
  const [bulkText, setBulkText] = useState(""); // mensagem digitada manualmente
  const [bulkImproving, setBulkImproving] = useState(false); // IA melhorando o texto manual

  // perfil de nicho ativo (global, persistido)
  const [perfis, setPerfis] = useState<Perfil[]>([]);
  const [perfilId, setPerfilId] = useState("");

  useEffect(() => {
    fetch("/api/instances")
      .then((r) => r.json())
      .then((d) => {
        setInstances(d.instances ?? []);
        const connected = (d.instances ?? []).find((i: Instance) => i.status === "connected");
        if (connected) setInstanceId(connected.id);
      });
    fetch("/api/messages")
      .then((r) => r.json())
      .then((d) => setMessages(d.messages ?? []));
    fetch("/api/perfis")
      .then((r) => r.json())
      .then((d) => {
        const list: Perfil[] = d.perfis ?? [];
        setPerfis(list);
        const saved = typeof window !== "undefined" ? localStorage.getItem("perfilAtivo") : null;
        if (saved && list.some((p) => p.id === saved)) setPerfilId(saved);
        else if (list.length) setPerfilId(list[0].id);
      });
  }, []);

  function changePerfil(id: string) {
    setPerfilId(id);
    if (typeof window !== "undefined") localStorage.setItem("perfilAtivo", id);
  }

  async function assignPerfilToEmpty() {
    if (!perfilId) return;
    const ativo = perfis.find((p) => p.id === perfilId);
    if (
      !(await confirm({
        title: "Carimbar leads",
        message: `Carimbar todos os leads SEM nicho como "${ativo?.name}"?`,
        confirmText: "Carimbar",
      }))
    )
      return;
    const res = await fetch("/api/leads/assign-perfil", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ perfilId, onlyEmpty: true }),
    });
    const data = await res.json();
    setToast(res.ok ? `${data.updated} lead(s) carimbado(s).` : `Erro: ${data.error}`);
    loadLeads();
    setTimeout(() => setToast(null), 4000);
  }

  const loadLeads = useCallback(async () => {
    setLoadingLeads(true);
    const qs = new URLSearchParams({ status: filter });
    if (perfilId) qs.set("perfilId", perfilId);
    const res = await fetch(`/api/leads?${qs.toString()}`);
    const data = await res.json();
    setLeads(data.leads ?? []);
    setLoadingLeads(false);
  }, [filter, perfilId]);

  useEffect(() => {
    loadLeads();
  }, [loadLeads]);

  async function listarBairros() {
    const city = cityForBairros.trim();
    if (!city) return;
    setLoadingBairros(true);
    setBairrosErr(null);
    setBairros([]);
    try {
      const res = await fetch("/api/leads/bairros", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ city }),
      });
      const data = await res.json();
      if (!res.ok) {
        setBairrosErr(data.error ?? "erro ao listar bairros");
      } else {
        setBairros(data.bairros ?? []);
        setBairrosCity(data.municipio || city);
      }
    } catch {
      setBairrosErr("erro ao listar bairros");
    }
    setLoadingBairros(false);
  }

  async function runSearch(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setSummary(null);
    if (!instanceId) {
      setError("Selecione uma instancia conectada.");
      return;
    }
    setSearching(true);
    const res = await fetch("/api/leads/search", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ query, location, pages, instanceId, perfilId }),
    });
    const data = await res.json();
    setSearching(false);
    if (!res.ok) {
      setError(data.error ?? "erro na busca");
      return;
    }
    setSummary(data.summary);
    loadLeads();
  }

  async function sendTemplate(lead: Lead, messageId: string) {
    setSendingId(lead.id);
    setToast(null);
    const res = await fetch(`/api/leads/${lead.id}/send`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ messageId, instanceId }),
    });
    const data = await res.json();
    setSendingId(null);
    setOpenSendId(null);
    if (!res.ok) {
      setToast(`Erro: ${data.error}`);
    } else {
      setToast("Mensagem enviada! O lead entrou no CRM.");
      loadLeads();
    }
    setTimeout(() => setToast(null), 4000);
  }

  async function generateAIPreview(lead: Lead) {
    setAiGenLeadId(lead.id);
    setAiText("");
    const res = await fetch(`/api/leads/${lead.id}/generate-ai`, { method: "POST" });
    const data = await res.json();
    setAiGenLeadId(null);
    if (!res.ok) {
      setToast(`Erro: ${data.error}`);
      setTimeout(() => setToast(null), 4000);
      return;
    }
    setAiPreviewLeadId(lead.id);
    setAiText(data.message);
  }

  function cancelPreview() {
    setAiPreviewLeadId(null);
    setAiText("");
  }

  async function sendPreview(lead: Lead) {
    if (!instanceId) {
      setToast("Erro: selecione uma instancia conectada (no formulario de busca).");
      setTimeout(() => setToast(null), 4000);
      return;
    }
    if (!aiText.trim()) return;
    setSendingId(lead.id);
    const res = await fetch(`/api/leads/${lead.id}/send`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ text: aiText, instanceId }),
    });
    const data = await res.json();
    setSendingId(null);
    if (!res.ok) {
      setToast(`Erro: ${data.error}`);
    } else {
      setToast("Mensagem enviada! Lead no CRM.");
      setOpenSendId(null);
      cancelPreview();
      loadLeads();
    }
    setTimeout(() => setToast(null), 4000);
  }

  async function scheduleLead(
    lead: Lead,
    opts: { when: string; kind: "ai" | "message"; messageId: string }
  ) {
    if (!opts.when) {
      setToast("Erro: escolha a data e a hora do envio.");
      setTimeout(() => setToast(null), 4000);
      return;
    }
    // resolve a instancia: AI usa a da busca; modelo cai na instancia do modelo
    let inst = instanceId;
    if (!inst && opts.kind === "message") {
      inst = messages.find((m) => m.id === opts.messageId)?.instance_id ?? "";
    }
    if (!inst) {
      setToast("Erro: selecione uma instancia conectada (no formulario de busca).");
      setTimeout(() => setToast(null), 4000);
      return;
    }
    // datetime-local e hora local -> converte para ISO (UTC) sem ambiguidade
    const iso = new Date(opts.when).toISOString();
    setSchedulingId(lead.id);
    setToast(null);
    const res = await fetch(`/api/leads/${lead.id}/schedule`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        scheduled_send_at: iso,
        kind: opts.kind,
        messageId: opts.kind === "message" ? opts.messageId : undefined,
        instanceId: inst,
      }),
    });
    const data = await res.json();
    setSchedulingId(null);
    if (!res.ok) {
      setToast(`Erro: ${data.error}`);
    } else {
      setToast("Envio agendado! ⏰");
      setOpenSendId(null);
      loadLeads();
    }
    setTimeout(() => setToast(null), 4000);
  }

  async function cancelSchedule(lead: Lead) {
    setSchedulingId(lead.id);
    const res = await fetch(`/api/leads/${lead.id}/schedule`, { method: "DELETE" });
    setSchedulingId(null);
    if (res.ok) {
      setToast("Agendamento cancelado.");
      loadLeads();
    } else {
      setToast("Erro ao cancelar agendamento.");
    }
    setTimeout(() => setToast(null), 4000);
  }

  async function restoreLead(lead: Lead) {
    if (
      !(await confirm({
        title: "Restaurar lead",
        message: "Restaurar este lead para reenviar? Ele volta para 'pronto' e sai do funil atual.",
        confirmText: "Restaurar",
      }))
    )
      return;
    const novoStatus = lead.has_real_site ? "pronto_com_site" : "pronto_sem_site";
    await fetch(`/api/leads/${lead.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ status: novoStatus, crm_stage: null, ai_paused: false }),
    });
    loadLeads();
  }

  async function removeLead(lead: Lead) {
    if (
      !(await confirm({
        title: "Remover lead",
        message: "Remover este lead?",
        confirmText: "Remover",
        danger: true,
      }))
    )
      return;
    await fetch(`/api/leads/${lead.id}`, { method: "DELETE" });
    loadLeads();
  }

  function toggleSelect(id: string) {
    setSelected((prev) => {
      const next = new Set(prev);
      next.has(id) ? next.delete(id) : next.add(id);
      return next;
    });
  }

  const selectableLeads = leads.filter(
    (l) => l.is_whatsapp && l.phone && l.status !== "mensagem_enviada"
  );

  function toggleSelectAll() {
    if (selected.size === selectableLeads.length && selectableLeads.length > 0) {
      setSelected(new Set());
    } else {
      setSelected(new Set(selectableLeads.map((l) => l.id)));
    }
  }

  async function improveBulkText() {
    if (!bulkText.trim()) return;
    setBulkImproving(true);
    const res = await fetch("/api/ai/improve-message", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ text: bulkText }),
    });
    const data = await res.json();
    setBulkImproving(false);
    if (!res.ok) {
      setToast(`Erro: ${data.error}`);
      setTimeout(() => setToast(null), 4000);
      return;
    }
    setBulkText(data.message);
  }

  async function bulkSend() {
    if (!bulkMessageId || selected.size === 0) return;
    const isAI = bulkMessageId === "__ai__";
    const isManual = bulkMessageId === "__manual__";
    if ((isAI || isManual) && !instanceId) {
      setToast("Erro: selecione uma instancia conectada (no formulario de busca).");
      setTimeout(() => setToast(null), 4000);
      return;
    }
    if (isManual && !bulkText.trim()) {
      setToast("Erro: digite a mensagem que sera enviada.");
      setTimeout(() => setToast(null), 4000);
      return;
    }
    setBulkSending(true);
    setToast(null);
    const res = await fetch("/api/leads/bulk-send", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(
        isManual
          ? { leadIds: Array.from(selected), text: bulkText.trim(), instanceId }
          : isAI
          ? { leadIds: Array.from(selected), ai: true, instanceId }
          : { leadIds: Array.from(selected), messageId: bulkMessageId, instanceId }
      ),
    });
    const data = await res.json();
    setBulkSending(false);
    if (!res.ok) {
      setToast(`Erro: ${data.error}`);
    } else {
      const resto =
        data.naoProcessados > 0
          ? ` ${data.naoProcessados} ficaram para depois (limite/lote) - rode de novo.`
          : "";
      setToast(
        `Enviadas ${data.sent}${data.failed ? `, ${data.failed} falharam` : ""}.${resto}`
      );
      setSelected(new Set());
      setBulkMessageId("");
      setBulkText("");
      loadLeads();
    }
    setTimeout(() => setToast(null), 6000);
  }

  async function bulkSchedule() {
    if (!bulkMessageId || selected.size === 0) return;
    if (!bulkWhen) {
      setToast("Erro: escolha a data e a hora do envio.");
      setTimeout(() => setToast(null), 4000);
      return;
    }
    const isAI = bulkMessageId === "__ai__";
    const isManual = bulkMessageId === "__manual__";
    // AI/manual usam a instancia da busca; modelo cai na instancia vinculada (resolvida no back)
    if ((isAI || isManual) && !instanceId) {
      setToast("Erro: selecione uma instancia conectada (no formulario de busca).");
      setTimeout(() => setToast(null), 4000);
      return;
    }
    if (isManual && !bulkText.trim()) {
      setToast("Erro: digite a mensagem que sera agendada.");
      setTimeout(() => setToast(null), 4000);
      return;
    }
    setBulkSending(true);
    setToast(null);
    const res = await fetch("/api/leads/bulk-schedule", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        leadIds: Array.from(selected),
        scheduled_send_at: new Date(bulkWhen).toISOString(),
        kind: isManual ? "text" : isAI ? "ai" : "message",
        messageId: isAI || isManual ? undefined : bulkMessageId,
        text: isManual ? bulkText.trim() : undefined,
        instanceId: instanceId || undefined,
      }),
    });
    const data = await res.json();
    setBulkSending(false);
    if (!res.ok) {
      setToast(`Erro: ${data.error}`);
    } else {
      const resto = data.naoAgendados > 0 ? ` ${data.naoAgendados} ignorados (ja enviados/opt-out).` : "";
      setToast(`${data.scheduled} lead(s) agendados. ⏰${resto}`);
      setSelected(new Set());
      setBulkMessageId("");
      setBulkText("");
      setBulkWhen("");
      loadLeads();
    }
    setTimeout(() => setToast(null), 6000);
  }

  // valor minimo do datetime-local da tela = daqui a 1 min (sem agendar no passado)
  const minWhen = (() => {
    const d = new Date(Date.now() + 60_000);
    d.setSeconds(0, 0);
    return new Date(d.getTime() - d.getTimezoneOffset() * 60_000).toISOString().slice(0, 16);
  })();

  const hasConnected = instances.some((i) => i.status === "connected");

  const activePerfil = perfis.find((p) => p.id === perfilId) || null;
  const leadsSemNicho = leads.filter((l) => !l.perfil).length;

  return (
    <div className="mx-auto max-w-6xl">
      <div className="mb-7 flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="page-title">Buscar leads</h1>
          <p className="page-subtitle">
            Pesquisa no Google (Serper Places) e verifica quais numeros tem WhatsApp.
          </p>
        </div>

        {/* seletor de perfil de nicho (global) */}
        {perfis.length > 0 ? (
          <div className="flex items-center gap-2">
            <span className="text-sm text-slate-500">Nicho:</span>
            <select
              value={perfilId}
              onChange={(e) => changePerfil(e.target.value)}
              className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm font-medium outline-none focus:border-emerald-500"
            >
              {perfis.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.emoji} {p.name}
                </option>
              ))}
            </select>
          </div>
        ) : (
          <a href="/dashboard/perfis" className="text-sm font-medium text-emerald-600 underline">
            Criar um perfil de nicho
          </a>
        )}
      </div>

      {activePerfil && (
        <div className="mb-4 flex flex-wrap items-center gap-3 text-sm text-slate-500">
          <span>
            Os leads desta busca serao carimbados como{" "}
            <b className="text-slate-700">
              {activePerfil.emoji} {activePerfil.name}
            </b>
            .
          </span>
          {leadsSemNicho > 0 && (
            <button
              onClick={assignPerfilToEmpty}
              className="rounded-lg border border-slate-200 bg-white px-3 py-1 text-xs font-medium text-slate-600 transition hover:border-emerald-300 hover:text-emerald-600"
            >
              Carimbar {leadsSemNicho} lead(s) sem nicho como {activePerfil.emoji} {activePerfil.name}
            </button>
          )}
        </div>
      )}

      {/* form de busca */}
      <form onSubmit={runSearch} className="card mb-6 p-6">
        {!hasConnected && (
          <p className="mb-4 rounded-xl bg-amber-50 px-4 py-2.5 text-sm text-amber-700 ring-1 ring-amber-200">
            Voce precisa de uma instancia <b>conectada</b> para verificar os numeros.{" "}
            <a href="/dashboard/instancias" className="font-medium underline">
              Conectar agora
            </a>
          </p>
        )}
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          <div className="md:col-span-2">
            <label className="mb-1.5 block text-sm font-medium text-slate-700">O que buscar</label>
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Ex: dentistas em Sao Paulo"
              required
              className="input"
            />
          </div>
          <div>
            <label className="mb-1.5 block text-sm font-medium text-slate-700">
              Localizacao (bairro/cidade)
            </label>
            <input
              value={location}
              onChange={(e) => setLocation(e.target.value)}
              placeholder="Ex: Vila Ede, Sao Paulo SP"
              className="input"
            />
          </div>

          {/* IA lista os bairros de um municipio */}
          <div className="md:col-span-2 rounded-xl border border-slate-200 bg-slate-50 p-3">
            <label className="mb-1.5 block text-sm font-medium text-slate-700">
              Nao sabe os bairros? <span className="font-normal text-slate-400">· a IA lista pra voce</span>
            </label>
            <div className="flex flex-col gap-2 sm:flex-row">
              <input
                value={cityForBairros}
                onChange={(e) => setCityForBairros(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    e.preventDefault();
                    listarBairros();
                  }
                }}
                placeholder="Ex: Santos SP"
                className="input flex-1"
              />
              <button
                type="button"
                onClick={listarBairros}
                disabled={loadingBairros || !cityForBairros.trim()}
                className="btn-secondary whitespace-nowrap"
              >
                {loadingBairros ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Sparkles className="h-4 w-4" />
                )}
                Listar bairros
              </button>
            </div>
            {bairrosErr && <p className="mt-2 text-sm text-rose-600">{bairrosErr}</p>}
            {bairros.length > 0 && (
              <>
                <p className="mt-3 text-xs text-slate-500">
                  {bairros.length} bairro(s) em {bairrosCity}. Clique para preencher a localizacao:
                </p>
                <div className="mt-2 flex flex-wrap gap-2">
                  {bairros.map((b) => (
                    <button
                      key={b}
                      type="button"
                      onClick={() => setLocation(`${b}, ${bairrosCity}`)}
                      className="inline-flex items-center gap-1 rounded-full border border-slate-300 bg-white px-3 py-1 text-sm text-slate-700 transition hover:border-emerald-400 hover:bg-emerald-50 hover:text-emerald-700"
                    >
                      <MapPin className="h-3 w-3" />
                      {b}
                    </button>
                  ))}
                </div>
              </>
            )}
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="mb-1.5 block text-sm font-medium text-slate-700">Paginas</label>
              <select value={pages} onChange={(e) => setPages(Number(e.target.value))} className="input">
                {[1, 2, 3, 4, 5, 8, 10, 12, 15, 20].map((n) => (
                  <option key={n} value={n}>
                    {n}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="mb-1.5 block text-sm font-medium text-slate-700">
                Instancia <span className="font-normal text-slate-400">· busca e envio</span>
              </label>
              <select
                value={instanceId}
                onChange={(e) => setInstanceId(e.target.value)}
                className="input"
              >
                <option value="">Selecione...</option>
                {instances.map((i) => (
                  <option key={i.id} value={i.id} disabled={i.status !== "connected"}>
                    {i.name} {i.status !== "connected" ? "(offline)" : ""}
                  </option>
                ))}
              </select>
            </div>
          </div>
        </div>

        <button type="submit" disabled={searching} className="btn-primary mt-5">
          {searching ? <Loader2 className="h-4 w-4 animate-spin" /> : <Search className="h-4 w-4" />}
          {searching ? "Buscando e verificando..." : "Buscar leads"}
        </button>

        {error && <p className="mt-3 text-sm text-rose-600">{error}</p>}
      </form>

      {/* resumo */}
      {summary && (
        <div className="card mb-6 p-5 fade-up">
          <p className="mb-3 flex items-center gap-2 text-sm font-medium text-slate-700">
            <Sparkles className="h-4 w-4 text-emerald-500" /> Resultado da busca
          </p>
          <div className="grid grid-cols-2 gap-3 md:grid-cols-6">
            <SummaryItem label="Encontrados" value={summary.encontrados} />
            <SummaryItem label="Novos" value={summary.novos} />
            <SummaryItem label="Pronto c/ site" value={summary.prontos_com_site} accent="emerald" />
            <SummaryItem label="Pronto s/ site" value={summary.prontos_sem_site} accent="teal" />
            <SummaryItem label="Sem WhatsApp" value={summary.nao_whatsapp} />
            <SummaryItem label="Duplicados" value={summary.duplicados} />
          </div>
          {summary.checkError && (
            <p className="mt-3 text-sm text-amber-700">
              Aviso na verificacao de WhatsApp: {summary.checkError}
            </p>
          )}
        </div>
      )}

      {/* filtros */}
      <div className="mb-4 flex flex-wrap gap-2">
        {FILTERS.map((f) => (
          <button
            key={f.key}
            onClick={() => setFilter(f.key)}
            className={`rounded-full px-4 py-1.5 text-sm font-medium transition ${
              filter === f.key
                ? "bg-slate-900 text-white shadow-sm"
                : "border border-slate-200 bg-white text-slate-600 hover:border-slate-300 hover:bg-slate-50"
            }`}
          >
            {f.label}
          </button>
        ))}
      </div>

      {/* selecionar todos (so quando ha leads selecionaveis) */}
      {selectableLeads.length > 0 && (
        <div className="mb-4 flex items-center gap-2">
          <button
            onClick={toggleSelectAll}
            className="flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-sm font-medium text-slate-600 transition hover:border-emerald-300 hover:text-emerald-600"
          >
            <CheckSquare className="h-4 w-4" />
            {selected.size === selectableLeads.length
              ? "Limpar selecao"
              : `Selecionar todos prontos (${selectableLeads.length})`}
          </button>
          {selected.size > 0 && (
            <span className="text-sm text-slate-500">{selected.size} selecionado(s)</span>
          )}
        </div>
      )}

      {/* lista de leads */}
      {loadingLeads ? (
        <div className="flex justify-center py-16 text-slate-400">
          <Loader2 className="h-6 w-6 animate-spin" />
        </div>
      ) : leads.length === 0 ? (
        <div className="card p-14 text-center text-slate-400">Nenhum lead nesta categoria.</div>
      ) : (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          {leads.map((lead) => (
            <LeadCard
              key={lead.id}
              lead={lead}
              messages={messages}
              isOpen={openSendId === lead.id}
              sending={sendingId === lead.id}
              selected={selected.has(lead.id)}
              onToggleSelect={() => toggleSelect(lead.id)}
              onToggleSend={() => {
                cancelPreview();
                setOpenSendId(openSendId === lead.id ? null : lead.id);
              }}
              onSend={(messageId) => sendTemplate(lead, messageId)}
              onGenerateAI={() => generateAIPreview(lead)}
              aiGenerating={aiGenLeadId === lead.id}
              aiPreviewText={aiPreviewLeadId === lead.id ? aiText : null}
              onChangePreview={setAiText}
              onSendPreview={() => sendPreview(lead)}
              onCancelPreview={cancelPreview}
              scheduling={schedulingId === lead.id}
              onSchedule={(opts) => scheduleLead(lead, opts)}
              onCancelSchedule={() => cancelSchedule(lead)}
              onRestore={() => restoreLead(lead)}
              onRemove={() => removeLead(lead)}
            />
          ))}
        </div>
      )}

      {/* painel central de envio em massa — aparece assim que ha leads selecionados.
          Sem backdrop bloqueante: a lista atras continua clicavel p/ ajustar a selecao. */}
      {selected.size > 0 && (
        <div className="pointer-events-none fixed inset-0 z-50 flex items-center justify-center p-4">
          <div className="pointer-events-auto w-[min(94vw,440px)] rounded-2xl border border-slate-200 bg-white p-5 shadow-2xl ring-1 ring-black/5 fade-up">
            <div className="mb-1 flex items-center justify-between">
              <h3 className="flex items-center gap-2 text-base font-semibold text-slate-800">
                <span className="inline-flex h-7 min-w-7 items-center justify-center rounded-full bg-emerald-100 px-2 text-sm font-bold text-emerald-700">
                  {selected.size}
                </span>
                lead(s) selecionado(s)
              </h3>
              <button
                onClick={() => setSelected(new Set())}
                disabled={bulkSending}
                title="Limpar selecao"
                className="rounded-lg p-1.5 text-slate-400 transition hover:bg-slate-100 disabled:opacity-60"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <p className="mb-4 text-xs text-slate-400">
              Pode continuar marcando ou desmarcando leads na lista.
            </p>

            {/* escolha do conteudo */}
            <label className="mb-1 block text-xs font-medium text-slate-600">O que enviar</label>
            <select
              value={bulkMessageId}
              onChange={(e) => setBulkMessageId(e.target.value)}
              className="input mb-4"
            >
              <option value="">Escolha o modelo...</option>
              <option value="__manual__">✍️ Escrever mensagem (usa a instancia da busca)</option>
              <option value="__ai__">✨ Personalizar com IA (usa a instancia da busca)</option>
              {messages.map((m) => (
                <option key={m.id} value={m.id} disabled={!m.instance_id}>
                  {m.name} {!m.instance_id ? "(sem instancia)" : ""}
                </option>
              ))}
            </select>

            {/* mensagem digitada na hora + melhorar com IA */}
            {bulkMessageId === "__manual__" && (
              <div className="mb-4 fade-up">
                <div className="mb-1 flex items-center justify-between">
                  <label className="block text-xs font-medium text-slate-600">Sua mensagem</label>
                  <button
                    onClick={improveBulkText}
                    disabled={bulkImproving || !bulkText.trim()}
                    className="flex items-center gap-1 rounded-lg border border-violet-200 bg-violet-50 px-2 py-1 text-xs font-medium text-violet-700 transition hover:border-violet-300 disabled:opacity-50"
                    title="Melhorar a mensagem com IA"
                  >
                    {bulkImproving ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <Sparkles className="h-3.5 w-3.5" />
                    )}
                    Melhorar com IA
                  </button>
                </div>
                <textarea
                  value={bulkText}
                  onChange={(e) => setBulkText(e.target.value)}
                  rows={4}
                  placeholder="Escreva a mensagem que sera enviada para os leads selecionados..."
                  className="input resize-none text-sm"
                />
                <p className="mt-1 text-xs text-slate-400">
                  A mesma mensagem vai para todos os leads selecionados.
                </p>
              </div>
            )}

            {/* agora x agendar */}
            <label className="mb-1 block text-xs font-medium text-slate-600">Quando enviar</label>
            <div className="mb-4 grid grid-cols-2 gap-2 rounded-xl bg-slate-100 p-1">
              <button
                onClick={() => setBulkMode("now")}
                className={`flex items-center justify-center gap-1.5 rounded-lg px-3 py-2 text-sm font-medium transition ${
                  bulkMode === "now" ? "bg-white text-emerald-700 shadow-sm" : "text-slate-500"
                }`}
              >
                <Send className="h-4 w-4" /> Agora
              </button>
              <button
                onClick={() => setBulkMode("schedule")}
                className={`flex items-center justify-center gap-1.5 rounded-lg px-3 py-2 text-sm font-medium transition ${
                  bulkMode === "schedule" ? "bg-white text-indigo-700 shadow-sm" : "text-slate-500"
                }`}
              >
                <Clock className="h-4 w-4" /> Agendar
              </button>
            </div>

            {bulkMode === "schedule" && (
              <div className="mb-4">
                <label className="mb-1 block text-xs font-medium text-slate-600">Data e hora</label>
                <input
                  type="datetime-local"
                  value={bulkWhen}
                  min={minWhen}
                  onChange={(e) => setBulkWhen(e.target.value)}
                  className="input"
                />
              </div>
            )}

            {bulkMode === "now" ? (
              <button
                onClick={bulkSend}
                disabled={
                  !bulkMessageId ||
                  bulkSending ||
                  (bulkMessageId === "__manual__" && !bulkText.trim())
                }
                className="btn-primary w-full justify-center py-2.5"
              >
                {bulkSending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
                Enviar agora
              </button>
            ) : (
              <button
                onClick={bulkSchedule}
                disabled={
                  !bulkMessageId ||
                  !bulkWhen ||
                  bulkSending ||
                  (bulkMessageId === "__manual__" && !bulkText.trim())
                }
                className="flex w-full items-center justify-center gap-1.5 rounded-xl bg-indigo-600 px-3 py-2.5 text-sm font-medium text-white transition hover:bg-indigo-700 disabled:opacity-60"
              >
                {bulkSending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Clock className="h-4 w-4" />}
                Agendar envio
              </button>
            )}
          </div>
        </div>
      )}

      {/* toast */}
      {toast && (
        <div
          className={`fixed bottom-6 left-1/2 z-50 -translate-x-1/2 rounded-xl px-5 py-3 text-sm font-medium text-white shadow-lg fade-up ${
            toast.startsWith("Erro") ? "bg-rose-600" : "bg-emerald-600"
          }`}
        >
          {toast}
        </div>
      )}
    </div>
  );
}

function SummaryItem({
  label,
  value,
  accent,
}: {
  label: string;
  value: number;
  accent?: "emerald" | "teal";
}) {
  const color =
    accent === "emerald" ? "text-emerald-600" : accent === "teal" ? "text-teal-600" : "text-slate-800";
  return (
    <div className="rounded-xl bg-slate-50 p-3 text-center ring-1 ring-slate-100">
      <p className={`text-2xl font-bold ${color}`}>{value ?? 0}</p>
      <p className="text-xs text-slate-500">{label}</p>
    </div>
  );
}

function WebsiteTag({ kind, website }: { kind: string; website: string | null }) {
  const map: Record<string, { label: string; icon: any; cls: string }> = {
    site_proprio: { label: "Site proprio", icon: Globe, cls: "bg-emerald-50 text-emerald-700" },
    instagram: { label: "Instagram", icon: Instagram, cls: "bg-pink-50 text-pink-600" },
    facebook: { label: "Facebook", icon: Facebook, cls: "bg-blue-50 text-blue-600" },
    linktree: { label: "Linktree", icon: ExternalLink, cls: "bg-green-50 text-green-700" },
    whatsapp_link: { label: "Link WhatsApp", icon: ExternalLink, cls: "bg-emerald-50 text-emerald-600" },
    pagina_google: { label: "Pagina Google", icon: Globe, cls: "bg-amber-50 text-amber-600" },
    nenhum: { label: "Sem site", icon: Globe, cls: "bg-slate-100 text-slate-400" },
  };
  const info = map[kind] ?? map.nenhum;
  const Icon = info.icon;
  const content = (
    <span className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-medium ${info.cls}`}>
      <Icon className="h-3.5 w-3.5" />
      {info.label}
    </span>
  );
  if (website && kind !== "nenhum") {
    return (
      <a href={website} target="_blank" rel="noreferrer" className="transition hover:opacity-80">
        {content}
      </a>
    );
  }
  return content;
}

function LeadCard({
  lead,
  messages,
  isOpen,
  sending,
  selected,
  onToggleSelect,
  onToggleSend,
  onSend,
  onGenerateAI,
  aiGenerating,
  aiPreviewText,
  onChangePreview,
  onSendPreview,
  onCancelPreview,
  scheduling,
  onSchedule,
  onCancelSchedule,
  onRestore,
  onRemove,
}: {
  lead: Lead;
  messages: MessageTpl[];
  isOpen: boolean;
  sending: boolean;
  selected: boolean;
  onToggleSelect: () => void;
  onToggleSend: () => void;
  onSend: (messageId: string) => void;
  onGenerateAI: () => void;
  aiGenerating: boolean;
  aiPreviewText: string | null;
  onChangePreview: (t: string) => void;
  onSendPreview: () => void;
  onCancelPreview: () => void;
  scheduling: boolean;
  onSchedule: (opts: { when: string; kind: "ai" | "message"; messageId: string }) => void;
  onCancelSchedule: () => void;
  onRestore: () => void;
  onRemove: () => void;
}) {
  const st = STATUS_LABEL[lead.status] ?? STATUS_LABEL.novo;
  const isPronto = lead.status === "pronto_com_site" || lead.status === "pronto_sem_site";
  const canSend = lead.is_whatsapp && lead.phone && lead.status !== "mensagem_enviada";

  // estado local do mini-form de agendamento
  const [schedKind, setSchedKind] = useState<"ai" | "message">("ai");
  const [schedMsgId, setSchedMsgId] = useState("");
  const [schedWhen, setSchedWhen] = useState("");
  // valor minimo do datetime-local = agora (nao deixa agendar no passado)
  const minWhen = (() => {
    const d = new Date(Date.now() + 60_000);
    d.setSeconds(0, 0);
    const off = d.getTimezoneOffset();
    return new Date(d.getTime() - off * 60_000).toISOString().slice(0, 16);
  })();
  const schedLabel = lead.scheduled_send_at
    ? new Date(lead.scheduled_send_at).toLocaleString("pt-BR", {
        day: "2-digit",
        month: "2-digit",
        hour: "2-digit",
        minute: "2-digit",
      })
    : null;

  return (
    <div
      className={`card card-hover group relative overflow-hidden p-5 ${
        isPronto ? "ring-1 ring-emerald-100" : ""
      }`}
    >
      {isPronto && (
        <span className="absolute left-0 top-0 h-full w-1 bg-gradient-to-b from-emerald-400 to-green-500" />
      )}
      <div className="flex items-start justify-between gap-3">
        {canSend && (
          <button
            onClick={onToggleSelect}
            className={`mt-0.5 shrink-0 transition ${
              selected ? "text-emerald-600" : "text-slate-300 hover:text-slate-400"
            }`}
            title="Selecionar"
          >
            {selected ? <CheckSquare className="h-5 w-5" /> : <Square className="h-5 w-5" />}
          </button>
        )}
        <div className="min-w-0 flex-1">
          <div className="mb-1.5 flex flex-wrap items-center gap-2">
            <p className="truncate font-semibold text-slate-800">{lead.name ?? "Sem nome"}</p>
            <span className={`rounded-full px-2.5 py-0.5 text-xs font-medium ring-1 ${st.cls}`}>
              {st.label}
            </span>
            {lead.perfil && (
              <span
                className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-medium ring-1 ${
                  perfilColor(lead.perfil.color).badge
                } ${perfilColor(lead.perfil.color).ring}`}
              >
                {lead.perfil.emoji} {lead.perfil.name}
              </span>
            )}
          </div>

          {lead.rating != null && (
            <span className="mb-1 inline-flex items-center gap-1 text-xs text-amber-500">
              <Star className="h-3.5 w-3.5 fill-amber-400" />
              {lead.rating} {lead.rating_count ? `(${lead.rating_count})` : ""}
            </span>
          )}

          {lead.category && <p className="text-sm text-slate-500">{lead.category}</p>}
          {lead.address && (
            <p className="mt-0.5 flex items-start gap-1 text-sm text-slate-400">
              <MapPin className="mt-0.5 h-3.5 w-3.5 shrink-0" /> <span className="truncate">{lead.address}</span>
            </p>
          )}

          <div className="mt-3 flex flex-wrap items-center gap-2.5">
            <span className="inline-flex items-center gap-1 rounded-full bg-slate-50 px-2.5 py-0.5 text-xs font-medium text-slate-600 ring-1 ring-slate-100">
              <Phone className="h-3.5 w-3.5" />
              {lead.phone_raw ?? "sem telefone"}
            </span>
            <WebsiteTag kind={lead.website_kind} website={lead.website} />
          </div>
        </div>

        <div className="flex shrink-0 flex-col items-end gap-2">
          {canSend && (
            <button
              onClick={onToggleSend}
              disabled={sending}
              className="flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-emerald-500 to-green-600 px-3 py-2 text-sm font-medium text-white shadow-md shadow-emerald-500/20 transition hover:brightness-105 disabled:opacity-60"
            >
              {sending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
              Enviar
            </button>
          )}
          {canSend && schedLabel && (
            <div className="flex items-center gap-1 rounded-full bg-indigo-50 px-2.5 py-1 text-xs font-medium text-indigo-700 ring-1 ring-indigo-100">
              <Clock className="h-3.5 w-3.5" /> {schedLabel}
              <button
                onClick={onCancelSchedule}
                disabled={scheduling}
                className="ml-1 rounded p-0.5 text-indigo-400 transition hover:bg-indigo-100 hover:text-indigo-600 disabled:opacity-60"
                title="Cancelar agendamento"
              >
                <X className="h-3 w-3" />
              </button>
            </div>
          )}
          {lead.status === "mensagem_enviada" && (
            <>
              <span className="rounded-full bg-amber-50 px-2.5 py-1 text-xs font-medium text-amber-700">
                Enviado ✓
              </span>
              <button
                onClick={onRestore}
                className="flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-medium text-slate-600 transition hover:border-emerald-300 hover:text-emerald-600"
              >
                <RotateCcw className="h-3.5 w-3.5" /> Restaurar
              </button>
            </>
          )}
          <button
            onClick={onRemove}
            className="rounded-lg p-2 text-slate-300 transition hover:bg-rose-50 hover:text-rose-500"
            title="Remover"
          >
            <Trash2 className="h-4 w-4" />
          </button>
        </div>
      </div>

      {/* seletor de modelo para envio */}
      {isOpen && canSend && (
        <div className="mt-4 rounded-xl border border-slate-200 bg-slate-50 p-3 fade-up">
          {aiPreviewText !== null ? (
            // ===== preview editavel da IA =====
            <div>
              <p className="mb-2 flex items-center gap-1.5 text-xs font-medium text-violet-700">
                <Sparkles className="h-4 w-4" /> Mensagem gerada pela IA (revise e edite):
              </p>
              <textarea
                value={aiPreviewText}
                onChange={(e) => onChangePreview(e.target.value)}
                rows={4}
                className="input resize-none text-sm"
              />
              <div className="mt-2 flex items-center gap-2">
                <button onClick={onSendPreview} disabled={sending} className="btn-primary flex-1 py-2">
                  {sending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
                  Enviar
                </button>
                <button
                  onClick={onGenerateAI}
                  disabled={aiGenerating}
                  className="rounded-xl border border-violet-200 px-3 py-2 text-sm font-medium text-violet-700 transition hover:bg-violet-50"
                  title="Gerar outra"
                >
                  {aiGenerating ? <Loader2 className="h-4 w-4 animate-spin" /> : <RotateCcw className="h-4 w-4" />}
                </button>
                <button
                  onClick={onCancelPreview}
                  className="rounded-xl border border-slate-200 px-3 py-2 text-sm font-medium text-slate-500 transition hover:bg-slate-50"
                >
                  Cancelar
                </button>
              </div>
            </div>
          ) : (
            <>
              <p className="mb-2 text-xs font-medium text-slate-600">Escolha como enviar:</p>
              <button
                onClick={onGenerateAI}
                disabled={aiGenerating}
                className="flex w-full items-center justify-between rounded-lg border border-violet-200 bg-violet-50 px-3 py-2 text-left text-sm transition hover:border-violet-300 disabled:opacity-60"
              >
                <span className="flex items-center gap-1.5 font-medium text-violet-700">
                  {aiGenerating ? <Loader2 className="h-4 w-4 animate-spin" /> : <Sparkles className="h-4 w-4" />}
                  Personalizar com IA
                </span>
                <span className="text-xs text-violet-400">gera + revisa</span>
              </button>
              {messages.length === 0 ? (
                <p className="mt-2 text-xs text-slate-400">
                  Nenhum modelo criado.{" "}
                  <a href="/dashboard/mensagens" className="text-emerald-600 underline">
                    Criar mensagem
                  </a>
                </p>
              ) : (
                <div className="mt-1.5 space-y-1.5">
                  {messages.map((m) => (
                <button
                  key={m.id}
                  onClick={() => onSend(m.id)}
                  className="flex w-full items-center justify-between rounded-lg border border-slate-200 bg-white px-3 py-2 text-left text-sm transition hover:border-emerald-300 hover:bg-emerald-50"
                >
                  <span className="font-medium text-slate-700">{m.name}</span>
                  <span className="text-xs text-slate-400">
                    {m.type === "image_buttons" ? "imagem+botoes" : "texto"}
                    {!m.instance_id ? " · sem instancia" : ""}
                  </span>
                </button>
                  ))}
                </div>
              )}

              {/* ===== agendar envio para depois ===== */}
              <div className="mt-3 border-t border-slate-200 pt-3">
                <p className="mb-2 flex items-center gap-1.5 text-xs font-medium text-indigo-700">
                  <Clock className="h-4 w-4" /> Agendar 1a mensagem
                </p>
                <div className="space-y-2">
                  <select
                    value={schedKind === "ai" ? "__ai__" : schedMsgId}
                    onChange={(e) => {
                      if (e.target.value === "__ai__") {
                        setSchedKind("ai");
                        setSchedMsgId("");
                      } else {
                        setSchedKind("message");
                        setSchedMsgId(e.target.value);
                      }
                    }}
                    className="input text-sm"
                  >
                    <option value="__ai__">✨ Personalizar com IA</option>
                    {messages.map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.name} {!m.instance_id ? "(sem instancia)" : ""}
                      </option>
                    ))}
                  </select>
                  <input
                    type="datetime-local"
                    value={schedWhen}
                    min={minWhen}
                    onChange={(e) => setSchedWhen(e.target.value)}
                    className="input text-sm"
                  />
                  <button
                    onClick={() => onSchedule({ when: schedWhen, kind: schedKind, messageId: schedMsgId })}
                    disabled={scheduling || !schedWhen}
                    className="flex w-full items-center justify-center gap-1.5 rounded-lg bg-indigo-600 px-3 py-2 text-sm font-medium text-white transition hover:bg-indigo-700 disabled:opacity-60"
                  >
                    {scheduling ? <Loader2 className="h-4 w-4 animate-spin" /> : <Clock className="h-4 w-4" />}
                    {lead.scheduled_send_at ? "Reagendar" : "Agendar"}
                  </button>
                </div>
              </div>
            </>
          )}
        </div>
      )}
    </div>
  );
}
