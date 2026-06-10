"use client";

import { useEffect, useState, useCallback } from "react";
import {
  Loader2,
  Phone,
  Smartphone,
  GripVertical,
  KanbanSquare,
  Trash2,
  Settings2,
  Plus,
  ArrowUp,
  ArrowDown,
  X,
} from "lucide-react";
import { perfilColor } from "@/lib/perfilColors";
import { useConfirm } from "@/components/ConfirmProvider";
import {
  SYSTEM_STAGES,
  STAGE_PALETTE,
  stageColor,
  type Stage,
} from "@/lib/crmStages";

interface CrmLead {
  id: string;
  name: string | null;
  phone: string | null;
  phone_raw: string | null;
  website_kind: string;
  crm_stage: string;
  deal_value: number | null;
  sent_at: string | null;
  instance_name: string | null;
  perfil: { name: string; emoji: string; color: string } | null;
}

const brl = (v: number) =>
  v.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });

const sum = (arr: CrmLead[]) => arr.reduce((s, l) => s + (l.deal_value ?? 0), 0);

export default function CrmPage() {
  const [leads, setLeads] = useState<CrmLead[]>([]);
  const [stages, setStages] = useState<Stage[]>(SYSTEM_STAGES);
  const [loading, setLoading] = useState(true);
  const [dragId, setDragId] = useState<string | null>(null);
  const [overStage, setOverStage] = useState<string | null>(null);
  const [instanceFilter, setInstanceFilter] = useState<string>("todas");
  const [perfilFilter, setPerfilFilter] = useState<string>("todos");
  const [editorOpen, setEditorOpen] = useState(false);
  const confirm = useConfirm();

  const load = useCallback(async () => {
    const [crm, st] = await Promise.all([
      fetch("/api/crm").then((r) => r.json()),
      fetch("/api/crm/stages").then((r) => r.json()),
    ]);
    setLeads(crm.leads ?? []);
    if (Array.isArray(st.stages) && st.stages.length) setStages(st.stages);
    setLoading(false);
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  async function moveTo(leadId: string, stage: string) {
    const lead = leads.find((l) => l.id === leadId);
    if (!lead || lead.crm_stage === stage) return;
    // otimista
    setLeads((prev) => prev.map((l) => (l.id === leadId ? { ...l, crm_stage: stage } : l)));
    await fetch(`/api/leads/${leadId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ crm_stage: stage }),
    });
  }

  async function saveValue(leadId: string, value: number | null) {
    setLeads((prev) => prev.map((l) => (l.id === leadId ? { ...l, deal_value: value } : l)));
    await fetch(`/api/leads/${leadId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ deal_value: value }),
    });
  }

  async function removeLead(leadId: string) {
    if (
      !(await confirm({
        title: "Excluir lead",
        message: "Excluir este lead definitivamente? Esta acao nao pode ser desfeita.",
        confirmText: "Excluir",
        danger: true,
      }))
    )
      return;
    setLeads((prev) => prev.filter((l) => l.id !== leadId));
    await fetch(`/api/leads/${leadId}`, { method: "DELETE" });
  }

  function onDrop(stage: string) {
    if (dragId) moveTo(dragId, stage);
    setDragId(null);
    setOverStage(null);
  }

  async function saveStages(next: Stage[]) {
    setStages(next); // otimista
    setEditorOpen(false);
    await fetch("/api/crm/stages", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ stages: next }),
    });
    load(); // recarrega (pode ter reatribuido leads de etapas removidas)
  }

  if (loading) {
    return (
      <div className="flex justify-center py-20 text-slate-400">
        <Loader2 className="h-6 w-6 animate-spin" />
      </div>
    );
  }

  // instancias disponiveis para filtrar
  const instanceNames = Array.from(
    new Set(leads.map((l) => l.instance_name).filter(Boolean) as string[])
  );

  // perfis (carimbos) disponiveis para filtrar
  const perfisMap = new Map<string, { name: string; emoji: string; color: string }>();
  for (const l of leads) if (l.perfil) perfisMap.set(l.perfil.name, l.perfil);
  const perfisList = Array.from(perfisMap.values());

  const stageKeys = new Set(stages.map((s) => s.key));

  // leads visiveis conforme os filtros (instancia + carimbo)
  const view = leads.filter((l) => {
    if (instanceFilter !== "todas" && l.instance_name !== instanceFilter) return false;
    if (perfilFilter !== "todos" && l.perfil?.name !== perfilFilter) return false;
    return true;
  });

  // metricas
  const totalDeals = view.length;
  const wonCount = view.filter((l) => l.crm_stage === "entregue").length;
  const lostCount = view.filter((l) => l.crm_stage === "perdido").length;
  const conversion = totalDeals > 0 ? (wonCount / totalDeals) * 100 : 0;

  return (
    <div>
      <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="page-title">CRM</h1>
          <p className="page-subtitle">
            Funil dos leads que ja receberam mensagem. Arraste os cartoes entre as etapas.
          </p>
          <button
            onClick={() => setEditorOpen(true)}
            className="mt-2 inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-sm font-medium text-slate-600 transition hover:border-slate-300 hover:text-slate-800"
          >
            <Settings2 className="h-4 w-4" /> Editar etapas
          </button>
        </div>

        {/* filtros */}
        <div className="flex flex-col items-end gap-2">
          {instanceNames.length > 0 && (
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="mr-1 text-xs font-medium text-slate-400">Instancia:</span>
              <FilterChip active={instanceFilter === "todas"} onClick={() => setInstanceFilter("todas")} label="Todas" />
              {instanceNames.map((n) => (
                <FilterChip key={n} active={instanceFilter === n} onClick={() => setInstanceFilter(n)} label={n} />
              ))}
            </div>
          )}
          {perfisList.length > 0 && (
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="mr-1 text-xs font-medium text-slate-400">Nicho:</span>
              <FilterChip active={perfilFilter === "todos"} onClick={() => setPerfilFilter("todos")} label="Todos" />
              {perfisList.map((p) => (
                <FilterChip
                  key={p.name}
                  active={perfilFilter === p.name}
                  onClick={() => setPerfilFilter(p.name)}
                  label={`${p.emoji} ${p.name}`}
                />
              ))}
            </div>
          )}
        </div>
      </div>

      {leads.length > 0 && (
        <div className="mb-6 grid grid-cols-2 gap-4 lg:grid-cols-5">
          <SummaryCard
            label="Total do funil"
            value={brl(sum(view))}
            sub={`${totalDeals} negocios`}
            grad="from-slate-700 to-slate-900"
          />
          <SummaryCard
            label="Em negociacao"
            value={brl(sum(view.filter((l) => ["negociacao", "briefing"].includes(l.crm_stage))))}
            sub="Negociacao + Briefing"
            grad="from-violet-500 to-purple-600"
          />
          <SummaryCard
            label="Fechado (Entregue)"
            value={brl(sum(view.filter((l) => l.crm_stage === "entregue")))}
            sub={`${wonCount} ganhos`}
            grad="from-emerald-500 to-green-600"
          />
          <SummaryCard
            label="Perdido"
            value={brl(sum(view.filter((l) => l.crm_stage === "perdido")))}
            sub={`${lostCount} perdidos`}
            grad="from-rose-500 to-red-600"
          />
          <ConversionCard rate={conversion} won={wonCount} total={totalDeals} />
        </div>
      )}

      {leads.length === 0 ? (
        <div className="card p-14 text-center text-slate-400">
          <KanbanSquare className="mx-auto mb-3 h-9 w-9" />
          Nenhum lead no funil ainda. Envie uma mensagem na tela de Leads para comecar.
        </div>
      ) : (
        <div className="scroll-thin flex h-[calc(100vh-15rem)] gap-4 overflow-x-auto pb-3">
          {stages.map((stage, si) => {
            // leads cujo crm_stage sumiu da config caem na 1a etapa
            const items = view.filter(
              (l) =>
                l.crm_stage === stage.key ||
                (si === 0 && !stageKeys.has(l.crm_stage))
            );
            const total = items.reduce((s, l) => s + (l.deal_value ?? 0), 0);
            const isOver = overStage === stage.key;
            const c = stageColor(stage.color);
            return (
              <div
                key={stage.key}
                onDragOver={(e) => {
                  e.preventDefault();
                  setOverStage(stage.key);
                }}
                onDragLeave={() => setOverStage((s) => (s === stage.key ? null : s))}
                onDrop={() => onDrop(stage.key)}
                className={`flex h-full w-72 shrink-0 flex-col rounded-2xl border-t-4 bg-slate-100/70 ${c.border} ${
                  isOver ? "ring-2 ring-emerald-400/60" : ""
                }`}
              >
                <div className="px-3.5 py-3">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <span className={`h-2 w-2 rounded-full ${c.dot}`} />
                      <span className="text-sm font-semibold text-slate-700">{stage.label}</span>
                    </div>
                    <span className="rounded-full bg-white px-2 py-0.5 text-xs font-medium text-slate-500">
                      {items.length}
                    </span>
                  </div>
                  {total > 0 && (
                    <p className="mt-1 text-xs font-medium text-emerald-600">{brl(total)}</p>
                  )}
                </div>

                <div className="scroll-thin flex-1 space-y-2.5 overflow-y-auto px-2.5 pb-3">
                  {items.map((lead) => (
                    <article
                      key={lead.id}
                      draggable
                      onDragStart={() => setDragId(lead.id)}
                      onDragEnd={() => {
                        setDragId(null);
                        setOverStage(null);
                      }}
                      className={`group cursor-grab rounded-xl border border-slate-200 bg-white p-3 shadow-sm transition active:cursor-grabbing ${
                        dragId === lead.id ? "opacity-50" : "hover:shadow-md"
                      }`}
                    >
                      <div className="flex items-start gap-2">
                        <GripVertical className="mt-0.5 h-4 w-4 shrink-0 text-slate-300 group-hover:text-slate-400" />
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-sm font-semibold text-slate-800">
                            {lead.name ?? "Sem nome"}
                          </p>
                          <p className="mt-0.5 flex items-center gap-1 text-xs text-slate-500">
                            <Phone className="h-3 w-3" />
                            {lead.phone_raw ?? lead.phone}
                          </p>
                          <div className="mt-2 flex flex-wrap gap-1">
                            {lead.perfil && (
                              <span
                                className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-medium ring-1 ${
                                  perfilColor(lead.perfil.color).badge
                                } ${perfilColor(lead.perfil.color).ring}`}
                              >
                                {lead.perfil.emoji} {lead.perfil.name}
                              </span>
                            )}
                            {lead.instance_name && (
                              <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-600">
                                <Smartphone className="h-3 w-3" />
                                {lead.instance_name}
                              </span>
                            )}
                          </div>
                        </div>
                        <button
                          onClick={() => removeLead(lead.id)}
                          onPointerDown={(e) => e.stopPropagation()}
                          draggable={false}
                          title="Excluir lead"
                          className="shrink-0 rounded-lg p-1.5 text-slate-300 opacity-0 transition hover:bg-rose-50 hover:text-rose-500 group-hover:opacity-100"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>

                      {/* valor do negocio */}
                      <DealValueInput
                        value={lead.deal_value}
                        onSave={(v) => saveValue(lead.id, v)}
                      />

                      {/* mover por toque (mobile) */}
                      <select
                        value={lead.crm_stage}
                        onChange={(e) => moveTo(lead.id, e.target.value)}
                        className="mt-2 w-full rounded-lg border border-slate-200 bg-slate-50 px-2 py-1 text-xs text-slate-600 outline-none lg:hidden"
                      >
                        {stages.map((s) => (
                          <option key={s.key} value={s.key}>
                            {s.label}
                          </option>
                        ))}
                      </select>
                    </article>
                  ))}
                  {items.length === 0 && (
                    <div className="rounded-xl border border-dashed border-slate-200 py-6 text-center text-xs text-slate-300">
                      Solte aqui
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {editorOpen && (
        <StageEditor
          initial={stages}
          onClose={() => setEditorOpen(false)}
          onSave={saveStages}
        />
      )}
    </div>
  );
}

function StageEditor({
  initial,
  onClose,
  onSave,
}: {
  initial: Stage[];
  onClose: () => void;
  onSave: (stages: Stage[]) => void;
}) {
  const [draft, setDraft] = useState<Stage[]>(initial.map((s) => ({ ...s })));
  const [saving, setSaving] = useState(false);

  function setAt(i: number, patch: Partial<Stage>) {
    setDraft((prev) => prev.map((s, idx) => (idx === i ? { ...s, ...patch } : s)));
  }
  function move(i: number, dir: -1 | 1) {
    setDraft((prev) => {
      const j = i + dir;
      if (j < 0 || j >= prev.length) return prev;
      const next = [...prev];
      [next[i], next[j]] = [next[j], next[i]];
      return next;
    });
  }
  function addStage() {
    setDraft((prev) => [
      ...prev,
      { key: `custom_${Date.now().toString(36)}`, label: "Nova etapa", color: "blue", system: false },
    ]);
  }
  function removeStage(i: number) {
    setDraft((prev) => prev.filter((_, idx) => idx !== i));
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4 backdrop-blur-sm fade-up"
      onClick={() => !saving && onClose()}
    >
      <div
        className="flex max-h-[85vh] w-[min(94vw,520px)] flex-col rounded-2xl border border-slate-200 bg-white shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-slate-100 p-5">
          <h3 className="text-base font-semibold text-slate-800">Editar etapas do CRM</h3>
          <button
            onClick={onClose}
            disabled={saving}
            className="rounded-lg p-1.5 text-slate-400 transition hover:bg-slate-100 disabled:opacity-60"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="scroll-thin flex-1 space-y-2 overflow-y-auto p-5">
          {draft.map((s, i) => {
            const c = stageColor(s.color);
            return (
              <div key={s.key} className="flex items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 p-2">
                <div className="flex flex-col">
                  <button
                    onClick={() => move(i, -1)}
                    disabled={i === 0}
                    className="text-slate-400 transition hover:text-slate-700 disabled:opacity-30"
                  >
                    <ArrowUp className="h-3.5 w-3.5" />
                  </button>
                  <button
                    onClick={() => move(i, 1)}
                    disabled={i === draft.length - 1}
                    className="text-slate-400 transition hover:text-slate-700 disabled:opacity-30"
                  >
                    <ArrowDown className="h-3.5 w-3.5" />
                  </button>
                </div>
                <span className={`h-3 w-3 shrink-0 rounded-full ${c.dot}`} />
                <input
                  value={s.label}
                  onChange={(e) => setAt(i, { label: e.target.value })}
                  maxLength={40}
                  className="min-w-0 flex-1 rounded-lg border border-slate-200 bg-white px-2 py-1.5 text-sm outline-none focus:border-emerald-400"
                />
                <select
                  value={s.color}
                  onChange={(e) => setAt(i, { color: e.target.value })}
                  className="rounded-lg border border-slate-200 bg-white px-2 py-1.5 text-xs capitalize outline-none"
                >
                  {STAGE_PALETTE.map((p) => (
                    <option key={p} value={p}>
                      {p}
                    </option>
                  ))}
                </select>
                {s.system ? (
                  <span className="shrink-0 rounded px-1.5 text-[10px] font-medium text-slate-400" title="Etapa do sistema (nao pode remover)">
                    sistema
                  </span>
                ) : (
                  <button
                    onClick={() => removeStage(i)}
                    title="Remover etapa"
                    className="shrink-0 rounded-lg p-1.5 text-slate-300 transition hover:bg-rose-50 hover:text-rose-500"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                )}
              </div>
            );
          })}

          <button
            onClick={addStage}
            className="mt-1 flex w-full items-center justify-center gap-1.5 rounded-xl border border-dashed border-slate-300 py-2.5 text-sm font-medium text-slate-500 transition hover:border-emerald-300 hover:text-emerald-600"
          >
            <Plus className="h-4 w-4" /> Adicionar etapa
          </button>
        </div>

        <div className="flex items-center justify-between gap-2 border-t border-slate-100 p-5">
          <p className="text-xs text-slate-400">
            Etapas do sistema nao podem ser removidas. Ao remover uma etapa propria, os leads dela voltam para a 1a.
          </p>
          <button
            onClick={() => {
              setSaving(true);
              onSave(draft);
            }}
            disabled={saving}
            className="btn-primary shrink-0"
          >
            {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
            Salvar
          </button>
        </div>
      </div>
    </div>
  );
}

function FilterChip({
  active,
  onClick,
  label,
  icon,
}: {
  active: boolean;
  onClick: () => void;
  label: string;
  icon?: boolean;
}) {
  return (
    <button
      onClick={onClick}
      className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-sm font-medium transition ${
        active
          ? "bg-slate-900 text-white shadow-sm"
          : "border border-slate-200 bg-white text-slate-600 hover:border-slate-300"
      }`}
    >
      {icon && <Smartphone className="h-3.5 w-3.5" />}
      {label}
    </button>
  );
}

function ConversionCard({ rate, won, total }: { rate: number; won: number; total: number }) {
  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
      <p className="text-xs font-medium text-slate-500">Taxa de conversao</p>
      <p className="mt-1 text-xl font-bold tracking-tight text-slate-800">{rate.toFixed(1)}%</p>
      <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-slate-100">
        <div
          className="h-full rounded-full bg-gradient-to-r from-emerald-400 to-green-600 transition-all"
          style={{ width: `${Math.min(rate, 100)}%` }}
        />
      </div>
      <p className="mt-1 text-[11px] text-slate-400">
        {won} de {total} fechados
      </p>
    </div>
  );
}

function SummaryCard({
  label,
  value,
  sub,
  grad,
}: {
  label: string;
  value: string;
  sub: string;
  grad: string;
}) {
  return (
    <div className={`rounded-2xl bg-gradient-to-br ${grad} p-4 text-white shadow-lg`}>
      <p className="text-xs font-medium text-white/70">{label}</p>
      <p className="mt-1 text-xl font-bold tracking-tight">{value}</p>
      <p className="mt-0.5 text-[11px] text-white/60">{sub}</p>
    </div>
  );
}

function DealValueInput({
  value,
  onSave,
}: {
  value: number | null;
  onSave: (v: number | null) => void;
}) {
  const [text, setText] = useState(value != null ? String(value) : "");

  useEffect(() => {
    setText(value != null ? String(value) : "");
  }, [value]);

  function commit() {
    const raw = text.replace(/[^\d.,]/g, "").replace(/\./g, "").replace(",", ".");
    const num = raw === "" ? null : Number(raw);
    onSave(num != null && !Number.isNaN(num) ? num : null);
  }

  return (
    <div className="mt-2 flex items-center gap-1 rounded-lg bg-slate-50 px-2 py-1 ring-1 ring-slate-100">
      <span className="text-xs font-medium text-slate-400">R$</span>
      <input
        value={text}
        onChange={(e) => setText(e.target.value)}
        onBlur={commit}
        onKeyDown={(e) => {
          if (e.key === "Enter") (e.target as HTMLInputElement).blur();
        }}
        onPointerDown={(e) => e.stopPropagation()}
        draggable={false}
        placeholder="valor do negocio"
        inputMode="decimal"
        className="w-full bg-transparent text-xs text-slate-700 outline-none placeholder:text-slate-300"
      />
    </div>
  );
}
