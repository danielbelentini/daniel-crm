"use client";

import { useEffect, useState, useCallback } from "react";
import {
  Plus,
  Trash2,
  QrCode,
  Loader2,
  RefreshCw,
  CheckCircle2,
  XCircle,
  Smartphone,
  Unplug,
} from "lucide-react";
import { useConfirm } from "@/components/ConfirmProvider";

interface Instance {
  id: string;
  name: string;
  status: "connected" | "connecting" | "disconnected";
  phone: string | null;
  profile_name: string | null;
  proxy_city: string | null;
  proxy_state: string | null;
  proxy_city_label: string | null;
  created_at: string;
}

interface City {
  value: string;
  label: string;
  state: string;
  state_label: string;
}

export default function InstanciasPage() {
  const confirm = useConfirm();
  const [instances, setInstances] = useState<Instance[]>([]);
  const [loading, setLoading] = useState(true);
  const [newName, setNewName] = useState("");
  const [creating, setCreating] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [qrFor, setQrFor] = useState<Instance | null>(null);
  const [qrCode, setQrCode] = useState<string | null>(null);
  const [qrLoading, setQrLoading] = useState(false);
  const [qrPhase, setQrPhase] = useState<"setup" | "qr">("setup");

  // proxy regional (cidade)
  const [cityQuery, setCityQuery] = useState("");
  const [cityResults, setCityResults] = useState<City[]>([]);
  const [selectedCity, setSelectedCity] = useState<City | null>(null);
  const [cityOpen, setCityOpen] = useState(false);

  const load = useCallback(async () => {
    const res = await fetch("/api/instances");
    const data = await res.json();
    setInstances(data.instances ?? []);
    setLoading(false);
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  async function createInstance(e: React.FormEvent) {
    e.preventDefault();
    if (!newName.trim()) return;
    setCreating(true);
    setError(null);
    const res = await fetch("/api/instances", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name: newName.trim() }),
    });
    const data = await res.json();
    setCreating(false);
    if (!res.ok) {
      setError(data.error ?? "erro ao criar");
      return;
    }
    setNewName("");
    load();
  }

  async function removeInstance(inst: Instance) {
    if (
      !(await confirm({
        title: "Deletar instancia",
        message: `Deletar a instancia "${inst.name}"? Isso a remove tambem da uazapi.`,
        confirmText: "Deletar",
        danger: true,
      }))
    )
      return;
    await fetch(`/api/instances/${inst.id}`, { method: "DELETE" });
    load();
  }

  async function disconnectInstance(inst: Instance) {
    if (
      !(await confirm({
        title: "Desconectar",
        message: `Desconectar "${inst.name}"? O WhatsApp sera desvinculado, mas a instancia continua cadastrada.`,
        confirmText: "Desconectar",
      }))
    )
      return;
    await fetch(`/api/instances/${inst.id}/disconnect`, { method: "POST" });
    load();
  }

  function openConnect(inst: Instance) {
    setQrFor(inst);
    setQrCode(null);
    setQrPhase("setup");
    setError(null);
    // prefill com a cidade ja salva na instancia
    if (inst.proxy_city) {
      setSelectedCity({
        value: inst.proxy_city,
        label: inst.proxy_city_label || inst.proxy_city,
        state: inst.proxy_state || "",
        state_label: "",
      });
      setCityQuery(inst.proxy_city_label || inst.proxy_city);
    } else {
      setSelectedCity(null);
      setCityQuery("");
    }
    setCityResults([]);
    setCityOpen(false);
  }

  async function generateQr() {
    if (!qrFor) return;
    setQrPhase("qr");
    setQrCode(null);
    setQrLoading(true);
    const res = await fetch(`/api/instances/${qrFor.id}/connect`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(
        selectedCity
          ? {
              proxyCity: selectedCity.value,
              proxyState: selectedCity.state,
              proxyCityLabel: selectedCity.label,
            }
          : {}
      ),
    });
    const data = await res.json();
    setQrLoading(false);
    if (res.ok) setQrCode(data.qrcode ?? null);
    else setError(data.error ?? "erro ao conectar");
  }

  // busca de cidades (debounce)
  useEffect(() => {
    if (!cityOpen) return;
    const q = cityQuery.trim();
    if (q.length < 2) {
      setCityResults([]);
      return;
    }
    const t = setTimeout(async () => {
      const res = await fetch(
        `/api/proxy-cities?q=${encodeURIComponent(q)}${qrFor ? `&instanceId=${qrFor.id}` : ""}`
      );
      const data = await res.json();
      setCityResults(data.cities ?? []);
    }, 300);
    return () => clearTimeout(t);
  }, [cityQuery, cityOpen, qrFor]);

  useEffect(() => {
    if (!qrFor || qrPhase !== "qr") return;
    const interval = setInterval(async () => {
      const res = await fetch(`/api/instances/${qrFor.id}/status`);
      if (!res.ok) return;
      const data = await res.json();
      if (data.qrcode) setQrCode(data.qrcode);
      if (data.status === "connected") {
        clearInterval(interval);
        setQrFor(null);
        load();
      }
    }, 3000);
    return () => clearInterval(interval);
  }, [qrFor, qrPhase, load]);

  async function refreshStatus(inst: Instance) {
    await fetch(`/api/instances/${inst.id}/status`);
    load();
  }

  return (
    <div className="mx-auto max-w-4xl">
      <h1 className="page-title">Instancias</h1>
      <p className="page-subtitle mb-7">
        Adicione novas instancias, conecte via QR code ou remova as existentes.
      </p>

      {/* form de criacao */}
      <form onSubmit={createInstance} className="card mb-6 flex flex-col gap-3 p-4 sm:flex-row">
        <input
          value={newName}
          onChange={(e) => setNewName(e.target.value)}
          placeholder="Nome da nova instancia (ex: vendas-01)"
          className="input flex-1"
        />
        <button type="submit" disabled={creating} className="btn-primary">
          {creating ? <Loader2 className="h-4 w-4 animate-spin" /> : <Plus className="h-4 w-4" />}
          Adicionar
        </button>
      </form>

      {error && <p className="mb-4 text-sm text-rose-600">{error}</p>}

      {/* lista */}
      {loading ? (
        <div className="flex justify-center py-16 text-slate-400">
          <Loader2 className="h-6 w-6 animate-spin" />
        </div>
      ) : instances.length === 0 ? (
        <div className="card p-14 text-center text-slate-400">
          <Smartphone className="mx-auto mb-3 h-9 w-9" />
          Nenhuma instancia ainda. Crie a primeira acima.
        </div>
      ) : (
        <div className="space-y-3">
          {instances.map((inst) => {
            const meta = statusMeta(inst.status);
            const subtitle =
              inst.status === "connected"
                ? [inst.phone, inst.profile_name].filter(Boolean).join(" · ") || "Conectado"
                : inst.status === "connecting"
                ? "Aguardando leitura do QR code..."
                : [inst.profile_name].filter(Boolean).join(" · ") ||
                  "Toque em Conectar para parear o WhatsApp";
            return (
            <div
              key={inst.id}
              className="card card-hover flex items-center justify-between gap-3 p-4"
            >
              <div className="flex min-w-0 items-center gap-3.5">
                <StatusBadge status={inst.status} />
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="truncate font-semibold text-slate-800">{inst.name}</p>
                    <span className={`badge ${meta.badge}`}>
                      <span className={`status-dot ${meta.dot}`} />
                      {meta.label}
                    </span>
                  </div>
                  <p className="mt-0.5 truncate text-sm text-slate-500">{subtitle}</p>
                </div>
              </div>

              <div className="flex shrink-0 items-center gap-1.5">
                <button
                  onClick={() => refreshStatus(inst)}
                  title="Atualizar status"
                  className="rounded-lg p-2 text-slate-400 transition hover:bg-slate-100 hover:text-slate-600"
                >
                  <RefreshCw className="h-4 w-4" />
                </button>
                {inst.status !== "connected" ? (
                  <button
                    onClick={() => openConnect(inst)}
                    className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-1.5 text-sm font-medium text-emerald-700 transition hover:bg-emerald-100"
                  >
                    <QrCode className="h-4 w-4" />
                    Conectar
                  </button>
                ) : (
                  <button
                    onClick={() => disconnectInstance(inst)}
                    className="flex items-center gap-2 rounded-xl border border-amber-200 bg-amber-50 px-3 py-1.5 text-sm font-medium text-amber-700 transition hover:bg-amber-100"
                  >
                    <Unplug className="h-4 w-4" />
                    Desconectar
                  </button>
                )}
                <button
                  onClick={() => removeInstance(inst)}
                  title="Deletar"
                  className="rounded-lg p-2 text-rose-400 transition hover:bg-rose-50 hover:text-rose-600"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
            </div>
            );
          })}
        </div>
      )}

      {/* modal QR */}
      {qrFor && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-sm"
          onClick={() => {
            setQrFor(null);
            load();
          }}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="max-h-[90vh] w-full max-w-sm overflow-y-auto rounded-2xl bg-white p-6 text-center shadow-2xl fade-up"
          >
            <h2 className="text-lg font-bold">Conectar {qrFor.name}</h2>

            {qrPhase === "setup" ? (
              <>
                <p className="mb-4 mt-1 text-sm text-slate-500">
                  Escolha a cidade do <b>proxy regional</b> (mesma regiao do numero) para uma conexao
                  mais estavel e com menos risco de bloqueio.
                </p>

                <div className="relative mb-1 text-left">
                  <label className="mb-1.5 block text-sm font-medium text-slate-700">
                    Cidade do proxy
                  </label>
                  <input
                    value={cityQuery}
                    onChange={(e) => {
                      setCityQuery(e.target.value);
                      setSelectedCity(null);
                      setCityOpen(true);
                    }}
                    onFocus={() => setCityOpen(true)}
                    placeholder="Digite a cidade (ex: Campinas)"
                    className="input"
                  />
                  {cityOpen && cityResults.length > 0 && !selectedCity && (
                    <div className="absolute z-10 mt-1 max-h-52 w-full overflow-y-auto rounded-xl border border-slate-200 bg-white shadow-lg">
                      {cityResults.map((c) => (
                        <button
                          key={`${c.value}-${c.state}`}
                          onClick={() => {
                            setSelectedCity(c);
                            setCityQuery(c.label);
                            setCityOpen(false);
                          }}
                          className="flex w-full items-center justify-between px-3 py-2 text-left text-sm hover:bg-emerald-50"
                        >
                          <span className="text-slate-700">{c.label}</span>
                          <span className="text-xs uppercase text-slate-400">{c.state}</span>
                        </button>
                      ))}
                    </div>
                  )}
                </div>
                <p className="mb-4 text-left text-xs text-slate-400">
                  {selectedCity
                    ? `Proxy: ${selectedCity.label} (${selectedCity.state.toUpperCase()})`
                    : "Opcional — pode conectar sem proxy, mas o proxy reduz ban."}
                </p>

                <button onClick={generateQr} className="btn-primary w-full">
                  <QrCode className="h-4 w-4" /> Gerar QR Code
                </button>
              </>
            ) : (
              <>
                <p className="mb-4 mt-1 text-sm text-slate-500">
                  Abra o WhatsApp &gt; Aparelhos conectados &gt; Conectar aparelho e escaneie o codigo.
                  {selectedCity && (
                    <span className="mt-1 block text-xs text-emerald-600">
                      Proxy: {selectedCity.label} ({selectedCity.state.toUpperCase()})
                    </span>
                  )}
                </p>

                <div className="mx-auto mb-4 flex h-64 w-64 items-center justify-center rounded-2xl border border-slate-200 bg-slate-50">
                  {qrLoading ? (
                    <Loader2 className="h-8 w-8 animate-spin text-slate-400" />
                  ) : qrCode ? (
                    <img
                      src={qrCode.startsWith("data:") ? qrCode : `data:image/png;base64,${qrCode}`}
                      alt="QR Code"
                      className="h-60 w-60 rounded-lg"
                    />
                  ) : (
                    <span className="text-sm text-slate-400">Aguardando QR code...</span>
                  )}
                </div>

                <p className="mb-4 flex items-center justify-center gap-2 text-sm text-slate-500">
                  <Loader2 className="h-3 w-3 animate-spin" />
                  Verificando conexao automaticamente...
                </p>
              </>
            )}

            <button
              onClick={() => {
                setQrFor(null);
                load();
              }}
              className="mt-2 w-full rounded-xl border border-slate-300 py-2.5 font-medium text-slate-600 transition hover:bg-slate-50"
            >
              Fechar
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

// metadados visuais do status (pill + ponto)
function statusMeta(status: Instance["status"]) {
  if (status === "connected")
    return { label: "Conectado", badge: "badge-green", dot: "status-dot-on" };
  if (status === "connecting")
    return { label: "Conectando", badge: "badge-amber", dot: "bg-amber-400" };
  return { label: "Desconectado", badge: "badge-slate", dot: "status-dot-off" };
}

// avatar premium com o icone do WhatsApp + selo de status sobreposto
function StatusBadge({ status }: { status: Instance["status"] }) {
  const ring =
    status === "connected"
      ? "from-emerald-50 to-teal-50 text-emerald-600 ring-emerald-100"
      : status === "connecting"
      ? "from-amber-50 to-orange-50 text-amber-600 ring-amber-100"
      : "from-slate-100 to-slate-50 text-slate-400 ring-slate-200";

  return (
    <span
      className={`relative flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br ring-1 ${ring}`}
    >
      <Smartphone className="h-5 w-5" />
      <span className="absolute -bottom-0.5 -right-0.5 flex h-4 w-4 items-center justify-center rounded-full border-2 border-white bg-white">
        {status === "connected" ? (
          <CheckCircle2 className="h-3.5 w-3.5 text-emerald-500" />
        ) : status === "connecting" ? (
          <Loader2 className="h-3 w-3 animate-spin text-amber-500" />
        ) : (
          <XCircle className="h-3.5 w-3.5 text-slate-300" />
        )}
      </span>
    </span>
  );
}
