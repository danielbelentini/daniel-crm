"use client";

import { useEffect, useState } from "react";
import {
  ShieldCheck,
  Clock,
  Send,
  Timer,
  Repeat,
  Loader2,
  Save,
  RotateCcw,
  Bell,
  Bot,
  KeyRound,
} from "lucide-react";

interface Settings {
  daily_send_limit: number;
  send_start_hour: number;
  send_end_hour: number;
  min_delay_ms: number;
  max_delay_ms: number;
  followup_delay_hours: number;
  followup_max: number;
  // agente
  notify_phone: string | null;
  notify_handoff: boolean;
  debounce_seconds: number;
  humanize: boolean;
}

const DEFAULTS: Settings = {
  daily_send_limit: 80,
  send_start_hour: 8,
  send_end_hour: 20,
  min_delay_ms: 2500,
  max_delay_ms: 6000,
  followup_delay_hours: 24,
  followup_max: 3,
  notify_phone: "",
  notify_handoff: true,
  debounce_seconds: 8,
  humanize: true,
};

interface ApiKeyStatus {
  set: boolean;
  source: "settings" | "env" | "none";
  masked: string | null;
}
interface ApiKeysStatus {
  serper: ApiKeyStatus;
  openai: ApiKeyStatus;
}

const EMPTY_KEYS: ApiKeysStatus = {
  serper: { set: false, source: "none", masked: null },
  openai: { set: false, source: "none", masked: null },
};

export default function ConfiguracoesPage() {
  const [form, setForm] = useState<Settings>(DEFAULTS);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  // status das chaves (nunca recebemos a chave crua) + o que o usuario digita
  const [keyStatus, setKeyStatus] = useState<ApiKeysStatus>(EMPTY_KEYS);
  const [serperInput, setSerperInput] = useState("");
  const [openaiInput, setOpenaiInput] = useState("");

  useEffect(() => {
    fetch("/api/settings")
      .then((r) => r.json())
      .then((d) => {
        if (d.settings) setForm({ ...DEFAULTS, ...d.settings });
        if (d.apiKeys) setKeyStatus(d.apiKeys);
        setLoading(false);
      })
      .catch(() => setLoading(false));
  }, []);

  function set<K extends keyof Settings>(key: K, value: Settings[K]) {
    setForm((f) => ({ ...f, [key]: value }));
  }

  async function save() {
    setSaving(true);
    setToast(null);
    // chaves so vao no payload quando o usuario digitou algo (em branco = manter)
    const payload: Record<string, unknown> = { ...form };
    if (serperInput.trim()) payload.serper_api_key = serperInput.trim();
    if (openaiInput.trim()) payload.openai_api_key = openaiInput.trim();
    const res = await fetch("/api/settings", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    const data = await res.json();
    setSaving(false);
    if (!res.ok) {
      setToast(`Erro: ${data.error}`);
    } else {
      if (data.settings) setForm({ ...DEFAULTS, ...data.settings });
      if (data.apiKeys) setKeyStatus(data.apiKeys);
      setSerperInput("");
      setOpenaiInput("");
      setToast("Configuracoes salvas!");
    }
    setTimeout(() => setToast(null), 3500);
  }

  if (loading) {
    return (
      <div className="mx-auto flex max-w-3xl justify-center py-20 text-slate-400">
        <Loader2 className="h-6 w-6 animate-spin" />
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-3xl">
      <h1 className="page-title flex items-center gap-2">
        <ShieldCheck className="h-6 w-6 text-emerald-600" /> Configuracoes
      </h1>
      <p className="page-subtitle mb-7">
        Ajuste a protecao anti-ban dos seus envios. Estes limites valem para o envio em massa e o
        follow-up automatico.
      </p>

      <div className="space-y-5">
        {/* chaves de API */}
        <Section
          icon={KeyRound}
          title="Chaves de API"
          desc="Configure aqui suas chaves. Ficam salvas com seguranca e substituem as variaveis de ambiente."
        >
          <Field
            label="Serper.dev (busca de leads no Google Maps)"
            hint="Pegue em serper.dev > API Key. Necessaria para a busca de leads."
          >
            <input
              type="password"
              value={serperInput}
              onChange={(e) => setSerperInput(e.target.value)}
              placeholder={keyPlaceholder(keyStatus.serper)}
              autoComplete="off"
              className="input"
            />
            <KeyStatusLine status={keyStatus.serper} />
          </Field>
          <div className="mt-4">
            <Field
              label="OpenAI (cerebro do agente de IA)"
              hint="Pegue em platform.openai.com/api-keys. Usada pelo agente e pela melhoria de mensagens."
            >
              <input
                type="password"
                value={openaiInput}
                onChange={(e) => setOpenaiInput(e.target.value)}
                placeholder={keyPlaceholder(keyStatus.openai)}
                autoComplete="off"
                className="input"
              />
              <KeyStatusLine status={keyStatus.openai} />
            </Field>
          </div>
        </Section>

        {/* envio */}
        <Section
          icon={Send}
          title="Limite de envio"
          desc="Controla o volume diario por instancia para parecer humano."
        >
          <Field
            label="Envios por dia (por instancia)"
            hint="Recomendado ate 80/dia em numeros novos."
          >
            <NumberInput value={form.daily_send_limit} min={1} max={1000} onChange={(v) => set("daily_send_limit", v)} suffix="msgs" />
          </Field>
        </Section>

        {/* horario */}
        <Section
          icon={Clock}
          title="Horario de envio"
          desc="So envia dentro desta janela (horario de Brasilia)."
        >
          <div className="grid grid-cols-2 gap-4">
            <Field label="Inicio">
              <NumberInput value={form.send_start_hour} min={0} max={23} onChange={(v) => set("send_start_hour", v)} suffix="h" />
            </Field>
            <Field label="Fim">
              <NumberInput value={form.send_end_hour} min={1} max={24} onChange={(v) => set("send_end_hour", v)} suffix="h" />
            </Field>
          </div>
        </Section>

        {/* intervalo */}
        <Section
          icon={Timer}
          title="Intervalo entre mensagens"
          desc="Um tempo aleatorio entre o minimo e o maximo deixa o disparo mais natural."
        >
          <div className="grid grid-cols-2 gap-4">
            <Field label="Minimo">
              <NumberInput value={form.min_delay_ms} min={500} max={120000} step={500} onChange={(v) => set("min_delay_ms", v)} suffix="ms" />
            </Field>
            <Field label="Maximo">
              <NumberInput value={form.max_delay_ms} min={500} max={120000} step={500} onChange={(v) => set("max_delay_ms", v)} suffix="ms" />
            </Field>
          </div>
          <p className="mt-2 text-xs text-slate-400">
            Atual: ~{(form.min_delay_ms / 1000).toFixed(1)}s a {(form.max_delay_ms / 1000).toFixed(1)}s
            entre cada envio.
          </p>
        </Section>

        {/* follow-up */}
        <Section
          icon={Repeat}
          title="Follow-up automatico"
          desc="Quando o agente reenvia para quem nao respondeu."
        >
          <div className="grid grid-cols-2 gap-4">
            <Field label="Esperar antes do follow-up">
              <NumberInput value={form.followup_delay_hours} min={1} max={240} onChange={(v) => set("followup_delay_hours", v)} suffix="h" />
            </Field>
            <Field label="Maximo de follow-ups">
              <NumberInput value={form.followup_max} min={0} max={10} onChange={(v) => set("followup_max", v)} suffix="x" />
            </Field>
          </div>
        </Section>

        {/* notificacao de lead quente */}
        <Section
          icon={Bell}
          title="Aviso de lead quente"
          desc="Quando o agente entrega um lead (briefing), te avisamos no WhatsApp."
        >
          <Field
            label="Seu WhatsApp para avisos"
            hint="Com DDD. Ex: 11999999999. Deixe vazio para nao receber aviso."
          >
            <input
              value={form.notify_phone ?? ""}
              onChange={(e) => set("notify_phone", e.target.value)}
              placeholder="11999999999"
              className="input"
            />
          </Field>
          <label className="mt-3 flex cursor-pointer items-center gap-3">
            <Toggle on={form.notify_handoff} onClick={() => set("notify_handoff", !form.notify_handoff)} />
            <span className="text-sm text-slate-700">Avisar quando um lead chegar no briefing</span>
          </label>
        </Section>

        {/* realismo do agente */}
        <Section
          icon={Bot}
          title="Realismo do agente"
          desc="Deixa as respostas automaticas mais humanas e evita respostas duplicadas."
        >
          <Field
            label="Agrupar mensagens (debounce)"
            hint="Espera esse tempo apos a ultima bolha do lead antes de responder, juntando tudo numa resposta so."
          >
            <NumberInput value={form.debounce_seconds} min={0} max={30} onChange={(v) => set("debounce_seconds", v)} suffix="s" />
          </Field>
          <label className="mt-3 flex cursor-pointer items-center gap-3">
            <Toggle on={form.humanize} onClick={() => set("humanize", !form.humanize)} />
            <span className="text-sm text-slate-700">Simular &quot;digitando...&quot; e atraso humano antes de enviar</span>
          </label>
        </Section>
      </div>

      <div className="mt-6 flex items-center gap-3">
        <button onClick={save} disabled={saving} className="btn-primary">
          {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
          Salvar configuracoes
        </button>
        <button onClick={() => setForm(DEFAULTS)} className="btn-secondary">
          <RotateCcw className="h-4 w-4" /> Restaurar padrao
        </button>
      </div>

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

// placeholder do input conforme a origem atual da chave
function keyPlaceholder(s: ApiKeyStatus): string {
  if (s.source === "settings") return `Configurada (${s.masked}) — digite para trocar`;
  if (s.source === "env") return `Usando variavel de ambiente — digite para sobrepor`;
  return "Cole sua chave aqui";
}

// linha de status abaixo do campo da chave
function KeyStatusLine({ status }: { status: ApiKeyStatus }) {
  const label =
    status.source === "settings"
      ? `Salva nas configuracoes (${status.masked})`
      : status.source === "env"
      ? "Ativa via variavel de ambiente (.env)"
      : "Nenhuma chave configurada";
  const tone =
    status.source === "none" ? "text-rose-500" : "text-emerald-600";
  return (
    <p className={`mt-1 flex items-center gap-1.5 text-xs font-medium ${tone}`}>
      <span className={`h-1.5 w-1.5 rounded-full ${status.source === "none" ? "bg-rose-400" : "bg-emerald-500"}`} />
      {label}
    </p>
  );
}

function Section({
  icon: Icon,
  title,
  desc,
  children,
}: {
  icon: any;
  title: string;
  desc: string;
  children: React.ReactNode;
}) {
  return (
    <div className="card p-5">
      <div className="mb-4 flex items-start gap-3">
        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-emerald-50 text-emerald-600 ring-1 ring-emerald-100">
          <Icon className="h-5 w-5" />
        </span>
        <div>
          <p className="font-semibold text-slate-800">{title}</p>
          <p className="text-sm text-slate-500">{desc}</p>
        </div>
      </div>
      {children}
    </div>
  );
}

function Field({
  label,
  hint,
  children,
}: {
  label: string;
  hint?: string;
  children: React.ReactNode;
}) {
  return (
    <div>
      <label className="label">{label}</label>
      {children}
      {hint && <p className="mt-1 text-xs text-slate-400">{hint}</p>}
    </div>
  );
}

function Toggle({ on, onClick }: { on: boolean; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition ${
        on ? "bg-emerald-500" : "bg-slate-300"
      }`}
    >
      <span
        className={`inline-block h-5 w-5 transform rounded-full bg-white shadow transition ${
          on ? "translate-x-5" : "translate-x-0.5"
        }`}
      />
    </button>
  );
}

function NumberInput({
  value,
  onChange,
  min,
  max,
  step = 1,
  suffix,
}: {
  value: number;
  onChange: (v: number) => void;
  min: number;
  max: number;
  step?: number;
  suffix?: string;
}) {
  return (
    <div className="relative">
      <input
        type="number"
        value={value}
        min={min}
        max={max}
        step={step}
        onChange={(e) => onChange(Number(e.target.value))}
        className="input pr-12"
      />
      {suffix && (
        <span className="pointer-events-none absolute right-3.5 top-1/2 -translate-y-1/2 text-sm text-slate-400">
          {suffix}
        </span>
      )}
    </div>
  );
}
