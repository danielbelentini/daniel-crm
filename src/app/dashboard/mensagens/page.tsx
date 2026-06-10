"use client";

import { useEffect, useState, useCallback } from "react";
import {
  Plus,
  Trash2,
  Loader2,
  Type,
  Image as ImageIcon,
  MessageSquareText,
  Reply,
  Link2,
  Phone,
  Send,
  Save,
  Pencil,
  X,
} from "lucide-react";
import { useConfirm } from "@/components/ConfirmProvider";

type BtnType = "reply" | "url" | "call";
interface Button {
  type: BtnType;
  text: string;
  url?: string;
  phone?: string;
}
interface Message {
  id: string;
  name: string;
  type: "text" | "image_buttons";
  body: string | null;
  footer: string | null;
  image_url: string | null;
  buttons: Button[];
  instance_id: string | null;
  created_at: string;
}
interface Instance {
  id: string;
  name: string;
  status: string;
}

const EMPTY = {
  id: null as string | null,
  name: "",
  type: "text" as "text" | "image_buttons",
  body: "",
  footer: "",
  image_url: "",
  buttons: [] as Button[],
  instance_id: "",
};

export default function MensagensPage() {
  const confirm = useConfirm();
  const [messages, setMessages] = useState<Message[]>([]);
  const [instances, setInstances] = useState<Instance[]>([]);
  const [form, setForm] = useState({ ...EMPTY });
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  // envio de teste
  const [testNumber, setTestNumber] = useState("");
  const [testInstance, setTestInstance] = useState("");
  const [sending, setSending] = useState(false);
  const [sendMsg, setSendMsg] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);

  async function handleUpload(file: File) {
    setUploading(true);
    setError(null);
    const fd = new FormData();
    fd.append("file", file);
    const res = await fetch("/api/upload", { method: "POST", body: fd });
    const data = await res.json();
    setUploading(false);
    if (!res.ok) {
      setError(data.error ?? "erro no upload");
      return;
    }
    setForm((f) => ({ ...f, image_url: data.url }));
  }

  const load = useCallback(async () => {
    const [m, i] = await Promise.all([
      fetch("/api/messages").then((r) => r.json()),
      fetch("/api/instances").then((r) => r.json()),
    ]);
    setMessages(m.messages ?? []);
    setInstances(i.instances ?? []);
    const connected = (i.instances ?? []).find((x: Instance) => x.status === "connected");
    if (connected) setTestInstance(connected.id);
    setLoading(false);
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  function resetForm() {
    setForm({ ...EMPTY });
    setError(null);
    setSendMsg(null);
  }

  function editMessage(m: Message) {
    setForm({
      id: m.id,
      name: m.name,
      type: m.type,
      body: m.body ?? "",
      footer: m.footer ?? "",
      image_url: m.image_url ?? "",
      buttons: m.buttons ?? [],
      instance_id: m.instance_id ?? "",
    });
    if (m.instance_id) setTestInstance(m.instance_id);
    setSendMsg(null);
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  function addButton() {
    if (form.buttons.length >= 10) return;
    setForm({ ...form, buttons: [...form.buttons, { type: "reply", text: "" }] });
  }
  function updateButton(idx: number, patch: Partial<Button>) {
    const buttons = form.buttons.map((b, i) => (i === idx ? { ...b, ...patch } : b));
    setForm({ ...form, buttons });
  }
  function removeButton(idx: number) {
    setForm({ ...form, buttons: form.buttons.filter((_, i) => i !== idx) });
  }

  async function save() {
    setSaving(true);
    setError(null);
    const payload = {
      name: form.name,
      type: form.type,
      body: form.body,
      footer: form.footer,
      image_url: form.image_url,
      buttons: form.buttons,
      instance_id: form.instance_id || null,
    };
    const res = await fetch(form.id ? `/api/messages/${form.id}` : "/api/messages", {
      method: form.id ? "PATCH" : "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    const data = await res.json();
    setSaving(false);
    if (!res.ok) {
      setError(data.error ?? "erro ao salvar");
      return;
    }
    resetForm();
    load();
  }

  async function remove(m: Message) {
    if (
      !(await confirm({
        title: "Excluir mensagem",
        message: `Excluir a mensagem "${m.name}"?`,
        confirmText: "Excluir",
        danger: true,
      }))
    )
      return;
    await fetch(`/api/messages/${m.id}`, { method: "DELETE" });
    if (form.id === m.id) resetForm();
    load();
  }

  async function sendTest() {
    if (!form.id) {
      setError("Salve a mensagem antes de enviar um teste.");
      return;
    }
    setSending(true);
    setSendMsg(null);
    const res = await fetch(`/api/messages/${form.id}/send`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ number: testNumber, instanceId: testInstance }),
    });
    const data = await res.json();
    setSending(false);
    setSendMsg(res.ok ? "Mensagem enviada! ✓" : `Erro: ${data.error}`);
  }

  if (loading) {
    return (
      <div className="flex justify-center py-20 text-slate-400">
        <Loader2 className="h-6 w-6 animate-spin" />
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-6xl">
      <h1 className="page-title">Mensagens</h1>
      <p className="page-subtitle mb-7">
        Crie modelos de mensagem (texto ou imagem com botoes) para enviar via WhatsApp.
      </p>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-5">
        {/* COLUNA: editor */}
        <div className="lg:col-span-3">
          <div className="card p-6">
            <div className="mb-5 flex items-center justify-between">
              <h2 className="font-semibold text-slate-800">
                {form.id ? "Editar mensagem" : "Nova mensagem"}
              </h2>
              {form.id && (
                <button
                  onClick={resetForm}
                  className="flex items-center gap-1 text-sm text-slate-500 hover:text-slate-700"
                >
                  <X className="h-4 w-4" /> cancelar edicao
                </button>
              )}
            </div>

            {/* nome */}
            <label className="mb-1.5 block text-sm font-medium text-slate-700">
              Nome do modelo
            </label>
            <input
              value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
              placeholder="Ex: Primeira abordagem"
              className="input mb-5"
            />

            {/* instancia vinculada */}
            <label className="mb-1.5 block text-sm font-medium text-slate-700">
              Instancia que vai enviar este modelo
            </label>
            <select
              value={form.instance_id}
              onChange={(e) => setForm({ ...form, instance_id: e.target.value })}
              className="input mb-1"
            >
              <option value="">Nenhuma (escolher na hora do envio)</option>
              {instances.map((i) => (
                <option key={i.id} value={i.id}>
                  {i.name} {i.status !== "connected" ? "(offline)" : ""}
                </option>
              ))}
            </select>
            <p className="mb-5 text-xs text-slate-400">
              O modelo so envia para leads usando esta instancia.
            </p>

            {/* tipo */}
            <label className="mb-1.5 block text-sm font-medium text-slate-700">
              Tipo de mensagem
            </label>
            <div className="mb-5 grid grid-cols-2 gap-3">
              <TypeCard
                active={form.type === "text"}
                onClick={() => setForm({ ...form, type: "text" })}
                icon={Type}
                title="Texto"
                desc="Mensagem simples de texto"
              />
              <TypeCard
                active={form.type === "image_buttons"}
                onClick={() => setForm({ ...form, type: "image_buttons" })}
                icon={ImageIcon}
                title="Imagem + botoes"
                desc="Imagem, legenda e ate 3 botoes"
              />
            </div>

            {/* imagem (somente image_buttons) */}
            {form.type === "image_buttons" && (
              <>
                <label className="mb-1.5 block text-sm font-medium text-slate-700">Imagem</label>
                <div className="mb-2 flex items-center gap-3">
                  <label className="flex cursor-pointer items-center gap-2 rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm font-medium text-slate-600 transition hover:border-emerald-400 hover:text-emerald-600">
                    {uploading ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      <ImageIcon className="h-4 w-4" />
                    )}
                    {uploading ? "Enviando..." : "Enviar imagem"}
                    <input
                      type="file"
                      accept="image/*"
                      className="hidden"
                      disabled={uploading}
                      onChange={(e) => {
                        const f = e.target.files?.[0];
                        if (f) handleUpload(f);
                        e.target.value = "";
                      }}
                    />
                  </label>
                  {form.image_url && (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={form.image_url}
                      alt="thumb"
                      className="h-11 w-11 rounded-lg border border-slate-200 object-cover"
                    />
                  )}
                </div>
                <input
                  value={form.image_url}
                  onChange={(e) => setForm({ ...form, image_url: e.target.value })}
                  placeholder="ou cole uma URL: https://.../imagem.jpg"
                  className="input mb-5 text-sm"
                />
              </>
            )}

            {/* texto / legenda */}
            <label className="mb-1.5 block text-sm font-medium text-slate-700">
              {form.type === "image_buttons" ? "Legenda" : "Texto da mensagem"}
            </label>
            <textarea
              value={form.body}
              onChange={(e) => setForm({ ...form, body: e.target.value })}
              rows={4}
              placeholder="Ola! Tudo bem? Vi seu negocio no Google e..."
              className="input mb-2 resize-none"
            />
            <p className="mb-5 text-xs text-slate-400">
              Dica: use *negrito*, _italico_ e ~tachado~ como no WhatsApp.
            </p>

            {/* botoes (somente image_buttons) */}
            {form.type === "image_buttons" && (
              <div className="mb-5">
                <div className="mb-2 flex items-center justify-between">
                  <label className="text-sm font-medium text-slate-700">
                    Botoes ({form.buttons.length}/10)
                  </label>
                  <button
                    onClick={addButton}
                    disabled={form.buttons.length >= 10}
                    className="flex items-center gap-1 text-sm font-medium text-emerald-600 disabled:opacity-40"
                  >
                    <Plus className="h-4 w-4" /> adicionar
                  </button>
                </div>

                <div className="space-y-3">
                  {form.buttons.map((b, idx) => (
                    <div key={idx} className="rounded-xl border border-slate-200 bg-slate-50 p-3">
                      <div className="mb-2 flex items-center gap-2">
                        <select
                          value={b.type}
                          onChange={(e) => updateButton(idx, { type: e.target.value as BtnType })}
                          className="rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-sm"
                        >
                          <option value="reply">Resposta</option>
                          <option value="url">Link (URL)</option>
                          <option value="call">Ligar</option>
                        </select>
                        <input
                          value={b.text}
                          onChange={(e) => updateButton(idx, { text: e.target.value })}
                          placeholder="Texto do botao"
                          className="flex-1 rounded-lg border border-slate-300 px-2.5 py-1.5 text-sm outline-none focus:border-emerald-500"
                        />
                        <button
                          onClick={() => removeButton(idx)}
                          className="rounded-lg p-1.5 text-rose-400 hover:bg-rose-50 hover:text-rose-600"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>
                      {b.type === "url" && (
                        <input
                          value={b.url ?? ""}
                          onChange={(e) => updateButton(idx, { url: e.target.value })}
                          placeholder="https://seu-link.com"
                          className="input py-1.5 text-sm"
                        />
                      )}
                      {b.type === "call" && (
                        <input
                          value={b.phone ?? ""}
                          onChange={(e) => updateButton(idx, { phone: e.target.value })}
                          placeholder="5511999998888"
                          className="input py-1.5 text-sm"
                        />
                      )}
                    </div>
                  ))}
                  {form.buttons.length === 0 && (
                    <p className="rounded-lg border border-dashed border-slate-200 py-3 text-center text-sm text-slate-400">
                      Nenhum botao. Clique em "adicionar".
                    </p>
                  )}
                </div>
              </div>
            )}

            {/* rodape */}
            <label className="mb-1.5 block text-sm font-medium text-slate-700">
              Rodape (opcional)
            </label>
            <input
              value={form.footer}
              onChange={(e) => setForm({ ...form, footer: e.target.value })}
              placeholder="Ex: Sua Empresa LTDA"
              className="input mb-5"
            />

            {error && <p className="mb-3 text-sm text-rose-600">{error}</p>}

            <button onClick={save} disabled={saving} className="btn-primary w-full">
              {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
              {form.id ? "Salvar alteracoes" : "Criar mensagem"}
            </button>

            {/* envio de teste (so quando editando uma salva) */}
            {form.id && (
              <div className="mt-5 rounded-xl border border-slate-200 bg-slate-50 p-4">
                <p className="mb-3 text-sm font-medium text-slate-700">Enviar teste</p>
                <div className="flex flex-col gap-2 sm:flex-row">
                  <select
                    value={testInstance}
                    onChange={(e) => setTestInstance(e.target.value)}
                    className="input sm:w-40"
                  >
                    <option value="">Instancia...</option>
                    {instances.map((i) => (
                      <option key={i.id} value={i.id} disabled={i.status !== "connected"}>
                        {i.name} {i.status !== "connected" ? "(off)" : ""}
                      </option>
                    ))}
                  </select>
                  <input
                    value={testNumber}
                    onChange={(e) => setTestNumber(e.target.value)}
                    placeholder="Numero (ex: 11999998888)"
                    className="input flex-1"
                  />
                  <button
                    onClick={sendTest}
                    disabled={sending}
                    className="flex items-center justify-center gap-2 rounded-xl bg-slate-900 px-4 py-2.5 font-medium text-white transition hover:bg-slate-800 disabled:opacity-60"
                  >
                    {sending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
                    Enviar
                  </button>
                </div>
                {sendMsg && (
                  <p
                    className={`mt-2 text-sm ${
                      sendMsg.startsWith("Erro") ? "text-rose-600" : "text-emerald-600"
                    }`}
                  >
                    {sendMsg}
                  </p>
                )}
              </div>
            )}
          </div>
        </div>

        {/* COLUNA: preview + lista */}
        <div className="lg:col-span-2">
          <div className="sticky top-2 space-y-5">
            <WhatsAppPreview form={form} />

            <div className="card p-4">
              <p className="mb-3 text-sm font-semibold text-slate-700">
                Modelos salvos ({messages.length})
              </p>
              {messages.length === 0 ? (
                <p className="py-6 text-center text-sm text-slate-400">
                  Nenhum modelo ainda.
                </p>
              ) : (
                <div className="space-y-2">
                  {messages.map((m) => (
                    <div
                      key={m.id}
                      className={`flex items-center justify-between rounded-xl border p-2.5 ${
                        form.id === m.id ? "border-emerald-300 bg-emerald-50" : "border-slate-200"
                      }`}
                    >
                      <div className="flex min-w-0 items-center gap-2">
                        <span className="rounded-lg bg-slate-100 p-1.5 text-slate-500">
                          {m.type === "image_buttons" ? (
                            <ImageIcon className="h-4 w-4" />
                          ) : (
                            <Type className="h-4 w-4" />
                          )}
                        </span>
                        <div className="min-w-0">
                          <p className="truncate text-sm font-medium text-slate-700">{m.name}</p>
                          <p className="truncate text-xs text-slate-400">{m.body}</p>
                        </div>
                      </div>
                      <div className="flex shrink-0 gap-1">
                        <button
                          onClick={() => editMessage(m)}
                          className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
                        >
                          <Pencil className="h-4 w-4" />
                        </button>
                        <button
                          onClick={() => remove(m)}
                          className="rounded-lg p-1.5 text-rose-400 hover:bg-rose-50 hover:text-rose-600"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

function TypeCard({
  active,
  onClick,
  icon: Icon,
  title,
  desc,
}: {
  active: boolean;
  onClick: () => void;
  icon: any;
  title: string;
  desc: string;
}) {
  return (
    <button
      onClick={onClick}
      type="button"
      className={`rounded-xl border p-3 text-left transition ${
        active
          ? "border-emerald-400 bg-emerald-50 ring-2 ring-emerald-500/20"
          : "border-slate-200 hover:border-slate-300"
      }`}
    >
      <Icon className={`mb-1.5 h-5 w-5 ${active ? "text-emerald-600" : "text-slate-400"}`} />
      <p className="text-sm font-medium text-slate-800">{title}</p>
      <p className="text-xs text-slate-400">{desc}</p>
    </button>
  );
}

// Renderiza um texto com a formatacao basica do WhatsApp.
function formatWa(text: string) {
  let html = text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/\*(.+?)\*/g, "<b>$1</b>")
    .replace(/_(.+?)_/g, "<i>$1</i>")
    .replace(/~(.+?)~/g, "<s>$1</s>")
    .replace(/\n/g, "<br/>");
  return html;
}

function WhatsAppPreview({ form }: { form: typeof EMPTY }) {
  const btnIcon = (t: BtnType) =>
    t === "url" ? <Link2 className="h-4 w-4" /> : t === "call" ? <Phone className="h-4 w-4" /> : <Reply className="h-4 w-4" />;

  return (
    <div className="card overflow-hidden">
      <div className="flex items-center gap-2 border-b border-slate-100 px-4 py-2.5">
        <MessageSquareText className="h-4 w-4 text-emerald-500" />
        <p className="text-sm font-semibold text-slate-700">Pre-visualizacao</p>
      </div>

      {/* fundo do chat */}
      <div
        className="p-4"
        style={{
          backgroundColor: "#e5ddd5",
          backgroundImage:
            "radial-gradient(rgba(255,255,255,0.4) 1px, transparent 1px)",
          backgroundSize: "14px 14px",
        }}
      >
        <div className="ml-auto max-w-[85%]">
          <div className="overflow-hidden rounded-lg rounded-tr-none bg-white shadow-sm">
            {form.type === "image_buttons" && form.image_url && (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={form.image_url}
                alt="preview"
                className="h-40 w-full bg-slate-100 object-cover"
                onError={(e) => ((e.target as HTMLImageElement).style.display = "none")}
              />
            )}
            <div className="px-2.5 pb-1.5 pt-2">
              {form.body ? (
                <p
                  className="whitespace-pre-wrap break-words text-sm text-slate-800"
                  dangerouslySetInnerHTML={{ __html: formatWa(form.body) }}
                />
              ) : (
                <p className="text-sm italic text-slate-400">Sua mensagem aparece aqui...</p>
              )}
              {form.footer && <p className="mt-1 text-[11px] text-slate-400">{form.footer}</p>}
              <p className="mt-1 text-right text-[10px] text-slate-400">
                {new Date().toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" })}
              </p>
            </div>

            {/* botoes */}
            {form.type === "image_buttons" && form.buttons.length > 0 && (
              <div className="border-t border-slate-100">
                {form.buttons.map((b, i) => (
                  <div
                    key={i}
                    className="flex items-center justify-center gap-2 border-b border-slate-100 py-2.5 text-sm font-medium text-sky-600 last:border-b-0"
                  >
                    {btnIcon(b.type)}
                    {b.text || "Botao"}
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
