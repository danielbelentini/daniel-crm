"use client";

import { useEffect, useState, useCallback } from "react";
import { Loader2, Plus, Trash2, Save, X, Sparkles } from "lucide-react";
import { PERFIL_COLORS, COLOR_TOKENS, perfilColor } from "@/lib/perfilColors";
import { useConfirm } from "@/components/ConfirmProvider";

interface Perfil {
  id: string;
  name: string;
  emoji: string;
  color: string;
  price_headline: string | null;
  product: string | null;
  hosting: string | null;
  delivery: string | null;
  persona: string | null;
  knowledge: string | null;
  portfolio: string | null;
  search_terms: string | null;
  compliance: string | null;
  briefing_link: string | null;
  sales_example: string | null;
}

const EMPTY = {
  id: null as string | null,
  name: "",
  emoji: "🎯",
  color: "slate",
  price_headline: "",
  product: "",
  hosting: "",
  delivery: "",
  persona: "",
  knowledge: "",
  portfolio: "",
  search_terms: "",
  compliance: "",
  briefing_link: "",
  sales_example: "",
};

export default function PerfisPage() {
  const confirm = useConfirm();
  const [perfis, setPerfis] = useState<Perfil[]>([]);
  const [loading, setLoading] = useState(true);
  const [seeding, setSeeding] = useState(false);
  const [form, setForm] = useState({ ...EMPTY });
  const [editing, setEditing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    const res = await fetch("/api/perfis");
    const data = await res.json();
    setPerfis(data.perfis ?? []);
    setLoading(false);
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  async function seed() {
    setSeeding(true);
    await fetch("/api/perfis/seed", { method: "POST" });
    setSeeding(false);
    load();
  }

  function newPerfil() {
    setForm({ ...EMPTY });
    setEditing(true);
    setError(null);
  }

  function edit(p: Perfil) {
    setForm({
      id: p.id,
      name: p.name,
      emoji: p.emoji,
      color: p.color,
      price_headline: p.price_headline ?? "",
      product: p.product ?? "",
      hosting: p.hosting ?? "",
      delivery: p.delivery ?? "",
      persona: p.persona ?? "",
      knowledge: p.knowledge ?? "",
      portfolio: p.portfolio ?? "",
      search_terms: p.search_terms ?? "",
      compliance: p.compliance ?? "",
      briefing_link: p.briefing_link ?? "",
      sales_example: p.sales_example ?? "",
    });
    setEditing(true);
    setError(null);
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  async function save() {
    if (!form.name.trim()) {
      setError("Informe o nome do perfil");
      return;
    }
    setSaving(true);
    const { id, ...payload } = form;
    const res = await fetch(id ? `/api/perfis/${id}` : "/api/perfis", {
      method: id ? "PATCH" : "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    const data = await res.json();
    setSaving(false);
    if (!res.ok) {
      setError(data.error ?? "erro ao salvar");
      return;
    }
    setEditing(false);
    load();
  }

  async function remove(p: Perfil) {
    if (
      !(await confirm({
        title: "Excluir perfil",
        message: `Excluir o perfil "${p.name}"?`,
        confirmText: "Excluir",
        danger: true,
      }))
    )
      return;
    await fetch(`/api/perfis/${p.id}`, { method: "DELETE" });
    load();
  }

  if (loading) {
    return (
      <div className="flex justify-center py-20 text-slate-400">
        <Loader2 className="h-6 w-6 animate-spin" />
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-5xl">
      <div className="mb-6 flex items-start justify-between">
        <div>
          <h1 className="page-title">Perfis de nicho</h1>
          <p className="page-subtitle">
            Cada perfil tem a oferta e a base do agente de um nicho. Trocar de nicho = trocar de perfil.
          </p>
        </div>
        {!editing && (
          <button onClick={newPerfil} className="btn-primary">
            <Plus className="h-4 w-4" /> Novo perfil
          </button>
        )}
      </div>

      {/* editor */}
      {editing && (
        <div className="card mb-6 p-6 fade-up">
          <div className="mb-5 flex items-center justify-between">
            <h2 className="font-semibold text-slate-800">
              {form.id ? "Editar perfil" : "Novo perfil"}
            </h2>
            <button onClick={() => setEditing(false)} className="flex items-center gap-1 text-sm text-slate-500 hover:text-slate-700">
              <X className="h-4 w-4" /> cancelar
            </button>
          </div>

          <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
            <div>
              <label className="mb-1.5 block text-sm font-medium text-slate-700">Nome</label>
              <input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} className="input" placeholder="Ex: Advogados" />
            </div>
            <div>
              <label className="mb-1.5 block text-sm font-medium text-slate-700">Emoji (carimbo)</label>
              <input value={form.emoji} onChange={(e) => setForm({ ...form, emoji: e.target.value })} className="input" placeholder="⚖️" maxLength={4} />
            </div>
            <div>
              <label className="mb-1.5 block text-sm font-medium text-slate-700">Cor</label>
              <div className="flex flex-wrap gap-1.5 pt-1.5">
                {COLOR_TOKENS.map((c) => (
                  <button
                    key={c}
                    type="button"
                    onClick={() => setForm({ ...form, color: c })}
                    className={`h-6 w-6 rounded-full ${PERFIL_COLORS[c].dot} ${
                      form.color === c ? "ring-2 ring-offset-2 ring-slate-400" : ""
                    }`}
                  />
                ))}
              </div>
            </div>
          </div>

          <div className="mt-4 grid grid-cols-1 gap-4 md:grid-cols-2">
            <Field label="Preco (headline)" value={form.price_headline} onChange={(v) => setForm({ ...form, price_headline: v })} placeholder="R$197 (de R$597)" />
            <Field label="Prazo de entrega" value={form.delivery} onChange={(v) => setForm({ ...form, delivery: v })} placeholder="Ex: 5 dias uteis" />
          </div>

          <Area label="Produto (o que e)" value={form.product} onChange={(v) => setForm({ ...form, product: v })} />
          <Area label="Hospedagem / upsell" value={form.hosting} onChange={(v) => setForm({ ...form, hosting: v })} />

          <div className="my-4 flex items-center gap-2 text-sm font-semibold text-emerald-600">
            <Sparkles className="h-4 w-4" /> Cerebro do agente de IA
          </div>
          <Area label="Persona / tom" value={form.persona} onChange={(v) => setForm({ ...form, persona: v })} rows={3} />
          <Area label="Base de conhecimento (diferenciais, FAQ, objeccoes)" value={form.knowledge} onChange={(v) => setForm({ ...form, knowledge: v })} rows={5} />
          <Area label="Portfolio (1 URL por linha)" value={form.portfolio} onChange={(v) => setForm({ ...form, portfolio: v })} rows={3} />
          <Area label="Termos de busca sugeridos (1 por linha)" value={form.search_terms} onChange={(v) => setForm({ ...form, search_terms: v })} rows={3} />
          <Area label="Compliance do nicho" value={form.compliance} onChange={(v) => setForm({ ...form, compliance: v })} rows={2} />
          <Area
            label="Exemplo de venda real (cole uma conversa que fechou — marque VENDEDOR: / CLIENTE:)"
            value={form.sales_example}
            onChange={(v) => setForm({ ...form, sales_example: v })}
            rows={8}
          />
          <div className="mt-4">
            <Field
              label="Link do agente de briefing (fechamento)"
              value={form.briefing_link}
              onChange={(v) => setForm({ ...form, briefing_link: v })}
              placeholder="https://chatgpt.com/g/... (vazio = usa o padrao)"
            />
          </div>

          {error && <p className="mt-2 text-sm text-rose-600">{error}</p>}
          <button onClick={save} disabled={saving} className="btn-primary mt-4 w-full">
            {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
            {form.id ? "Salvar alteracoes" : "Criar perfil"}
          </button>
        </div>
      )}

      {/* lista */}
      {perfis.length === 0 ? (
        <div className="card p-12 text-center">
          <p className="mb-4 text-slate-500">Voce ainda nao tem perfis.</p>
          <button onClick={seed} disabled={seeding} className="btn-primary mx-auto">
            {seeding ? <Loader2 className="h-4 w-4 animate-spin" /> : <Plus className="h-4 w-4" />}
            Criar perfis iniciais (Advogados, Dentistas, Petshop, Clinica Estetica)
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {perfis.map((p) => {
            const c = perfilColor(p.color);
            const filled = Boolean(p.price_headline || p.product);
            return (
              <div key={p.id} className="card card-hover p-5">
                <div className="mb-3 flex items-center justify-between">
                  <span className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-sm font-semibold ring-1 ${c.badge} ${c.ring}`}>
                    <span>{p.emoji}</span> {p.name}
                  </span>
                  <button onClick={() => remove(p)} className="rounded-lg p-1.5 text-rose-400 hover:bg-rose-50 hover:text-rose-600">
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
                <p className="text-lg font-bold text-slate-800">{p.price_headline || "—"}</p>
                <p className="mb-4 line-clamp-2 text-sm text-slate-500">
                  {p.product || (filled ? "" : "Oferta ainda nao preenchida")}
                </p>
                <button onClick={() => edit(p)} className="w-full rounded-xl border border-slate-200 py-2 text-sm font-medium text-slate-600 transition hover:border-emerald-300 hover:text-emerald-600">
                  Editar
                </button>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

function Field({ label, value, onChange, placeholder }: { label: string; value: string; onChange: (v: string) => void; placeholder?: string }) {
  return (
    <div>
      <label className="mb-1.5 block text-sm font-medium text-slate-700">{label}</label>
      <input value={value} onChange={(e) => onChange(e.target.value)} className="input" placeholder={placeholder} />
    </div>
  );
}

function Area({ label, value, onChange, rows = 2 }: { label: string; value: string; onChange: (v: string) => void; rows?: number }) {
  return (
    <div className="mt-4">
      <label className="mb-1.5 block text-sm font-medium text-slate-700">{label}</label>
      <textarea value={value} onChange={(e) => onChange(e.target.value)} rows={rows} className="input resize-none" />
    </div>
  );
}
