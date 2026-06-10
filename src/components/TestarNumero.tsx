"use client";

import { useEffect, useState } from "react";
import { Loader2, Send, Smartphone, ArrowRight } from "lucide-react";

interface Instance {
  id: string;
  name: string;
  status: string;
}
interface Perfil {
  id: string;
  name: string;
  emoji: string;
}

export default function TestarNumero() {
  const [instances, setInstances] = useState<Instance[]>([]);
  const [perfis, setPerfis] = useState<Perfil[]>([]);
  const [phone, setPhone] = useState("");
  const [instanceId, setInstanceId] = useState("");
  const [perfilId, setPerfilId] = useState("");
  const [sending, setSending] = useState(false);
  const [result, setResult] = useState<{ ok: boolean; msg: string } | null>(null);

  useEffect(() => {
    fetch("/api/instances")
      .then((r) => r.json())
      .then((d) => {
        const list: Instance[] = d.instances ?? [];
        setInstances(list);
        const conn = list.find((i) => i.status === "connected");
        if (conn) setInstanceId(conn.id);
      });
    fetch("/api/perfis")
      .then((r) => r.json())
      .then((d) => {
        const list: Perfil[] = d.perfis ?? [];
        setPerfis(list);
        if (list.length) setPerfilId(list[0].id);
      });
  }, []);

  const hasConnected = instances.some((i) => i.status === "connected");

  async function enviar() {
    if (!phone.trim() || !instanceId) return;
    setSending(true);
    setResult(null);
    try {
      const res = await fetch("/api/agente/testar-lead", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ phone: phone.trim(), perfilId, instanceId }),
      });
      const data = await res.json();
      if (!res.ok) setResult({ ok: false, msg: data.error ?? "erro" });
      else setResult({ ok: true, msg: "Abertura enviada! Responda do seu WhatsApp que o agente assume o funil." });
    } catch (e: any) {
      setResult({ ok: false, msg: e?.message ?? "erro de rede" });
    } finally {
      setSending(false);
    }
  }

  return (
    <div className="card p-5">
      <div className="mb-1 flex items-center gap-2">
        <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-emerald-50 text-emerald-600">
          <Smartphone className="h-4 w-4" />
        </span>
        <h2 className="font-semibold text-slate-800">Testar no seu WhatsApp (fluxo real)</h2>
      </div>
      <p className="mb-4 text-sm text-slate-500">
        Manda a abertura pro seu numero e cria o lead no CRM. Voce responde pelo WhatsApp e o agente
        conduz o funil de verdade.
      </p>

      {!hasConnected && (
        <p className="mb-3 rounded-xl bg-amber-50 px-3 py-2 text-sm text-amber-700 ring-1 ring-amber-200">
          Voce precisa de uma instancia <b>conectada</b>.{" "}
          <a href="/dashboard/instancias" className="font-medium underline">
            Conectar
          </a>
        </p>
      )}

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <div>
          <label className="label text-xs">Seu numero (com DDD)</label>
          <input
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
            placeholder="11999999999"
            className="input py-2 text-sm"
          />
        </div>
        <div>
          <label className="label text-xs">Nicho (perfil)</label>
          {perfis.length === 0 ? (
            <a href="/dashboard/perfis" className="block py-2 text-sm text-emerald-600 underline">
              Criar perfil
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
          <label className="label text-xs">Enviar pela instancia</label>
          <select value={instanceId} onChange={(e) => setInstanceId(e.target.value)} className="input py-2 text-sm">
            <option value="">Selecione...</option>
            {instances.map((i) => (
              <option key={i.id} value={i.id} disabled={i.status !== "connected"}>
                {i.name} {i.status !== "connected" ? "(offline)" : ""}
              </option>
            ))}
          </select>
        </div>
      </div>

      <button
        onClick={enviar}
        disabled={sending || !phone.trim() || !instanceId}
        className="btn-primary mt-4"
      >
        {sending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
        Enviar abertura e iniciar funil
      </button>

      {result && (
        <div
          className={`mt-3 flex items-center justify-between gap-2 rounded-xl px-3 py-2 text-sm ${
            result.ok ? "bg-emerald-50 text-emerald-700" : "bg-rose-50 text-rose-700"
          }`}
        >
          <span>{result.msg}</span>
          {result.ok && (
            <a href="/dashboard/agente" className="flex shrink-0 items-center gap-1 font-medium underline">
              Ver conversa <ArrowRight className="h-3.5 w-3.5" />
            </a>
          )}
        </div>
      )}
    </div>
  );
}
